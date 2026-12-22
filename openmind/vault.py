import hashlib
import json
import re
import unicodedata
from contextlib import nullcontext
from dataclasses import dataclass
from functools import cache
from typing import Literal
from uuid import UUID, uuid4

import jieba
import pymupdf
from httpx import AsyncClient, HTTPError
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncConnection, AsyncEngine

from .workflow import checkpointer


class InvalidMaterial(ValueError):
    pass


class MissingMaterial(LookupError):
    pass


@cache
def _tokenizer():
    tokenizer = jieba.Tokenizer()
    for word in (
        "循环队列",
        "队头",
        "队尾",
        "判满",
        "判空",
        "入队",
        "出队",
        "后进先出",
        "先进先出",
    ):
        tokenizer.add_word(word)
    return tokenizer


def search_terms(body: str) -> list[str]:
    normalized = (
        unicodedata.normalize("NFKC", body)
        .lower()
        .translate(
            str.maketrans(
                {
                    "−": " minus ",
                    "-": " minus ",
                    "+": " plus ",
                    "%": " mod ",
                }
            )
        )
    )
    return [word for word in _tokenizer().cut_for_search(normalized, HMM=False) if word.isalnum()]


@dataclass(frozen=True)
class OutboundConsent:
    space_id: UUID
    provider: str
    model: str
    passages: tuple[str, ...]


class ConsentRequired(PermissionError):
    def __init__(self, preview: OutboundConsent):
        super().__init__("请先核对外发服务和片段")
        self.preview = preview


class _Embedding(BaseModel):
    model_config = ConfigDict(strict=True, allow_inf_nan=False)
    index: int
    embedding: list[float] = Field(min_length=1024, max_length=1024)


class OpenAICompatibleEmbedder:
    def __init__(self, client: AsyncClient, model: str):
        self.client = client
        self.model = model

    async def embed(self, space_id: UUID, passages: list[str], consent: OutboundConsent | None):
        provider = self.client.base_url.copy_with(
            username=None, password=None, query=None, fragment=None
        )
        preview = OutboundConsent(space_id, str(provider), self.model, tuple(passages))
        if consent != preview:
            raise ConsentRequired(preview)
        try:
            response = await self.client.post(
                "embeddings",
                follow_redirects=False,
                json={
                    "model": self.model,
                    "input": passages,
                    "dimensions": 1024,
                },
            )
            response.raise_for_status()
            rows = [_Embedding.model_validate(row) for row in response.json()["data"]]
            rows.sort(key=lambda row: row.index)
            if [row.index for row in rows] != list(range(len(passages))):
                raise ValueError
            return [row.embedding for row in rows]
        except (HTTPError, TypeError, ValueError, KeyError):
            raise InvalidMaterial("向量服务暂不可用或返回数据无效，请重试") from None


class HashFakeEmbedder:
    async def embed(self, space_id: UUID, passages: list[str], consent: OutboundConsent | None):
        vectors = []
        for passage in passages:
            vector = [0.0] * 1024
            for token in search_terms(passage):
                digest = hashlib.blake2s(token.encode(), digest_size=2).digest()
                vector[int.from_bytes(digest) % 1024] += 1
            vectors.append(vector)
        return vectors


class Citation(BaseModel):
    document_id: UUID
    document: str
    page: int
    page_text: str
    passage: str


Rear = Literal["tail", "next_slot"]


class ConventionConflict(BaseModel):
    tail: Citation
    next_slot: Citation
    active: Rear | None = None

    def permits(self, passage: str):
        if "rear" not in passage.lower():
            return True
        definitions = {
            "next_slot" if match["next"] else "tail" for match in _REAR.finditer(passage)
        }
        return definitions == {self.active}

    def limit_to_definitions(self):
        for source in (self.tail, self.next_slot):
            definition = _REAR.search(source.passage)
            source.page_text = source.passage = definition[0].strip() if definition else ""


_REAR = re.compile(
    r"(?<![a-z])rear\s*(?:指针\s*)?(?:指向|表示|指的是|为|[:：→])\s*"
    r"(?:(?P<next>(?:队?尾(?:\s*元素)?的?\s*)?"
    r"(?:(?:下一(?:个|次)?|下次)(?:可?写入|插入)?的?(?:空位|位置|位|空格)|后一(?:个位置|位)))"
    r"|(?:队?尾(?:\s*元素)?|最后一个元素))"
    r"[ \t]*(?:[。.；;]|(?=[，,、）)\n\r]|$))",
    re.IGNORECASE,
)


_SEARCH = text("""
    WITH eligible AS NOT MATERIALIZED (
        SELECT c.*
        FROM source_chunks c JOIN source_documents d
            ON d.space_id = c.space_id AND d.id = c.document_id
        WHERE c.space_id = :space AND NOT (c.page_no = ANY(d.excluded_pages))
            AND (CAST(:chapters AS text[]) IS NULL OR d.chapter = ANY(:chapters))
    ), lexical AS (
        SELECT document_id, page_no, start_pos, end_pos,
            dense_rank() OVER (ORDER BY ts_rank(words, to_tsquery('simple', :terms)) DESC) AS rank
        FROM eligible WHERE words @@ to_tsquery('simple', :terms)
    ), dense AS (
        SELECT document_id, page_no, start_pos, end_pos,
            dense_rank() OVER (ORDER BY embedding <=> CAST(:vector AS vector)) AS rank
        FROM eligible WHERE embedding <=> CAST(:vector AS vector) < 0.65
    ), fused AS (
        SELECT document_id, page_no, start_pos, end_pos, sum(1.0 / (60 + rank)) AS score
        FROM (SELECT * FROM lexical UNION ALL SELECT * FROM dense) candidates
        WHERE rank <= 50
        GROUP BY document_id, page_no, start_pos, end_pos
    ), best AS (
        SELECT DISTINCT ON (document_id, page_no) * FROM fused
        ORDER BY document_id, page_no, score DESC, start_pos
    )
    SELECT b.document_id, d.name AS document, b.page_no AS page, p.page_text,
        substr(p.page_text, b.start_pos + 1, b.end_pos - b.start_pos) AS passage
    FROM best b JOIN source_pages p USING (document_id, page_no)
        JOIN source_documents d ON d.space_id = p.space_id AND d.id = b.document_id
    WHERE p.space_id = :space
    ORDER BY b.score DESC, b.document_id, b.page_no LIMIT 5
""")


def _pdf_pages(content: bytes) -> list[str]:
    try:
        with pymupdf.open(stream=content, filetype="pdf") as pdf:
            if not pdf.is_pdf or pdf.needs_pass:
                raise InvalidMaterial("请上传未加密的 PDF")
            pages = []
            for page in pdf:
                try:
                    pages.append(page.get_text().replace("\x00", "").strip())
                except RuntimeError:
                    pages.append("")
            return pages
    except RuntimeError:
        raise InvalidMaterial("无法打开 PDF，请检查文件或粘贴文字") from None


def _passages(pages):
    for number, body in pages:
        for line in re.finditer(r"[^\r\n]+", body):
            start = line.start()
            while start < line.end():
                end = min(start + 800, line.end())
                passage = body[start:end]
                if passage.strip():
                    yield number, start, end, passage
                if end == line.end():
                    break
                # Keep a formula spanning a long line's cut in a single citation.
                start = end - 80


class SourceDocument(BaseModel):
    id: UUID
    name: str
    chapter: str
    topics: list[str]
    page_count: int
    scan_pages: list[int]
    excluded_pages: list[int]


class KnowledgeVault:
    def __init__(self, engine: AsyncEngine, embedder: HashFakeEmbedder | OpenAICompatibleEmbedder):
        self.engine = engine
        self.embedder = embedder

    async def convention_conflict(
        self, space_id: UUID, *, connection: AsyncConnection | None = None
    ) -> ConventionConflict | None:
        async with self.engine.connect() if connection is None else nullcontext(connection) as db:
            rows = await db.execute(
                text("""
                SELECT p.document_id, d.name AS document, p.page_no AS page, p.page_text
                FROM source_pages p JOIN source_documents d
                    ON p.space_id = d.space_id AND p.document_id = d.id
                LEFT JOIN (
                    SELECT * FROM convention_conflicts WHERE space_id = :space
                    ORDER BY id DESC LIMIT 1
                ) chosen ON (p.document_id, p.page_no) IN (
                    (chosen.tail_id, chosen.tail_page), (chosen.next_id, chosen.next_page)
                )
                WHERE p.space_id = :space AND NOT (p.page_no = ANY(d.excluded_pages))
                    AND p.page_text ILIKE '%rear%'
                ORDER BY chosen.id NULLS LAST, d.name, p.document_id, p.page_no FOR SHARE OF d
                """),
                {"space": space_id},
            )
            citations = {}
            for row in rows.mappings():
                body = row.page_text
                for match in _REAR.finditer(body):
                    key = "next_slot" if match["next"] else "tail"
                    if key in citations:
                        continue
                    start = 1 + max(body.rfind(c, 0, match.start()) for c in "。.；;！？\r\n")
                    citations[key] = Citation(**row, passage=body[start : match.end()].strip())
                    if len(citations) == 2:
                        conflict = ConventionConflict(**citations)
                        conflict.active = await db.scalar(
                            text("""
                            SELECT active FROM convention_conflicts
                            WHERE space_id = :space AND tail_id = :tail AND tail_page = :a
                                AND next_id = :next AND next_page = :b
                            ORDER BY id DESC LIMIT 1
                            """),
                            self._pair(space_id, conflict),
                        )
                        return conflict
            return None

    @staticmethod
    def _pair(space_id, conflict):
        return {
            "space": space_id,
            "tail": conflict.tail.document_id,
            "a": conflict.tail.page,
            "next": conflict.next_slot.document_id,
            "b": conflict.next_slot.page,
        }

    async def choose_convention(
        self, space_id: UUID, active: Rear, *, connection: AsyncConnection | None = None
    ):
        async with self.engine.begin() if connection is None else nullcontext(connection) as db:
            await db.execute(
                text("SELECT id FROM spaces WHERE id = :space FOR UPDATE"), {"space": space_id}
            )
            conflict = await self.convention_conflict(space_id, connection=db)
            if conflict is None or active not in ("tail", "next_slot"):
                raise InvalidMaterial("请先核对当前空间的两处约定原文")
            if active != conflict.active:
                await db.execute(
                    text("""
                    INSERT INTO convention_conflicts
                        (space_id, tail_id, tail_page, next_id, next_page, active)
                    VALUES (:space, :tail, :a, :next, :b, :active)
                    """),
                    {**self._pair(space_id, conflict), "active": active},
                )

    async def initialize(self, db: AsyncConnection):
        await db.execute(
            text("""
            CREATE TABLE IF NOT EXISTS source_documents (
                space_id uuid REFERENCES spaces ON DELETE CASCADE,
                id uuid, name text NOT NULL, chapter text NOT NULL, topics text[] NOT NULL,
                page_count int NOT NULL, excluded_pages int[] NOT NULL DEFAULT '{}',
                PRIMARY KEY (space_id, id)
            )
        """)
        )
        await db.execute(
            text("""
            CREATE TABLE IF NOT EXISTS source_pages (
                space_id uuid, document_id uuid, page_no int, page_text text NOT NULL,
                parse_status text GENERATED ALWAYS AS
                    (CASE WHEN page_text = '' THEN 'scan_empty' ELSE 'ok' END) STORED,
                PRIMARY KEY (space_id, document_id, page_no),
                FOREIGN KEY (space_id, document_id) REFERENCES source_documents ON DELETE CASCADE
            )
        """)
        )
        await db.execute(
            text("""
            CREATE TABLE IF NOT EXISTS imported_questions (
                id bigserial PRIMARY KEY, space_id uuid, document_id uuid, page_no int,
                topic text NOT NULL, prompt text NOT NULL, options text[] NOT NULL, answer text NOT NULL,
                FOREIGN KEY (space_id, document_id, page_no) REFERENCES source_pages ON DELETE CASCADE
            )
        """)
        )
        await db.execute(
            text("""
            CREATE TABLE IF NOT EXISTS source_chunks (
                space_id uuid, document_id uuid, page_no int, start_pos int, end_pos int NOT NULL,
                words tsvector NOT NULL, embedding vector(1024) NOT NULL,
                PRIMARY KEY (space_id, document_id, page_no, start_pos),
                FOREIGN KEY (space_id, document_id, page_no) REFERENCES source_pages ON DELETE CASCADE
            )
        """)
        )
        await db.execute(
            text("""
            CREATE TABLE IF NOT EXISTS convention_conflicts (
                id bigserial PRIMARY KEY, space_id uuid NOT NULL,
                tail_id uuid NOT NULL, tail_page int NOT NULL, next_id uuid NOT NULL,
                next_page int NOT NULL, active text CHECK (active IN ('tail', 'next_slot')),
                FOREIGN KEY (space_id, tail_id, tail_page) REFERENCES source_pages ON DELETE CASCADE,
                FOREIGN KEY (space_id, next_id, next_page) REFERENCES source_pages ON DELETE CASCADE
            )
            """)
        )
        await db.execute(
            text("CREATE INDEX IF NOT EXISTS source_words ON source_chunks USING gin (words)")
        )
        await db.execute(
            text("""
            CREATE INDEX IF NOT EXISTS source_vectors ON source_chunks USING hnsw (embedding vector_cosine_ops)
        """)
        )

    async def _index(self, db, space_id, document_id, pages, consent):
        chunks = list(_passages(pages))
        if not chunks:
            return
        vectors = await self.embedder.embed(
            space_id, [passage for _, _, _, passage in chunks], consent
        )
        await db.execute(
            text("""
            INSERT INTO source_chunks
            VALUES (:space, :id, :page, :start, :end, to_tsvector('simple', :terms), CAST(:vector AS vector))
        """),
            [
                {
                    "space": space_id,
                    "id": document_id,
                    "page": page,
                    "start": start,
                    "end": end,
                    "terms": " ".join(search_terms(passage)),
                    "vector": str(vector),
                }
                for (page, start, end, passage), vector in zip(chunks, vectors, strict=True)
            ],
        )

    async def search(
        self,
        space_id: UUID,
        query: str,
        *,
        consent: OutboundConsent | None = None,
        chapters: list[str] | None = None,
        local_only: bool = False,
        connection: AsyncConnection | None = None,
    ) -> list[Citation]:
        terms = search_terms(query)
        if not terms:
            return []
        async with self.engine.connect() if connection is None else nullcontext(connection) as db:
            remote = isinstance(self.embedder, OpenAICompatibleEmbedder)
            if remote and not local_only:
                live = await db.scalar(
                    text("""
                    SELECT 1 FROM source_documents WHERE space_id = :space LIMIT 1 FOR KEY SHARE
                """),
                    {"space": space_id},
                )
                if not live:
                    return []
            vector = None
            if not (local_only and remote):
                (vector,) = await self.embedder.embed(space_id, [query], consent)
            rows = await db.execute(
                _SEARCH,
                {
                    "space": space_id,
                    "terms": " | ".join(terms),
                    "vector": str(vector) if vector is not None else None,
                    "chapters": chapters,
                },
            )
            return [Citation(**row) for row in rows.mappings()]

    async def readings(self, space_id: UUID, chapters: list[str], connection: AsyncConnection):
        pages = await connection.execute(
            text("""
                SELECT d.chapter, d.topics, p.document_id, d.name AS document, p.page_no AS page,
                       p.page_text, left(p.page_text, 400) AS passage
                FROM source_pages p JOIN source_documents d
                    ON d.space_id = p.space_id AND d.id = p.document_id
                WHERE p.space_id = :space AND d.chapter = ANY(:chapters)
                  AND p.parse_status = 'ok' AND NOT (p.page_no = ANY(d.excluded_pages))
                ORDER BY array_position(CAST(:chapters AS text[]), d.chapter), d.name, d.id, p.page_no
            """),
            {"space": space_id, "chapters": chapters},
        )
        return [(p["chapter"], Citation(**p), p["topics"]) for p in pages.mappings()]

    async def import_question(self, db, space_id, question):
        await db.execute(
            text("""
                INSERT INTO imported_questions (space_id, document_id, page_no, topic, prompt, options, answer)
                VALUES (:space, :document_id, :page, :topic, :prompt, :options, :answer)
            """),
            {"space": space_id, **question.model_dump()},
        )

    async def question_bank(self, db, space_id, cards):
        sources = {
            (card["citation"]["document_id"], card["citation"]["page"]): card for card in cards
        }
        rows = await db.execute(
            text("SELECT * FROM imported_questions WHERE space_id = :space ORDER BY id"),
            {"space": space_id},
        )
        return [
            {
                "id": f"imported-{q.id}",
                "topic": q.topic,
                "chapter": card["title"],
                "prompt": q.prompt,
                "options": q.options,
                "answer": q.answer,
                "verification_status": "user_confirmed",
                "provenance": "imported",
                "citation": {**card["citation"], "document_id": str(q.document_id)},
                "explanation": "按导入时确认的答案判分，请结合原文核对。",
                "hints": ["先找出题目中的已知条件。", "结合原文，逐项核对条件与结论。"],
            }
            for q in rows
            if (card := sources.get((q.document_id, q.page_no))) and q.topic in card["topics"]
        ]

    async def documents(self, space_id: UUID) -> list[SourceDocument]:
        async with self.engine.connect() as db:
            rows = await db.execute(
                text("""
                SELECT d.*, ARRAY(
                    SELECT page_no FROM source_pages p
                    WHERE p.space_id = d.space_id AND p.document_id = d.id
                        AND parse_status = 'scan_empty' ORDER BY page_no
                ) AS scan_pages
                FROM source_documents d WHERE d.space_id = :space ORDER BY name, id
            """),
                {"space": space_id},
            )
            return [SourceDocument(**row) for row in rows.mappings()]

    async def delete_document(self, space_id: UUID, document_id: UUID):
        async with self.engine.begin() as db:
            await self._changing_materials(db, space_id)
            removed = await db.execute(
                text("""
                DELETE FROM source_documents WHERE space_id = :space AND id = :id RETURNING id
            """),
                {"space": space_id, "id": document_id},
            )
            if removed.first() is None:
                raise MissingMaterial("学习资料不存在")
            await self._forget_generated(db, space_id, document_id)

    async def delete_space(self, space_id: UUID):
        async with self.engine.begin() as db:
            removed = await db.execute(
                text("DELETE FROM spaces WHERE id = :space RETURNING id"), {"space": space_id}
            )
            if removed.first() is None:
                raise MissingMaterial("学习空间不存在")
            saver = await checkpointer(db)
            await saver.adelete_thread(str(space_id))
            await saver.adelete_thread("tutor/" + str(space_id))

    @staticmethod
    async def _changing_materials(db, space_id):
        # Serialize source changes with review, dispatch and final generated-card writes.
        await db.execute(text("SELECT id FROM spaces WHERE id = :id FOR UPDATE"), {"id": space_id})
        await db.execute(text("DELETE FROM tutor_requests WHERE space_id = :id"), {"id": space_id})

    @staticmethod
    async def _forget_generated(db, space_id, document_id, pages=None):
        def depends(question):
            source = question.get("citation", {})
            return source.get("document_id") == str(document_id) and (
                pages is None or source["page"] in pages
            )

        batches = await db.execute(
            text("SELECT id, questions FROM submission_batches WHERE space_id = :space"),
            {"space": space_id},
        )
        for batch in batches:
            if not any(map(depends, batch.questions)):
                continue
            for q in batch.questions:
                if depends(q):
                    q.pop("citation")
                    for field in ("explanation", "hints", "script", "submitted_prompt", "doubts"):
                        q.pop(field, None)
                    q.update(prompt="题源已删除", options=[], answer=None)
            await db.execute(
                text("UPDATE submission_batches SET questions = CAST(:qs AS jsonb) WHERE id = :id"),
                {"id": batch.id, "qs": json.dumps(batch.questions)},
            )
        draft = (
            await db.execute(
                text("""
            SELECT d.questions, d.sheet, b.id FROM quiz_drafts d LEFT JOIN submission_batches b
                USING (space_id, batch_token) WHERE d.space_id = :space FOR UPDATE OF d
            """),
                {"space": space_id},
            )
        ).first()
        if draft and any(map(depends, draft.questions)):
            saver = await checkpointer(db)
            await saver.adelete_thread(str(space_id))
            retained = [q for q in draft.questions if not depends(q)]
            if draft.id or not retained:
                await db.execute(
                    text("DELETE FROM quiz_drafts WHERE space_id = :space"), {"space": space_id}
                )
            else:
                # Rotate the token so stale clients cannot shift answers onto different questions.
                entries = re.split(r"\r\n|[,，\r\n]", draft.sheet)
                sheet = ",".join(
                    value
                    for i, value in enumerate(entries)
                    if i >= len(draft.questions) or not depends(draft.questions[i])
                )
                await db.execute(
                    text("""UPDATE quiz_drafts SET batch_token = :token, questions = CAST(:qs AS jsonb),
                        sheet = :sheet, revision = 0 WHERE space_id = :space"""),
                    {
                        "space": space_id,
                        "token": uuid4(),
                        "qs": json.dumps(retained),
                        "sheet": sheet,
                    },
                )
        data = await db.scalar(
            text("SELECT state FROM practice_sessions WHERE space_id = :space FOR UPDATE"),
            {"space": space_id},
        )
        if not data:
            return
        for bucket in ("cards", "sprint_cards"):
            cards = data.get(bucket, {})
            for key, card in list(cards.items()):
                if depends(card.get("question", {})):
                    del cards[key]
        await db.execute(
            text(
                "UPDATE practice_sessions SET state = CAST(:state AS jsonb) WHERE space_id = :space"
            ),
            {"space": space_id, "state": json.dumps(data)},
        )

    async def ingest(
        self,
        space_id: UUID,
        name: str,
        content: str | bytes,
        *,
        consent: OutboundConsent | None = None,
    ) -> SourceDocument:
        name = name.strip()
        if not re.fullmatch(r"[^\x00-\x1f\x7f]{1,255}", name):
            raise InvalidMaterial("请填写有效的资料名称")
        if isinstance(content, bytes):
            pages = _pdf_pages(content)
        else:
            pages = [p.strip() for p in re.split(r"\f|\r?\n[ \t]*\r?\n", content) if p.strip()]
        if not pages or any("\x00" in page for page in pages):
            raise InvalidMaterial("请提供非空的有效正文")
        headings = []
        for page in pages:
            if page:
                first = [line for line in page.splitlines() if line.strip()]
                headings.extend(first[:1] if headings else first[:2])
        headings = [re.sub(r"[\x00-\x1f\x7f]", " ", line).strip()[:80].strip() for line in headings]
        chapter = headings[0] if headings else (name.removesuffix(".pdf") or name)[:80]
        topics = list(dict.fromkeys(headings[1:] or headings))
        document = SourceDocument(
            id=uuid4(),
            name=name,
            chapter=chapter,
            topics=topics,
            page_count=len(pages),
            excluded_pages=[],
            scan_pages=[i for i, page in enumerate(pages, 1) if not page],
        )
        async with self.engine.begin() as db:
            await self._changing_materials(db, space_id)
            added = await db.execute(
                text("""
                INSERT INTO source_documents (space_id, id, name, chapter, topics, page_count)
                SELECT id, :id, :name, :chapter, :topics, :page_count FROM spaces
                WHERE id = :space FOR KEY SHARE RETURNING id
            """),
                {"space": space_id, **document.model_dump()},
            )
            if added.first() is None:
                raise MissingMaterial("学习空间不存在")
            await db.execute(
                text("""
                INSERT INTO source_pages (space_id, document_id, page_no, page_text)
                VALUES (:space, :id, :page, :body)
            """),
                [
                    {"space": space_id, "id": document.id, "page": number, "body": page}
                    for number, page in enumerate(pages, 1)
                ],
            )
            await self._index(db, space_id, document.id, enumerate(pages, 1), consent)
        return document

    async def supplement(
        self,
        space_id: UUID,
        document_id: UUID,
        page: int,
        body: str,
        *,
        consent: OutboundConsent | None = None,
    ):
        if not body.strip() or "\x00" in body:
            raise InvalidMaterial("请提供非空的有效正文")
        async with self.engine.begin() as db:
            await self._changing_materials(db, space_id)
            changed = await db.execute(
                text("""
                UPDATE source_pages SET page_text = :body WHERE space_id = :space
                    AND document_id = :id AND page_no = :page AND parse_status = 'scan_empty'
                RETURNING page_no
            """),
                {"space": space_id, "id": document_id, "page": page, "body": body.strip()},
            )
            if changed.first() is None:
                raise InvalidMaterial("只能补录当前资料中尚未解析的页")
            await self._index(db, space_id, document_id, [(page, body.strip())], consent)

    async def revise(
        self,
        space_id: UUID,
        document_id: UUID,
        chapter: str | None,
        topics: list[str] | None,
        excluded_pages: list[int],
    ):
        if any(type(page) is not int or not 1 <= page <= 2**31 - 1 for page in excluded_pages):
            raise InvalidMaterial("排除页必须是资料中的有效页码")
        async with self.engine.begin() as db:
            await self._changing_materials(db, space_id)
            changed = await db.execute(
                text("""
                UPDATE source_documents SET chapter = COALESCE(:chapter, chapter),
                    topics = COALESCE(:topics, topics),
                    excluded_pages = :excluded
                WHERE space_id = :space AND id = :id AND page_count >= :last
                RETURNING id
            """),
                {
                    "space": space_id,
                    "id": document_id,
                    "chapter": chapter,
                    "topics": topics,
                    "excluded": sorted(set(excluded_pages)),
                    "last": max(excluded_pages, default=0),
                },
            )
            if changed.first() is None:
                raise InvalidMaterial("资料不存在或排除页超出范围")
            if excluded_pages:
                await self._forget_generated(db, space_id, document_id, excluded_pages)
                await db.execute(
                    text("""
                    INSERT INTO convention_conflicts (space_id, tail_id, tail_page, next_id, next_page)
                    SELECT DISTINCT space_id, tail_id, tail_page, next_id, next_page
                    FROM convention_conflicts WHERE space_id = :space AND
                        ((tail_id = :id AND tail_page = ANY(:pages))
                        OR (next_id = :id AND next_page = ANY(:pages)))
                    """),
                    {"space": space_id, "id": document_id, "pages": excluded_pages},
                )

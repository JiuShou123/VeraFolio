import asyncio
import hashlib
import json
import re
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import JSONResponse
from httpx import HTTPError
from pydantic import BaseModel, Field, StrictBool, ValidationError, model_validator
from sqlalchemy import select, text

from .podcast import render, script
from .anki import Edit, package
from .ingestion import MARKDOWN_HEADING
from .learning_ledger import replay
from .quiz import read_history
from .middleware import managed_models
from .tutor import AskTutor


class Unit(BaseModel, extra="forbid"):
    document_id: UUID
    unit_index: int = Field(strict=True, ge=1)
    fingerprint: str = Field(pattern="^[a-f0-9]{64}$")

    @property
    def id(self):
        return f"{self.document_id}:{self.unit_index}"


class Section(Unit, str_strip_whitespace=True):
    title: str = Field(min_length=1, max_length=160, pattern=r"^[^\x00-\x1f]+$")


class Approval(BaseModel, extra="forbid"):
    outline: list[Section] = Field(min_length=1)


class Refresh(BaseModel, extra="forbid"):
    id: str


class Quote(Unit):
    quote: str = Field(min_length=1, max_length=500, pattern=r"^[^\x00]+$")


class Episode(BaseModel, extra="forbid"):
    quotes: list[Quote] = Field(min_length=1, max_length=8)
    language: Literal["zh-CN", "en-US"]


class Revision(Refresh):
    fingerprint: str = Field(pattern="^[a-f0-9]{64}$")
    start: int = Field(strict=True, ge=0)
    before: str
    after: str = Field(min_length=1, max_length=16000, pattern=r"^[^\x00]+$")


class Anchor(Unit):
    quote: str = Field(min_length=1, pattern=r"^[^\x00]+$")
    start: int = Field(strict=True, ge=0)
    field: Literal["source", "body", "formula"]


class Consent(BaseModel, extra="forbid"):
    note: str | None = None
    playbook: str = ""
    provider: str
    model: str
    quote: str
    query: str
    output_language: Literal["zh-CN", "en-US"]
    token: UUID


class InsightStep(BaseModel, extra="forbid", str_strip_whitespace=True):
    label: str = Field(min_length=1, max_length=48, pattern=r"^[^\x00]+$")
    detail: str = Field(min_length=1, max_length=500, pattern=r"^[^\x00]+$")
    nodes: list[Annotated[str, Field(min_length=1, max_length=32, pattern=r"^[^\x00]+$")]] = Field(min_length=1, max_length=6)
    focus: int = Field(strict=True, ge=0)

    @model_validator(mode="after")
    def valid_focus(self):
        if self.focus >= len(self.nodes):
            raise ValueError("Missing diagram node")
        return self


class Insight(BaseModel, extra="forbid", str_strip_whitespace=True):
    summary: str = Field(min_length=1, max_length=1200, pattern=r"^[^\x00]+$")
    steps: list[InsightStep] = Field(min_length=2, max_length=8)


class Selection(BaseModel, extra="forbid"):
    note: str | None = Field(default=None, min_length=1, max_length=16000, pattern=r"^[^\x00]+$")
    topic_index: int | None = Field(default=None, strict=True, ge=0, lt=2**53)
    anchor: Anchor
    query: str | None = Field(default=None, min_length=1, max_length=500, pattern=r"^[^\x00]+$")
    output_language: Literal["zh-CN", "en-US"] = "zh-CN"
    flashcard: StrictBool = False
    preview: StrictBool = False
    consent: Consent | None = None


def digest(value):
    raw = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(raw.encode()).hexdigest()


def fingerprint(source):
    return digest([source["page_text"], source.get("label"), source.get("figure_hashes")])


def english_lesson(body, _english):
    if body in _english:
        return _english[body]
    return "\n".join(
        " ".join(_english[part] for part in re.split("(?<=。)", line) if part)
        for line in body.split("\n")
    )


def resolve_selection(space_id, cards, span, course):
    field, quote, start = span["field"], span["quote"], span["start"]
    for card in cards:
        source = card["citation"]
        if (str(source.get("document_id", space_id)) != span["document_id"]
                or source["page"] != span["unit_index"] or fingerprint(source) != span["fingerprint"]):
            continue
        if field != "source" and field not in card:
            continue
        body = source["page_text"] if field == "source" else card[field]
        if body.startswith(quote, start):
            return source, body, source["page_text"]
        if not course:
            continue
        if "document_id" not in source and field != "formula":
            translated = english_lesson(body, course.translations)
            if translated.startswith(quote, start):
                return source, translated, english_lesson(source["page_text"], course.translations)
        elif field == "body" and body != source["page_text"] and any(body == item["body"] for item in course.tail_cards):
            translated = course.translations[body]
            if translated.startswith(quote, start):
                return source, translated, source["page_text"]


def _prose_spans(line, offset):
    if MARKDOWN_HEADING.match(line):
        yield "heading", offset + len(line) - len(line.lstrip()), line.lstrip()
        return
    for match in re.finditer(r"\S.*?(?:[。！？!?]|\.(?=\s)|$)", line):
        yield "text", offset + match.start(), match[0]


def source_spans(body):
    fence = hidden = ""
    for row in re.finditer(r"[^\r\n]+", body):
        line = row[0]
        marker = re.match(r" {0,3}(`{3,}|~{3,})(.*)", line)
        if fence:
            if marker and marker[1].startswith(fence) and not marker[2].strip():
                if widget and re.fullmatch(r"```[ \t]*", line):
                    yield "widget", opening, body[opening:row.end()]
                fence = ""
            continue
        if marker and not hidden:
            fence, opening = marker[1], row.start()
            widget = re.fullmatch(r"```(?:verafolio|openmind)-[a-zA-Z0-9_]+[ \t]*", line)
            continue
        start = 0
        for tag in re.finditer(r"<(/?)(style|script|svg|pre|code)(?=[\s/>]|$)[^<>]*>?", line, re.I):
            name = tag[2].lower()
            if hidden:
                if not tag[1] or name != hidden:
                    continue
                hidden = ""
            else:
                yield from _prose_spans(line[start:tag.start()], row.start() + start)
                if not tag[1] and not tag[0].endswith("/>"):
                    hidden = name
            start = tag.end()
        if not hidden:
            yield from _prose_spans(line[start:], row.start() + start)


def blocks(body, notes, revision=None):
    rules = [
        ("pitfall", r"注意|边界|不能|仅当|误区|例外|pitfall|except|must not|boundary"),
        ("convention", r"约定|规定|记作|指向|convention|denote|notation"),
        ("formula", r"公式|[=≠≤≥$∑∫]|\\[\[(]|formula"),
        ("definition", r"定义|是指|称为|definition|defined as|\bis\b"),
    ]
    found = set()
    title = None
    for role, start, line in source_spans(body):
        key = str(start)
        if role == "heading":
            block = {"kind": "excerpt", "start": start, "text": line}
            if title is None:
                title = block
            if key not in notes and start != revision:
                continue
        else:
            kind = "widget" if role == "widget" else next(
                (k for k, rule in rules if re.search(rule, line, re.I)), "excerpt")
            if kind in found:
                continue
            found.add(kind)
            block = {"kind": kind, "start": start, "text": line}
        if key in notes and role != "widget":
            block["note"] = notes[key]
        yield block
    if not found and title and str(title["start"]) not in notes and title["start"] != revision:
        yield title


def register_study(app, vault, spaces, workbench, llm):
    router = APIRouter(prefix="/api/spaces/{space_id}/study")

    async def active(space_id: UUID, response: Response):
        response.headers["Cache-Control"] = "no-store"
        async with vault.engine.begin() as db:
            locked = select(spaces).where(spaces.c.id == space_id).with_for_update()
            state = await workbench(db, (await db.execute(locked)).mappings().first())
            if state.quiz_pending:
                raise HTTPException(409, "请先交卷。")
            cards = list(state.cards)
            if state.review.curated or not cards:
                chapters = [chapter for unit in state.coverage.values() for chapter in unit]
                cards += [
                    {"citation": source.model_dump()}
                    for _, source, _ in await vault.readings(space_id, chapters, db)
                ]
            yield db, state, cards

    Active = Annotated[tuple, Depends(active)]

    @router.post("/podcast")
    async def podcast(space_id: UUID, context: Active, episode: Episode):
        return script(space_id, context[2], episode, fingerprint)

    @router.post("/podcast/audio")
    async def audio(space_id: UUID, context: Active, episode: Episode):
        turns = script(space_id, context[2], episode, fingerprint)
        return Response(await asyncio.to_thread(render, turns, episode.language), media_type="audio/mpeg",
                        headers={"Cache-Control":"no-store", "Content-Disposition":"attachment; filename=review.mp3"})

    @router.post("/selection")
    async def selection(space_id: UUID, context: Active, change: Selection):
        db, state, cards = context
        anchor = change.anchor
        start, quote = anchor.start, anchor.quote
        span = anchor.model_dump(mode="json")
        selected = resolve_selection(space_id, cards, span, state.review.curriculum)
        if not selected or not quote.strip():
            raise HTTPException(409, "原文已变化，请重新选择。")
        source, body, page_text = selected
        key = digest(span)

        async def save(kind, record_id, value):
            await db.execute(text("""
                INSERT INTO study_records (space_id, document_id, kind, id, body)
                VALUES (:space, :doc, :kind, :id, CAST(:body AS jsonb))
                ON CONFLICT (space_id, kind, id) DO UPDATE SET body=excluded.body,
                    document_id=excluded.document_id
            """), {"space": space_id, "doc": source.get("document_id"), "kind": kind,
                   "id": record_id, "body": json.dumps(value)})

        async def load(kind, record_id):
            return await db.scalar(text("""
                SELECT body FROM study_records WHERE space_id=:space AND kind=:kind AND id=:id
            """), {"space": space_id, "kind": kind, "id": record_id})

        insight = change.topic_index is not None
        if insight:
            if change.flashcard or anchor.field != "source":
                raise HTTPException(422, "请从原文生成解析。")
            key = f"{anchor.id}:{change.topic_index}"
            if not change.preview and not change.consent:
                saved = await load("insight", key)
                current = saved and saved["fingerprint"] == anchor.fingerprint
                return {"content": saved["content"] if current else None}
        if change.flashcard:
            front = body[max(0, start - 48):start] + " […] " + body[start + len(quote):][:48]
            await save("flashcard", key, dict(span, id=key, front=front, back=quote))
        query = change.query
        if change.preview or change.consent:
            if not query or not query.strip():
                raise HTTPException(422, "请输入选段疑问。")
            if llm is None:
                raise HTTPException(409, "请先配置模型服务。")
            if state.review.conflict and not state.review.conflict.permits(source["page_text"]):
                raise HTTPException(409, "请先核对教材约定。")
            models = await managed_models(db, space_id, llm)
            model = models.main
            preview = Consent(
                provider=llm.provider, model=model, quote=quote, query=query, note=change.note,
                playbook=state.domain.playbook("explanation"),
                output_language=change.output_language,
                token=change.consent.token if change.consent else uuid4(),
            )
            binding = digest([key, span, preview.model_dump(mode="json")])
            if change.preview:
                await save("preview", "selection", binding)
                return {"preview": preview}
            if preview != change.consent or await load("preview", "selection") != binding:
                raise HTTPException(409, "请重新预览。")

            # The space lock serializes confirmations. Leave the preview revocable during generation.
            async def check():
                if await load("preview", "selection") != binding or await managed_models(db, space_id, llm) != models:
                    raise HTTPException(409, "授权或资料已变化，生成已停止。")

            question = AskTutor(query=query, output_language=change.output_language)
            passages = [quote] if change.note is None else [quote, "Note: " + change.note]
            options = dict(check=check, recovery=models.recovery) if llm.client else {}
            try:
                answer = "".join([part async for part in llm.stream(
                    question, passages, model, {"playbook": preview.playbook}, **options
                )])
            except HTTPError:
                return JSONResponse({"detail": "模型服务中断，请重新预览。"}, status_code=502)
            except HTTPException as error:
                return JSONResponse({"detail": error.detail}, status_code=error.status_code)
            finally:
                consumed = await db.scalar(text("""
                    DELETE FROM study_records WHERE space_id=:space AND kind='preview'
                    AND id='selection' RETURNING body
                """), {"space": space_id})
            if consumed != binding:
                raise HTTPException(409, "授权或资料已变化，生成已停止。")
            if insight:
                try:
                    content = Insight.model_validate_json(answer).model_dump()
                except ValidationError:
                    return JSONResponse({"detail": "图示格式无效，请重新生成。"}, status_code=502)
                await save("insight", key, {"fingerprint": anchor.fingerprint, "content": content})
                return {"content": content}
        elif query:
            terms = set(re.findall(r"[a-z0-9]+|[\u3400-\u9fff]", query.lower()))
            lines = re.finditer(r"\S.*?(?:[。！？!?]|\.(?=\s)|$)", page_text, re.M)
            answer = max(lines, key=lambda m: (sum(t in m.group().lower() for t in terms), -abs(m.start() - start))).group()
        turns = await load("thread", key)
        if turns is None:
            turns = []
        if query:
            turns.append(dict(span, id=str(uuid4()), query=query, answer=answer, model=bool(change.consent)))
            await save("thread", key, turns)
        return {"turns": turns, "saved": (await load("flashcard", key)) is not None}

    @router.get("")
    async def preview(space_id: UUID, context: Active):
        return await summary(space_id, context, None)

    @router.put("")
    async def approve(space_id: UUID, context: Active, change: Approval):
        return await summary(space_id, context, change)

    @router.patch("")
    async def refresh(space_id: UUID, context: Active, change: Refresh | Revision):
        return await summary(space_id, context, change)

    async def summary(space_id, context, change):
        db, state, cards = context
        sources = {}
        outline = {}
        for card in cards:
            source = card["citation"]
            doc = source.get("document_id", space_id)
            page = source["page"]
            key = f"{doc}:{page}"
            sources[key] = source
            label = source.get("label", f"Page {page}")
            outline[key] = Section(
                title=f"{source['document']} · {label}"[:160], document_id=doc, unit_index=page,
                fingerprint=fingerprint(source),
            )
        rows = await db.scalars(text("""
            SELECT body FROM study_records WHERE space_id=:space AND kind='summary'
            ORDER BY (body->>'position')::int
        """), {"space": space_id})
        saved = {row["id"]: row for row in rows}
        if isinstance(change, Approval):
            if len({item.id for item in change.outline}) != len(change.outline):
                raise HTTPException(422, "大纲中有重复的章节。")
            prior = saved
            saved = {}
            for i, item in enumerate(change.outline):
                if item.id not in outline or outline[item.id].fingerprint != item.fingerprint:
                    raise HTTPException(409, "请重新核对资料大纲。")
                saved[item.id] = dict(item.model_dump(mode="json"), id=item.id, position=i)
                if item.id in prior and prior[item.id]["fingerprint"] == item.fingerprint and "notes" in prior[item.id]:
                    saved[item.id]["notes"] = prior[item.id]["notes"]
        if isinstance(change, Revision):
            key = change.id
            if (key not in saved or key not in outline or saved[key]["fingerprint"] != change.fingerprint
                    or outline[key].fingerprint != change.fingerprint):
                raise HTTPException(409, "请重新核对资料大纲。")
            line = str(change.start)
            notes = saved[key].setdefault("notes", {})
            for block in blocks(sources[key]["page_text"], notes, change.start):
                if block["start"] == change.start and block["kind"] != "widget":
                    if (notes[line] if line in notes else block["text"]) == change.before and change.after.strip():
                        notes[line] = change.after
                        break
            else:
                raise HTTPException(409, "段落已变化，请重新核对。")
        elif isinstance(change, Refresh):
            if change.id not in saved:
                raise HTTPException(409, "章节已移除。")
            if change.id in outline:
                if saved[change.id]["fingerprint"] != outline[change.id].fingerprint:
                    saved[change.id].pop("notes", None)
                saved[change.id]["fingerprint"] = outline[change.id].fingerprint
            else:
                del saved[change.id]
        if change:
            await db.execute(text("""
                DELETE FROM study_records WHERE space_id=:space AND kind='summary'
            """), {"space": space_id})
            if saved:
                await db.execute(text("""
                    INSERT INTO study_records (space_id, document_id, kind, id, body)
                    VALUES (:space, :doc, 'summary', :id, CAST(:body AS jsonb))
                """), [
                    {"space": space_id, "doc": UUID(row["document_id"]) if row["document_id"] != str(state.id) else None,
                     "id": row["id"], "body": json.dumps(row)}
                    for row in saved.values()
                ])
        sections = []
        for key, row in saved.items():
            stale = key not in outline or outline[key].fingerprint != row["fingerprint"]
            source = None if stale else sources[key]
            notes = row.pop("notes", {})
            lines = list(blocks(source["page_text"], notes)) if source else []
            sections.append(dict(row, stale=stale, citation=source, blocks=lines))
        return {"outline": list(outline.values()), "sections": sections}

    @router.get("/deck")
    async def deck(space_id: UUID, context: Active):
        db, state, cards = context
        approved = await summary(space_id, context, None)
        sources = {(str(c["citation"].get("document_id", space_id)), c["citation"]["page"]): c for c in cards}
        items = []

        def add(track, key, front, back, citation):
            guid = digest([str(space_id), track, key])[:20]
            items.append(dict(guid=guid, track=track, front=front, back=back, citation=citation))

        for section in approved["sections"]:
            for block in section["blocks"]:
                if block["kind"] in {"definition", "formula"}:
                    quote = block["text"]
                    add(block["kind"], section["id"], section["title"], quote,
                        dict(section["citation"], passage=quote))

        saved = await db.scalars(text("""
            SELECT body FROM study_records WHERE space_id=:space AND kind='flashcard' ORDER BY id
        """), {"space": space_id})
        for row in saved:
            selected = resolve_selection(space_id, cards, row, state.review.curriculum)
            if selected:
                source, _, _ = selected
                add("selection", row["id"], row["front"], row["back"], dict(source, passage=row["quote"]))

        review = state.review
        history = await read_history(db, space_id)
        ledger = replay(history, space_id, suspended=review.suspended,
                        answer_keys=review.answer_keys(), disputed=review.disputed)
        for question, batch in ledger.mistakes.items():
            q = review.question(review.snapshots[batch, question])
            if not q["options"]:
                continue
            citation = q["citation"]
            card = sources.get((str(citation.get("document_id", space_id)), citation["page"]))
            if not card or fingerprint(card["citation"]) != fingerprint(citation):
                continue
            keys = "√×" if len(q["options"]) == 2 else "ABCD"
            front = q["prompt"] + "".join(f"\n{k} · {value}" for k, value in zip(keys, q["options"], strict=True))
            add("mistake", question, front, q["answer"] + " · " + q["explanation"], citation)
        return items

    @router.post("/deck.apkg")
    async def export_deck(space_id: UUID, context: Active, edits: list[Edit]):
        cards = await deck(space_id, context)
        content = await package(vault, context[1], cards, edits)
        return Response(content, media_type="application/octet-stream", headers={"Cache-Control": "no-store"})

    app.include_router(router)

import hashlib
import json
import re
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Response
from fastapi.responses import JSONResponse
from httpx import HTTPError
from pydantic import BaseModel, Field, StrictBool
from sqlalchemy import select, text

from .anki import Edit, package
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


class Anchor(Unit):
    quote: str = Field(min_length=1, pattern=r"^[^\x00]+$")
    start: int = Field(strict=True, ge=0)
    field: Literal["source", "body", "formula"]


class Consent(BaseModel, extra="forbid"):
    playbook: str = ""
    provider: str
    model: str
    quote: str
    query: str
    output_language: Literal["zh-CN", "en-US"]
    token: UUID


class Selection(BaseModel, extra="forbid"):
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


def blocks(body):
    rules = [
        ("pitfall", r"注意|边界|不能|仅当|误区|例外|pitfall|except|must not|boundary"),
        ("convention", r"约定|规定|记作|指向|convention|denote|notation"),
        ("formula", r"公式|[=≠≤≥$∑∫]|\\[\[(]|formula"),
        ("definition", r"定义|是指|称为|definition|defined as|\bis\b"),
    ]
    found = set()
    pattern = r"```openmind-\w+.*?^```[ \t]*$|\S[^\n]*?(?:[。！？!?]|\.(?=\s)|$)"
    for match in re.finditer(pattern, body, re.M | re.S):
        line = match.group()
        kind = next((k for k, rule in rules if re.search(rule, line, re.I)), "excerpt")
        if line.startswith("```openmind-"):
            kind = "widget"
        if kind not in found:
            found.add(kind)
            yield {"kind": kind, "start": match.start(), "text": line}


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

    @router.post("/selection")
    async def selection(space_id: UUID, context: Active, change: Selection):
        db, state, cards = context
        anchor = change.anchor
        start, quote = anchor.start, anchor.quote
        for card in cards:
            source = card["citation"]
            if source.get("document_id", space_id) != anchor.document_id or source["page"] != anchor.unit_index:
                continue
            if anchor.field != "source" and anchor.field not in card:
                continue
            body = source["page_text"] if anchor.field == "source" else card[anchor.field]
            if body.startswith(quote, start) and quote.strip() and fingerprint(source) == anchor.fingerprint:
                break
        else:
            raise HTTPException(409, "原文已变化，请重新选择。")
        span = anchor.model_dump(mode="json")
        key = digest(span)

        async def save(kind, record_id, value):
            await db.execute(text("""
                INSERT INTO study_records (space_id, document_id, kind, id, body)
                VALUES (:space, :doc, :kind, :id, CAST(:body AS jsonb))
                ON CONFLICT (space_id, kind, id) DO UPDATE SET body=excluded.body,
                    document_id=excluded.document_id
            """), {"space": space_id, "doc": source.get("document_id"), "kind": kind,
                   "id": record_id, "body": json.dumps(value)})

        async def load(kind):
            return await db.scalar(text("""
                SELECT body FROM study_records WHERE space_id=:space AND kind=:kind AND id=:id
            """), {"space": space_id, "kind": kind, "id": key})

        if change.flashcard:
            front = body[max(0, start - 48):start] + " […] " + body[start + len(quote):][:48]
            await save("flashcard", key, dict(span, id=key, front=front, back=quote))
        turns = await load("thread")
        if turns is None:
            turns = []
        query = change.query
        if change.preview or change.consent:
            if not query or not query.strip():
                raise HTTPException(422, "请输入选段疑问。")
            if llm is None:
                raise HTTPException(409, "请先配置模型服务。")
            if state.review.conflict and not state.review.conflict.permits(source["page_text"]):
                raise HTTPException(409, "请先核对教材约定。")
            model = (await managed_models(db, space_id, llm)).main
            preview = Consent(
                provider=llm.provider, model=model, quote=quote, query=query,
                playbook=state.domain.playbook("explanation"),
                output_language=change.output_language,
                token=change.consent.token if change.consent else uuid4(),
            )
            binding = digest([key, preview.model_dump(mode="json")])
            if change.preview:
                await save("preview", "selection", binding)
                return {"preview": preview}
            authorized = await db.scalar(text("""
                DELETE FROM study_records WHERE space_id=:space AND kind='preview'
                AND id='selection' RETURNING body
            """), {"space": space_id})
            if authorized != binding or preview != change.consent:
                raise HTTPException(409, "请重新预览。")
            question = AskTutor(query=query, output_language=change.output_language)
            try:
                answer = "".join([part async for part in llm.stream(question, [quote], model, {"playbook": preview.playbook})])
            except HTTPError:
                # Commit the consumed one-shot consent even if the stream fails.
                return JSONResponse({"detail": "模型服务中断，请重新预览。"}, status_code=502)
        elif query:
            terms = set(re.findall(r"[a-z0-9]+|[\u3400-\u9fff]", query.lower()))
            lines = re.finditer(r"\S.*?(?:[。！？!?]|\.(?=\s)|$)", source["page_text"], re.M)
            answer = max(lines, key=lambda m: (sum(t in m.group().lower() for t in terms), -abs(m.start() - start))).group()
        if query:
            turns.append(dict(span, id=str(uuid4()), query=query, answer=answer, model=bool(change.consent)))
            await save("thread", key, turns)
        return {"turns": turns, "saved": (await load("flashcard")) is not None}

    @router.get("")
    async def preview(space_id: UUID, context: Active):
        return await summary(space_id, context, None)

    @router.put("")
    async def approve(space_id: UUID, context: Active, change: Approval):
        return await summary(space_id, context, change)

    @router.patch("")
    async def refresh(space_id: UUID, context: Active, change: Refresh):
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
            saved = {}
            for i, item in enumerate(change.outline):
                if item.id not in outline or outline[item.id].fingerprint != item.fingerprint:
                    raise HTTPException(409, "请重新核对资料大纲。")
                saved[item.id] = dict(item.model_dump(mode="json"), id=item.id, position=i)
        if isinstance(change, Refresh):
            if change.id not in saved:
                raise HTTPException(409, "章节已移除。")
            if change.id in outline:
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
            sections.append(dict(
                row, stale=stale, citation=source, blocks=list(blocks(source["page_text"])) if source else [],
            ))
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
            card = sources.get((row["document_id"], row["unit_index"]))
            if not card or fingerprint(card["citation"]) != row["fingerprint"]:
                continue
            source = card["citation"]
            body = source["page_text"] if row["field"] == "source" else card.get(row["field"])
            if body and body.startswith(row["quote"], row["start"]):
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

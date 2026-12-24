import re
from datetime import date
from hashlib import sha256
from typing import Annotated, Literal
from uuid import UUID

from fastapi import FastAPI, HTTPException, Request, Response
from pydantic import BaseModel, Field, TypeAdapter, model_validator
from sqlalchemy import JSON, BigInteger, Boolean, Column, LargeBinary, Table, Text, Uuid, delete, func, select, text, tuple_
from sqlalchemy.dialects.postgresql import ARRAY, insert

from .domain import Domain, Drill
from .ink import SyncedStroke
from .media import MediaSource, Note, check_caption_timing
from .quiz import metadata
from .study import Insight

Entity = Literal[
    "spaces", "session", "documents", "excluded_pages", "units", "questions",
    "attempts", "disputes", "figures", "strokes", "threads", "flashcards", "summaries", "summary_notes", "insights", "media_notes", "drills", "memory", "planning",
]
Clock = Annotated[int, Field(strict=True, ge=0, lt=2**53 - 1)]
Digest = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]


class SummaryNote(BaseModel, extra="forbid"):
    id: str
    document_id: UUID
    unit_index: int = Field(strict=True, ge=1, lt=2**53)
    start: int = Field(strict=True, ge=0, lt=2**53)
    fingerprint: Digest
    text: str = Field(min_length=1, max_length=16000, pattern=r"^[^\x00]+$")


class SavedInsight(BaseModel, extra="forbid"):
    id: str
    document_id: UUID
    unit_index: int = Field(strict=True, ge=1, lt=2**53)
    topic_index: int = Field(strict=True, ge=0, lt=2**53)
    fingerprint: Digest
    content: Insight


class Trace(BaseModel, extra="forbid"):
    layer: Literal["L1"]
    id: UUID
    at: Clock


class Fact(BaseModel, extra="forbid"):
    layer: Literal["L2"]
    id: UUID
    surface: Literal["quiz", "practice", "visual"]
    session: str = Field(min_length=1)
    attempts: list[UUID] = Field(min_length=1)
    uncertain: Clock
    aided: Clock

    @model_validator(mode="after")
    def check_evidence(self):
        size = len(self.attempts)
        if len(set(self.attempts)) != size or max(self.uncertain, self.aided) > size:
            raise ValueError("Invalid memory evidence")
        return self


class Profile(BaseModel, extra="forbid"):
    layer: Literal["L3"]
    id: Literal["LearnerProfile.md"]
    markdown: str


memory = TypeAdapter(Annotated[Trace | Fact | Profile, Field(discriminator="layer")])


_ID = re.compile(r"[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}")


def valid_plan(row: dict) -> bool:
    def key(value):
        return isinstance(value, str) and _ID.fullmatch(value) is not None

    match row:
        case {"kind": str(kind), "id": str(identifier)} if identifier.startswith(kind + ":"):
            if not key(identifier[len(kind) + 1:]):
                return False
        case _:
            return False
    if kind == "review":
        if set(row) != {"id", "kind", "attempt", "at", "answer", "choice", "rating"}:
            return False
        return (key(row["attempt"]) and type(row["at"]) is int and 0 <= row["at"] < 253370764800000
                and all(row[k] in tuple("ABCD√×") for k in ("answer", "choice"))
                and row["rating"] in ("again", "hard", "good", "easy")
                and (row["choice"] == row["answer"] or row["rating"] == "again"))
    if set(row) != {"id", "kind", "value"}:
        return False
    value = row["value"]
    match kind:
        case "category" | "task":
            return (isinstance(value, str) and 0 < len(value) <= 240 and value == value.strip()
                    and not re.search(r"[\x00-\x1f\x7f]", value))
        case "due":
            return type(value) is int and 0 <= value < 253370764800000
        case "date":
            return isinstance(value, str) and value < "9999-12-31" and date.fromisoformat(value).isoformat() == value
        case "lane":
            return value in ("todo", "doing", "done")
        case "file":
            return key(value)
        case "archived" | "conquered":
            return isinstance(value, bool)
    return False


class SyncedTrack(MediaSource):
    times: list[Annotated[list[float], Field(min_length=2, max_length=2)]] = Field(min_length=1, max_length=10000)


class MediaDocument(BaseModel, strict=True):
    id: str
    name: str
    page_count: int
    topics: list
    scan_pages: list
    media: SyncedTrack


class SyncedNote(Note):
    id: UUID
    document_id: UUID


class SyncEnvelope(BaseModel, extra="forbid", frozen=True):
    event_id: UUID
    space_id: UUID
    hlc: tuple[Clock, Clock]
    device_id: UUID
    entity_kind: Entity
    entity_id: str = Field(min_length=1)
    op: Literal["put", "delete"]
    payload: dict
    blob_hashes: list[Digest]

    @model_validator(mode="after")
    def valid_change(self):
        if self.entity_kind == "spaces" and self.entity_id != str(self.space_id):
            raise ValueError("Space mismatch")
        if self.entity_kind == "session" and self.entity_id not in {
            "brief_muted", "domain", "coverage", "position", "study_mode", "active", "batch", "practice",
            "paused", "sprint", "sprint_started_at", "sprint_done",
        }:
            raise ValueError("Unknown session field")
        if self.op == "delete" and (self.payload or self.blob_hashes):
            raise ValueError("Tombstones cannot contain data")
        if self.entity_kind == "figures" and self.op == "put" and self.blob_hashes != [self.entity_id]:
            raise ValueError("Figure hash mismatch")
        if self.entity_kind == "documents" and "media" in self.payload:
            doc = MediaDocument.model_validate(self.payload)
            if doc.id != self.entity_id or doc.page_count != len(doc.media.times):
                raise ValueError("Media document mismatch")
            check_caption_timing(doc.media.times)
            if doc.media.source == "local":
                if self.blob_hashes != [self.payload.get("source_hash")]:
                    raise ValueError("Recording hash mismatch")
            elif self.blob_hashes or "source_hash" in self.payload:
                raise ValueError("Remote media cannot contain a recording")
        if self.op == "put" and self.entity_kind == "session" and self.entity_id == "domain":
            Domain.model_validate(self.payload.get("value"))
        if self.op == "put" and self.entity_kind == "session" and self.entity_id == "brief_muted":
            if not isinstance(self.payload.get("value"), bool):
                raise ValueError("Invalid brief preference")
        if self.op == "put" and self.entity_kind == "drills":
            if Drill.model_validate(self.payload).id != self.entity_id or self.blob_hashes:
                raise ValueError("Invalid drill")
        if self.entity_kind == "summary_notes" and self.op == "put":
            note = SummaryNote.model_validate(self.payload)
            key = f"{note.document_id}:{note.unit_index}:{note.start}"
            if self.entity_id != note.id or key != note.id or self.blob_hashes or not note.text.strip():
                raise ValueError("Invalid summary note")
        if self.entity_kind == "insights" and self.op == "put":
            item = SavedInsight.model_validate(self.payload)
            key = f"{item.document_id}:{item.unit_index}:{item.topic_index}"
            if self.entity_id != item.id or key != item.id or self.blob_hashes:
                raise ValueError("Invalid insight")
        if self.entity_kind == "planning" and self.op == "put":
            if self.payload.get("id") != self.entity_id or self.blob_hashes or not valid_plan(self.payload):
                raise ValueError("Invalid planning record")
        if self.entity_kind == "memory":
            key = "*" if self.op == "delete" else str(memory.validate_python(self.payload).id)
            if key != self.entity_id or self.blob_hashes:
                raise ValueError("Invalid memory")
        if self.entity_kind == "media_notes" and self.op == "put":
            note = SyncedNote.model_validate(self.payload)
            if (self.blob_hashes or self.entity_id != self.payload["id"] or self.entity_id != str(note.id)
                    or self.payload["document_id"] != str(note.document_id)):
                raise ValueError("Invalid note")
        if self.entity_kind == "strokes" and self.op == "put":
            stroke = SyncedStroke.model_validate(self.payload)
            if self.entity_id != str(stroke.id) or self.blob_hashes:
                raise ValueError("Invalid stroke")
        return self


def merge_sync(events: list[SyncEnvelope]) -> list[SyncEnvelope]:
    union = {}
    for event in events:
        if union.setdefault(event.event_id, event) != event:
            raise ValueError("Conflicting sync event")
    ordered = sorted(union.values(), key=lambda e: (e.hlc, e.device_id, e.event_id))
    cleared = {e.space_id: i for i, e in enumerate(ordered) if e.entity_kind == "memory" and e.op == "delete"}
    return [e for i, e in enumerate(ordered)
            if e.entity_kind != "memory" or e.space_id not in cleared or i >= cleared[e.space_id]]


class Pull(BaseModel, extra="forbid"):
    cursor: Clock
    pending: list[UUID]
    hashes: list[Digest]


class Push(BaseModel, extra="forbid"):
    cursor: Clock
    events: list[SyncEnvelope]


log = Table(
    "sync_envelopes", metadata,
    Column("arrival", BigInteger, primary_key=True),
    Column("event_id", Uuid, unique=True, nullable=False),
    Column("space_id", Uuid, index=True, nullable=False),
    Column("tombstone", Boolean, nullable=False),
    Column("hashes", ARRAY(Text), nullable=False),
    Column("body", JSON, nullable=False),
)
blobs = Table(
    "sync_blobs", metadata,
    Column("digest", Text, primary_key=True),
    Column("data", LargeBinary, nullable=False),
)


async def delta(db, cursor, pending):
    rows = await db.execute(
        select(log.c.arrival, log.c.event_id, log.c.body)
        .where(log.c.arrival > cursor)
        .order_by(log.c.arrival)
    )
    events = []
    for cursor, event_id, body in rows:
        if event_id not in pending:
            events.append(body)
    return {"cursor": cursor, "events": events}


async def missing_blobs(db, hashes):
    available = await db.scalars(select(blobs.c.digest).where(blobs.c.digest.in_(hashes)))
    return sorted(hashes.difference(available))


async def compact_documents(db, spaces=None):
    kind = log.c.body["entity_kind"].as_string()
    entity = log.c.body["entity_id"].as_string()
    payload = log.c.body["payload"]
    deleted = select(log.c.space_id, entity).where(kind == "documents", log.c.body["op"].as_string() == "delete")
    if spaces is not None:
        deleted = deleted.where(log.c.space_id.in_(spaces))
    affected = set(await db.scalars(deleted))
    if not affected:
        return
    removed = await db.scalars(delete(log).where(
        log.c.space_id.in_(affected), log.c.body["op"].as_string() == "put",
        ((kind == "documents") & tuple_(log.c.space_id, entity).in_(deleted))
        | tuple_(log.c.space_id, payload["document_id"].as_string()).in_(deleted)
        | tuple_(log.c.space_id, payload["citation"]["document_id"].as_string()).in_(deleted)
    ).returning(log.c.hashes))
    candidates = {h for hashes in removed for h in hashes}
    referenced = select(log.c.space_id, func.unnest(log.c.hashes)).where(
        log.c.space_id.in_(affected), kind == "units")
    orphaned = await db.scalars(delete(log).where(
        log.c.space_id.in_(affected), kind == "figures", tuple_(log.c.space_id, entity).not_in(referenced)
    ).returning(log.c.hashes))
    candidates.update(h for hashes in orphaned for h in hashes)
    await prune_blobs(db, candidates)


async def prune_blobs(db, candidates):
    if candidates:
        await db.execute(delete(blobs).where(
            blobs.c.digest.in_(candidates), blobs.c.digest.not_in(select(func.unnest(log.c.hashes))),
        ))


def register_sync(app: FastAPI, engine):
    @app.put("/api/sync/blobs/{digest}")
    async def upload(digest: Digest, request: Request):
        data = await request.body()
        if sha256(data).hexdigest() != digest:
            raise HTTPException(422, "SHA-256 mismatch")
        async with engine.begin() as db:
            result = await db.scalar(
                insert(blobs).values(digest=digest, data=data).on_conflict_do_nothing().returning(blobs.c.digest)
            )
            return Response(status_code=201 if result else 204)

    @app.get("/api/sync/blobs/{digest}")
    async def download(digest: Digest):
        async with engine.connect() as db:
            data = await db.scalar(select(blobs.c.data).where(blobs.c.digest == digest))
            if data is None:
                raise HTTPException(404, "Unknown blob")
            return Response(data, media_type="application/octet-stream", headers={"Cache-Control": "no-store"})

    @app.post("/api/sync/pull")
    async def pull(request: Pull):
        async with engine.begin() as db:
            await db.execute(text("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"))
            pending = set(request.pending)
            known = await db.scalars(select(log.c.event_id).where(log.c.event_id.in_(pending)))
            return {
                **await delta(db, request.cursor, pending),
                "missing": sorted(pending.difference(known)),
                "missing_blobs": await missing_blobs(db, set(request.hashes)),
            }

    @app.post("/api/sync/push")
    async def push(request: Push):
        try:
            events = merge_sync(request.events)
        except ValueError as error:
            raise HTTPException(409, str(error)) from error
        async with engine.begin() as db:
            # Serialize arrival allocation with commit so a cursor can never skip a late writer.
            await db.execute(text("LOCK TABLE sync_envelopes IN SHARE ROW EXCLUSIVE MODE"))
            ids = {e.event_id for e in events}
            existing = dict((await db.execute(
                select(log.c.event_id, log.c.body).where(log.c.event_id.in_(ids))
            )).all())
            deleted = {e.space_id for e in events if e.entity_kind == "spaces" and e.op == "delete"}
            active = {e.space_id for e in events} - deleted
            if await db.scalar(select(log.c.arrival).where(log.c.space_id.in_(active), log.c.tombstone)):
                raise HTTPException(409, "Space deleted, pull again")
            if await missing_blobs(db, {h for e in events for h in e.blob_hashes}):
                raise HTTPException(409, "Missing blob")
            changes = []
            for e in events:
                body = e.model_dump(mode="json")
                if e.event_id in existing:
                    if existing[e.event_id] != body:
                        raise HTTPException(409, "Conflicting sync event")
                    continue
                changes.append(dict(
                    event_id=e.event_id, space_id=e.space_id, body=body, hashes=e.blob_hashes,
                    tombstone=e.entity_kind == "spaces" and e.op == "delete",
                ))
            if changes:
                await db.execute(insert(log), changes)
                await compact_documents(db, active)
            tasks = {(e.space_id, e.entity_id[5:]) for e in events if e.space_id in active
                     and e.entity_kind == "planning" and e.entity_id.startswith(("task:", "date:"))}
            if tasks:
                fields = [(space, prefix + key) for space, key in tasks for prefix in ("task:", "date:")]
                rows = await db.scalars(select(log.c.body).where(
                    log.c.body["entity_kind"].as_string() == "planning",
                    tuple_(log.c.space_id, log.c.body["entity_id"].as_string()).in_(fields),
                ))
                history = merge_sync([SyncEnvelope.model_validate(row) for row in rows])
                latest = {(e.space_id, e.entity_id): e.op for e in history}
                for space, key in tasks:
                    if latest.get((space, "task:" + key)) == "put" and latest.get((space, "date:" + key)) != "put":
                        raise HTTPException(409, "Task has no date")
            changed_memory = {e.space_id for e in events if e.entity_kind == "memory"} - deleted
            if changed_memory:
                rows = await db.scalars(select(log.c.body).where(
                    log.c.space_id.in_(changed_memory), log.c.body["entity_kind"].as_string() == "memory",
                ))
                history = [SyncEnvelope.model_validate(row) for row in rows]
                forgotten = {e.event_id for e in history} - {e.event_id for e in merge_sync(history)}
                if forgotten:
                    await db.execute(delete(log).where(log.c.event_id.in_(forgotten)))
            if deleted:
                removed = await db.scalars(delete(log).where(
                    log.c.space_id.in_(deleted), ~log.c.tombstone
                ).returning(log.c.hashes))
                await prune_blobs(db, {h for hashes in removed for h in hashes})
            return await delta(db, request.cursor, ids)

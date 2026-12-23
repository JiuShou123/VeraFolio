from hashlib import sha256
from typing import Annotated, Literal
from uuid import UUID

from fastapi import FastAPI, HTTPException, Request, Response
from pydantic import BaseModel, Field, TypeAdapter, model_validator
from sqlalchemy import JSON, BigInteger, Boolean, Column, LargeBinary, Table, Text, Uuid, delete, func, select, text
from sqlalchemy.dialects.postgresql import ARRAY, insert

from .domain import Domain, Drill
from .ink import SyncedStroke
from .quiz import metadata

Entity = Literal[
    "spaces", "session", "documents", "excluded_pages", "units", "questions",
    "attempts", "disputes", "figures", "strokes", "threads", "flashcards", "summaries", "drills", "memory",
]
Clock = Annotated[int, Field(strict=True, ge=0, lt=2**53 - 1)]
Digest = Annotated[str, Field(pattern=r"^[a-f0-9]{64}$")]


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
        if self.op == "put" and self.entity_kind == "session" and self.entity_id == "domain":
            Domain.model_validate(self.payload.get("value"))
        if self.op == "put" and self.entity_kind == "session" and self.entity_id == "brief_muted":
            if not isinstance(self.payload.get("value"), bool):
                raise ValueError("Invalid brief preference")
        if self.op == "put" and self.entity_kind == "drills":
            if Drill.model_validate(self.payload).id != self.entity_id or self.blob_hashes:
                raise ValueError("Invalid drill")
        if self.entity_kind == "memory":
            key = "*" if self.op == "delete" else str(memory.validate_python(self.payload).id)
            if key != self.entity_id or self.blob_hashes:
                raise ValueError("Invalid memory")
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
                candidates = {h for hashes in removed for h in hashes}
                await db.execute(delete(blobs).where(
                    blobs.c.digest.in_(candidates),
                    blobs.c.digest.not_in(select(func.unnest(log.c.hashes))),
                ))
            return await delta(db, request.cursor, ids)

from uuid import UUID, uuid4

from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, Field, StrictBool, TypeAdapter
from sqlalchemy import (
    Column,
    ForeignKey,
    Integer,
    MetaData,
    Table,
    Text,
    UniqueConstraint,
    Uuid,
    select,
    update,
)
from sqlalchemy.dialects.postgresql import JSONB, insert

from .curated import DIAGRAM, QUESTIONS, VARIANTS, Citation, QueueDiagram
from .learning_ledger import Attempt, Replay, replay, submit

metadata = MetaData()
drafts = Table(
    "quiz_drafts",
    metadata,
    Column("space_id", Uuid, ForeignKey("spaces.id", ondelete="CASCADE"), primary_key=True),
    Column("batch_token", Uuid, nullable=False),
    Column("questions", JSONB, nullable=False),
    Column("sheet", Text, nullable=False, server_default=""),
    Column("revision", Integer, nullable=False, server_default="0"),
)
batches = Table(
    "submission_batches",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("space_id", Uuid, ForeignKey("spaces.id", ondelete="CASCADE"), nullable=False),
    Column("batch_token", Uuid, nullable=False),
    Column("sheet", Text, nullable=False),
    Column("questions", JSONB, nullable=False),
    UniqueConstraint("space_id", "batch_token"),
)
attempts = Table(
    "attempts",
    metadata,
    Column(
        "batch_id",
        Integer,
        ForeignKey("submission_batches.id", ondelete="CASCADE"),
        primary_key=True,
    ),
    Column("position", Integer, primary_key=True),
    Column("fact", JSONB, nullable=False),
)
attempt = TypeAdapter(Attempt)
sessions = Table(
    "practice_sessions",
    metadata,
    Column("space_id", Uuid, ForeignKey("spaces.id", ondelete="CASCADE"), primary_key=True),
    Column("state", JSONB, nullable=False),
)


class DraftSubmission(BaseModel, extra="forbid"):
    batch_token: UUID
    sheet: str = Field(max_length=2048, pattern=r"^[^\x00]*$")
    revision: int = Field(strict=True, ge=0)


class ConfirmBatch(DraftSubmission):
    confirm_submission: StrictBool
    confirm_blanks: StrictBool = False


class Feedback(BaseModel):
    answer: str
    explanation: str
    citation: Citation


class Retest(BaseModel):
    prompt: str
    options: list[str]
    attempt: Attempt
    feedback: Feedback


class BatchResult(BaseModel):
    attempts: list[Attempt]
    summary: Replay
    feedback: list[Feedback]
    diagram: QueueDiagram
    missing_topics: list[str]
    retests: list[Retest]


async def read_session(db, space_id, token):
    data = await db.scalar(select(sessions.c.state).where(sessions.c.space_id == space_id))
    if data and data["round_token"] == str(token):
        return data
    seen = data["seen"] + [card["id"] for card in data["cards"].values()] if data else []
    return {"round_token": str(token), "cards": {}, "topic": None, "seen": seen}


def available_variants(history, session):
    seen = {a.question_id for a in history}.union(session["seen"])
    pool = {}
    for q in VARIANTS:
        if q["id"] not in seen and q["verification_status"] in ("curated", "rule_verified"):
            pool.setdefault(q["topic"], q)
    return pool


async def read_history(db, space_id: UUID) -> list[Attempt]:
    query = (
        select(attempts.c.fact)
        .join(batches)
        .where(batches.c.space_id == space_id)
        .order_by(batches.c.id, attempts.c.position)
    )
    return [attempt.validate_python(fact) for fact in (await db.scalars(query))]


def batch_result(history: list[Attempt], row, session) -> BatchResult | None:
    current = [a for a in history if a.batch_token == row.batch_token]
    if current:
        available = available_variants(history, session)
        missing = [a.topic for a in current if a.topic not in available]
        questions = {q["id"]: q for q in VARIANTS}
        return BatchResult(
            attempts=current,
            summary=replay(history, row.batch_token, missing=set(missing)),
            missing_topics=missing,
            retests=[
                Retest(**questions[a.question_id], attempt=a, feedback=questions[a.question_id])
                for a in history
                if a.round_token == row.batch_token and a.question_id in questions
            ],
            feedback=[Feedback.model_validate(q) for q in row.questions],
            diagram=DIAGRAM,
        )
    return None


async def submit_batch(db, space_id: UUID, batch: ConfirmBatch):
    if not batch.confirm_submission:
        raise HTTPException(422, "请先确认交卷")
    row = await locked_draft(db, space_id, batch)
    history = await read_history(db, space_id)
    try:
        facts = submit(
            row.questions,
            batch.sheet,
            batch.batch_token,
            confirm_blanks=batch.confirm_blanks,
            history=history,
        )
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    if facts:
        await record_submission(db, space_id, batch.sheet, row.questions, facts)
    return batch_result(history + facts, row, await read_session(db, space_id, row.batch_token))


async def record_submission(db, space_id, sheet, questions, facts):
    query = (
        insert(batches)
        .values(
            space_id=space_id, batch_token=facts[0].batch_token, sheet=sheet, questions=questions
        )
        .returning(batches.c.id)
    )
    batch_id = (await db.execute(query)).scalar_one()
    await db.execute(
        insert(attempts),
        [
            {"batch_id": batch_id, "position": i, "fact": jsonable_encoder(a)}
            for i, a in enumerate(facts)
        ],
    )


async def locked_draft(db, space_id: UUID, draft: DraftSubmission):
    query = (
        select(drafts)
        .where(drafts.c.space_id == space_id, drafts.c.batch_token == draft.batch_token)
        .with_for_update()
    )
    row = (await db.execute(query)).mappings().first()
    if row is None:
        raise HTTPException(409, "测验已切换，请刷新")
    submitted = await db.scalar(
        select(batches.c.sheet).where(
            batches.c.space_id == space_id, batches.c.batch_token == draft.batch_token
        )
    )
    if submitted is not None:
        if not isinstance(draft, ConfirmBatch) or draft.sheet != submitted:
            raise HTTPException(409, "本次测验已经交卷")
    elif row.revision != draft.revision and row.sheet != draft.sheet:
        raise HTTPException(409, "已有更新的草稿，请刷新核对")
    return row


async def save_draft(db, space_id: UUID, draft: DraftSubmission) -> DraftSubmission:
    row = await locked_draft(db, space_id, draft)
    if row.sheet == draft.sheet:
        return draft.model_copy(update={"revision": row.revision})
    await db.execute(
        update(drafts)
        .where(drafts.c.space_id == space_id)
        .values(sheet=draft.sheet, revision=row.revision + 1)
    )
    return draft.model_copy(update={"revision": row.revision + 1})


async def current_quiz(db, space_id: UUID):
    query = select(drafts).where(drafts.c.space_id == space_id)
    row = (await db.execute(query)).mappings().first()
    if row is None:
        start = insert(drafts).values(space_id=space_id, batch_token=uuid4(), questions=QUESTIONS)
        await db.execute(start.on_conflict_do_nothing())
        row = (await db.execute(query)).mappings().one()
    session = await read_session(db, space_id, row.batch_token)
    result = batch_result(await read_history(db, space_id), row, session)
    return {
        "result": result,
        "draft": DraftSubmission(
            batch_token=row.batch_token, sheet=row.sheet, revision=row.revision
        )
        if result is None
        else None,
        "questions": [
            {"id": q["id"], "prompt": q["prompt"], "options": q["options"]} for q in row.questions
        ],
    }


async def restart_batch(db, space_id: UUID):
    await db.execute(
        update(drafts)
        .where(drafts.c.space_id == space_id)
        .values(batch_token=uuid4(), sheet="", questions=QUESTIONS, revision=0)
    )

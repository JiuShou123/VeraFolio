from contextlib import asynccontextmanager
from typing import Literal, NotRequired, TypedDict
from uuid import UUID, uuid4

from fastapi import Depends, FastAPI, HTTPException
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import BaseModel, ConfigDict, Field, StrictBool
from sqlalchemy import (
    Boolean,
    Column,
    Integer,
    Table,
    Text,
    Uuid,
    inspect,
    select,
    text,
    update,
)
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import create_async_engine

from .curated import (
    CARDS,
    DIAGRAM,
    STEPS,
    TAIL_CARDS,
    TAIL_DIAGRAM,
    TAIL_STEPS,
    Citation,
    QueueDiagram,
)
from .materials import register_materials
from .quiz import (
    BatchResult,
    ConfirmBatch,
    Dispute,
    DraftSubmission,
    current_quiz,
    metadata,
    record_dispute,
    restart_batch,
    save_draft,
    submit_batch,
)
from .vault import (
    ConventionConflict,
    HashFakeEmbedder,
    KnowledgeVault,
    OpenAICompatibleEmbedder,
    Rear,
)

CURATED_ID = UUID("00000000-0000-4000-8000-000000000408")
spaces = Table(
    "spaces",
    metadata,
    Column("id", Uuid, primary_key=True),
    Column("subject", Text, nullable=False),
    Column("chapter", Text, nullable=False),
    Column("study_mode", Text, nullable=False, server_default="learn_then_test"),
    Column("position", Integer, nullable=False, server_default="0"),
    Column("walkthrough_confirmed", Boolean, nullable=False, server_default="false"),
)


class ReadCard(BaseModel, extra="forbid"):
    position: int = Field(strict=True, ge=0, lt=len(CARDS))


StudyMode = Literal["learn_then_test", "direct_test"]


class ChooseMode(BaseModel, extra="forbid"):
    study_mode: StudyMode


class ConfirmWalkthrough(BaseModel, extra="forbid"):
    confirm_walkthrough: StrictBool


class RestartBatch(BaseModel, extra="forbid"):
    restart_batch: UUID


class ChooseConvention(BaseModel, extra="forbid"):
    active_convention: Rear


class Scope(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    subject: str = Field(pattern=r"^[^\x00-\x1f\x7f]+$", max_length=32)
    chapter: str = Field(pattern=r"^[^\x00-\x1f\x7f]+$", max_length=80)


class SpaceSummary(Scope):
    id: UUID


class Card(TypedDict):
    topic: str
    title: str
    body: str
    formula: str
    comparison: NotRequired[list[tuple[str, str, str]]]
    citation: Citation


class Question(TypedDict):
    id: str
    prompt: str
    options: list[str]


class Workbench(SpaceSummary):
    study_mode: StudyMode
    position: int
    walkthrough_confirmed: bool
    coverage: dict[str, list[str]]
    cards: list[Card]
    diagram: QueueDiagram | None = None
    questions: list[Question] = []
    draft: DraftSubmission | None = None
    result: BatchResult | None = None
    conflict: ConventionConflict | None = None


async def workbench(db, space, vault: KnowledgeVault) -> Workbench:
    if space is None:
        raise HTTPException(404, "学习空间不存在")
    curated = space["id"] == CURATED_ID
    quiz = space["study_mode"] == "direct_test" or space["walkthrough_confirmed"]
    conflict = await vault.convention_conflict(space["id"], connection=db)
    cards = CARDS if curated and not quiz else []
    diagram = DIAGRAM if cards else None
    if cards and conflict and conflict.active == "tail":
        cards = [CARDS[0]] + [
            {**card, **tail, "citation": conflict.tail.model_dump()}
            for card, tail in zip(CARDS[1:], TAIL_CARDS, strict=True)
        ]
        diagram = TAIL_DIAGRAM
    return Workbench(
        **space,
        coverage=(
            {"数据结构": ["栈与队列"], "计算机组成原理": [], "操作系统": [], "计算机网络": []}
            if curated
            else {space["subject"]: [space["chapter"]]}
        ),
        cards=cards,
        diagram=diagram,
        conflict=None if curated and quiz else conflict,
        **(await current_quiz(db, space["id"], conflict) if curated and quiz else {}),
    )


def create_app(database_url: str, *, embedder: OpenAICompatibleEmbedder | None = None) -> FastAPI:
    engine = create_async_engine(
        make_url(database_url).set(drivername="postgresql+psycopg"), hide_parameters=True
    )
    vault = KnowledgeVault(engine, embedder or HashFakeEmbedder())

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        try:
            async with engine.begin() as db:
                await db.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
                initialized = await db.run_sync(lambda conn: inspect(conn).has_table("spaces"))
                await db.run_sync(spaces.metadata.create_all)
                await vault.initialize(db)
                if not initialized:
                    seed = insert(spaces).values(id=CURATED_ID, subject="408", chapter="栈与队列")
                    await db.execute(seed.on_conflict_do_nothing())
            yield
        finally:
            await engine.dispose()

    app = FastAPI(title="OpenMind", lifespan=lifespan)
    app.state.vault = vault

    @app.get("/api/spaces")
    async def list_spaces() -> list[SpaceSummary]:
        async with engine.connect() as db:
            query = select(spaces.c.id, spaces.c.subject, spaces.c.chapter).order_by(
                (spaces.c.id == CURATED_ID).desc(), spaces.c.subject, spaces.c.chapter, spaces.c.id
            )
            return (await db.execute(query)).mappings().all()

    @app.post("/api/spaces", status_code=201)
    async def create_space(scope: Scope) -> Workbench:
        async with engine.begin() as db:
            query = insert(spaces).values(id=uuid4(), **scope.model_dump()).returning(spaces)
            return await workbench(db, (await db.execute(query)).mappings().one(), vault)

    @app.get("/api/spaces/{space_id}")
    async def read_space(space_id: UUID) -> Workbench:
        async with engine.begin() as db:
            space = (
                (await db.execute(select(spaces).where(spaces.c.id == space_id))).mappings().first()
            )
            return await workbench(db, space, vault)

    async def current_step(space_id: UUID, position: int):
        state = await read_space(space_id)
        if not state.cards or position != state.position:
            raise HTTPException(404, "当前没有这一步讲解")
        steps = TAIL_STEPS if state.conflict and state.conflict.active == "tail" else STEPS
        return steps[position]

    @app.get("/api/spaces/{space_id}/steps/{position}", response_class=EventSourceResponse)
    async def explain_step(step: str = Depends(current_step)):
        yield ServerSentEvent(event="step", data=step)

    @app.put("/api/spaces/{space_id}/draft")
    async def edit_draft(space_id: UUID, draft: DraftSubmission) -> DraftSubmission:
        async with engine.begin() as db:
            if not await db.scalar(select(spaces.c.id).where(spaces.c.id == space_id)):
                raise HTTPException(404, "学习空间不存在")
            return await save_draft(db, space_id, draft)

    @app.post("/api/spaces/{space_id}/submissions")
    async def confirm_batch(space_id: UUID, batch: ConfirmBatch) -> BatchResult:
        async with engine.begin() as db:
            active = await db.scalar(
                select((spaces.c.study_mode == "direct_test") | spaces.c.walkthrough_confirmed)
                .where(spaces.c.id == space_id)
                .with_for_update()
            )
            if active is None:
                raise HTTPException(404, "学习空间不存在")
            if not active:
                raise HTTPException(409, "当前没有进行中的测验")
            conflict = await vault.convention_conflict(space_id, connection=db)
            return await submit_batch(db, space_id, batch, conflict)

    @app.patch("/api/spaces/{space_id}")
    async def study(
        space_id: UUID,
        action: ReadCard
        | ChooseMode
        | ConfirmWalkthrough
        | RestartBatch
        | ChooseConvention
        | Dispute,
    ) -> Workbench:
        async with engine.begin() as db:
            current = select(spaces).where(spaces.c.id == space_id).with_for_update()
            space = (await db.execute(current)).mappings().first()
            state = await workbench(db, space, vault)
            if isinstance(action, Dispute):
                await record_dispute(db, space_id, action, state.result)
                return await workbench(db, space, vault)
            if isinstance(action, ChooseConvention):
                if state.draft:
                    raise HTTPException(409, "请先交卷或回到讲解核对约定")
                await vault.choose_convention(space_id, action.active_convention, connection=db)
                return await workbench(db, space, vault)
            if isinstance(action, RestartBatch):
                if not state.result or state.result.attempts[0].batch_token != action.restart_batch:
                    raise HTTPException(409, "只能重做已交卷的本次测验")
                await restart_batch(db, space_id)
                return await workbench(db, space, vault)
            if isinstance(action, ReadCard):
                if action.position >= len(state.cards):
                    raise HTTPException(422, "本章没有这张讲解卡")
                changes = {"position": action.position}
            elif isinstance(action, ChooseMode):
                changes = {"study_mode": action.study_mode, "walkthrough_confirmed": False}
            else:
                if not action.confirm_walkthrough or state.position != len(state.cards) - 1:
                    raise HTTPException(409, "请在最后一张讲解卡确认学完本章")
                changes = {"walkthrough_confirmed": True}
            query = update(spaces).where(spaces.c.id == space_id).values(**changes)
            return await workbench(
                db, (await db.execute(query.returning(spaces))).mappings().first(), vault
            )

    register_materials(app, vault, read_space)
    return app

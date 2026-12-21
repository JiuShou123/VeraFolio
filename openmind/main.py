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
    MetaData,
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

from .curated import CARDS, QUESTIONS, STEPS
from .materials import register_materials
from .vault import HashFakeEmbedder, KnowledgeVault, OpenAICompatibleEmbedder

CURATED_ID = UUID("00000000-0000-4000-8000-000000000408")
spaces = Table(
    "spaces",
    MetaData(),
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


class Scope(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    subject: str = Field(pattern=r"^[^\x00-\x1f\x7f]+$", max_length=32)
    chapter: str = Field(pattern=r"^[^\x00-\x1f\x7f]+$", max_length=80)


class SpaceSummary(Scope):
    id: UUID


class Citation(TypedDict):
    document: str
    page: int
    page_text: str
    passage: str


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
    questions: list[Question]


def workbench(space) -> Workbench:
    if space is None:
        raise HTTPException(404, "学习空间不存在")
    curated = space["id"] == CURATED_ID
    quiz = space["study_mode"] == "direct_test" or space["walkthrough_confirmed"]
    return Workbench(
        **space,
        coverage=(
            {"数据结构": ["栈与队列"], "计算机组成原理": [], "操作系统": [], "计算机网络": []}
            if curated
            else {space["subject"]: [space["chapter"]]}
        ),
        cards=CARDS if curated and not quiz else [],
        questions=QUESTIONS if curated and quiz else [],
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
            return workbench((await db.execute(query)).mappings().one())

    @app.get("/api/spaces/{space_id}")
    async def read_space(space_id: UUID) -> Workbench:
        async with engine.connect() as db:
            space = (
                (await db.execute(select(spaces).where(spaces.c.id == space_id))).mappings().first()
            )
            return workbench(space)

    async def current_step(space_id: UUID, position: int):
        state = await read_space(space_id)
        if not state.cards or position != state.position:
            raise HTTPException(404, "当前没有这一步讲解")
        return STEPS[position]

    @app.get("/api/spaces/{space_id}/steps/{position}", response_class=EventSourceResponse)
    async def explain_step(step: str = Depends(current_step)):
        yield ServerSentEvent(event="step", data=step)

    @app.patch("/api/spaces/{space_id}")
    async def study(
        space_id: UUID, action: ReadCard | ChooseMode | ConfirmWalkthrough
    ) -> Workbench:
        async with engine.begin() as db:
            current = select(spaces).where(spaces.c.id == space_id).with_for_update()
            state = workbench((await db.execute(current)).mappings().first())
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
            return workbench((await db.execute(query.returning(spaces))).mappings().first())

    register_materials(app, vault, read_space)
    return app

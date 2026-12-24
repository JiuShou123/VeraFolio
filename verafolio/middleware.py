import asyncio
from typing import Annotated, Literal
from uuid import UUID

from fastapi import HTTPException, Response
from httpx import HTTPError
from pydantic import BaseModel, Field, FiniteFloat, TypeAdapter
from sqlalchemy import Column, ForeignKey, Table, Text, Uuid, select
from sqlalchemy.dialects.postgresql import JSONB, insert

from .podcast import available
from .quiz import metadata
from .sandbox import TraceFrame, VerificationSandbox
from .vault import OpenAICompatibleEmbedder, OutboundConsent

assignments = Table(
    "provider_models",
    metadata,
    Column("space_id", Uuid, ForeignKey("spaces.id", ondelete="CASCADE"), primary_key=True),
    Column("provider", Text, nullable=False),
    Column("models", JSONB, nullable=False),
)

ModelName = Annotated[str, Field(min_length=1, max_length=200, pattern=r"^\S+$")]


class Retrieval(BaseModel, extra="forbid"):
    backend: Literal["pgvector", "qdrant"]
    provider: Literal["openai", "local"]


class TraceRequest(BaseModel, extra="forbid", strict=True):
    language: Literal["c", "cpp", "python"]
    source: str = Field(min_length=1, max_length=8192)
    inputs: list[Annotated[int, Field(ge=-(2**31), lt=2**31)]] = Field(max_length=64)


class Rebuild(BaseModel, extra="forbid"):
    embedding_consent: OutboundConsent | None = None


class Destination(BaseModel, extra="forbid", frozen=True):
    provider: str
    model: ModelName


class Models(BaseModel, extra="forbid", str_strip_whitespace=True):
    main: ModelName
    task: ModelName
    embedding: ModelName | None = None
    recovery: Literal["prompt", "stop", "increase_output_budget"] = "prompt"
    backups: list[Destination] = Field(default_factory=list, max_length=4)


async def managed_models(db, space_id, llm):
    saved = await db.scalar(
        select(assignments.c.models).where(
            assignments.c.space_id == space_id, assignments.c.provider == llm.provider
        )
    )
    if saved is None:
        return Models(main=llm.model, task=llm.model)
    return Models.model_validate(saved)


async def probe(client, models):
    try:
        for model in dict.fromkeys([models.main, models.task]):
            response = await client.post(
                "chat/completions",
                follow_redirects=False,
                timeout=10,
                json={"model": model, "messages": [{"role": "user", "content": "Reply OK"}]},
            )
            response.raise_for_status()
            content = response.json()["choices"][0]["message"]["content"]
            if not isinstance(content, str) or not content.strip():
                raise ValueError
        if models.embedding:
            response = await client.post(
                "embeddings",
                follow_redirects=False,
                timeout=10,
                json={"model": models.embedding, "input": ["OK"]},
            )
            response.raise_for_status()
            vector = response.json()["data"][0]["embedding"]
            if (
                not TypeAdapter(list[FiniteFloat]).validate_python(vector, strict=True)
                or len(vector) > 16000
            ):
                raise ValueError
            return len(vector)
    except (HTTPError, IndexError, KeyError, TypeError, ValueError):
        raise HTTPException(502, "模型探测失败，请检查服务和模型名称。") from None


def register_middleware(app, vault, spaces, llm, verify_variant, sandbox: VerificationSandbox):
    path = "/api/spaces/{space_id}/middleware"
    trace_lock = asyncio.Lock()

    async def require_space(db, space_id):
        if not await db.scalar(select(spaces.c.id).where(spaces.c.id == space_id)):
            raise HTTPException(404, "学习空间不存在。")

    @app.post("/api/spaces/{space_id}/trace")
    async def trace(space_id: UUID, body: TraceRequest, response: Response) -> list[TraceFrame]:
        async with vault.engine.connect() as db:
            await require_space(db, space_id)
        response.headers["Cache-Control"] = "no-store"
        if trace_lock.locked():
            raise HTTPException(429, "沙箱正在运行，请稍后重试。")
        async with trace_lock:
            try:
                return await asyncio.to_thread(sandbox.trace, body.language, body.source, body.inputs)
            except TimeoutError:
                raise HTTPException(408, "执行超时。") from None
            except OSError:
                raise HTTPException(503, "需要连接安装了 Docker 核验镜像的服务器。") from None
            except ValueError:
                raise HTTPException(422, "请检查代码、输入和资源限制。") from None

    @app.get(path)
    async def settings(space_id: UUID, response: Response):
        response.headers["Cache-Control"] = "no-store"
        async with vault.engine.connect() as db:
            await require_space(db, space_id)
            models = await managed_models(db, space_id, llm) if llm else None
            index = await vault.manifest(space_id, connection=db)
            remote = (
                index["active"]["provider"] == "openai" or index["active"]["backend"] == "qdrant"
            )
        verified, audio = await asyncio.gather(
            asyncio.to_thread(verify_variant, "print(1 + 1)", "2"),
            asyncio.to_thread(available),
        )
        native = "blocked"
        if verified == "rule_verified":
            async with trace_lock:
                try:
                    await asyncio.to_thread(sandbox.trace, "cpp", "int main(){\n return 0;\n}", [])
                    native = "ready"
                except (OSError, ValueError):
                    native = "blocked"
        return {
            "provider": llm.provider if llm else None,
            "models": models.model_dump(exclude_defaults=True) if models else None,
            "providers": list(llm.clients) if llm and llm.client else [],
            "editable": llm is not None and llm.client is not None,
            "audio_languages": sorted(audio) if audio else [],
            "readiness": {
                "reading": "ready",
                "vector": "ready"
                if remote and index["index_health"] == "ready"
                else "local_fallback",
                "tutor": "ready" if llm else "blocked",
                "vision": "local_fallback",
                "sandbox": "ready" if verified == "rule_verified" else "blocked",
                "native": native,
                "sync": "blocked",
                "audio": "ready" if audio else "local_fallback",
            },
        }

    @app.put(path)
    async def configure(space_id: UUID, models: Models):
        if not llm or llm.client is None:
            raise HTTPException(409, "请先在服务器配置模型服务。")
        async with vault.engine.connect() as db:
            await require_space(db, space_id)
        # Never forward the hub credential to a client-supplied endpoint.
        if len(set(models.backups)) != len(models.backups):
            raise HTTPException(422, "备用模型不能重复。")
        for backup in models.backups:
            if backup.provider not in llm.clients:
                raise HTTPException(422, "请先在服务器配置备用服务。")
            await probe(llm.clients[backup.provider], Models(main=backup.model, task=backup.model))
        dimension = await probe(llm.client, models)
        values = {"provider": llm.provider, "models": models.model_dump()}
        async with vault.engine.begin() as db:
            await require_space(db, space_id)
            external = (
                OpenAICompatibleEmbedder(llm.client, models.embedding, dimension)
                if models.embedding
                else None
            )
            await vault.configure_retrieval(
                db, space_id, provider="openai" if external else "local", external=external
            )
            save = insert(assignments).values(space_id=space_id, **values)
            await db.execute(save.on_conflict_do_update(index_elements=["space_id"], set_=values))
        return models.model_dump(exclude_defaults=True)

    retrieval = "/api/spaces/{space_id}/retrieval"

    @app.get(retrieval)
    async def manifest(space_id: UUID, response: Response):
        response.headers["Cache-Control"] = "no-store"
        async with vault.engine.connect() as db:
            await require_space(db, space_id)
            return await vault.manifest(space_id, connection=db)

    @app.put(retrieval)
    async def select_backend(space_id: UUID, selection: Retrieval):
        async with vault.engine.begin() as db:
            await require_space(db, space_id)
            await vault.configure_retrieval(db, space_id, **selection.model_dump())
            return await vault.manifest(space_id, connection=db)

    @app.post(retrieval)
    async def rebuild(space_id: UUID, body: Rebuild):
        return await vault.reindex(space_id, body.embedding_consent)

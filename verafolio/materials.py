import asyncio
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, FastAPI, Form, HTTPException, Response, UploadFile
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from fastapi.sse import EventSourceResponse, ServerSentEvent
from pydantic import BaseModel, ConfigDict, Field, Json, StrictInt

from .knowledge_frontier import register_frontier
from .media import register_media
from .sources import register_sources
from .vision import register_vision
from .vault import (
    Citation,
    ConsentRequired,
    InvalidMaterial,
    KnowledgeVault,
    MissingMaterial,
    OutboundConsent,
    SourceDocument,
)

Heading = Annotated[str, Field(pattern=r"^[^\x00-\x1f\x7f]+$", max_length=80)]


class Supplement(BaseModel, extra="forbid"):
    text: str
    embedding_consent: OutboundConsent | None = None


class Paste(Supplement):
    name: str = Field(min_length=1, max_length=255)


class Exclusions(BaseModel, extra="forbid"):
    excluded_pages: list[StrictInt]


class Draft(Exclusions):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    chapter: Heading
    topics: list[Heading]


class FollowUp(BaseModel, extra="forbid", str_strip_whitespace=True):
    query: str = Field(min_length=1, max_length=500, pattern=r"^[^\x00]+$")


class Search(FollowUp):
    previous: str = Field(default="", max_length=500, pattern=r"^[^\x00]*$")
    images: bool = False
    embedding_consent: OutboundConsent | None = None


def register_materials(app: FastAPI, vault: KnowledgeVault, read_space, llm):
    async def allow_materials(space_id: UUID):
        state = await read_space(space_id)
        if state.draft:
            raise HTTPException(409, "统一测验中暂不提供资料，请先返回讲解")
        return state

    router = APIRouter(prefix="/api/spaces/{space_id}", dependencies=[Depends(allow_materials)])
    State = Annotated[object, Depends(allow_materials)]

    def visible_document(document, state):
        if state.quiz_pending:
            topics = [
                term
                for term in document.topics
                if state.review.curated
                and any(
                    q["topic"].startswith(term) and term in q["prompt"] for q in state.review.bank
                )
            ]
            return document.model_copy(
                update={
                    "chapter": state.chapter if document.chapter == state.chapter else "",
                    "topics": topics,
                    "unit_labels": [
                        f"{label.partition(' ')[0]} {n}"
                        for n, label in enumerate(document.unit_labels, 1)
                    ],
                    "figure_hashes": [[] for _ in document.unit_labels],
                }
            )
        return document

    @app.exception_handler(ConsentRequired)
    async def denied(request, error):
        return JSONResponse(
            status_code=403,
            content={"detail": str(error), "preview": jsonable_encoder(error.preview)},
            headers={"Cache-Control": "no-store"},
        )

    @app.exception_handler(MissingMaterial)
    @app.exception_handler(InvalidMaterial)
    async def invalid(request, error):
        status = 404 if isinstance(error, MissingMaterial) else 422
        return JSONResponse(status_code=status, content={"detail": str(error)})

    @app.delete("/api/spaces/{space_id}", status_code=204)
    async def delete_space(space_id: UUID):
        await vault.delete_space(space_id)

    @app.delete("/api/spaces/{space_id}/documents/{document_id}", status_code=204)
    async def delete_document(space_id: UUID, document_id: UUID):
        await vault.delete_document(space_id, document_id)

    @router.get("/documents")
    async def list_documents(
        space_id: UUID, response: Response, state: State
    ) -> list[SourceDocument]:
        response.headers["Cache-Control"] = "no-store"
        return [visible_document(doc, state) for doc in await vault.documents(space_id)]

    @router.post("/documents", status_code=201)
    async def paste(space_id: UUID, material: Paste, state: State) -> SourceDocument:
        document = await vault.ingest(
            space_id, material.name, material.text, consent=material.embedding_consent
        )
        return visible_document(document, state)

    @router.post("/documents/pdf", status_code=201)
    async def upload(
        space_id: UUID,
        file: UploadFile,
        state: State,
        embedding_consent: Annotated[Json[OutboundConsent] | None, Form()] = None,
    ) -> SourceDocument:
        document = await vault.ingest(
            space_id, file.filename or "讲义.pdf", await file.read(), consent=embedding_consent
        )
        return visible_document(document, state)

    @router.post("/documents/stream", response_class=EventSourceResponse)
    async def stream_import(
        space_id: UUID,
        file: UploadFile,
        state: State,
        embedding_consent: Annotated[Json[OutboundConsent] | None, Form()] = None,
    ):
        yield ServerSentEvent(event="stage", data="reading")
        stages = asyncio.Queue()
        task = asyncio.create_task(
            vault.ingest(
                space_id, file.filename, await file.read(), consent=embedding_consent, stages=stages
            )
        )
        task.add_done_callback(lambda _: stages.put_nowait(None))
        try:
            while (stage := await stages.get()) is not None:
                yield ServerSentEvent(event="stage", data=stage)
            document = await task
        except ConsentRequired as error:
            yield ServerSentEvent(event="approval", data=jsonable_encoder(error.preview))
        except (InvalidMaterial, MissingMaterial) as error:
            yield ServerSentEvent(event="failed", data=str(error))
        else:
            yield ServerSentEvent(event="ready", data=visible_document(document, state))
        finally:
            if not task.done():
                task.cancel()
                await asyncio.gather(task, return_exceptions=True)

    @router.put("/documents/{document_id}/pages/{page}", status_code=204)
    async def supplement(space_id: UUID, document_id: UUID, page: int, material: Supplement):
        await vault.supplement(
            space_id, document_id, page, material.text, consent=material.embedding_consent
        )

    @router.patch("/documents/{document_id}", status_code=204)
    async def save_draft(
        space_id: UUID, document_id: UUID, draft: Draft | Exclusions, state: State
    ):
        if (
            isinstance(draft, Draft)
            and state.material_space
            and state.quiz_pending
            and any(
                q["citation"]["document_id"] == str(document_id)
                and q["citation"]["page"] not in draft.excluded_pages
                and (q["chapter"] != draft.chapter or q["topic"] not in draft.topics)
                for q in state.review.bank
            )
        ):
            raise HTTPException(409, "请先交卷，再修改本轮测验涉及的章节与考点。")
        if isinstance(draft, Draft):
            await vault.revise(space_id, document_id, **draft.model_dump())
        else:
            await vault.revise(space_id, document_id, None, None, draft.excluded_pages)

    async def allow_reading(response: Response, state: State):
        if state.quiz_pending:
            raise HTTPException(409, "请先交卷，再查看资料")
        response.headers["Cache-Control"] = "no-store"
        return state

    @router.get("/documents/{document_id}/pages/{page}", dependencies=[Depends(allow_reading)])
    async def page_citation(space_id: UUID, document_id: UUID, page: int) -> Citation:
        return await vault.page(space_id, document_id, page)

    @router.get(
        "/documents/{document_id}/pages/{page}/figures/{digest}",
        dependencies=[Depends(allow_reading)],
    )
    async def figure(space_id: UUID, document_id: UUID, page: int, digest: str) -> str:
        return await vault.figure(space_id, document_id, page, digest)

    @router.get("/documents/{document_id}/pages/{page}/crop/{digest}", dependencies=[Depends(allow_reading)])
    async def crop(space_id: UUID, document_id: UUID, page: int, digest: str):
        return await vault.crop(space_id, document_id, page, digest)

    @router.post("/search", dependencies=[Depends(allow_reading)])
    async def search(
        space_id: UUID,
        question: Search,
    ) -> list[Citation]:
        return await vault.search(space_id, question.query, previous=question.previous, consent=question.embedding_consent, images=question.images)

    register_media(router, vault, allow_reading)
    register_sources(router, vault, allow_reading)
    register_frontier(router, vault, allow_reading)
    register_vision(router, vault, llm, allow_reading)
    app.include_router(router)

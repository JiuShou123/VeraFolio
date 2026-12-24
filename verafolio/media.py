import re
import httpx
from typing import Annotated
from uuid import UUID, uuid4

from fastapi import Depends, Form, HTTPException, Response, UploadFile
from pydantic import BaseModel, Field, Json, model_validator
from sqlalchemy import text

from .vault import OutboundConsent, file_label
from .vectors import InvalidMaterial


class Cue(BaseModel, extra="forbid", strict=True, str_strip_whitespace=True):
    start: float
    end: float
    text: str = Field(min_length=1, max_length=2000, pattern=r"^[^\x00]+$")


class MediaSource(BaseModel, extra="forbid", strict=True):
    source: str = Field(pattern=r"^(local|youtube:[A-Za-z0-9_-]{11}|bili:BV[A-Za-z0-9]{10}:[1-9][0-9]{0,3})$")
    start: float = Field(ge=0, lt=360000)


def check_caption_timing(times):
    last = 0
    for start, end in times:
        if not last <= start < end <= 360000:
            raise ValueError("Invalid caption timing")
        last = start


class Track(MediaSource):
    name: str
    cues: list[Cue] = Field(min_length=1, max_length=10000)

    @model_validator(mode="after")
    def ordered(self):
        check_caption_timing((cue.start, cue.end) for cue in self.cues)
        return self

    def metadata(self):
        return dict(source=self.source, start=self.start, times=[[c.start, c.end] for c in self.cues])


class Note(BaseModel, extra="forbid", str_strip_whitespace=True):
    page: int = Field(strict=True, gt=0)
    time: float = Field(strict=True, ge=0, lt=360000)
    text: str = Field(min_length=1, max_length=2000, pattern=r"^[^\x00]+$")


class ShortLink(BaseModel, extra="forbid"):
    url: str = Field(pattern=r"^https://b23\.tv/[a-zA-Z0-9_-]{1,48}$")
    approved: str | None = None


def register_media(router, vault, allow_reading):
    path = "/documents/{document_id}/media"
    deps = [Depends(allow_reading)]

    @router.post("/media/resolve", dependencies=deps)
    async def resolve(link: ShortLink):
        if link.approved != link.url:
            raise HTTPException(403)
        try:
            async with httpx.AsyncClient(transport=vault.public_transport, trust_env=False, timeout=5) as client:
                async with client.stream("GET", link.url) as response:
                    location = response.headers["location"]
                    if response.is_redirect and re.fullmatch(
                        r"https://(?:www\.|m\.)?bilibili\.com/video/BV[A-Za-z0-9]{10}/?(?:\?[^#]*)?", location
                    ):
                        return location
        except (httpx.HTTPError, KeyError):
            raise InvalidMaterial("无法解析短链接，请输入 BV 号。") from None
        raise InvalidMaterial("请核对 BV 号。")

    @router.post("/media", status_code=201, dependencies=deps)
    async def add(
        space_id: UUID, media: Annotated[Json[Track], Form()], file: UploadFile | None = None,
        embedding_consent: Annotated[Json[OutboundConsent] | None, Form()] = None,
    ):
        if (media.source == "local") != bool(file):
            raise InvalidMaterial("请选择一个音视频文件或视频链接。")
        data = await file.read(128 * 1024**2 + 1) if file else b""
        if file and not 0 < len(data) <= 128 * 1024**2:
            raise InvalidMaterial("请上传 128 MB 以内的音视频。")
        return await vault.ingest(space_id, media.name, data, track=media, consent=embedding_consent)

    @router.get(path + "/recording", dependencies=deps)
    async def recording(space_id: UUID, document_id: UUID):
        async with vault.engine.connect() as db:
            data = await db.scalar(text("""
                SELECT recording FROM source_documents WHERE space_id=:space AND id=:doc
                  AND cardinality(excluded_pages)=0
            """), {"space": space_id, "doc": document_id})
            if not data:
                raise HTTPException(404)
            return Response(data, media_type="application/octet-stream",
                            headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"})

    @router.get(path, dependencies=deps)
    @router.post(path, dependencies=deps)
    async def study(space_id: UUID, document_id: UUID, note: Note | None = None):
        params = {"space": space_id, "doc": document_id}
        async with vault.engine.begin() as db:
            track = await db.scalar(text("""
                SELECT media || jsonb_build_object('name',name,'limited',cardinality(excluded_pages)>0)
                FROM source_documents WHERE space_id=:space AND id=:doc FOR SHARE
            """), params)
            if not track:
                raise HTTPException(404)
            if track["source"] == "local":
                track["name"] = file_label(track["name"])
            pages = await db.execute(text("""
                SELECT page_no, page_text FROM source_pages p JOIN source_documents d
                  ON p.space_id=d.space_id AND p.document_id=d.id
                WHERE p.space_id=:space AND document_id=:doc AND NOT (page_no=ANY(excluded_pages))
                ORDER BY page_no
            """), params)
            cues = {}
            for page, body in pages:
                start, end = track["times"][page-1]
                cues[page] = dict(page=page, text=body, start=start, end=end)
            if note:
                if note.page not in cues or not cues[note.page]["start"] <= note.time < cues[note.page]["end"]:
                    raise InvalidMaterial("请重新选择字幕。")
                await db.execute(text("""
                    INSERT INTO study_records VALUES (:space,:doc,'media_note',:id,CAST(:body AS jsonb))
                """), dict(params, id=str(uuid4()), body=note.model_dump_json()))
            notes = await db.scalars(text("""
                SELECT body FROM study_records WHERE space_id=:space AND document_id=:doc
                    AND kind='media_note' ORDER BY (body->>'time')::float,id
            """), params)
            return dict(track, cues=list(cues.values()), notes=[n for n in notes if n["page"] in cues])

"""Read-only, learner-approved arXiv searches for gaps in the current reading scope."""

import asyncio
import re
from datetime import UTC, datetime, timedelta
from time import monotonic
from urllib.parse import urlencode
from uuid import UUID, uuid4
from xml.etree import ElementTree

import httpx
from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field

from .sources import download

ENDPOINT = "https://export.arxiv.org/api/query"
ATOM = "{http://www.w3.org/2005/Atom}"
PAPER = re.compile(r"https?://arxiv\.org/abs/(\d{4}\.\d{4,5}(?:v\d+)?)")


class Consent(BaseModel, extra="forbid"):
    provider: str
    query: str
    token: UUID


class Search(BaseModel, extra="forbid", str_strip_whitespace=True):
    topic: str = Field(min_length=1, max_length=500)
    query: str = Field(min_length=1, max_length=120, pattern=r'^[^"\\\x00-\x1f\x7f]+$')
    consent: Consent | None = None


def gaps(state):
    summary = state.result.summary if state.result else state.personal_summary
    result = {}
    for card in state.cards:
        key = card["topic"]
        topics = card["topics"] if "topics" in card and card["topics"] else [state.chapter if state.material_space else key]
        for topic in topics:
            levels = {summary.mastery[name] for name in (key, topic) if summary and name in summary.mastery}
            if "conflict_suspended" in levels or "provisionally_mastered" in levels:
                continue
            if levels.intersection(("needs_remediation", "needs_verification")):
                result[topic] = "review"
            elif topic not in result and len(topic) <= 500:
                result[topic] = "unverified"
    return [{"topic": topic, "reason": reason} for topic, reason in sorted(result.items(), key=lambda item: item[1])]


def papers(body):
    if re.search(r"<!DOCTYPE|<!ENTITY", body, re.I):
        raise ValueError("Invalid feed")
    feed = ElementTree.fromstring(body)
    if feed.tag != ATOM + "feed":
        raise ValueError("Invalid feed")
    now = datetime.now(UTC)
    results = []
    for entry in feed.findall(ATOM + "entry")[:5]:
        fields = {}
        for name in ("id", "published", "title", "summary"):
            value = entry.findtext(ATOM + name)
            if not value or not value.strip():
                raise ValueError("Invalid entry")
            fields[name] = " ".join(value.split())
        match = PAPER.fullmatch(fields["id"])
        published = datetime.fromisoformat(fields["published"])
        if not match or not published.tzinfo or len(fields["title"]) > 800 or len(fields["summary"]) > 6000:
            raise ValueError("Invalid entry")
        if now - timedelta(days=1096) <= published <= now:
            results.append({"url": "https://arxiv.org/abs/" + match[1], "published": published.astimezone(UTC).date(),
                            "title": fields["title"], "abstract": fields["summary"]})
    return results


def register_frontier(router, vault, allow_reading):
    approvals = {}
    lock = asyncio.Lock()
    next_request = 0.0

    @router.get("/frontier")
    async def topics(state=Depends(allow_reading)):
        return gaps(state)

    @router.post("/frontier")
    async def discover(space_id: UUID, search: Search, state=Depends(allow_reading)):
        nonlocal next_request
        if not any(search.topic == row["topic"] for row in gaps(state)):
            raise HTTPException(409, "学习范围已变化，请重新选择考点。")
        if not search.consent:
            preview = Consent(provider=ENDPOINT, query=search.query, token=uuid4())
            approvals[space_id] = (search.topic, preview)
            return {"preview": preview}
        if (search.consent.query != search.query or space_id not in approvals
                or approvals[space_id] != (search.topic, search.consent)):
            raise HTTPException(409, "请重新预览检索词。")
        del approvals[space_id]
        if lock.locked() or monotonic() < next_request:
            raise HTTPException(429, "请稍后再检索。")
        params = urlencode({"search_query": f'all:"{search.query}"', "max_results": 5,
                            "sortBy": "submittedDate", "sortOrder": "descending"})
        async with lock:
            next_request = monotonic() + 3
            try:
                async with asyncio.timeout(12):
                    body = await download(vault.public_transport, ENDPOINT + "?" + params, "application/atom+xml")
                return {"papers": papers(body)}
            except (ValueError, OSError, ElementTree.ParseError, httpx.HTTPError):
                raise HTTPException(502, "暂时无法读取 arXiv 摘要。") from None

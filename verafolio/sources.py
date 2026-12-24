import asyncio
import ipaddress
import json
import re
import socket
from hashlib import sha256
from html.parser import HTMLParser
from urllib.parse import unquote, urljoin, urlsplit
from uuid import UUID, uuid4

import httpx
from fastapi import Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import text

from .quiz import pending_quiz
from .vault import MissingMaterial
from .vectors import InvalidMaterial
from .workflow import try_generation_lock


class Link(BaseModel, extra="forbid"):
    url: str
    approved: str | None = None


def safe_path(path):
    value = unquote(path, errors="strict")
    if (not value or len(value) > 255 or re.search(r"[:\\%?#\x00-\x1f\x7f]", value)
            or any(part in ("", ".", "..") for part in value.split("/"))):
        raise ValueError("Invalid path")
    return value


def source_url(address):
    if len(address) > 500 or not re.fullmatch(r"https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(?:/[^\s?#\\]*)?", address):
        raise ValueError("Invalid address")
    site = urlsplit(address)
    if site.hostname.endswith((".localhost", ".local", ".internal")):
        raise ValueError("Invalid address")
    if site.path not in ("", "/"):
        safe_path(site.path[1:].removesuffix("/"))
    if site.hostname == "github.com" and not re.fullmatch(r"/[\w-]+/[\w.-]+/?", site.path, re.ASCII):
        raise ValueError("Invalid repository")
    return site


async def download(transport, address, accept):
    url = httpx.URL(address)
    headers = {"Host": url.host, "Accept": accept, "Accept-Encoding": "identity"}
    options = {"sni_hostname": url.host}
    if transport is None:
        # Connect to the checked address while verifying TLS against the original name.
        hosts = await asyncio.get_running_loop().getaddrinfo(url.host, 443, type=socket.SOCK_STREAM)
        ips = [ipaddress.ip_address(item[4][0]) for item in hosts]
        if not ips or not all(ip.is_global and not ip.is_multicast for ip in ips):
            raise ValueError("Not public")
        url = url.copy_with(host=str(ips[0]))
    async with httpx.AsyncClient(transport=transport, trust_env=False, timeout=6) as client:
        async with client.stream("GET", url, headers=headers, extensions=options) as response:
            response.raise_for_status()
            if response.status_code != 200 or response.headers.get("content-encoding", "identity") != "identity":
                raise ValueError("Incomplete source")
            data = bytearray()
            async for chunk in response.aiter_bytes():
                if len(data) + len(chunk) > 2_000_000:
                    raise ValueError("Response too large")
                data.extend(chunk)
            return data.decode("utf-8-sig")


async def repository(fetch, site, old, removed):
    base = "https://api.github.com/repos" + site.path.rstrip("/") + "/git/"
    tree = json.loads(await fetch(base + "trees/HEAD?recursive=1", "application/vnd.github+json"))
    if tree["truncated"] is not False or not isinstance(tree["tree"], list):
        raise ValueError("Incomplete tree")
    files = {}
    for row in tree["tree"]:
        if row["type"] != "blob" or not row["path"].lower().endswith((".md", ".mdx", ".markdown")):
            continue
        name = safe_path(row["path"])
        if name in removed:
            continue
        sha = row["sha"]
        if name in files or len(files) >= 40 or not re.fullmatch("[a-f0-9]{40}", sha):
            raise ValueError("Invalid tree")
        if name in old and old[name]["git"] == sha:
            files[name] = old[name]
        else:
            body = await fetch(base + "blobs/" + sha, "application/vnd.github.raw+json")
            if not body.strip():
                raise ValueError("Empty source")
            files[name] = dict(body=body, hash=sha256(body.encode()).hexdigest(), git=sha)
    return files


_STATUS = """SELECT id,url,(SELECT count(*) FROM jsonb_each(s.manifest) e JOIN source_documents d
                ON d.space_id=s.space_id AND d.id=CAST(e.value->>'id' AS uuid)) AS count,
                pending_index_rebuild,failed,due FROM linked_sources s WHERE space_id=:space"""
_DEFER = text("""UPDATE linked_sources SET due=now()+interval '1 minute'
                 WHERE space_id=:space AND id=:id AND (due<=now() OR pending_index_rebuild)""")


async def removed_paths(db, space, manifest):
    if not manifest:
        return set()
    ids = set(await db.scalars(text("SELECT id::text FROM source_documents WHERE space_id=:space"), {"space": space}))
    return {name for name, entry in manifest.items() if entry is None or entry["id"] not in ids}


async def synchronize(vault, space, url, scheduled=None):
    params = {"space": space, "url": url, "id": uuid4()}
    async with vault.engine.begin() as db:
        row = (await db.execute(text("""
            SELECT id,manifest FROM linked_sources WHERE space_id=:space AND url=:url
        """), params)).first()
        if scheduled and (not row or scheduled != row.id):
            return
        if row:
            params["id"] = row.id
        if scheduled and await pending_quiz(db, space):
            await db.execute(_DEFER, params)
            return
        old = row.manifest if row else {}
        removed = await removed_paths(db, space, old)

    async def fetch(address, accept):
        # The learner can unlink a source while the previous page is in flight.
        async with vault.engine.connect() as db:
            if not await db.scalar(text("""
                SELECT 1 FROM spaces WHERE id=:space AND (NOT :linked OR EXISTS(
                    SELECT 1 FROM linked_sources WHERE space_id=:space AND id=:id))
            """), dict(params, linked=row is not None)):
                raise ValueError("Source revoked")
        return await download(vault.public_transport, address, accept)

    try:
        async with asyncio.timeout(45):
            site = source_url(url)
            files = (await repository(fetch, site, old, removed) if site.hostname == "github.com"
                     else await website(fetch, site))
    except (ValueError, KeyError, TypeError, AttributeError, OSError, httpx.HTTPError, httpx.InvalidURL):
        raise InvalidMaterial("无法读取完整来源，请核对公开地址、文件路径和大小。") from None
    async with vault.engine.begin() as db:
        if not row:
            await db.execute(text("""
                INSERT INTO linked_sources(space_id,id,url)
                SELECT id,:id,:url FROM spaces WHERE id=:space ON CONFLICT DO NOTHING
            """), params)
        # Commit a durable retry marker before changing any indexed document.
        marked = await db.scalar(text("""
            UPDATE linked_sources SET pending_index_rebuild=true WHERE space_id=:space AND id=:id
            AND manifest=CAST(:previous AS jsonb) RETURNING id
        """), dict(params, previous=json.dumps(old)))
        if not marked:
            raise InvalidMaterial("关联来源已变化，请刷新。")
    async with vault.engine.begin() as db:
        # Only ingest/delete may invalidate tutor approvals. Identical content keeps its preview.
        if not await db.scalar(text("SELECT id FROM spaces WHERE id=:space FOR UPDATE"), params):
            raise MissingMaterial("学习空间不存在")
        if not await db.scalar(text("""
            SELECT pending_index_rebuild FROM linked_sources WHERE space_id=:space AND id=:id FOR UPDATE
        """), params):
            raise InvalidMaterial("关联来源已变化，请刷新。")
        index = (await vault._settings(db, space))["active"]
        if index["provider"] != "local" or index["backend"] != "pgvector":
            raise InvalidMaterial("自动更新需要本地检索，以免将新内容自动外发。")
        # Recheck under the space lock in case the learner deleted a file during download.
        for name in await removed_paths(db, space, old):
            files[name] = None
        deleted = old.keys() - files.keys()
        updates = {}
        for name, entry in files.items():
            if entry is None:
                continue
            if name in old and old[name]["hash"] == entry["hash"]:
                entry["id"] = old[name]["id"]
                entry.pop("body", None)
            else:
                updates[name] = entry
        if (deleted or updates) and (await pending_quiz(db, space) or not await try_generation_lock(db, space)):
            if not scheduled:
                raise HTTPException(409, "请先交卷或等待生成结束，再更新资料。")
            await db.execute(_DEFER, params)
            return
        for name in deleted:
            await vault.delete_document(space, UUID(old[name]["id"]), connection=db)
        for name, entry in updates.items():
            prior = UUID(old[name]["id"]) if name in old else None
            doc = await vault.ingest(space, name, entry.pop("body"), connection=db, replacing=prior)
            entry["id"] = str(doc.id)
        await db.execute(text("""
            UPDATE linked_sources SET manifest=CAST(:files AS jsonb), pending_index_rebuild=false,
                failed=false, due=now()+interval '24 hours' WHERE id=:id
        """), dict(params, files=json.dumps(files)))
        return (await db.execute(text(_STATUS + " AND id=:id"), params)).mappings().one()


def register_sources(router, vault, allow_reading):
    deps = [Depends(allow_reading)]

    @router.get("/sources", dependencies=deps)
    async def sources(space_id: UUID):
        async with vault.engine.connect() as db:
            return (await db.execute(text(_STATUS + " ORDER BY url"), {"space": space_id})).mappings().all()

    @router.post("/sources", dependencies=deps)
    async def update(space_id: UUID, link: Link):
        if link.approved != link.url:
            raise HTTPException(403)
        return await synchronize(vault, space_id, link.url)

    @router.delete("/sources/{source_id}", dependencies=deps, status_code=204)
    async def unlink(space_id: UUID, source_id: UUID):
        async with vault.engine.begin() as db:
            await db.execute(text("DELETE FROM linked_sources WHERE space_id=:space AND id=:id"),
                             {"space": space_id, "id": source_id})


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.lines = []
        self.links = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "noscript", "template", "svg"}:
            self.skip += 1
        if tag == "a" and not self.skip:
            for key, value in attrs:
                if key == "href" and value:
                    self.links.append(value)

    def handle_endtag(self, tag):
        if tag in {"script", "style", "noscript", "template", "svg"} and self.skip:
            self.skip -= 1

    def handle_data(self, data):
        if not self.skip and data.strip():
            self.lines.append(data.strip())


async def website(fetch, site):
    prefix = urljoin(site.geturl(), ".")
    files = {}
    queue = [site.geturl()]
    while queue:
        address = queue.pop(0)
        page = Page()
        page.feed(await fetch(address, "text/html"))
        page.close()
        body = "\n".join(page.lines)
        name = safe_path(urlsplit(address).path[1:] or "index.html") if not address.endswith("/") else (
            safe_path(urlsplit(address).path[1:] + "index.html"))
        if not body or name in files:
            raise ValueError("Invalid page")
        files[name] = dict(body=body, hash=sha256(body.encode()).hexdigest())
        for href in page.links:
            target = urljoin(address, href.partition("#")[0])
            if not target.startswith(prefix) or "?" in target or target in queue or target == address:
                continue
            child = source_url(target)
            if not re.search(r"/[^/\.]+$|/$|\.(?:html?|md)$", child.path, re.I):
                continue
            key = safe_path(child.path[1:] + ("index.html" if target.endswith("/") else ""))
            if key not in files:
                if len(files) + len(queue) >= 40:
                    raise ValueError("Too many pages")
                queue.append(target)
    return files


async def refresh_sources(vault):
    startup = True
    while True:
        async with vault.engine.connect() as db:
            rows = (await db.execute(text("""
                SELECT id,space_id,url FROM linked_sources
                WHERE due<=now() OR (:startup AND pending_index_rebuild)
            """), {"startup": startup})).all()
        for key, space, url in rows:
            try:
                await synchronize(vault, space, url, scheduled=key)
            except (InvalidMaterial, MissingMaterial):
                async with vault.engine.begin() as db:
                    await db.execute(text("""
                        UPDATE linked_sources SET failed=true, due=now()+interval '1 hour' WHERE id=:id
                    """), {"id": key})
        startup = False
        await asyncio.sleep(60)

import asyncio
import json
import re
from pathlib import Path

import httpx


CHAT = json.loads(Path(__file__).with_name("chat.json").read_text(encoding="utf-8"))
_MAX_MODELS = 2000


async def fetch_models(client: httpx.AsyncClient) -> list[str]:
    claude = str(client.base_url) == "https://api.anthropic.com/v1/"
    gemini = str(client.base_url) == "https://generativelanguage.googleapis.com/v1beta/openai/"
    endpoint = str(client.base_url).rstrip("/")
    page = 1 if re.fullmatch(CHAT["dashscopeCatalog"], endpoint) else 0
    dashscope = endpoint in ("https://dashscope.aliyuncs.com/compatible-mode/v1", "https://dashscope-intl.aliyuncs.com/compatible-mode/v1")
    ids: dict[str, None] = {}
    cursors: set[str] = set()
    params: dict[str, str] = {}
    async with asyncio.timeout(10):
        while True:
            if page:
                params = {"page_no": str(page), "page_size": "50"}
            url = client.base_url.copy_with(path="/api/v1/models") if page else "models"
            request = client.build_request("GET", url, params=params, timeout=10)
            if claude:
                auth = request.headers.pop("Authorization", None)
                if not auth or not auth.startswith("Bearer ") or not auth[7:]:
                    raise ValueError("Missing Claude API key")
                request.headers["x-api-key"] = auth[7:]
                request.headers["anthropic-version"] = "2023-06-01"
            response = await client.send(request, follow_redirects=False)
            if dashscope and not page and not ids and response.status_code in (404, 405):
                page = 1
                continue
            response.raise_for_status()
            body = response.json()
            if not isinstance(body, dict) or body.get("error") is not None or body.get("success") is False:
                raise ValueError("Invalid model list")
            native = gemini and "data" not in body
            output = body.get("output") if page else body
            if not isinstance(output, dict):
                raise ValueError("Invalid model list")
            rows = output.get("models" if native or page else "data")
            field = "model" if page else "name" if native else "id"
            if not isinstance(rows, list):
                raise ValueError("Invalid model list")
            for row in rows:
                if not isinstance(row, dict) or not isinstance(model := row.get(field), str):
                    raise ValueError("Invalid model ID")
                if gemini:
                    model = model.removeprefix("models/")
                if not re.fullmatch(r"[^\s\x00-\x1f\x7f-\x9f\ufeff\ud800-\udfff]{1,200}", model):
                    raise ValueError("Invalid model ID")
                ids[model] = None
                if len(ids) == _MAX_MODELS:
                    return list(ids)
            if page:
                size, total = output.get("page_size"), output.get("total")
                if (type(output.get("page_no")) is not int or output["page_no"] != page
                        or type(size) is not int or size < 1 or type(total) is not int or total < 0):
                    raise ValueError("Invalid pagination")
                if page * size >= total:
                    return list(ids)
                if not rows or page >= 100:
                    raise ValueError("Invalid pagination")
                page += 1
                continue
            if "has_more" in body and not isinstance(body["has_more"], bool):
                raise ValueError("Invalid pagination")
            token = gemini and body.get("nextPageToken") not in (None, "")
            if not token and not body.get("has_more"):
                return list(ids)
            cursor = body.get("nextPageToken" if token else "last_id")
            if not isinstance(cursor, str) or not cursor or len(cursor) > 4096 or cursor in cursors or len(cursors) >= 100:
                raise ValueError("Invalid pagination")
            cursors.add(cursor)
            # Keep every page on the configured endpoint, including when the server supplies a next URL.
            key = "pageToken" if token else "after_id" if claude else "after"
            params = {key: cursor}

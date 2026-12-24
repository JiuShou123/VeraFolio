import asyncio
import os
from contextlib import AsyncExitStack
from pathlib import Path

import uvicorn
from httpx import URL, AsyncClient

from .main import create_app
from .tutor import OpenAICompatibleLLM
from .vault import OpenAICompatibleEmbedder


async def serve(factory, llm, embedder, qdrant):
    app = factory(
        os.environ["VERAFOLIO_DATABASE_URL"],
        llm=llm,
        embedder=embedder,
        qdrant=qdrant,
        access_token=os.getenv("VERAFOLIO_ACCESS_TOKEN") or os.getenv("ACCESS_TOKEN", ""),
        web_origin=os.getenv("VERAFOLIO_WEB_ORIGIN", ""),
    )
    server = uvicorn.Server(uvicorn.Config(app, port=int(os.getenv("VERAFOLIO_API_PORT", "8000"))))
    await server.serve()


async def main(factory=create_app, llm=None):
    async def provider(prefix, adapter):
        if not (url := os.getenv(prefix + "_BASE_URL")):
            return None
        endpoint = URL(url)
        if (
            not endpoint.host
            or endpoint.userinfo
            or endpoint.query
            or endpoint.fragment
            or not (
                endpoint.scheme == "https"
                or (
                    endpoint.scheme == "http" and endpoint.host in ("localhost", "127.0.0.1", "::1")
                )
            )
        ):
            raise ValueError("模型地址需使用 HTTPS 或本机 HTTP，不得包含账号、密钥或查询参数")
        key = os.getenv(prefix + "_API_KEY")
        headers = {"api-key": key} if adapter is None else {"Authorization": f"Bearer {key}"}
        client = await stack.enter_async_context(
            AsyncClient(
                base_url=endpoint,
                headers=headers if key else {},
                timeout=45,
                trust_env=False,
            )
        )
        if adapter in (None, AsyncClient):
            return client
        if adapter is OpenAICompatibleLLM:
            return adapter(client, os.environ[prefix + "_MODEL"],
                           usage_path=Path.home() / ".verafolio" / "usage.sqlite3")
        return adapter(client, os.environ[prefix + "_MODEL"])

    async with AsyncExitStack() as stack:
        if llm is None:
            llm = await provider("VERAFOLIO_LLM", OpenAICompatibleLLM)
            if llm:
                for index in range(1, 5):
                    if backup := await provider(f"VERAFOLIO_LLM_BACKUP_{index}", AsyncClient):
                        llm.add_provider(backup)
        await serve(
            factory,
            llm,
            await provider("VERAFOLIO_EMBEDDING", OpenAICompatibleEmbedder),
            await provider("VERAFOLIO_QDRANT", None),
        )


# On Windows, psycopg needs a selector loop instead of the default proactor.
if __name__ == "__main__":
    asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)

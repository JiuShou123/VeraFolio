import asyncio
import os
from contextlib import AsyncExitStack

import uvicorn
from httpx import URL, AsyncClient

from .main import create_app
from .tutor import DeterministicFakeLLM, OpenAICompatibleLLM
from .vault import OpenAICompatibleEmbedder


async def serve(llm, embedder, qdrant):
    app = create_app(
        os.environ["VERAFOLIO_DATABASE_URL"],
        llm=llm,
        embedder=embedder,
        qdrant=qdrant,
        access_token=os.getenv("VERAFOLIO_ACCESS_TOKEN") or os.getenv("ACCESS_TOKEN", ""),
        web_origin=os.getenv("VERAFOLIO_WEB_ORIGIN", ""),
    )
    server = uvicorn.Server(uvicorn.Config(app, port=int(os.getenv("VERAFOLIO_API_PORT", "8000"))))
    await server.serve()


async def main():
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
        if adapter is None:
            return client
        return adapter(client, os.environ[prefix + "_MODEL"])

    async with AsyncExitStack() as stack:
        if fake := os.getenv("VERAFOLIO_FAKE_LLM"):
            if fake not in ("1", "fail_once"):
                raise ValueError("VERAFOLIO_FAKE_LLM 仅支持 1 或 fail_once")
            llm = DeterministicFakeLLM(fail_once=fake == "fail_once", delay=2.3)
        else:
            llm = await provider("VERAFOLIO_LLM", OpenAICompatibleLLM)
        await serve(
            llm,
            await provider("VERAFOLIO_EMBEDDING", OpenAICompatibleEmbedder),
            await provider("VERAFOLIO_QDRANT", None),
        )


# On Windows, psycopg needs a selector loop instead of the default proactor.
asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)

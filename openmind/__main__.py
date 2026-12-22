import asyncio
import os
from contextlib import AsyncExitStack

import uvicorn
from httpx import URL, AsyncClient

from .main import create_app
from .tutor import DeterministicFakeLLM, OpenAICompatibleLLM
from .vault import OpenAICompatibleEmbedder


async def serve(llm, embedder):
    app = create_app(
        os.environ["OPENMIND_DATABASE_URL"],
        llm=llm,
        embedder=embedder,
        access_token=os.getenv("ACCESS_TOKEN", ""),
        web_origin=os.getenv("OPENMIND_WEB_ORIGIN", ""),
    )
    server = uvicorn.Server(uvicorn.Config(app, port=int(os.getenv("OPENMIND_API_PORT", "8000"))))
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
        client = await stack.enter_async_context(
            AsyncClient(
                base_url=endpoint,
                headers={"Authorization": f"Bearer {key}"} if key else {},
                timeout=45,
                trust_env=False,
            )
        )
        return adapter(client, os.environ[prefix + "_MODEL"])

    async with AsyncExitStack() as stack:
        if fake := os.getenv("OPENMIND_FAKE_LLM"):
            if fake not in ("1", "fail_once"):
                raise ValueError("OPENMIND_FAKE_LLM 仅支持 1 或 fail_once")
            llm = DeterministicFakeLLM(fail_once=fake == "fail_once", delay=2.3)
        else:
            llm = await provider("OPENMIND_LLM", OpenAICompatibleLLM)
        await serve(llm, await provider("OPENMIND_EMBEDDING", OpenAICompatibleEmbedder))


# On Windows, psycopg needs a selector loop instead of the default proactor.
asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)

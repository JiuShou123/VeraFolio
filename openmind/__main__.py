import asyncio
import os

import uvicorn
from httpx import URL, AsyncClient

from .main import create_app
from .tutor import DeterministicFakeLLM, OpenAICompatibleLLM


async def serve(llm=None):
    app = create_app(
        os.environ["OPENMIND_DATABASE_URL"],
        llm=llm,
        access_token=os.getenv("ACCESS_TOKEN", ""),
        web_origin=os.getenv("OPENMIND_WEB_ORIGIN", ""),
    )
    server = uvicorn.Server(uvicorn.Config(app, port=int(os.getenv("OPENMIND_API_PORT", "8000"))))
    await server.serve()


async def main():
    if fake := os.getenv("OPENMIND_FAKE_LLM"):
        if fake not in ("1", "fail_once"):
            raise ValueError("OPENMIND_FAKE_LLM 仅支持 1 或 fail_once")
        await serve(DeterministicFakeLLM(fail_once=fake == "fail_once", delay=2.3))
    elif url := os.getenv("OPENMIND_LLM_BASE_URL"):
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
        key = os.getenv("OPENMIND_LLM_API_KEY")
        async with AsyncClient(
            base_url=endpoint,
            headers={"Authorization": f"Bearer {key}"} if key else {},
            timeout=45,
            trust_env=False,
        ) as client:
            await serve(OpenAICompatibleLLM(client, os.environ["OPENMIND_LLM_MODEL"]))
    else:
        await serve()


# On Windows, psycopg needs a selector loop instead of the default proactor.
asyncio.run(main(), loop_factory=asyncio.SelectorEventLoop)

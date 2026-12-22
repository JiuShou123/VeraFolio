import asyncio
import os
from contextlib import asynccontextmanager
from uuid import uuid4

import psycopg
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy.engine import make_url

from openmind.main import create_app
from openmind.sandbox import LocalDeterministicSandboxAdapter


def pytest_asyncio_loop_factories():
    # psycopg needs a selector loop on Windows.
    return {"selector": asyncio.SelectorEventLoop}


@pytest.fixture
def database_url():
    url = make_url(os.environ["OPENMIND_TEST_DATABASE_URL"])
    assert url.database == "openmind_test"
    name = f"test_{uuid4().hex}"
    with psycopg.connect(url.render_as_string(hide_password=False), autocommit=True) as admin:
        admin.execute(f"CREATE DATABASE {name}")
        try:
            yield url.set(database=name).render_as_string(hide_password=False)
        finally:
            admin.execute(f"DROP DATABASE {name} WITH (FORCE)")


@pytest.fixture
async def client(database_url):
    async with workbench_client(database_url, sandbox=LocalDeterministicSandboxAdapter()) as http:
        yield http


@asynccontextmanager
async def workbench_client(database_url, **options):
    app = create_app(database_url, **options)
    async with (
        app.router.lifespan_context(app),
        AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as http,
    ):
        yield http

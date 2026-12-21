import asyncio
import os
from uuid import uuid4

import psycopg
import pytest
from sqlalchemy.engine import make_url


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

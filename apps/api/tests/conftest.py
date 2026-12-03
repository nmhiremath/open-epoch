"""Postgres fixture for the API suite.

Tests reset a local database named ``open_epoch_pytest`` (override with
``TEST_DATABASE_URL``). The default URL uses the Postgres peer socket and the
OS user, so the suite does not embed a password. Alembic applies the schema,
then the curated seed loads. Probe rows inserted by a test are removed before
and after every test.
"""

from __future__ import annotations

import asyncio
import os
from pathlib import Path

import asyncpg
import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy.engine.url import make_url
from starlette.testclient import TestClient

from tests.support import DEFAULT_URL, connect_kwargs

REPO = Path(__file__).resolve().parents[3]
API_ROOT = Path(__file__).resolve().parents[1]

os.environ.setdefault("TEST_DATABASE_URL", DEFAULT_URL)
os.environ["DATABASE_URL"] = os.environ["TEST_DATABASE_URL"]
os.environ.setdefault("API_CORS_ORIGINS", "http://localhost:3000")
os.environ.setdefault("OPEN_EPOCH_ROOT", str(REPO))

from open_epoch_api.main import create_app  # noqa: E402
from open_epoch_api.seed import run_seed  # noqa: E402


async def _reset_database() -> None:
    target = make_url(os.environ["DATABASE_URL"])
    admin = connect_kwargs()
    admin["database"] = "postgres"
    conn = await asyncpg.connect(**admin)
    try:
        exists = await conn.fetchval(
            "SELECT 1 FROM pg_database WHERE datname = $1", target.database
        )
        if not exists:
            await conn.execute(f'CREATE DATABASE "{target.database}"')
    finally:
        await conn.close()

    owner = await asyncpg.connect(**connect_kwargs())
    try:
        await owner.execute("DROP SCHEMA IF EXISTS public CASCADE")
        await owner.execute("CREATE SCHEMA public")
    finally:
        await owner.close()


def _migrate() -> None:
    cfg = Config(str(API_ROOT / "alembic.ini"))
    command.upgrade(cfg, "head")


@pytest.fixture(scope="session")
def client():
    asyncio.run(_reset_database())
    _migrate()
    asyncio.run(run_seed())
    application = create_app()
    with TestClient(application) as test_client:
        yield test_client


@pytest.fixture(autouse=True)
def clean_probes(client):
    asyncio.run(_delete_probes())
    yield
    asyncio.run(_delete_probes())


async def _delete_probes() -> None:
    conn = await asyncpg.connect(**connect_kwargs())
    try:
        await conn.execute("DELETE FROM events WHERE id LIKE 'probe-%'")
        await conn.execute("DELETE FROM periods WHERE id LIKE 'probe-%'")
    finally:
        await conn.close()

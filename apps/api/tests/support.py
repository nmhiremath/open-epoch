"""Database URL helpers shared by the fixture and the tests. No passwords."""

from __future__ import annotations

import os

from sqlalchemy.engine.url import make_url

DEFAULT_URL = "postgresql+asyncpg://ubuntu@/open_epoch_pytest?host=/var/run/postgresql"


def database_url() -> str:
    return os.environ["DATABASE_URL"]


def connect_kwargs(url: str | None = None) -> dict:
    parsed = make_url(url or database_url())
    host = parsed.query.get("host") or parsed.host or "/var/run/postgresql"
    kwargs: dict = {"user": parsed.username, "database": parsed.database, "host": host}
    if parsed.password:
        kwargs["password"] = parsed.password
    if parsed.port:
        kwargs["port"] = parsed.port
    return kwargs

"""Runtime settings. Credentials stay in the environment."""

from __future__ import annotations

import os
from dataclasses import dataclass


class ConfigError(RuntimeError):
    """DATABASE_URL is missing or not a Postgres URL."""


def normalize_async_url(url: str) -> str:
    """Accept postgresql:// and postgresql+asyncpg://. Return an asyncpg URL."""
    cleaned = url.strip()
    if cleaned.startswith("postgresql+asyncpg://"):
        return cleaned
    if cleaned.startswith("postgresql://"):
        return "postgresql+asyncpg://" + cleaned[len("postgresql://") :]
    if cleaned.startswith("postgres://"):
        return "postgresql+asyncpg://" + cleaned[len("postgres://") :]
    raise ConfigError("DATABASE_URL must be a postgresql:// URL.")


@dataclass(frozen=True)
class Settings:
    database_url: str
    cors_origins: tuple[str, ...]

    @classmethod
    def from_env(cls) -> Settings:
        raw = os.environ.get("DATABASE_URL", "").strip()
        if not raw:
            raise ConfigError("DATABASE_URL is required.")
        origins = tuple(
            part.strip()
            for part in os.environ.get("API_CORS_ORIGINS", "").split(",")
            if part.strip()
        )
        return cls(database_url=normalize_async_url(raw), cors_origins=origins)

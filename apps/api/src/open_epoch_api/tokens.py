"""Track colors are keys in tokens.json. Hex stays in that file."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache

from open_epoch_api.paths import repo_root

HEX = re.compile(r"^#[0-9A-Fa-f]{3,8}$")


class TokenError(ValueError):
    """A scene tried to carry a color that is not a track token."""


@dataclass(frozen=True)
class TrackSpec:
    id: str
    label: str
    color_token: str
    order: int
    pack_id: str | None
    system: str
    spatial_scope: str


# Presentation catalog. The scene stores the token, never the hex.
TRACKS: dict[str, TrackSpec] = {
    "cosmos": TrackSpec(
        "cosmos",
        "Cosmos",
        "indigo",
        0,
        "cosmic",
        "cosmological",
        "observable universe",
    ),
    "earth": TrackSpec(
        "earth",
        "Earth",
        "ochre",
        1,
        "earth-system",
        "geologic",
        "Earth",
    ),
    "life": TrackSpec(
        "life",
        "Life",
        "sage",
        2,
        "life",
        "biological",
        "Earth",
    ),
    "humanity": TrackSpec(
        "humanity",
        "Humanity",
        "terracotta",
        3,
        "human-history",
        "historical",
        "multiple regions",
    ),
}


@lru_cache(maxsize=1)
def track_tokens() -> dict[str, dict[str, str]]:
    payload = json.loads((repo_root() / "tokens.json").read_text(encoding="utf-8"))
    tracks = payload.get("color", {}).get("track", {})
    if not isinstance(tracks, dict) or not tracks:
        raise TokenError("tokens.json has no color.track entries")
    return tracks


def require_color_token(token: str) -> str:
    if HEX.fullmatch(token) or token.startswith("#"):
        raise TokenError(f"track color must be a tokens.json key, not a hex value ({token})")
    known = track_tokens()
    if token not in known:
        raise TokenError(f"unknown track color token {token!r}")
    return token

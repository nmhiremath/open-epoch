"""Locate the checkout that holds tokens.json and the EpochSpec schema."""

from __future__ import annotations

import os
import sys
from functools import lru_cache
from pathlib import Path


class LayoutError(RuntimeError):
    """The process cannot see tokens.json or the EpochSpec schema."""


def repo_root() -> Path:
    override = os.environ.get("OPEN_EPOCH_ROOT", "").strip()
    if override:
        root = Path(override)
        _require_layout(root)
        return root
    here = Path(__file__).resolve()
    for parent in here.parents:
        if (parent / "tokens.json").is_file() and (
            parent / "packages" / "spec" / "epochspec.v1.schema.json"
        ).is_file():
            return parent
    raise LayoutError(
        "Cannot find tokens.json and packages/spec/epochspec.v1.schema.json. Set OPEN_EPOCH_ROOT."
    )


def _require_layout(root: Path) -> None:
    if not (root / "tokens.json").is_file():
        raise LayoutError(f"{root} has no tokens.json")
    schema = root / "packages" / "spec" / "epochspec.v1.schema.json"
    if not schema.is_file():
        raise LayoutError(f"{root} has no EpochSpec schema")


@lru_cache(maxsize=1)
def ensure_epochspec_importable() -> None:
    """Import the contract package from the checkout when it is not installed."""
    try:
        import epochspec  # noqa: F401
    except ImportError:
        spec_python = repo_root() / "packages" / "spec" / "python"
        sys.path.insert(0, str(spec_python))
        import epochspec  # noqa: F401

"""Idempotent load of the curated catalog.

Running this twice updates rows in place and does not insert duplicates.
``parent_id`` may point at either table, so the write is an upsert by slug
rather than a foreign key.
"""

from __future__ import annotations

import asyncio
import re
import sys

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from open_epoch_api.config import Settings
from open_epoch_api.seed_data import (
    Catalog,
    ComparisonSeed,
    EventSeed,
    PeriodSeed,
    PresetSeed,
    build_catalog,
)
from open_epoch_api.tables import Comparison, Event, Period, Preset
from open_epoch_api.tokens import TRACKS, require_color_token

SLUG = re.compile(r"^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$")
PRECISIONS = {"ga", "ma", "ka", "century", "year", "day"}


class SeedError(ValueError):
    """The catalog itself is inconsistent and was not written."""


def validate_catalog(catalog: Catalog) -> None:
    if not 120 <= catalog.anchor_count <= 150:
        raise SeedError(
            f"anchor count must stay between 120 and 150 (got {catalog.anchor_count})"
        )
    if not 6 <= len(catalog.presets) <= 8:
        raise SeedError(
            f"preset count must stay between 6 and 8 (got {len(catalog.presets)})"
        )
    if not 3 <= len(catalog.comparisons) <= 4:
        raise SeedError(
            f"comparison count must stay between 3 and 4 (got {len(catalog.comparisons)})"
        )

    ids: dict[str, str] = {}
    parents: dict[str, str | None] = {}
    for period in catalog.periods:
        _check_period(period, ids, parents)
    for event in catalog.events:
        _check_event(event, ids, parents)
    for item_id, parent_id in parents.items():
        if parent_id is not None and parent_id not in ids:
            raise SeedError(f"{item_id}: parent_id {parent_id} is not in the catalog")
    _assert_acyclic(parents)

    preset_ids: set[str] = set()
    for preset in catalog.presets:
        _check_preset(preset, preset_ids)

    comparison_ids: set[str] = set()
    for comparison in catalog.comparisons:
        _check_comparison(comparison, comparison_ids, ids)


async def seed_catalog(session: AsyncSession, catalog: Catalog | None = None) -> dict[str, int]:
    selected = catalog or build_catalog()
    validate_catalog(selected)
    for period in selected.periods:
        await _upsert(session, Period, _period_row(period))
    for event in selected.events:
        await _upsert(session, Event, _event_row(event))
    for preset in selected.presets:
        await _upsert(session, Preset, _preset_row(preset))
    for comparison in selected.comparisons:
        await _upsert(session, Comparison, _comparison_row(comparison))
    return {
        "periods": len(selected.periods),
        "events": len(selected.events),
        "presets": len(selected.presets),
        "comparisons": len(selected.comparisons),
    }


async def run_seed() -> dict[str, int]:
    settings = Settings.from_env()
    engine = create_async_engine(settings.database_url)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with factory() as session:
            counts = await seed_catalog(session)
            await session.commit()
            return counts
    finally:
        await engine.dispose()


def main() -> None:
    try:
        counts = asyncio.run(run_seed())
    except Exception as exc:
        print(f"seed failed: {exc.__class__.__name__}: {_public_message(exc)}", file=sys.stderr)
        raise SystemExit(1) from exc
    print(
        "seeded "
        f"{counts['periods']} periods, {counts['events']} events, "
        f"{counts['presets']} presets, {counts['comparisons']} comparisons"
    )


def _public_message(exc: Exception) -> str:
    text = str(exc)
    if "://" in text:
        return "database connection failed. Check DATABASE_URL and that migrations have been applied."
    return text


def _check_period(period: PeriodSeed, ids: dict[str, str], parents: dict[str, str | None]) -> None:
    _check_common(
        item_id=period.id,
        title=period.title,
        summary=period.summary,
        start_bp=period.start_bp,
        end_bp=period.end_bp,
        precision=period.precision,
        uncertainty_years=period.uncertainty_years,
        scale_level=period.scale_level,
        significance_tier=period.significance_tier,
        track_id=period.track_id,
        pack_ids=period.pack_ids,
        sources=period.sources,
        status=period.status,
        parent_id=period.parent_id,
        kind="period",
    )
    if period.start_bp == period.end_bp:
        raise SeedError(f"{period.id}: a period must have a duration")
    _claim_id(ids, period.id, parents, period.parent_id)


def _check_event(event: EventSeed, ids: dict[str, str], parents: dict[str, str | None]) -> None:
    _check_common(
        item_id=event.id,
        title=event.title,
        summary=event.summary,
        start_bp=event.start_bp,
        end_bp=event.end_bp,
        precision=event.precision,
        uncertainty_years=event.uncertainty_years,
        scale_level=event.scale_level,
        significance_tier=event.significance_tier,
        track_id=event.track_id,
        pack_ids=event.pack_ids,
        sources=event.sources,
        status=event.status,
        parent_id=event.parent_id,
        kind="event",
    )
    if not event.domain or not event.region:
        raise SeedError(f"{event.id}: domain and region are required")
    _claim_id(ids, event.id, parents, event.parent_id)


def _check_common(
    *,
    item_id: str,
    title: str,
    summary: str,
    start_bp: float,
    end_bp: float,
    precision: str,
    uncertainty_years: float,
    scale_level: int,
    significance_tier: int,
    track_id: str,
    pack_ids: tuple[str, ...],
    sources: tuple[dict[str, str], ...],
    status: str,
    parent_id: str | None,
    kind: str,
) -> None:
    _slug(item_id, item_id)
    if not title or not summary:
        raise SeedError(f"{item_id}: title and summary are required")
    if start_bp < end_bp:
        raise SeedError(f"{item_id}: start_bp is later than end_bp")
    if kind == "event" and start_bp < end_bp:
        raise SeedError(f"{item_id}: event time is reversed")
    if precision not in PRECISIONS:
        raise SeedError(f"{item_id}: unknown precision {precision}")
    if uncertainty_years < 0 or scale_level < 0:
        raise SeedError(f"{item_id}: uncertainty and scale_level must be >= 0")
    if significance_tier < 1 or significance_tier > 5:
        raise SeedError(f"{item_id}: significance_tier must be 1–5")
    if track_id not in TRACKS:
        raise SeedError(f"{item_id}: unknown track_id {track_id}")
    require_color_token(TRACKS[track_id].color_token)
    if status != "canonical":
        raise SeedError(f"{item_id}: seed rows are canonical; staged is for later ingestion")
    if parent_id is not None:
        _slug(parent_id, f"{item_id} parent")
        if parent_id == item_id:
            raise SeedError(f"{item_id}: parent_id cannot be the item itself")
    if len(set(pack_ids)) != len(pack_ids) or not pack_ids:
        raise SeedError(f"{item_id}: pack_ids must be a non-empty unique list of slugs")
    for pack_id in pack_ids:
        _slug(pack_id, f"{item_id} pack")
    if not sources:
        raise SeedError(f"{item_id}: at least one source is required")
    for source in sources:
        if not source.get("title"):
            raise SeedError(f"{item_id}: a source is missing a title")
        url = source.get("url")
        if url and not url.startswith("https://"):
            raise SeedError(f"{item_id}: source urls must be https")


def _check_preset(preset: PresetSeed, seen: set[str]) -> None:
    _slug(preset.id, preset.id)
    if preset.id in seen:
        raise SeedError(f"duplicate preset id {preset.id}")
    seen.add(preset.id)
    if preset.start_bp <= preset.end_bp:
        raise SeedError(f"{preset.id}: preset window is not open")
    if preset.scale_mode not in {"linear", "log"}:
        raise SeedError(f"{preset.id}: scale_mode must be linear or log")
    if preset.focus_bp is not None and not (
        preset.end_bp <= preset.focus_bp <= preset.start_bp
    ):
        raise SeedError(f"{preset.id}: focus_bp is outside the window")
    for pack_id in preset.pack_ids:
        _slug(pack_id, f"{preset.id} pack")


def _check_comparison(
    comparison: ComparisonSeed, seen: set[str], item_ids: dict[str, str]
) -> None:
    _slug(comparison.id, comparison.id)
    if comparison.id in seen:
        raise SeedError(f"duplicate comparison id {comparison.id}")
    seen.add(comparison.id)
    if len(comparison.spans) < 2:
        raise SeedError(f"{comparison.id}: a comparison needs two spans")
    if not comparison.label or not comparison.note:
        raise SeedError(f"{comparison.id}: label and note are required")
    for span in comparison.spans:
        start = float(span["start_bp"])
        end = float(span["end_bp"])
        if start <= end:
            raise SeedError(f"{comparison.id}: comparison spans need a duration")
        item_list = list(span.get("item_ids") or [])
        if not item_list or len(set(item_list)) != len(item_list):
            raise SeedError(f"{comparison.id}: each span needs unique item_ids")
        for item_id in item_list:
            if item_id not in item_ids:
                raise SeedError(f"{comparison.id}: unknown item_id {item_id}")


def _claim_id(
    ids: dict[str, str], item_id: str, parents: dict[str, str | None], parent_id: str | None
) -> None:
    if item_id in ids:
        raise SeedError(f"duplicate id {item_id}")
    ids[item_id] = item_id
    parents[item_id] = parent_id


def _assert_acyclic(parents: dict[str, str | None]) -> None:
    for start, parent in parents.items():
        seen: set[str] = set()
        current = parent
        while current is not None:
            if current in seen or current == start:
                raise SeedError(f"parent cycle involving {start}")
            seen.add(current)
            current = parents.get(current)


def _slug(value: str, label: str) -> None:
    if SLUG.fullmatch(value) is None:
        raise SeedError(f"{label} must be a slug, got {value!r}")


def _period_row(period: PeriodSeed) -> dict:
    return {
        "id": period.id,
        "title": period.title,
        "summary": period.summary,
        "system": period.system,
        "spatial_scope": period.spatial_scope,
        "parent_id": period.parent_id,
        "scale_level": period.scale_level,
        "pack_ids": list(period.pack_ids),
        "start_bp": period.start_bp,
        "end_bp": period.end_bp,
        "uncertainty_years": period.uncertainty_years,
        "precision": period.precision,
        "significance_tier": period.significance_tier,
        "sources": [dict(source) for source in period.sources],
        "status": period.status,
        "track_id": period.track_id,
        "perspective_notes": period.perspective_notes,
        "aliases": list(period.aliases) or None,
        "tags": list(period.tags) or None,
        "min_span_bp": period.min_span_bp,
        "max_span_bp": period.max_span_bp,
    }


def _event_row(event: EventSeed) -> dict:
    return {
        "id": event.id,
        "title": event.title,
        "summary": event.summary,
        "domain": event.domain,
        "region": event.region,
        "parent_id": event.parent_id,
        "scale_level": event.scale_level,
        "pack_ids": list(event.pack_ids),
        "start_bp": event.start_bp,
        "end_bp": event.end_bp,
        "uncertainty_years": event.uncertainty_years,
        "precision": event.precision,
        "significance_tier": event.significance_tier,
        "sources": [dict(source) for source in event.sources],
        "status": event.status,
        "track_id": event.track_id,
        "perspective_notes": event.perspective_notes,
        "aliases": list(event.aliases) or None,
        "tags": list(event.tags) or None,
        "min_span_bp": event.min_span_bp,
        "max_span_bp": event.max_span_bp,
    }


def _preset_row(preset: PresetSeed) -> dict:
    return {
        "id": preset.id,
        "title": preset.title,
        "summary": preset.summary,
        "start_bp": preset.start_bp,
        "end_bp": preset.end_bp,
        "scale_mode": preset.scale_mode,
        "focus_bp": preset.focus_bp,
        "pack_ids": list(preset.pack_ids),
    }


def _comparison_row(comparison: ComparisonSeed) -> dict:
    return {
        "id": comparison.id,
        "label": comparison.label,
        "note": comparison.note,
        "spans": [dict(span) for span in comparison.spans],
    }


async def _upsert(session: AsyncSession, model, row: dict) -> None:
    stmt = pg_insert(model).values(**row)
    excluded = stmt.excluded
    updates = {key: excluded[key] for key in row if key != "id"}
    await session.execute(
        stmt.on_conflict_do_update(index_elements=[model.id], set_=updates)
    )


if __name__ == "__main__":
    main()

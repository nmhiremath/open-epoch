"""Load canonical rows for a viewport and hand them to the scene composer."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from open_epoch_api.scene import (
    ComparisonRecord,
    ItemRecord,
    compose_scene,
    max_significance_tier,
)
from open_epoch_api.tables import Comparison, Event, Period, Preset


def normalize_packs(packs: list[str] | None) -> list[str] | None:
    if not packs:
        return None
    return list(packs)


async def scene_for_viewport(
    session: AsyncSession,
    *,
    start_bp: float,
    end_bp: float,
    scale_mode: str,
    packs: list[str] | None,
) -> dict:
    selected = normalize_packs(packs)
    span = start_bp - end_bp
    tier = max_significance_tier(span) if span > 0 else 5
    items = await _items(
        session, start_bp=start_bp, end_bp=end_bp, max_tier=tier, packs=selected
    )
    comparisons = await _comparisons(session)
    return compose_scene(
        start_bp=start_bp,
        end_bp=end_bp,
        scale_mode=scale_mode,
        packs=selected,
        items=items,
        comparisons=comparisons,
    )


async def _items(
    session: AsyncSession,
    *,
    start_bp: float,
    end_bp: float,
    max_tier: int,
    packs: list[str] | None,
) -> list[ItemRecord]:
    period_rows = await session.scalars(_filtered(Period, start_bp, end_bp, max_tier, packs))
    event_rows = await session.scalars(_filtered(Event, start_bp, end_bp, max_tier, packs))
    records = [_period(row) for row in period_rows]
    records.extend(_event(row) for row in event_rows)
    return records


def _filtered(model, start_bp: float, end_bp: float, max_tier: int, packs: list[str] | None):
    stmt = select(model).where(
        model.status == "canonical",
        model.end_bp <= start_bp,
        model.start_bp >= end_bp,
        model.significance_tier <= max_tier,
    )
    if packs:
        stmt = stmt.where(model.pack_ids.overlap(packs))
    return stmt


def _shared(row, *, kind: str, system: str, spatial_scope: str) -> ItemRecord:
    return ItemRecord(
        id=row.id,
        kind=kind,
        track_id=row.track_id,
        title=row.title,
        summary=row.summary,
        start_bp=float(row.start_bp),
        end_bp=float(row.end_bp),
        precision=row.precision,
        uncertainty_years=float(row.uncertainty_years),
        system=system,
        spatial_scope=spatial_scope,
        parent_id=row.parent_id,
        scale_level=int(row.scale_level),
        pack_ids=list(row.pack_ids or []),
        significance_tier=int(row.significance_tier),
        status=row.status,
        sources=list(row.sources) if row.sources else None,
        perspective_notes=row.perspective_notes,
        aliases=list(row.aliases) if row.aliases else None,
        tags=list(row.tags) if row.tags else None,
        min_span_bp=None if row.min_span_bp is None else float(row.min_span_bp),
        max_span_bp=None if row.max_span_bp is None else float(row.max_span_bp),
    )


def _period(row: Period) -> ItemRecord:
    return _shared(row, kind="period", system=row.system, spatial_scope=row.spatial_scope)


def _event(row: Event) -> ItemRecord:
    return _shared(row, kind="event", system=row.domain, spatial_scope=row.region)


async def _comparisons(session: AsyncSession) -> list[ComparisonRecord]:
    rows = await session.scalars(select(Comparison).order_by(Comparison.id))
    return [
        ComparisonRecord(id=row.id, label=row.label, note=row.note, spans=list(row.spans))
        for row in rows
    ]


async def list_presets(session: AsyncSession) -> list[Preset]:
    rows = await session.scalars(select(Preset).order_by(Preset.id))
    return list(rows)


async def list_comparisons(session: AsyncSession) -> list[Comparison]:
    rows = await session.scalars(select(Comparison).order_by(Comparison.id))
    return list(rows)

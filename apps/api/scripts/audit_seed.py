#!/usr/bin/env python3
"""Anti-bias and EpochSpec audit for the curated seed.

Validates every period, event, preset, comparison, and the SceneSpec views
built from them. Prints counts by era bucket and by human region. Exits 1
when a deep-time era or a major human region is below its minimum, when
Europe/Western entries exceed 30 percent of regionally assigned human-history
rows, or when schema, duplicate, or regional-age checks fail.
"""

from __future__ import annotations

import sys
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "apps" / "api" / "src"))
sys.path.insert(0, str(ROOT / "packages" / "spec" / "python"))

from open_epoch_api.paths import ensure_epochspec_importable

ensure_epochspec_importable()

from epochspec.models import SceneItem
from pydantic import ValidationError

from open_epoch_api.scene import (
    ComparisonRecord,
    ItemRecord,
    SceneBuildError,
    _item_payload,
    compose_scene,
    max_significance_tier,
)
from open_epoch_api.seed import SeedError, validate_catalog
from open_epoch_api.seed_data import Catalog, EventSeed, PeriodSeed, build_catalog

ERA_ORDER = (
    "Cosmic",
    "Geologic/Pre-Cambrian",
    "Paleozoic/Mesozoic/Cenozoic Life",
    "Prehistory/Ancient",
    "Post-Classical/Early Modern",
    "Modern",
)

REGION_ORDER = (
    "South Asia",
    "East Asia",
    "MENA",
    "Sub-Saharan Africa",
    "Europe",
    "Americas",
    "Oceania",
)

# Floors are the acceptance bar for this catalog, not a claim about the past.
ERA_MINIMUM = {
    "Cosmic": 6,
    "Geologic/Pre-Cambrian": 8,
    "Paleozoic/Mesozoic/Cenozoic Life": 12,
    "Prehistory/Ancient": 15,
    "Post-Classical/Early Modern": 10,
    "Modern": 8,
}
REGION_MINIMUM = 6
EUROPE_SHARE_MAX = 0.30
ANCHOR_MIN = 120
ANCHOR_MAX = 150

# Midpoint at or before ~600 CE is ancient. Midpoint at or before ~1750 CE
# is post-classical / early modern. Later midpoints are modern.
ANCIENT_MIDPOINT_BP = 1_400
MODERN_MIDPOINT_BP = 250
CAMBRIAN_BASE_BP = 538_800_000
SOLAR_SYSTEM_BP = 4_560_000_000

HUMAN_SYSTEMS = frozenset({"historical", "archaeological"})
COSMIC_SYSTEMS = frozenset({"cosmological", "cosmology"})
GEO_SYSTEMS = frozenset({"geologic", "ics-geologic", "biological", "planetary"})
AGE_TAGS = ("stone-age", "bronze-age", "iron-age")
BARE_AGE_TITLES = frozenset({"stone age", "bronze age", "iron age", "neolithic"})

GENERIC_SCOPES = frozenset(
    {
        "earth",
        "solar system",
        "observable universe",
        "multiple regions",
        "atlantic world",
        "world",
        "global",
    }
)

# Longer patterns are tried by length, so "northeast africa" beats "east africa".
REGION_PATTERNS: tuple[tuple[str, str], ...] = (
    ("MENA", "northeast africa"),
    ("MENA", "north africa"),
    ("MENA", "near east"),
    ("MENA", "middle east"),
    ("MENA", "mesopotamia"),
    ("MENA", "levant"),
    ("MENA", "persia"),
    ("MENA", "anatolia"),
    ("MENA", "maghreb"),
    ("Sub-Saharan Africa", "sub-saharan"),
    ("Sub-Saharan Africa", "west africa"),
    ("Sub-Saharan Africa", "southern africa"),
    ("Sub-Saharan Africa", "east africa"),
    ("Sub-Saharan Africa", "horn of africa"),
    ("Sub-Saharan Africa", "central africa"),
    ("Sub-Saharan Africa", "sahel"),
    ("South Asia", "south asia"),
    ("South Asia", "indian subcontinent"),
    ("East Asia", "east asia"),
    ("Europe", "eastern mediterranean"),
    ("Europe", "northwestern europe"),
    ("Europe", "northern europe"),
    ("Europe", "western europe"),
    ("Europe", "mediterranean"),
    ("Europe", "europe"),
    ("Europe", "greece"),
    ("Americas", "mesoamerica"),
    ("Americas", "north america"),
    ("Americas", "south america"),
    ("Americas", "caribbean"),
    ("Americas", "andes"),
    ("Oceania", "near oceania"),
    ("Oceania", "oceania"),
    ("Oceania", "australia"),
    ("Oceania", "aotearoa"),
    ("Oceania", "polynesia"),
    ("Oceania", "rapa nui"),
    ("Oceania", "sahul"),
)


@dataclass
class AuditReport:
    anchor_count: int
    period_count: int
    event_count: int
    preset_count: int
    comparison_count: int
    era_counts: Counter
    region_counts: Counter
    regional_human_count: int
    europe_count: int
    scene_count: int
    errors: list[str] = field(default_factory=list)

    @property
    def europe_share(self) -> float:
        if self.regional_human_count == 0:
            return 1.0
        return self.europe_count / self.regional_human_count

    @property
    def text(self) -> str:
        return format_report(self)


def era_bucket(item: ItemRecord) -> str:
    """One deep-time or human bucket for a canonical row."""
    if item.system in HUMAN_SYSTEMS:
        midpoint = (item.start_bp + item.end_bp) / 2
        if midpoint >= ANCIENT_MIDPOINT_BP:
            return "Prehistory/Ancient"
        if midpoint >= MODERN_MIDPOINT_BP:
            return "Post-Classical/Early Modern"
        return "Modern"
    if item.system in COSMIC_SYSTEMS or item.track_id == "cosmos":
        return "Cosmic"
    if item.system == "planetary" and item.start_bp >= SOLAR_SYSTEM_BP:
        return "Cosmic"
    if item.system in GEO_SYSTEMS and item.end_bp >= CAMBRIAN_BASE_BP:
        return "Geologic/Pre-Cambrian"
    if item.system in GEO_SYSTEMS:
        return "Paleozoic/Mesozoic/Cenozoic Life"
    raise ValueError(f"{item.id}: no era bucket for system {item.system!r}")


def human_region(spatial_scope: str) -> str | None:
    """Map a human spatial_scope onto one of the seven regions, or None."""
    text = spatial_scope.casefold().strip()
    if text in GENERIC_SCOPES:
        return None
    best_region: str | None = None
    best_length = -1
    for region, pattern in REGION_PATTERNS:
        if pattern in text and len(pattern) > best_length:
            best_region = region
            best_length = len(pattern)
    return best_region


def regional_age_errors(items: list[ItemRecord]) -> list[str]:
    """Bronze, iron, and stone ages must be regional and must not share a scope."""
    found: list[str] = []
    for item in items:
        title = " ".join(item.title.casefold().split())
        if title in BARE_AGE_TITLES:
            found.append(
                f"{item.id}: title {item.title!r} is a global age name. "
                "Name the region in the title."
            )
        scope = item.spatial_scope.casefold().strip()
        if (
            human_region(item.spatial_scope) is None
            and item.system in HUMAN_SYSTEMS
            and scope not in GENERIC_SCOPES
        ):
            found.append(
                f"{item.id}: human spatial_scope {item.spatial_scope!r} "
                "does not map to a major region"
            )
    for tag in AGE_TAGS:
        tagged = [item for item in items if tag in (item.tags or [])]
        seen: dict[str, str] = {}
        for item in tagged:
            scope = item.spatial_scope.casefold().strip()
            if scope in GENERIC_SCOPES:
                found.append(
                    f"{item.id}: {tag} uses a global spatial_scope {item.spatial_scope!r}"
                )
                continue
            previous = seen.get(scope)
            if previous is not None:
                found.append(
                    f"{item.id}: {tag} shares spatial_scope {item.spatial_scope!r} with {previous}"
                )
            else:
                seen[scope] = item.id
    return found


def audit_catalog(catalog: Catalog) -> AuditReport:
    items = _records(catalog)
    errors: list[str] = []
    try:
        validate_catalog(catalog)
    except SeedError as exc:
        errors.append(str(exc))

    errors.extend(_duplicate_errors(catalog))
    errors.extend(_source_errors(items))
    errors.extend(regional_age_errors(items))
    errors.extend(_status_errors(items))

    era_counts: Counter = Counter()
    for item in items:
        try:
            era_counts[era_bucket(item)] += 1
        except ValueError as exc:
            errors.append(str(exc))
    for era in ERA_ORDER:
        count = era_counts[era]
        minimum = ERA_MINIMUM[era]
        if count < minimum:
            errors.append(f"{era}: {count} rows, minimum is {minimum}")

    region_counts: Counter = Counter()
    regional_human = 0
    for item in items:
        if item.system not in HUMAN_SYSTEMS:
            continue
        region = human_region(item.spatial_scope)
        if region is None:
            continue
        regional_human += 1
        region_counts[region] += 1
    for region in REGION_ORDER:
        count = region_counts[region]
        if count < REGION_MINIMUM:
            errors.append(f"{region}: {count} human-history rows, minimum is {REGION_MINIMUM}")
    europe = region_counts["Europe"]
    if regional_human == 0 or europe / regional_human > EUROPE_SHARE_MAX:
        share = 0 if regional_human == 0 else europe / regional_human
        errors.append(
            f"Europe/Western share is {europe}/{regional_human} ({share:.1%}), "
            f"above the {EUROPE_SHARE_MAX:.0%} cap"
        )

    scene_count = 0
    scene_errors, built = _scene_errors(catalog, items)
    errors.extend(scene_errors)
    scene_count = built

    return AuditReport(
        anchor_count=len(items),
        period_count=len(catalog.periods),
        event_count=len(catalog.events),
        preset_count=len(catalog.presets),
        comparison_count=len(catalog.comparisons),
        era_counts=era_counts,
        region_counts=region_counts,
        regional_human_count=regional_human,
        europe_count=europe,
        scene_count=scene_count,
        errors=errors,
    )


def format_report(report: AuditReport) -> str:
    lines = [
        "Seed audit",
        f"  periods        {report.period_count:4d}",
        f"  events         {report.event_count:4d}",
        f"  anchors        {report.anchor_count:4d}   allowed {ANCHOR_MIN}–{ANCHOR_MAX}",
        f"  presets        {report.preset_count:4d}",
        f"  comparisons    {report.comparison_count:4d}",
        f"  scene views    {report.scene_count:4d}",
        "",
        f"{'era':<40} {'count':>6} {'min':>6}  status",
    ]
    for era in ERA_ORDER:
        count = report.era_counts[era]
        minimum = ERA_MINIMUM[era]
        status = "ok" if count >= minimum else "LOW"
        lines.append(f"{era:<40} {count:6d} {minimum:6d}  {status}")
    lines.append("")
    lines.append(f"{'human region':<40} {'count':>6} {'min':>6}  status")
    for region in REGION_ORDER:
        count = report.region_counts[region]
        status = "ok" if count >= REGION_MINIMUM else "LOW"
        lines.append(f"{region:<40} {count:6d} {REGION_MINIMUM:6d}  {status}")
    share = report.europe_share
    cap_status = "ok" if share <= EUROPE_SHARE_MAX else "HIGH"
    lines.append("")
    lines.append(
        "Europe/Western share of regionally assigned human entries: "
        f"{report.europe_count}/{report.regional_human_count} "
        f"({share:.1%}), cap {EUROPE_SHARE_MAX:.0%}  {cap_status}"
    )
    return "\n".join(lines)


def main() -> int:
    report = audit_catalog(build_catalog())
    print(report.text)
    if report.errors:
        print(f"\n{len(report.errors)} error(s):", file=sys.stderr)
        for error in report.errors:
            print(f"  - {error}", file=sys.stderr)
        return 1
    print("\naudit passed")
    return 0


def _records(catalog: Catalog) -> list[ItemRecord]:
    rows = [_period_record(period) for period in catalog.periods]
    rows.extend(_event_record(event) for event in catalog.events)
    return rows


def _period_record(period: PeriodSeed) -> ItemRecord:
    return ItemRecord(
        id=period.id,
        kind="period",
        track_id=period.track_id,
        title=period.title,
        summary=period.summary,
        start_bp=float(period.start_bp),
        end_bp=float(period.end_bp),
        precision=period.precision,
        uncertainty_years=float(period.uncertainty_years),
        system=period.system,
        spatial_scope=period.spatial_scope,
        parent_id=period.parent_id,
        scale_level=period.scale_level,
        pack_ids=list(period.pack_ids),
        significance_tier=period.significance_tier,
        status=period.status,
        sources=[dict(source) for source in period.sources],
        perspective_notes=period.perspective_notes,
        aliases=_opt(period.aliases),
        tags=_opt(period.tags),
        min_span_bp=period.min_span_bp,
        max_span_bp=period.max_span_bp,
    )


def _event_record(event: EventSeed) -> ItemRecord:
    return ItemRecord(
        id=event.id,
        kind="event",
        track_id=event.track_id,
        title=event.title,
        summary=event.summary,
        start_bp=float(event.start_bp),
        end_bp=float(event.end_bp),
        precision=event.precision,
        uncertainty_years=float(event.uncertainty_years),
        system=event.domain,
        spatial_scope=event.region,
        parent_id=event.parent_id,
        scale_level=event.scale_level,
        pack_ids=list(event.pack_ids),
        significance_tier=event.significance_tier,
        status=event.status,
        sources=[dict(source) for source in event.sources],
        perspective_notes=event.perspective_notes,
        aliases=_opt(event.aliases),
        tags=_opt(event.tags),
        min_span_bp=event.min_span_bp,
        max_span_bp=event.max_span_bp,
    )


def _opt(values: tuple[str, ...]) -> list[str] | None:
    return list(values) if values else None


def _norm_title(title: str) -> str:
    return " ".join(title.casefold().split())


def _duplicate_errors(catalog: Catalog) -> list[str]:
    found: list[str] = []
    slugs: dict[str, str] = {}
    for kind, values in (
        ("period", [period.id for period in catalog.periods]),
        ("event", [event.id for event in catalog.events]),
        ("preset", [preset.id for preset in catalog.presets]),
        ("comparison", [comparison.id for comparison in catalog.comparisons]),
    ):
        for value in values:
            previous = slugs.get(value)
            if previous is not None:
                found.append(f"duplicate slug {value} ({previous} and {kind})")
            else:
                slugs[value] = kind
    titles: dict[str, str] = {}
    labeled = [(period.id, period.title) for period in catalog.periods]
    labeled.extend((event.id, event.title) for event in catalog.events)
    for item_id, title in labeled:
        key = _norm_title(title)
        previous = titles.get(key)
        if previous is not None:
            found.append(f"duplicate title {title!r} on {previous} and {item_id}")
        else:
            titles[key] = item_id
    return found


def _source_errors(items: list[ItemRecord]) -> list[str]:
    found: list[str] = []
    for item in items:
        sources = item.sources or []
        if not sources:
            found.append(f"{item.id}: missing source")
            continue
        has_https = False
        for source in sources:
            if not source.get("title"):
                found.append(f"{item.id}: source is missing a title")
            url = source.get("url")
            if url:
                if not str(url).startswith("https://"):
                    found.append(f"{item.id}: source url must be https")
                else:
                    has_https = True
            elif not source.get("citation"):
                found.append(f"{item.id}: source needs a url or a citation")
        if not has_https:
            found.append(f"{item.id}: needs at least one https source url")
    return found


def _status_errors(items: list[ItemRecord]) -> list[str]:
    return [
        f"{item.id}: seed status must be canonical, got {item.status}"
        for item in items
        if item.status != "canonical"
    ]


def _scene_errors(catalog: Catalog, items: list[ItemRecord]) -> tuple[list[str], int]:
    found: list[str] = []
    for item in items:
        try:
            SceneItem.model_validate(_item_payload(item))
        except ValidationError as exc:
            found.append(f"{item.id}: EpochSpec item rejected: {exc}")
    comparisons = [
        ComparisonRecord(
            id=comparison.id,
            label=comparison.label,
            note=comparison.note,
            spans=[dict(span) for span in comparison.spans],
        )
        for comparison in catalog.comparisons
    ]
    built = 0
    if _compose(
        found,
        "full-catalog",
        items,
        comparisons,
        start_bp=14_000_000_000,
        end_bp=0,
        scale_mode="log",
        packs=None,
    ):
        built += 1
    for preset in catalog.presets:
        window = _in_window(items, preset.start_bp, preset.end_bp, None)
        if _compose(
            found,
            f"preset:{preset.id}",
            window,
            comparisons,
            start_bp=preset.start_bp,
            end_bp=preset.end_bp,
            scale_mode=preset.scale_mode,
            packs=None,
        ):
            built += 1
        if preset.pack_ids:
            packed = _in_window(items, preset.start_bp, preset.end_bp, preset.pack_ids)
            if not packed:
                found.append(f"{preset.id}: pack filter returns no canonical items")
                continue
            if _compose(
                found,
                f"preset:{preset.id}:packs",
                packed,
                comparisons,
                start_bp=preset.start_bp,
                end_bp=preset.end_bp,
                scale_mode=preset.scale_mode,
                packs=list(preset.pack_ids),
            ):
                built += 1
    return found, built


def _compose(
    found: list[str],
    label: str,
    items: list[ItemRecord],
    comparisons: list[ComparisonRecord],
    *,
    start_bp: float,
    end_bp: float,
    scale_mode: str,
    packs: list[str] | None,
) -> bool:
    try:
        compose_scene(
            start_bp=start_bp,
            end_bp=end_bp,
            scale_mode=scale_mode,
            packs=packs,
            items=items,
            comparisons=comparisons,
            generated_at="2000-01-01T00:00:00Z",
        )
    except SceneBuildError as exc:
        found.append(f"{label}: SceneSpec rejected: {exc}")
        return False
    return True


def _in_window(
    items: list[ItemRecord],
    start_bp: float,
    end_bp: float,
    packs: tuple[str, ...] | None,
) -> list[ItemRecord]:
    span = start_bp - end_bp
    tier = max_significance_tier(span) if span > 0 else 5
    selected = set(packs or ())
    kept: list[ItemRecord] = []
    for item in items:
        if item.status != "canonical":
            continue
        if item.end_bp > start_bp or item.start_bp < end_bp:
            continue
        if item.significance_tier > tier:
            continue
        if selected and selected.isdisjoint(item.pack_ids):
            continue
        kept.append(item)
    return kept


if __name__ == "__main__":
    raise SystemExit(main())

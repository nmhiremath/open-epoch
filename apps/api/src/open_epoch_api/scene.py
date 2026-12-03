"""Compose a viewport into an EpochSpec v1 scene.

The database stores periods and events. This module is the only place that
turns those rows into a SceneSpec. GraphQL returns that document as-is
(snake_case). It does not invent a second shape.

Server culling follows ADR 001. ``min_span_bp`` and ``max_span_bp`` are copied
through for the client; they are not a second server filter.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone
from functools import lru_cache

from jsonschema import Draft202012Validator

from open_epoch_api.paths import ensure_epochspec_importable, repo_root

ensure_epochspec_importable()

from epochspec.models import SceneSpec  # noqa: E402

from open_epoch_api.tokens import TRACKS, require_color_token  # noqa: E402

GENERIC_SCOPES = frozenset(
    {"Earth", "Solar System", "observable universe", "multiple regions"}
)


class SceneBuildError(ValueError):
    """The viewport cannot be served as a valid EpochSpec scene."""


@dataclass(frozen=True)
class ItemRecord:
    id: str
    kind: str
    track_id: str
    title: str
    summary: str
    start_bp: float
    end_bp: float
    precision: str
    uncertainty_years: float
    system: str
    spatial_scope: str
    parent_id: str | None
    scale_level: int
    pack_ids: list[str]
    significance_tier: int
    status: str
    sources: list[dict] | None = None
    perspective_notes: str | None = None
    aliases: list[str] | None = None
    tags: list[str] | None = None
    min_span_bp: float | None = None
    max_span_bp: float | None = None


@dataclass(frozen=True)
class ComparisonRecord:
    id: str
    label: str
    note: str
    spans: list[dict]


def max_significance_tier(span: float) -> int:
    """ADR 001 cull. The span is viewport start_bp minus end_bp, in years."""
    if span > 1_000_000_000:
        return 1
    if span > 1_000_000:
        return 2
    if span > 10_000:
        return 3
    if span > 100:
        return 4
    return 5


def compose_scene(
    *,
    start_bp: float,
    end_bp: float,
    scale_mode: str,
    packs: list[str] | None,
    items: list[ItemRecord],
    comparisons: list[ComparisonRecord],
    generated_at: str | None = None,
) -> dict:
    if scale_mode not in {"linear", "log"}:
        raise SceneBuildError("scale_mode must be linear or log")
    if start_bp <= end_bp:
        raise SceneBuildError("viewport start_bp must be greater than end_bp")
    if not items:
        raise SceneBuildError(
            "No canonical items fall in this viewport after significance culling and pack filters."
        )

    span = start_bp - end_bp
    visible = _drop_missing_parents(items)
    tracks = _tracks_for(visible)
    payloads = [_item_payload(item) for item in _sorted_items(visible)]
    overlays = _overlays_for(visible, comparisons)
    suggestions = _suggestions_for(visible, span)
    warning = _coverage_warning(visible, span)
    bias = _bias_notes(visible)

    meta: dict = {
        "query": _query_line(start_bp, end_bp, scale_mode, packs),
        "generated_at": generated_at or _now(),
        "scale_units": "years_before_2000ce",
    }
    if bias:
        meta["bias_audit_notes"] = bias
    if warning:
        meta["coverage_warning"] = warning

    document = {
        "version": "1.0",
        "viewport": {
            "start_bp": start_bp,
            "end_bp": end_bp,
            "scale_mode": scale_mode,
        },
        "tracks": tracks,
        "items": payloads,
        "overlays": overlays,
        "suggestions": suggestions,
        "meta": meta,
    }
    return _validate(document)


def _sorted_items(items: list[ItemRecord]) -> list[ItemRecord]:
    return sorted(items, key=lambda item: (-item.start_bp, item.id))


def _drop_missing_parents(items: list[ItemRecord]) -> list[ItemRecord]:
    present = {item.id for item in items}
    kept: list[ItemRecord] = []
    for item in items:
        parent = item.parent_id if item.parent_id in present else None
        if parent == item.parent_id:
            kept.append(item)
            continue
        kept.append(
            ItemRecord(
                **{
                    **item.__dict__,
                    "parent_id": parent,
                }
            )
        )
    return kept


def _tracks_for(items: list[ItemRecord]) -> list[dict]:
    used = {item.track_id for item in items}
    unknown = used - set(TRACKS)
    if unknown:
        names = ", ".join(sorted(unknown))
        raise SceneBuildError(f"unknown track_id: {names}")
    tracks = []
    for track_id in sorted(used, key=lambda key: TRACKS[key].order):
        spec = TRACKS[track_id]
        payload: dict = {
            "id": spec.id,
            "label": spec.label,
            "color_token": require_color_token(spec.color_token),
            "order": spec.order,
        }
        if spec.pack_id:
            payload["pack_id"] = spec.pack_id
        if spec.system:
            payload["system"] = spec.system
        if spec.spatial_scope:
            payload["spatial_scope"] = spec.spatial_scope
        tracks.append(payload)
    return tracks


def _item_payload(item: ItemRecord) -> dict:
    payload: dict = {
        "id": item.id,
        "kind": item.kind,
        "track_id": item.track_id,
        "title": item.title,
        "summary": item.summary,
        "start_bp": item.start_bp,
        "end_bp": item.end_bp,
        "precision": item.precision,
        "uncertainty_years": item.uncertainty_years,
        "system": item.system,
        "spatial_scope": item.spatial_scope,
        "scale_level": item.scale_level,
        "pack_ids": list(item.pack_ids),
        "significance_tier": item.significance_tier,
        "status": item.status,
    }
    optional = {
        "parent_id": item.parent_id,
        "min_span_bp": item.min_span_bp,
        "max_span_bp": item.max_span_bp,
        "sources": item.sources or None,
        "perspective_notes": item.perspective_notes,
        "aliases": item.aliases or None,
        "tags": item.tags or None,
    }
    for key, value in optional.items():
        if value is None or value == []:
            continue
        payload[key] = value
    return payload


def _overlays_for(
    items: list[ItemRecord], comparisons: list[ComparisonRecord]
) -> list[dict]:
    present = {item.id for item in items}
    overlays = []
    for comparison in sorted(comparisons, key=lambda row: row.id):
        referenced: list[str] = []
        spans = []
        for span in comparison.spans:
            item_ids = [str(value) for value in span.get("item_ids") or []]
            referenced.extend(item_ids)
            payload: dict = {
                "start_bp": span["start_bp"],
                "end_bp": span["end_bp"],
            }
            label = span.get("label")
            if label:
                payload["label"] = label
            if item_ids:
                payload["item_ids"] = item_ids
            spans.append(payload)
        if not referenced or any(item_id not in present for item_id in referenced):
            continue
        overlay = {
            "id": comparison.id,
            "kind": "comparison",
            "label": comparison.label,
            "spans": spans,
        }
        if comparison.note:
            overlay["note"] = comparison.note
        overlays.append(overlay)
    return overlays


def _suggestions_for(items: list[ItemRecord], span: float) -> list[dict]:
    present = {item.id for item in items}
    suggestions: list[dict] = []
    if span > 1_000_000_000 and "big-bang" in present:
        suggestions.append(
            {
                "id": "where-is-the-phanerozoic",
                "kind": "question",
                "prompt": (
                    "Where does the whole Phanerozoic — every fossil animal with a shell, "
                    "including us — sit inside the age of the universe?"
                ),
            }
        )
    if "stegosaurus" in present and "tyrannosaurus-rex" in present:
        suggestions.append(
            {
                "id": "which-gap-is-longer",
                "kind": "question",
                "prompt": (
                    "Which gap is longer: the years between Stegosaurus and T. rex, "
                    "or the years between T. rex and you?"
                ),
            }
        )
    if span > 100_000 and "homo-sapiens" in present:
        suggestions.append(
            {
                "id": "holocene-linear",
                "kind": "timeline",
                "prompt": (
                    "Switch to a linear view of the Holocene and read cultivation and writing "
                    "as parallel regional histories, not as one march."
                ),
                "viewport": {
                    "start_bp": 12_000,
                    "end_bp": 0,
                    "scale_mode": "linear",
                    "focus_bp": 5_399,
                },
            }
        )
    if "western-roman-empire" in present or "han-dynasty" in present:
        suggestions.append(
            {
                "id": "rome-beside-han",
                "kind": "timeline",
                "prompt": (
                    "Open a linear view from 300 BCE to 500 CE and set the Western Roman Empire "
                    "beside the Han dynasty. Then ask who else — Aksum, the Olmec horizon — belongs on that line."
                ),
                "viewport": {
                    "start_bp": 2_299,
                    "end_bp": 1_500,
                    "scale_mode": "linear",
                    "focus_bp": 1_775,
                },
            }
        )
    return suggestions


def _named_historical_regions(items: list[ItemRecord]) -> list[str]:
    return sorted(
        {
            item.spatial_scope
            for item in items
            if item.system == "historical" and item.spatial_scope not in GENERIC_SCOPES
        }
    )


def _coverage_warning(items: list[ItemRecord], span: float) -> str | None:
    notes: list[str] = []
    if len(items) < 4 or (span > 1_000_000_000 and len(items) < 12):
        notes.append(
            "Sparse coverage: this viewport is mostly empty after significance culling. "
            "The gaps are part of the record, not missing pixels to fill."
        )
    named = _named_historical_regions(items)
    if len(named) == 1:
        notes.append(
            "Regionally skewed: the only named historical region in this viewport is "
            f"{named[0]}."
        )
    if not notes:
        return None
    return " ".join(notes)


def _bias_notes(items: list[ItemRecord]) -> str | None:
    historical = [item for item in items if item.system == "historical"]
    if not historical:
        return (
            "No historical items are in this viewport. Deep-time anchors are not a "
            "substitute for regional human histories."
        )
    named = _named_historical_regions(items)
    if not named:
        return (
            "Historical items here are multi-regional envelopes. "
            "They are not a sequence that starts in one cradle."
        )
    if len(named) == 1:
        return (
            f"The only named historical region in this viewport is {named[0]}. "
            "Treat that as a gap in the window, not as the human story."
        )
    return (
        "Named historical regions in this viewport: "
        + ", ".join(named)
        + ". A single polity is not a stand-in for the species."
    )


def _query_line(
    start_bp: float, end_bp: float, scale_mode: str, packs: list[str] | None
) -> str:
    pack_text = "all" if not packs else ",".join(packs)
    return (
        f"start_bp={_fmt(start_bp)} end_bp={_fmt(end_bp)} "
        f"scale_mode={scale_mode} packs={pack_text}"
    )


def _fmt(value: float) -> str:
    if float(value).is_integer():
        return str(int(value))
    return repr(float(value))


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


@lru_cache(maxsize=1)
def _validator() -> Draft202012Validator:
    schema = json.loads(
        (repo_root() / "packages" / "spec" / "epochspec.v1.schema.json").read_text(
            encoding="utf-8"
        )
    )
    return Draft202012Validator(schema)


def _validate(document: dict) -> dict:
    try:
        model = SceneSpec.model_validate(document)
    except Exception as exc:
        raise SceneBuildError(f"scene failed the EpochSpec model: {exc}") from exc
    dumped = model.model_dump(mode="json", exclude_none=True)
    errors = sorted(_validator().iter_errors(dumped), key=lambda err: list(err.absolute_path))
    if errors:
        first = errors[0]
        path = "/".join(str(part) for part in first.absolute_path) or "(root)"
        raise SceneBuildError(f"scene failed EpochSpec schema at {path}: {first.message}")
    return dumped

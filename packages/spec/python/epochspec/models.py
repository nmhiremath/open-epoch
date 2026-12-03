"""Pydantic v2 models for EpochSpec v1.

Field names match `epochspec.v1.schema.json`. Structural shape is enforced
again by JSON Schema in `packages/spec/scripts/validate.py`. The checks
below are the cross-field rules JSON Schema does not express: time order,
referential integrity, and the period/event duration rule.
"""

from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

EPOCHSPEC_VERSION: Literal["1.0"] = "1.0"

ScaleMode = Literal["linear", "log"]
Precision = Literal["ga", "ma", "ka", "century", "year", "day"]
ItemKind = Literal["period", "event"]
ItemStatus = Literal["canonical", "staged"]
OverlayKind = Literal["bracket", "comparison"]
SuggestionKind = Literal["question", "timeline"]
ScaleUnits = Literal["years_before_2000ce"]

SLUG = r"^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$"
_SLUG_RE = re.compile(SLUG)


def _require_slugs(values: list[str], label: str) -> list[str]:
    for value in values:
        if _SLUG_RE.fullmatch(value) is None:
            raise ValueError(f"{label} must be a slug, got {value!r}")
    return values


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


def _ordered(start_bp: float, end_bp: float, where: str) -> None:
    if start_bp < end_bp:
        raise ValueError(
            f"{where}: start_bp ({start_bp}) is later than end_bp ({end_bp}). "
            "Larger years-before-2000 is earlier."
        )


class Viewport(_Strict):
    start_bp: float
    end_bp: float
    scale_mode: ScaleMode
    focus_bp: float | None = None

    @model_validator(mode="after")
    def window_is_open(self) -> Viewport:
        if self.start_bp <= self.end_bp:
            raise ValueError("viewport start_bp must be greater than end_bp")
        if self.focus_bp is not None and not (
            self.end_bp <= self.focus_bp <= self.start_bp
        ):
            raise ValueError("viewport focus_bp must lie inside the window")
        return self


class Source(_Strict):
    title: str = Field(min_length=1)
    url: str | None = Field(default=None, min_length=1)
    citation: str | None = Field(default=None, min_length=1)
    perspective: str | None = Field(default=None, min_length=1)


class Track(_Strict):
    id: str = Field(pattern=SLUG)
    label: str = Field(min_length=1)
    color_token: str = Field(pattern=SLUG)
    order: int = Field(ge=0)
    pack_id: str | None = Field(default=None, pattern=SLUG)
    system: str | None = Field(default=None, min_length=1)
    spatial_scope: str | None = Field(default=None, min_length=1)


class SceneItem(_Strict):
    id: str = Field(pattern=SLUG)
    kind: ItemKind
    track_id: str = Field(pattern=SLUG)
    title: str = Field(min_length=1)
    summary: str = Field(min_length=1)
    start_bp: float
    end_bp: float
    precision: Precision
    uncertainty_years: float = Field(ge=0)
    system: str = Field(min_length=1)
    spatial_scope: str = Field(min_length=1)
    parent_id: str | None = Field(default=None, pattern=SLUG)
    scale_level: int = Field(ge=0)
    pack_ids: list[str]
    significance_tier: int = Field(ge=1, le=5)
    min_span_bp: float | None = Field(default=None, ge=0)
    max_span_bp: float | None = Field(default=None, ge=0)
    sources: list[Source] | None = None
    perspective_notes: str | None = Field(default=None, min_length=1)
    aliases: list[str] | None = None
    tags: list[str] | None = None
    status: ItemStatus

    @model_validator(mode="after")
    def time_and_lod(self) -> SceneItem:
        _ordered(self.start_bp, self.end_bp, self.id)
        if self.kind == "period" and self.start_bp == self.end_bp:
            raise ValueError(f"{self.id}: a period must have a duration")
        if (
            self.min_span_bp is not None
            and self.max_span_bp is not None
            and self.min_span_bp > self.max_span_bp
        ):
            raise ValueError(f"{self.id}: min_span_bp is greater than max_span_bp")
        if len(set(self.pack_ids)) != len(self.pack_ids):
            raise ValueError(f"{self.id}: pack_ids must be unique")
        if self.aliases is not None and len(set(self.aliases)) != len(self.aliases):
            raise ValueError(f"{self.id}: aliases must be unique")
        if self.tags is not None and len(set(self.tags)) != len(self.tags):
            raise ValueError(f"{self.id}: tags must be unique")
        if self.parent_id == self.id:
            raise ValueError(f"{self.id}: parent_id cannot be the item itself")
        return self

    @field_validator("pack_ids")
    @classmethod
    def pack_ids_are_slugs(cls, value: list[str]) -> list[str]:
        return _require_slugs(value, "pack_id")


class OverlaySpan(_Strict):
    label: str | None = Field(default=None, min_length=1)
    start_bp: float
    end_bp: float
    item_ids: list[str] | None = None

    @model_validator(mode="after")
    def ordered_span(self) -> OverlaySpan:
        _ordered(self.start_bp, self.end_bp, "overlay span")
        if self.item_ids is not None and len(set(self.item_ids)) != len(self.item_ids):
            raise ValueError("overlay span item_ids must be unique")
        return self

    @field_validator("item_ids")
    @classmethod
    def item_ids_are_slugs(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return value
        return _require_slugs(value, "item_id")


class Overlay(_Strict):
    id: str = Field(pattern=SLUG)
    kind: OverlayKind
    label: str = Field(min_length=1)
    note: str | None = Field(default=None, min_length=1)
    spans: list[OverlaySpan] = Field(min_length=1)

    @model_validator(mode="after")
    def span_count(self) -> Overlay:
        if self.kind == "comparison" and len(self.spans) < 2:
            raise ValueError(f"{self.id}: a comparison needs at least two spans")
        if self.kind == "bracket" and len(self.spans) != 1:
            raise ValueError(f"{self.id}: a bracket has exactly one span")
        if self.kind == "comparison":
            for span in self.spans:
                if span.start_bp == span.end_bp:
                    raise ValueError(f"{self.id}: comparison spans need a duration")
        return self


class Suggestion(_Strict):
    id: str = Field(pattern=SLUG)
    kind: SuggestionKind
    prompt: str = Field(min_length=1)
    viewport: Viewport | None = None

    @model_validator(mode="after")
    def timeline_has_window(self) -> Suggestion:
        if self.kind == "timeline" and self.viewport is None:
            raise ValueError(f"{self.id}: a timeline suggestion needs a viewport")
        return self


class SceneMeta(_Strict):
    query: str | None = Field(default=None, min_length=1)
    generated_at: str = Field(min_length=1)
    scale_units: ScaleUnits
    bias_audit_notes: str | None = Field(default=None, min_length=1)
    coverage_warning: str | None = Field(default=None, min_length=1)


class SceneSpec(_Strict):
    version: Literal["1.0"]
    viewport: Viewport
    tracks: list[Track] = Field(min_length=1)
    items: list[SceneItem] = Field(min_length=1)
    overlays: list[Overlay]
    suggestions: list[Suggestion]
    meta: SceneMeta

    @model_validator(mode="after")
    def references_resolve(self) -> SceneSpec:
        _unique((track.id for track in self.tracks), "track id")
        _unique((track.order for track in self.tracks), "track order")
        _unique((item.id for item in self.items), "item id")
        _unique((overlay.id for overlay in self.overlays), "overlay id")
        _unique((suggestion.id for suggestion in self.suggestions), "suggestion id")

        track_ids = {track.id for track in self.tracks}
        item_ids = {item.id for item in self.items}
        by_id = {item.id: item for item in self.items}

        for item in self.items:
            if item.track_id not in track_ids:
                raise ValueError(f"{item.id}: unknown track_id {item.track_id}")
            if item.parent_id is not None and item.parent_id not in item_ids:
                raise ValueError(f"{item.id}: unknown parent_id {item.parent_id}")
            _assert_no_cycle(item, by_id)

        for overlay in self.overlays:
            for span in overlay.spans:
                for item_id in span.item_ids or []:
                    if item_id not in item_ids:
                        raise ValueError(
                            f"{overlay.id}: unknown item_id {item_id}"
                        )
        return self


def _unique(values, label: str) -> None:
    seen: list[object] = list(values)
    if len(seen) != len(set(seen)):
        raise ValueError(f"duplicate {label}")


def _assert_no_cycle(item: SceneItem, by_id: dict[str, SceneItem]) -> None:
    seen: set[str] = set()
    current = item.parent_id
    while current is not None:
        if current in seen:
            raise ValueError(f"{item.id}: parent_id cycle at {current}")
        seen.add(current)
        parent = by_id.get(current)
        if parent is None:
            return
        current = parent.parent_id

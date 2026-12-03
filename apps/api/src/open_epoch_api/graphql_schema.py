"""Strawberry schema.

Query arguments are camelCase at the edge (``startBp``, ``scaleMode``).
``scene`` returns the EpochSpec v1 document itself, snake_case, so a response
can be validated against ``epochspec.v1.schema.json`` without a second mapping.
"""

from __future__ import annotations

from enum import Enum

import strawberry
from graphql import GraphQLError
from sqlalchemy.ext.asyncio import AsyncSession
from strawberry.scalars import JSON

from open_epoch_api.repository import list_comparisons, list_presets, scene_for_viewport
from open_epoch_api.scene import SceneBuildError


@strawberry.enum(
    description="linear preserves duration as length. log keeps many orders of magnitude on one axis."
)
class ScaleMode(Enum):
    LINEAR = "linear"
    LOG = "log"


@strawberry.type
class ComparisonSpanType:
    label: str | None
    start_bp: float
    end_bp: float
    item_ids: list[str]


@strawberry.type
class ComparisonType:
    id: str
    label: str
    note: str
    spans: list[ComparisonSpanType]


@strawberry.type
class PresetType:
    id: str
    title: str
    summary: str
    start_bp: float
    end_bp: float
    scale_mode: ScaleMode
    focus_bp: float | None
    packs: list[str]


@strawberry.type
class Query:
    @strawberry.field(
        description=(
            "EpochSpec v1 scene for a viewport. The value is the snake_case "
            "SceneSpec document, already checked against the JSON Schema."
        )
    )
    async def scene(
        self,
        info: strawberry.Info,
        start_bp: float,
        end_bp: float,
        scale_mode: ScaleMode = ScaleMode.LOG,
        packs: list[str] | None = None,
    ) -> JSON:
        session: AsyncSession = info.context["session"]
        mode = scale_mode.value if isinstance(scale_mode, ScaleMode) else str(scale_mode)
        try:
            return await scene_for_viewport(
                session,
                start_bp=start_bp,
                end_bp=end_bp,
                scale_mode=mode,
                packs=packs,
            )
        except SceneBuildError as exc:
            raise GraphQLError(str(exc)) from None

    @strawberry.field(description="Curated viewports. Not user-saved presets.")
    async def presets(self, info: strawberry.Info) -> list[PresetType]:
        session: AsyncSession = info.context["session"]
        rows = await list_presets(session)
        return [
            PresetType(
                id=row.id,
                title=row.title,
                summary=row.summary,
                start_bp=row.start_bp,
                end_bp=row.end_bp,
                scale_mode=ScaleMode(row.scale_mode),
                focus_bp=row.focus_bp,
                packs=list(row.pack_ids or []),
            )
            for row in rows
        ]

    @strawberry.field(description="Curated gap-revealing comparisons.")
    async def comparisons(self, info: strawberry.Info) -> list[ComparisonType]:
        session: AsyncSession = info.context["session"]
        rows = await list_comparisons(session)
        return [
            ComparisonType(
                id=row.id,
                label=row.label,
                note=row.note,
                spans=[
                    ComparisonSpanType(
                        label=span.get("label"),
                        start_bp=float(span["start_bp"]),
                        end_bp=float(span["end_bp"]),
                        item_ids=[str(item_id) for item_id in span.get("item_ids") or []],
                    )
                    for span in row.spans
                ],
            )
            for row in rows
        ]


schema = strawberry.Schema(query=Query)

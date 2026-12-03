"""SQLAlchemy models for the walking-skeleton tables.

Periods and events are stored apart and both become SceneSpec items.
An event's ``domain`` and ``region`` serialize as ``system`` and ``spatial_scope``.
``parent_id`` may name a row in either table, so it is a slug, not a foreign key.
``status`` defaults to canonical. Model-written rows must be inserted as staged;
the scene query does not return them.
"""

from __future__ import annotations

from sqlalchemy import Double, Integer, Text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class Period(Base):
    __tablename__ = "periods"

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    title: Mapped[str] = mapped_column(Text)
    summary: Mapped[str] = mapped_column(Text)
    system: Mapped[str] = mapped_column(Text)
    spatial_scope: Mapped[str] = mapped_column(Text)
    parent_id: Mapped[str | None] = mapped_column(Text)
    scale_level: Mapped[int] = mapped_column(Integer)
    pack_ids: Mapped[list[str]] = mapped_column(ARRAY(Text))
    start_bp: Mapped[float] = mapped_column(Double)
    end_bp: Mapped[float] = mapped_column(Double)
    uncertainty_years: Mapped[float] = mapped_column(Double)
    precision: Mapped[str] = mapped_column(Text)
    significance_tier: Mapped[int] = mapped_column(Integer)
    sources: Mapped[list[dict]] = mapped_column(JSONB)
    status: Mapped[str] = mapped_column(Text, default="canonical", server_default="canonical")
    track_id: Mapped[str] = mapped_column(Text)
    perspective_notes: Mapped[str | None] = mapped_column(Text)
    aliases: Mapped[list[str] | None] = mapped_column(ARRAY(Text))
    tags: Mapped[list[str] | None] = mapped_column(ARRAY(Text))
    min_span_bp: Mapped[float | None] = mapped_column(Double)
    max_span_bp: Mapped[float | None] = mapped_column(Double)


class Event(Base):
    __tablename__ = "events"

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    title: Mapped[str] = mapped_column(Text)
    summary: Mapped[str] = mapped_column(Text)
    domain: Mapped[str] = mapped_column(Text)
    region: Mapped[str] = mapped_column(Text)
    parent_id: Mapped[str | None] = mapped_column(Text)
    scale_level: Mapped[int] = mapped_column(Integer)
    pack_ids: Mapped[list[str]] = mapped_column(ARRAY(Text))
    start_bp: Mapped[float] = mapped_column(Double)
    end_bp: Mapped[float] = mapped_column(Double)
    uncertainty_years: Mapped[float] = mapped_column(Double)
    precision: Mapped[str] = mapped_column(Text)
    significance_tier: Mapped[int] = mapped_column(Integer)
    sources: Mapped[list[dict]] = mapped_column(JSONB)
    status: Mapped[str] = mapped_column(Text, default="canonical", server_default="canonical")
    track_id: Mapped[str] = mapped_column(Text)
    perspective_notes: Mapped[str | None] = mapped_column(Text)
    aliases: Mapped[list[str] | None] = mapped_column(ARRAY(Text))
    tags: Mapped[list[str] | None] = mapped_column(ARRAY(Text))
    min_span_bp: Mapped[float | None] = mapped_column(Double)
    max_span_bp: Mapped[float | None] = mapped_column(Double)


class Preset(Base):
    __tablename__ = "presets"

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    title: Mapped[str] = mapped_column(Text)
    summary: Mapped[str] = mapped_column(Text)
    start_bp: Mapped[float] = mapped_column(Double)
    end_bp: Mapped[float] = mapped_column(Double)
    scale_mode: Mapped[str] = mapped_column(Text)
    focus_bp: Mapped[float | None] = mapped_column(Double)
    pack_ids: Mapped[list[str]] = mapped_column(ARRAY(Text))


class Comparison(Base):
    __tablename__ = "comparisons"

    id: Mapped[str] = mapped_column(Text, primary_key=True)
    label: Mapped[str] = mapped_column(Text)
    note: Mapped[str] = mapped_column(Text)
    spans: Mapped[list[dict]] = mapped_column(JSONB)

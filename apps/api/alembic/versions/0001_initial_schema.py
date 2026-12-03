"""Initial periods, events, presets, and comparisons.

Revision ID: 0001_initial
Revises:
Create Date: 2026-12-03

Time columns are float8 years before 2000 CE. parent_id is a slug that may
name a row in either periods or events, so it is not a foreign key.
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

SLUG = r"^[a-z][a-z0-9]*(-[a-z0-9]+)*$"
PRECISION = "('ga', 'ma', 'ka', 'century', 'year', 'day')"


def upgrade() -> None:
    op.create_table(
        "periods",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("system", sa.Text(), nullable=False),
        sa.Column("spatial_scope", sa.Text(), nullable=False),
        sa.Column("parent_id", sa.Text(), nullable=True),
        sa.Column("scale_level", sa.Integer(), nullable=False),
        sa.Column(
            "pack_ids",
            postgresql.ARRAY(sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::text[]"),
        ),
        sa.Column("start_bp", sa.Double(), nullable=False),
        sa.Column("end_bp", sa.Double(), nullable=False),
        sa.Column("uncertainty_years", sa.Double(), nullable=False),
        sa.Column("precision", sa.Text(), nullable=False),
        sa.Column("significance_tier", sa.Integer(), nullable=False),
        sa.Column(
            "sources",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "status",
            sa.Text(),
            nullable=False,
            server_default=sa.text("'canonical'"),
        ),
        sa.Column("track_id", sa.Text(), nullable=False),
        sa.Column("perspective_notes", sa.Text(), nullable=True),
        sa.Column("aliases", postgresql.ARRAY(sa.Text()), nullable=True),
        sa.Column("tags", postgresql.ARRAY(sa.Text()), nullable=True),
        sa.Column("min_span_bp", sa.Double(), nullable=True),
        sa.Column("max_span_bp", sa.Double(), nullable=True),
        sa.CheckConstraint("start_bp > end_bp", name="ck_periods_duration"),
        sa.CheckConstraint("uncertainty_years >= 0", name="ck_periods_uncertainty"),
        sa.CheckConstraint("scale_level >= 0", name="ck_periods_scale"),
        sa.CheckConstraint(
            "significance_tier BETWEEN 1 AND 5", name="ck_periods_tier"
        ),
        sa.CheckConstraint(
            "status IN ('canonical', 'staged')", name="ck_periods_status"
        ),
        sa.CheckConstraint(
            f"precision IN {PRECISION}", name="ck_periods_precision"
        ),
        sa.CheckConstraint(f"id ~ '{SLUG}'", name="ck_periods_id_slug"),
        sa.CheckConstraint(f"track_id ~ '{SLUG}'", name="ck_periods_track_slug"),
        sa.CheckConstraint(
            f"parent_id IS NULL OR parent_id ~ '{SLUG}'",
            name="ck_periods_parent_slug",
        ),
        sa.CheckConstraint(
            "jsonb_typeof(sources) = 'array'", name="ck_periods_sources"
        ),
        sa.CheckConstraint(
            "min_span_bp IS NULL OR min_span_bp >= 0", name="ck_periods_min_span"
        ),
        sa.CheckConstraint(
            "max_span_bp IS NULL OR max_span_bp >= 0", name="ck_periods_max_span"
        ),
        sa.PrimaryKeyConstraint("id"),
        comment="Faceted periods. Years are float8 years before 2000 CE.",
    )
    op.create_index("ix_periods_time", "periods", ["start_bp", "end_bp"])
    op.create_index("ix_periods_status", "periods", ["status"])
    op.create_index(
        "ix_periods_pack_ids",
        "periods",
        ["pack_ids"],
        postgresql_using="gin",
    )

    op.create_table(
        "events",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("domain", sa.Text(), nullable=False),
        sa.Column("region", sa.Text(), nullable=False),
        sa.Column("parent_id", sa.Text(), nullable=True),
        sa.Column("scale_level", sa.Integer(), nullable=False),
        sa.Column(
            "pack_ids",
            postgresql.ARRAY(sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::text[]"),
        ),
        sa.Column("start_bp", sa.Double(), nullable=False),
        sa.Column("end_bp", sa.Double(), nullable=False),
        sa.Column("uncertainty_years", sa.Double(), nullable=False),
        sa.Column("precision", sa.Text(), nullable=False),
        sa.Column("significance_tier", sa.Integer(), nullable=False),
        sa.Column(
            "sources",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
        sa.Column(
            "status",
            sa.Text(),
            nullable=False,
            server_default=sa.text("'canonical'"),
        ),
        sa.Column("track_id", sa.Text(), nullable=False),
        sa.Column("perspective_notes", sa.Text(), nullable=True),
        sa.Column("aliases", postgresql.ARRAY(sa.Text()), nullable=True),
        sa.Column("tags", postgresql.ARRAY(sa.Text()), nullable=True),
        sa.Column("min_span_bp", sa.Double(), nullable=True),
        sa.Column("max_span_bp", sa.Double(), nullable=True),
        sa.CheckConstraint("start_bp >= end_bp", name="ck_events_time_order"),
        sa.CheckConstraint("uncertainty_years >= 0", name="ck_events_uncertainty"),
        sa.CheckConstraint("scale_level >= 0", name="ck_events_scale"),
        sa.CheckConstraint("significance_tier BETWEEN 1 AND 5", name="ck_events_tier"),
        sa.CheckConstraint("status IN ('canonical', 'staged')", name="ck_events_status"),
        sa.CheckConstraint(f"precision IN {PRECISION}", name="ck_events_precision"),
        sa.CheckConstraint(f"id ~ '{SLUG}'", name="ck_events_id_slug"),
        sa.CheckConstraint(f"track_id ~ '{SLUG}'", name="ck_events_track_slug"),
        sa.CheckConstraint(
            f"parent_id IS NULL OR parent_id ~ '{SLUG}'",
            name="ck_events_parent_slug",
        ),
        sa.CheckConstraint("jsonb_typeof(sources) = 'array'", name="ck_events_sources"),
        sa.CheckConstraint(
            "min_span_bp IS NULL OR min_span_bp >= 0", name="ck_events_min_span"
        ),
        sa.CheckConstraint(
            "max_span_bp IS NULL OR max_span_bp >= 0", name="ck_events_max_span"
        ),
        sa.PrimaryKeyConstraint("id"),
        comment="Events. domain and region serialize as system and spatial_scope.",
    )
    op.create_index("ix_events_time", "events", ["start_bp", "end_bp"])
    op.create_index("ix_events_status", "events", ["status"])
    op.create_index(
        "ix_events_pack_ids", "events", ["pack_ids"], postgresql_using="gin"
    )

    op.create_table(
        "presets",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("start_bp", sa.Double(), nullable=False),
        sa.Column("end_bp", sa.Double(), nullable=False),
        sa.Column("scale_mode", sa.Text(), nullable=False),
        sa.Column("focus_bp", sa.Double(), nullable=True),
        sa.Column(
            "pack_ids",
            postgresql.ARRAY(sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::text[]"),
        ),
        sa.CheckConstraint("start_bp > end_bp", name="ck_presets_window"),
        sa.CheckConstraint(
            "scale_mode IN ('linear', 'log')", name="ck_presets_scale_mode"
        ),
        sa.CheckConstraint(
            "focus_bp IS NULL OR (focus_bp <= start_bp AND focus_bp >= end_bp)",
            name="ck_presets_focus",
        ),
        sa.CheckConstraint(f"id ~ '{SLUG}'", name="ck_presets_id_slug"),
        sa.PrimaryKeyConstraint("id"),
        comment="Curated viewports. User-saved presets are out of scope for v0.1.",
    )

    op.create_table(
        "comparisons",
        sa.Column("id", sa.Text(), nullable=False),
        sa.Column("label", sa.Text(), nullable=False),
        sa.Column("note", sa.Text(), nullable=False),
        sa.Column("spans", postgresql.JSONB(), nullable=False),
        sa.CheckConstraint(f"id ~ '{SLUG}'", name="ck_comparisons_id_slug"),
        sa.CheckConstraint(
            "jsonb_typeof(spans) = 'array'", name="ck_comparisons_spans"
        ),
        sa.PrimaryKeyConstraint("id"),
        comment="Curated comparison overlays. Spans use years before 2000 CE.",
    )


def downgrade() -> None:
    op.drop_table("comparisons")
    op.drop_table("presets")
    op.drop_index("ix_events_pack_ids", table_name="events")
    op.drop_index("ix_events_status", table_name="events")
    op.drop_index("ix_events_time", table_name="events")
    op.drop_table("events")
    op.drop_index("ix_periods_pack_ids", table_name="periods")
    op.drop_index("ix_periods_status", table_name="periods")
    op.drop_index("ix_periods_time", table_name="periods")
    op.drop_table("periods")

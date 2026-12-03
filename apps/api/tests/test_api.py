"""Health, GraphQL, culling, contract, and seed tests."""

from __future__ import annotations

import asyncio
import json
import re
from datetime import datetime
from pathlib import Path

import asyncpg
from jsonschema import Draft202012Validator
from open_epoch_api.paths import repo_root
from open_epoch_api.scene import max_significance_tier
from open_epoch_api.seed import seed_catalog
from open_epoch_api.seed_data import build_catalog
from open_epoch_api.tokens import require_color_token
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from starlette.testclient import TestClient

from epochspec.models import SceneSpec

from tests.support import connect_kwargs

HEX = re.compile(r"#[0-9A-Fa-f]{6}")
API_ROOT = Path(__file__).resolve().parents[1]


def _schema_validator() -> Draft202012Validator:
    schema = json.loads(
        (repo_root() / "packages" / "spec" / "epochspec.v1.schema.json").read_text(
            encoding="utf-8"
        )
    )
    return Draft202012Validator(schema)


def _tokens() -> dict:
    payload = json.loads((repo_root() / "tokens.json").read_text(encoding="utf-8"))
    return payload["color"]["track"]


def assert_scene(payload: dict) -> None:
    errors = list(_schema_validator().iter_errors(payload))
    assert not errors, errors[0].message
    model = SceneSpec.model_validate(payload)
    dumped = model.model_dump(mode="json", exclude_none=True)
    again = list(_schema_validator().iter_errors(dumped))
    assert not again
    datetime.fromisoformat(payload["meta"]["generated_at"].replace("Z", "+00:00"))
    assert payload["version"] == "1.0"
    assert payload["meta"]["scale_units"] == "years_before_2000ce"
    assert "start_bp" in payload["viewport"]
    assert "startBp" not in payload["viewport"]
    tokens = _tokens()
    assert payload["tracks"]
    for track in payload["tracks"]:
        token = track["color_token"]
        assert token in tokens
        assert HEX.fullmatch(token) is None
        assert not str(token).startswith("#")
    for item in payload["items"]:
        for source in item.get("sources") or []:
            url = source.get("url")
            if url:
                assert url.startswith("https://")


def graphql(client: TestClient, query: str, variables: dict | None = None) -> dict:
    response = client.post("/graphql", json={"query": query, "variables": variables or {}})
    assert response.status_code == 200, response.text
    return response.json()


def scene(client: TestClient, start: float, end: float, mode: str | None = None, packs: list[str] | None = None) -> dict:
    args = [f"startBp: {start}", f"endBp: {end}"]
    if mode:
        args.append(f"scaleMode: {mode}")
    if packs is not None:
        rendered = ", ".join(f'"{pack}"' for pack in packs)
        args.append(f"packs: [{rendered}]")
    body = graphql(client, "{ scene(" + ", ".join(args) + ") }")
    assert "errors" not in body, body.get("errors")
    payload = body["data"]["scene"]
    assert_scene(payload)
    return payload


def ids(payload: dict) -> set[str]:
    return {item["id"] for item in payload["items"]}


def test_max_significance_tier_matches_the_adr_table():
    assert max_significance_tier(1_000_000_001) == 1
    assert max_significance_tier(1_000_000_000) == 2
    assert max_significance_tier(1_000_001) == 2
    assert max_significance_tier(1_000_000) == 3
    assert max_significance_tier(10_001) == 3
    assert max_significance_tier(10_000) == 4
    assert max_significance_tier(101) == 4
    assert max_significance_tier(100) == 5
    assert max_significance_tier(1) == 5


def test_hex_is_rejected_as_a_track_color():
    try:
        require_color_token("#A56B2A")
    except ValueError as exc:
        assert "hex" in str(exc)
    else:
        raise AssertionError("hex token was accepted")
    assert require_color_token("ochre") == "ochre"


def test_source_tree_does_not_embed_hex_colors():
    offenders = []
    roots = [API_ROOT / "src", API_ROOT / "alembic"]
    for root in roots:
        for path in root.rglob("*.py"):
            if "__pycache__" in path.parts:
                continue
            text = path.read_text(encoding="utf-8")
            if HEX.search(text):
                offenders.append(str(path.relative_to(API_ROOT)))
    assert offenders == []


def test_health_reports_database_connectivity(client: TestClient):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "connected"}


def test_health_reports_database_down(monkeypatch):
    monkeypatch.setenv(
        "DATABASE_URL", "postgresql+asyncpg://ubuntu@127.0.0.1:1/open_epoch_pytest"
    )
    from open_epoch_api.main import create_app

    with TestClient(create_app()) as down:
        response = down.get("/health")
    assert response.status_code == 503
    body = response.json()
    assert body["status"] == "degraded"
    assert body["database"] == "unavailable"
    assert "postgresql" not in json.dumps(body)


def test_cors_allows_the_configured_origin(client: TestClient):
    response = client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    blocked = client.get("/health", headers={"Origin": "http://evil.example"})
    assert blocked.headers.get("access-control-allow-origin") is None


def test_graphql_get_and_post_presets(client: TestClient):
    query = "{ presets { id title summary startBp endBp scaleMode focusBp packs } }"
    posted = graphql(client, query)
    fetched = client.get("/graphql", params={"query": query})
    assert fetched.status_code == 200
    assert fetched.json() == posted
    presets = posted["data"]["presets"]
    by_id = {row["id"]: row for row in presets}
    assert {
        "big-bang-to-present",
        "earth-deep-time",
        "dinosaurs-and-empires",
        "ancient-civilizations",
        "holocene-worlds",
        "classical-states",
        "modern-era",
    } <= set(by_id)
    cosmic = by_id["big-bang-to-present"]
    assert cosmic["scaleMode"] == "LOG"
    assert cosmic["startBp"] == 14_000_000_000
    assert cosmic["endBp"] == 0
    assert cosmic["focusBp"] == 315_000
    dinosaurs = by_id["dinosaurs-and-empires"]
    assert dinosaurs["scaleMode"] == "LINEAR"
    earth = by_id["earth-deep-time"]
    assert earth["scaleMode"] == "LOG"
    assert earth["startBp"] == 4_600_000_000
    modern = by_id["modern-era"]
    assert modern["scaleMode"] == "LINEAR"
    assert modern["endBp"] == 0


def test_comparisons_query_has_the_teaching_gaps(client: TestClient):
    body = graphql(
        client,
        "{ comparisons { id label note spans { label startBp endBp itemIds } } }",
    )
    rows = {row["id"]: row for row in body["data"]["comparisons"]}
    assert set(rows) == {
        "stegosaurus-to-trex-vs-present",
        "dinosaur-span-vs-roman-empire",
        "cleopatra-closer-to-moon-than-pyramid",
        "indus-mesopotamia-vs-industrial-era",
    }
    gap = rows["stegosaurus-to-trex-vs-present"]["spans"]
    assert gap[0]["startBp"] - gap[0]["endBp"] == 80_000_000
    assert gap[1]["startBp"] == 66_000_000
    assert gap[1]["endBp"] == 0
    dino = rows["dinosaur-span-vs-roman-empire"]["spans"]
    dinosaur_years = dino[0]["startBp"] - dino[0]["endBp"]
    rome_years = dino[1]["startBp"] - dino[1]["endBp"]
    assert rome_years == 502
    assert dinosaur_years > rome_years * 1000
    cleopatra = rows["cleopatra-closer-to-moon-than-pyramid"]["spans"]
    pyramid_gap = cleopatra[0]["startBp"] - cleopatra[0]["endBp"]
    moon_gap = cleopatra[1]["startBp"] - cleopatra[1]["endBp"]
    assert pyramid_gap > moon_gap
    urban = rows["indus-mesopotamia-vs-industrial-era"]["spans"]
    industrial = urban[-1]["startBp"] - urban[-1]["endBp"]
    assert urban[0]["startBp"] - urban[0]["endBp"] > industrial
    assert urban[1]["startBp"] - urban[1]["endBp"] > industrial


def test_cosmic_scene_validates_and_culls_to_tier_one(client: TestClient):
    payload = scene(client, 14_000_000_000, 0)
    assert payload["viewport"]["scale_mode"] == "log"
    present = ids(payload)
    assert "big-bang" in present
    assert "earth-forms" in present
    assert "homo-sapiens" in present
    assert "phanerozoic" not in present
    assert "stegosaurus" not in present
    assert "western-roman-empire" not in present
    assert payload["overlays"] == []
    assert "Sparse coverage" in payload["meta"]["coverage_warning"]
    assert any(item["id"] == "big-bang" and item["uncertainty_years"] == 20_000_000 for item in payload["items"])
    big_bang = next(item for item in payload["items"] if item["id"] == "big-bang")
    assert big_bang["kind"] == "event"
    assert big_bang["system"] == "cosmological"
    assert big_bang["spatial_scope"] == "observable universe"
    assert big_bang["start_bp"] == 13_787_000_000


def test_default_scale_mode_is_log_and_linear_is_honored(client: TestClient):
    defaulted = scene(client, 14_000_000_000, 0)
    assert defaulted["viewport"]["scale_mode"] == "log"
    linear = scene(client, 250_000_000, 0, mode="LINEAR")
    assert linear["viewport"]["scale_mode"] == "linear"


def test_dinosaur_viewport_includes_both_comparisons(client: TestClient):
    payload = scene(client, 250_000_000, 0, mode="LINEAR")
    present = ids(payload)
    assert {"stegosaurus", "tyrannosaurus-rex", "non-avian-dinosaurs", "western-roman-empire", "han-dynasty"} <= present
    overlay_ids = {overlay["id"] for overlay in payload["overlays"]}
    assert overlay_ids == {
        "stegosaurus-to-trex-vs-present",
        "dinosaur-span-vs-roman-empire",
    }
    assert all(overlay["kind"] == "comparison" and len(overlay["spans"]) >= 2 for overlay in payload["overlays"])
    prompts = {suggestion["id"] for suggestion in payload["suggestions"]}
    assert "which-gap-is-longer" in prompts


def test_viewport_filter_drops_items_outside_the_window(client: TestClient):
    payload = scene(client, 2_299, 1_500, mode="LINEAR")
    present = ids(payload)
    assert "western-roman-empire" in present
    assert "han-dynasty" in present
    assert "non-avian-dinosaurs" not in present
    assert "stegosaurus" not in present
    assert "big-bang" not in present


def test_tier_boundary_at_one_billion_years(client: TestClient):
    wide = scene(client, 1_000_000_001, 0)
    exact = scene(client, 1_000_000_000, 0)
    assert "phanerozoic" not in ids(wide)
    assert "non-avian-dinosaurs" in ids(wide)
    assert "phanerozoic" in ids(exact)


def test_tier_three_appears_only_when_the_span_narrows(client: TestClient):
    wide = scene(client, 1_000_001, 0)
    narrow = scene(client, 20_000, 0)
    assert "early-scripts" not in ids(wide)
    assert "han-dynasty" in ids(wide)
    assert "early-scripts" in ids(narrow)


def test_pack_filter_keeps_cosmic_anchors(client: TestClient):
    payload = scene(client, 14_000_000_000, 13_000_000_000, packs=["cosmic"])
    assert ids(payload) == {
        "big-bang",
        "last-scattering",
        "first-stars",
        "first-galaxies",
        "milky-way",
    }
    assert [track["color_token"] for track in payload["tracks"]] == ["indigo"]
    culled = scene(client, 14_000_000_000, 0, packs=["cosmic"])
    assert ids(culled) == {"big-bang"}


def test_unknown_pack_and_inverted_window_are_errors(client: TestClient):
    empty = graphql(client, '{ scene(startBp: 14000000000, endBp: 0, packs: ["no-such-pack"]) }')
    assert empty["data"] is None
    assert "No canonical items" in empty["errors"][0]["message"]
    inverted = graphql(client, "{ scene(startBp: 10, endBp: 10) }")
    assert inverted["data"] is None
    assert "start_bp" in inverted["errors"][0]["message"]
    backwards = graphql(client, "{ scene(startBp: 0, endBp: 100) }")
    assert backwards["data"] is None
    assert backwards["errors"]


def test_regional_skew_sets_coverage_warning(client: TestClient):
    asyncio.run(_insert_scoped_probe())
    payload = scene(client, -1, -5, mode="LINEAR")
    assert ids(payload) == {"probe-oceania-only"}
    warning = payload["meta"]["coverage_warning"]
    assert "Regionally skewed" in warning
    assert "Oceania" in warning
    assert "Oceania" in payload["meta"]["bias_audit_notes"]


def test_a_multi_region_holocene_scene_has_no_coverage_warning(client: TestClient):
    payload = scene(client, 11_700, 0, mode="LINEAR")
    present = ids(payload)
    assert {"old-kingdom-egypt", "han-dynasty", "mali-empire", "inca-empire", "cahokia"} <= present
    assert "coverage_warning" not in payload["meta"]
    notes = payload["meta"]["bias_audit_notes"]
    assert "East Asia" in notes
    assert "Andes" in notes
    assert "West Africa" in notes


def test_staged_rows_are_excluded_and_canonical_probes_are_not(client: TestClient):
    asyncio.run(_insert_probe("probe-visible", status="canonical", tier=1, at=2_000_000_000))
    asyncio.run(_insert_probe("probe-staged", status="staged", tier=1, at=3_000_000_000))
    payload = scene(client, 14_000_000_000, 0)
    present = ids(payload)
    assert "probe-visible" in present
    assert "probe-staged" not in present
    visible = next(item for item in payload["items"] if item["id"] == "probe-visible")
    assert visible["status"] == "canonical"


def test_tier_four_and_five_culling(client: TestClient):
    asyncio.run(_insert_probe("probe-tier-four", status="canonical", tier=4, at=40))
    asyncio.run(_insert_probe("probe-tier-five", status="canonical", tier=5, at=10))
    century = scene(client, 200, 0, mode="LINEAR")
    decades = scene(client, 80, 0, mode="LINEAR")
    assert "probe-tier-four" in ids(century)
    assert "probe-tier-five" not in ids(century)
    assert "probe-tier-four" in ids(decades)
    assert "probe-tier-five" in ids(decades)


def test_seed_is_idempotent_and_teaches_the_gaps():
    catalog = build_catalog()
    assert 120 <= catalog.anchor_count <= 150
    assert 6 <= len(catalog.presets) <= 8
    assert 3 <= len(catalog.comparisons) <= 4
    counts = asyncio.run(_seed_twice())
    assert counts["first"] == counts["second"]
    assert counts["after_periods"] == counts["first"]["periods"] == len(catalog.periods)
    assert counts["after_events"] == counts["first"]["events"] == len(catalog.events)
    assert counts["after_comparisons"] == len(catalog.comparisons)
    assert counts["after_presets"] == len(catalog.presets)
    stego_end = counts["stego_end"]
    trex_start = counts["trex_start"]
    trex_end = counts["trex_end"]
    assert stego_end - trex_start > trex_end
    dinosaur_years = counts["dino_start"] - counts["dino_end"]
    rome_years = counts["rome_start"] - counts["rome_end"]
    assert rome_years == 502
    assert dinosaur_years > rome_years * 1000
    assert counts["han_start"] > counts["rome_end"]
    assert counts["rome_start"] > counts["han_end"]
    assert counts["big_bang"] == 13_787_000_000
    assert counts["rome_start"] == 1999 + 27
    assert counts["rome_end"] == 2000 - 476


def test_status_defaults_to_canonical():
    asyncio.run(_insert_without_status())
    status = asyncio.run(_status_of("probe-default-status"))
    assert status == "canonical"


def test_tables_have_the_walking_skeleton_columns():
    columns = asyncio.run(_columns())
    assert {
        "system",
        "spatial_scope",
        "parent_id",
        "scale_level",
        "pack_ids",
        "start_bp",
        "end_bp",
        "uncertainty_years",
        "precision",
        "significance_tier",
        "sources",
        "status",
    } <= columns["periods"]
    assert {
        "domain",
        "region",
        "summary",
        "start_bp",
        "end_bp",
        "uncertainty_years",
        "precision",
        "significance_tier",
        "sources",
        "status",
    } <= columns["events"]
    assert {"start_bp", "end_bp", "scale_mode", "focus_bp", "pack_ids"} <= columns["presets"]
    assert {"label", "note", "spans"} <= columns["comparisons"]
    assert "domain" not in columns["periods"]
    assert "system" not in columns["events"]


async def _insert_scoped_probe() -> None:
    conn = await asyncpg.connect(**connect_kwargs())
    try:
        await conn.execute(
            """
            INSERT INTO events (
                id, title, summary, domain, region, scale_level, pack_ids,
                start_bp, end_bp, uncertainty_years, precision, significance_tier,
                sources, status, track_id
            ) VALUES (
                'probe-oceania-only', 'Probe', 'A single-region probe after 2000 CE.',
                'historical', 'Oceania', 5, ARRAY['human-history'],
                -3, -3, 0, 'year', 5,
                '[{"title": "Test"}]'::jsonb, 'canonical', 'humanity'
            )
            """
        )
    finally:
        await conn.close()


async def _insert_probe(item_id: str, *, status: str, tier: int, at: float) -> None:
    conn = await asyncpg.connect(**connect_kwargs())
    try:
        await conn.execute(
            """
            INSERT INTO events (
                id, title, summary, domain, region, scale_level, pack_ids,
                start_bp, end_bp, uncertainty_years, precision, significance_tier,
                sources, status, track_id
            ) VALUES (
                $1, 'Probe', 'Probe row used only by the test suite.',
                'historical', 'Earth', 5, ARRAY['human-history'],
                $2, $2, 0, 'year', $3,
                '[{"title": "Test"}]'::jsonb, $4, 'humanity'
            )
            """,
            item_id,
            at,
            tier,
            status,
        )
    finally:
        await conn.close()


async def _insert_without_status() -> None:
    conn = await asyncpg.connect(**connect_kwargs())
    try:
        await conn.execute(
            """
            INSERT INTO events (
                id, title, summary, domain, region, scale_level,
                start_bp, end_bp, uncertainty_years, precision,
                significance_tier, track_id
            ) VALUES (
                'probe-default-status', 'Probe', 'Inserted without a status column.',
                'historical', 'Earth', 5,
                12, 12, 0, 'year',
                5, 'humanity'
            )
            """
        )
    finally:
        await conn.close()


async def _status_of(item_id: str) -> str:
    conn = await asyncpg.connect(**connect_kwargs())
    try:
        return await conn.fetchval("SELECT status FROM events WHERE id = $1", item_id)
    finally:
        await conn.close()


async def _columns() -> dict[str, set[str]]:
    conn = await asyncpg.connect(**connect_kwargs())
    try:
        rows = await conn.fetch(
            """
            SELECT table_name, column_name
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name IN ('periods', 'events', 'presets', 'comparisons')
            """
        )
    finally:
        await conn.close()
    found: dict[str, set[str]] = {}
    for row in rows:
        found.setdefault(row["table_name"], set()).add(row["column_name"])
    return found


async def _seed_twice() -> dict:
    engine = create_async_engine(connect_kwargs_to_url())
    factory = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with factory() as session:
            first = await seed_catalog(session)
            await session.commit()
            second = await seed_catalog(session)
            await session.commit()
            periods = await session.scalar(_count("periods"))
            events = await session.scalar(_count("events"))
            comparisons = await session.scalar(_count("comparisons"))
            presets = await session.scalar(_count("presets"))
            stego_end = await session.scalar(_value("periods", "end_bp", "stegosaurus"))
            trex_start = await session.scalar(_value("periods", "start_bp", "tyrannosaurus-rex"))
            trex_end = await session.scalar(_value("periods", "end_bp", "tyrannosaurus-rex"))
            dino_start = await session.scalar(_value("periods", "start_bp", "non-avian-dinosaurs"))
            dino_end = await session.scalar(_value("periods", "end_bp", "non-avian-dinosaurs"))
            rome_start = await session.scalar(_value("periods", "start_bp", "western-roman-empire"))
            rome_end = await session.scalar(_value("periods", "end_bp", "western-roman-empire"))
            han_start = await session.scalar(_value("periods", "start_bp", "han-dynasty"))
            han_end = await session.scalar(_value("periods", "end_bp", "han-dynasty"))
            big_bang = await session.scalar(_value("events", "start_bp", "big-bang"))
        return {
            "first": first,
            "second": second,
            "after_periods": periods,
            "after_events": events,
            "after_comparisons": comparisons,
            "after_presets": presets,
            "stego_end": stego_end,
            "trex_start": trex_start,
            "trex_end": trex_end,
            "dino_start": dino_start,
            "dino_end": dino_end,
            "rome_start": rome_start,
            "rome_end": rome_end,
            "han_start": han_start,
            "han_end": han_end,
            "big_bang": big_bang,
        }
    finally:
        await engine.dispose()


def connect_kwargs_to_url() -> str:
    import os

    return os.environ["DATABASE_URL"]


def _count(table: str):
    from sqlalchemy import text

    return text(f"SELECT count(*) FROM {table}")


def _value(table: str, column: str, item_id: str):
    from sqlalchemy import text

    return text(f"SELECT {column} FROM {table} WHERE id = '{item_id}'")

"""Anti-bias audit: balance bar, duplicate titles, and regional age scopes."""

from __future__ import annotations

import importlib.util
import sys
from pathlib import Path

from open_epoch_api.scene import ItemRecord
from open_epoch_api.seed_data import Catalog, PeriodSeed, build_catalog

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "audit_seed.py"
ISSUE_ERA_FLOOR = {
    "Cosmic": 6,
    "Geologic/Pre-Cambrian": 8,
    "Paleozoic/Mesozoic/Cenozoic Life": 12,
    "Prehistory/Ancient": 15,
    "Post-Classical/Early Modern": 10,
    "Modern": 8,
}


def _audit():
    spec = importlib.util.spec_from_file_location("audit_seed", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    sys.modules["audit_seed"] = module
    spec.loader.exec_module(module)
    return module


def test_audit_passes_the_balance_bar():
    audit = _audit()
    report = audit.audit_catalog(build_catalog())
    assert report.errors == [], report.errors
    assert 120 <= report.anchor_count <= 150
    assert 6 <= report.preset_count <= 8
    assert 3 <= report.comparison_count <= 4
    assert report.scene_count >= report.preset_count
    assert audit.REGION_MINIMUM >= 6
    assert audit.EUROPE_SHARE_MAX <= 0.30
    for era, floor in ISSUE_ERA_FLOOR.items():
        assert audit.ERA_MINIMUM[era] >= floor
        assert report.era_counts[era] >= floor
    for region in audit.REGION_ORDER:
        assert report.region_counts[region] >= 6
    assert report.europe_share <= 0.30
    assert "South Asia" in report.text
    assert "Oceania" in report.text


def test_audit_rejects_a_duplicate_title():
    audit = _audit()
    catalog = build_catalog()
    original = catalog.periods[0]
    twin = PeriodSeed(**{**original.__dict__, "id": "twin-of-first"})
    bad = Catalog(
        periods=catalog.periods + (twin,),
        events=catalog.events,
        presets=catalog.presets,
        comparisons=catalog.comparisons,
    )
    errors = audit._duplicate_errors(bad)
    assert any("duplicate title" in error for error in errors)


def test_audit_rejects_a_shared_or_global_bronze_age():
    audit = _audit()
    shared = audit.regional_age_errors(
        [
            _age("bronze-near-east", "Bronze Age (Near East)", "Near East"),
            _age("bronze-levant", "Bronze Age (Levant)", "Near East"),
        ]
    )
    assert any("shares spatial_scope" in error for error in shared)
    global_age = audit.regional_age_errors(
        [_age("bronze-world", "Bronze Age", "Earth")]
    )
    assert any("global" in error for error in global_age)


def _age(item_id: str, title: str, scope: str) -> ItemRecord:
    return ItemRecord(
        id=item_id,
        kind="period",
        track_id="humanity",
        title=title,
        summary="Synthetic age row used only by the audit test.",
        start_bp=5_000,
        end_bp=3_000,
        precision="century",
        uncertainty_years=100,
        system="archaeological",
        spatial_scope=scope,
        parent_id=None,
        scale_level=5,
        pack_ids=["human-history"],
        significance_tier=3,
        status="canonical",
        tags=["bronze-age"],
    )

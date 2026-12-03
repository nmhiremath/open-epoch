#!/usr/bin/env python3
"""Day-0 golden eval runner.

Reads ``golden_questions.json`` and, for every case, builds one EpochSpec v1
scene from the seeded Postgres database. The runner then checks:

- the scene validates against the JSON Schema and the Pydantic model
- scene bounds match the canonical rows (the builder did not invent a date)
- expected entities are present
- span checks and gap assertions hold within ``uncertainty_tolerance``
- tracks, scale mode, entity count, coverage warning, and named overlays

``question`` is natural language for a later intent parser. This runner does
not parse it. ``query`` is the viewport it requests.

Exit status is 0 when every case passes, 1 when a case fails, and 2 when the
golden file or ``DATABASE_URL`` cannot be used.

v0.3 hooks (not scored here): ``score_intent_parsing``,
``score_duplicate_rejection``, ``score_token_cost``, ``score_latency``.
"""

from __future__ import annotations

import asyncio
import json
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "apps" / "api" / "src"))
sys.path.insert(0, str(ROOT / "packages" / "spec" / "python"))

from epochspec.models import SceneSpec
from jsonschema import Draft202012Validator
from pydantic import ValidationError
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from open_epoch_api.config import ConfigError, Settings
from open_epoch_api.paths import LayoutError, repo_root
from open_epoch_api.repository import scene_for_viewport
from open_epoch_api.scene import SceneBuildError

HERE = Path(__file__).resolve().parent
GOLDEN = HERE / "golden_questions.json"
CATEGORIES = {"comparative", "regional", "deep_time", "period_lookup", "bias_check"}
RELATIONS = {"equal", "greater_than", "greater_or_equal"}
# Binary64 dust only. uncertainty_tolerance is the allowance that counts.
DUST = 1e-6


class GoldenFileError(ValueError):
    """The golden file is missing a field or contradicts itself."""


@dataclass
class HookResult:
    name: str
    status: str
    detail: str


@dataclass
class CaseResult:
    case_id: str
    category: str
    passed: bool
    elapsed_ms: float
    errors: list[str] = field(default_factory=list)
    hooks: list[HookResult] = field(default_factory=list)


def score_intent_parsing(case: dict, scene: dict) -> HookResult:
    """v0.3+ hook. Compare a model-parsed viewport with ``case["query"]``.

    Day-0 stores the natural-language question and does not call a model.
    When session chat exists, score whether the intent node chose this
    viewport, and keep the call behind a token and cost cap. A live model
    call does not belong in this CI job.
    """
    del case, scene
    return HookResult("intent_parsing", "skip", "v0.3+")


def score_duplicate_rejection(case: dict, scene: dict) -> HookResult:
    """v0.3+ hook. Reject a model proposal that emits the same slug twice.

    Day-0 already fails a scene whose item ids are not unique. This hook is
    the later score for a staged proposal, separate from that structural check.
    """
    del case, scene
    return HookResult("duplicate_rejection", "skip", "v0.3+")


def score_token_cost(case: dict, scene: dict) -> HookResult:
    """v0.3+ hook. Record prompt and completion tokens for the case.

    No model is called today, so there is no token count to score. Cap the
    cost in the caller before this return value is allowed to fail CI.
    """
    del case, scene
    return HookResult("token_cost", "skip", "v0.3+")


def score_latency(case: dict, scene: dict, elapsed_ms: float) -> HookResult:
    """v0.3+ hook. Score model latency. ``elapsed_ms`` is the scene build.

    The Day-0 table prints scene-build time and does not apply a threshold.
    Point this at the model round trip when chat is scored.
    """
    del case, scene, elapsed_ms
    return HookResult("latency", "skip", "v0.3+")


def load_cases(path: Path = GOLDEN) -> list[dict]:
    """Load the golden file and reject a shape this runner cannot score."""
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise GoldenFileError(f"cannot read {path.name}: {exc}") from exc
    if not isinstance(payload, list):
        raise GoldenFileError("golden file must be a JSON array of cases")
    if not 15 <= len(payload) <= 20:
        raise GoldenFileError(f"expected 15–20 cases, found {len(payload)}")
    seen: set[str] = set()
    for index, case in enumerate(payload):
        _validate_case(case, index, seen)
    return payload


def _validate_case(case: dict, index: int, seen: set[str]) -> None:
    label = f"case[{index}]"
    if not isinstance(case, dict):
        raise GoldenFileError(f"{label} is not an object")
    required = (
        "id",
        "question",
        "category",
        "query",
        "expected_entities",
        "expected_span_checks",
        "gap_assertions",
        "expected_epochspec_assertions",
    )
    for key in required:
        if key not in case:
            raise GoldenFileError(f"{label} missing {key}")
    case_id = case["id"]
    if not isinstance(case_id, str) or not case_id or case_id in seen:
        raise GoldenFileError(f"{label} id must be a new non-empty string")
    seen.add(case_id)
    if not isinstance(case["question"], str) or not case["question"].strip():
        raise GoldenFileError(f"{case_id}: question is empty")
    if case["category"] not in CATEGORIES:
        raise GoldenFileError(f"{case_id}: unknown category {case['category']!r}")
    query = case["query"]
    if not isinstance(query, dict):
        raise GoldenFileError(f"{case_id}: query must be an object")
    for key in ("start_bp", "end_bp", "scale_mode"):
        if key not in query:
            raise GoldenFileError(f"{case_id}: query missing {key}")
    if query["scale_mode"] not in {"linear", "log"}:
        raise GoldenFileError(f"{case_id}: scale_mode must be linear or log")
    if float(query["start_bp"]) <= float(query["end_bp"]):
        raise GoldenFileError(f"{case_id}: query window is not open")
    entities = case["expected_entities"]
    if not isinstance(entities, list) or not entities or len(set(entities)) != len(entities):
        raise GoldenFileError(f"{case_id}: expected_entities must be unique and non-empty")
    checks = case["expected_span_checks"]
    gaps = case["gap_assertions"]
    if not isinstance(checks, list) or not checks:
        raise GoldenFileError(f"{case_id}: expected_span_checks must be a non-empty list")
    if not isinstance(gaps, list) or not gaps:
        raise GoldenFileError(f"{case_id}: gap_assertions must be a non-empty list")
    for check in checks:
        _require_tolerance(case_id, check)
        _validate_measure(case_id, check.get("measure"), entities)
        if not isinstance(check.get("expected_years"), int | float):
            raise GoldenFileError(f"{case_id}: span check needs expected_years")
    for gap in gaps:
        _require_tolerance(case_id, gap)
        if gap.get("relation") not in RELATIONS:
            raise GoldenFileError(f"{case_id}: unknown relation {gap.get('relation')!r}")
        _validate_measure(case_id, gap.get("left"), entities)
        _validate_measure(case_id, gap.get("right"), entities)
    assertions = case["expected_epochspec_assertions"]
    if not isinstance(assertions, dict):
        raise GoldenFileError(f"{case_id}: expected_epochspec_assertions must be an object")
    for key in ("required_tracks", "scale_mode", "minimum_entities", "coverage_warning"):
        if key not in assertions:
            raise GoldenFileError(f"{case_id}: assertions missing {key}")
    if assertions["scale_mode"] != query["scale_mode"]:
        raise GoldenFileError(f"{case_id}: assertion scale_mode does not match query")
    if not isinstance(assertions["minimum_entities"], int) or assertions["minimum_entities"] < 1:
        raise GoldenFileError(f"{case_id}: minimum_entities must be a positive integer")
    warning = assertions["coverage_warning"]
    if not isinstance(warning, dict) or not isinstance(warning.get("present"), bool):
        raise GoldenFileError(f"{case_id}: coverage_warning.present must be a boolean")


def _require_tolerance(case_id: str, check: dict) -> None:
    tolerance = check.get("uncertainty_tolerance") if isinstance(check, dict) else None
    if not isinstance(tolerance, int | float) or tolerance < 0:
        name = check.get("name") if isinstance(check, dict) else "?"
        raise GoldenFileError(f"{case_id}: {name} needs uncertainty_tolerance >= 0")


def _validate_measure(case_id: str, measure: dict | None, entities: list[str]) -> None:
    if not isinstance(measure, dict) or "type" not in measure:
        raise GoldenFileError(f"{case_id}: a measure is missing its type")
    kind = measure["type"]
    if kind == "years":
        if not isinstance(measure.get("value"), int | float):
            raise GoldenFileError(f"{case_id}: years measure needs value")
        return
    if kind == "duration":
        _known_entity(case_id, measure.get("entity"), entities)
        return
    if kind == "bound":
        _known_entity(case_id, measure.get("entity"), entities)
        if measure.get("edge") not in {"start_bp", "end_bp"}:
            raise GoldenFileError(f"{case_id}: bound edge must be start_bp or end_bp")
        return
    if kind == "gap":
        _known_entity(case_id, measure.get("earlier"), entities)
        if measure.get("from_edge", "end_bp") not in {"start_bp", "end_bp"}:
            raise GoldenFileError(f"{case_id}: gap from_edge is not a bound")
        if "to_bp" in measure:
            if not isinstance(measure["to_bp"], int | float):
                raise GoldenFileError(f"{case_id}: gap to_bp must be a number")
            return
        _known_entity(case_id, measure.get("later"), entities)
        if measure.get("to_edge", "start_bp") not in {"start_bp", "end_bp"}:
            raise GoldenFileError(f"{case_id}: gap to_edge is not a bound")
        return
    raise GoldenFileError(f"{case_id}: unknown measure type {kind!r}")


def _known_entity(case_id: str, entity: object, entities: list[str]) -> None:
    if not isinstance(entity, str) or entity not in entities:
        raise GoldenFileError(f"{case_id}: measure entity {entity!r} is not in expected_entities")


def schema_validator() -> Draft202012Validator:
    schema = json.loads(
        (repo_root() / "packages" / "spec" / "epochspec.v1.schema.json").read_text(encoding="utf-8")
    )
    return Draft202012Validator(schema)


async def load_rows(session: AsyncSession) -> dict[str, dict]:
    """Canonical bounds from both tables, keyed by slug."""
    result = await session.execute(
        text(
            """
            SELECT id, start_bp, end_bp, uncertainty_years, 'period' AS kind
            FROM periods
            WHERE status = 'canonical'
            UNION ALL
            SELECT id, start_bp, end_bp, uncertainty_years, 'event' AS kind
            FROM events
            WHERE status = 'canonical'
            """
        )
    )
    rows: dict[str, dict] = {}
    for row in result.mappings():
        rows[row["id"]] = {
            "start_bp": float(row["start_bp"]),
            "end_bp": float(row["end_bp"]),
            "uncertainty_years": float(row["uncertainty_years"]),
            "kind": row["kind"],
        }
    return rows


async def load_comparisons(session: AsyncSession) -> dict[str, list[dict]]:
    result = await session.execute(text("SELECT id, spans FROM comparisons ORDER BY id"))
    found: dict[str, list[dict]] = {}
    for row in result.mappings():
        found[row["id"]] = [dict(span) for span in row["spans"]]
    return found


async def evaluate(
    session: AsyncSession,
    case: dict,
    rows: dict[str, dict],
    comparisons: dict[str, list[dict]],
    validator: Draft202012Validator,
) -> CaseResult:
    started = time.perf_counter()
    errors: list[str] = []
    scene: dict = {}
    try:
        scene = await _scene(session, case)
        errors.extend(_schema_errors(scene, validator))
        errors.extend(_row_agreement(scene, rows))
        errors.extend(_entity_errors(case, scene, rows))
        if not errors:
            by_id = {item["id"]: item for item in scene["items"]}
            errors.extend(_span_errors(case, by_id))
            errors.extend(_gap_errors(case, by_id))
            errors.extend(_structure_errors(case, scene, comparisons))
    except (SceneBuildError, ValidationError, KeyError, TypeError, ValueError) as exc:
        errors.append(str(exc))
    elapsed_ms = (time.perf_counter() - started) * 1000
    hooks = [
        score_intent_parsing(case, scene),
        score_duplicate_rejection(case, scene),
        score_token_cost(case, scene),
        score_latency(case, scene, elapsed_ms),
    ]
    return CaseResult(
        case_id=case["id"],
        category=case["category"],
        passed=not errors,
        elapsed_ms=elapsed_ms,
        errors=errors,
        hooks=hooks,
    )


async def _scene(session: AsyncSession, case: dict) -> dict:
    query = case["query"]
    packs = query.get("packs") or None
    return await scene_for_viewport(
        session,
        start_bp=float(query["start_bp"]),
        end_bp=float(query["end_bp"]),
        scale_mode=query["scale_mode"],
        packs=packs,
    )


def _schema_errors(scene: dict, validator: Draft202012Validator) -> list[str]:
    errors = sorted(validator.iter_errors(scene), key=lambda err: list(err.absolute_path))
    if errors:
        first = errors[0]
        where = "/".join(str(part) for part in first.absolute_path) or "(root)"
        return [f"schema: {where}: {first.message}"]
    try:
        model = SceneSpec.model_validate(scene)
    except ValidationError as exc:
        return [f"model: {exc.errors()[0]['msg']}"]
    dumped = model.model_dump(mode="json", exclude_none=True)
    again = sorted(validator.iter_errors(dumped), key=lambda err: list(err.absolute_path))
    if again:
        return [f"round-trip: {again[0].message}"]
    ids = [item["id"] for item in scene["items"]]
    if len(ids) != len(set(ids)):
        return ["duplicate item ids in the scene"]
    return []


def _row_agreement(scene: dict, rows: dict[str, dict]) -> list[str]:
    found: list[str] = []
    for item in scene["items"]:
        row = rows.get(item["id"])
        if row is None:
            found.append(f"{item['id']}: scene item is not a canonical database row")
            continue
        for key in ("start_bp", "end_bp", "uncertainty_years"):
            if abs(float(item[key]) - row[key]) > DUST:
                found.append(f"{item['id']}: scene {key} {item[key]} != database {row[key]}")
        if item["kind"] != row["kind"]:
            found.append(f"{item['id']}: scene kind {item['kind']} != database {row['kind']}")
    return found


def _entity_errors(case: dict, scene: dict, rows: dict[str, dict]) -> list[str]:
    present = {item["id"] for item in scene["items"]}
    found: list[str] = []
    for entity in case["expected_entities"]:
        if entity not in rows:
            found.append(f"{entity}: not a canonical seed row")
        elif entity not in present:
            found.append(f"{entity}: canonical in the database but absent from this scene")
    return found


def _span_errors(case: dict, items: dict[str, dict]) -> list[str]:
    found: list[str] = []
    for check in case["expected_span_checks"]:
        measured = _measure(check["measure"], items)
        expected = float(check["expected_years"])
        tolerance = float(check["uncertainty_tolerance"])
        if abs(measured - expected) > tolerance + DUST:
            found.append(
                f"span {check['name']}: measured {measured:g}, expected {expected:g} "
                f"± {tolerance:g}"
            )
    return found


def _gap_errors(case: dict, items: dict[str, dict]) -> list[str]:
    found: list[str] = []
    for gap in case["gap_assertions"]:
        left = _measure(gap["left"], items)
        right = _measure(gap["right"], items)
        tolerance = float(gap["uncertainty_tolerance"])
        if not _holds(gap["relation"], left, right, tolerance):
            found.append(
                f"gap {gap['name']}: {left:g} {gap['relation']} {right:g} "
                f"within ± {tolerance:g} failed"
            )
    return found


def _measure(measure: dict, items: dict[str, dict]) -> float:
    kind = measure["type"]
    if kind == "years":
        return float(measure["value"])
    if kind == "duration":
        item = items[measure["entity"]]
        return float(item["start_bp"]) - float(item["end_bp"])
    if kind == "bound":
        return float(items[measure["entity"]][measure["edge"]])
    earlier = items[measure["earlier"]]
    origin = float(earlier[measure.get("from_edge", "end_bp")])
    if "to_bp" in measure:
        dest = float(measure["to_bp"])
    else:
        dest = float(items[measure["later"]][measure.get("to_edge", "start_bp")])
    return origin - dest


def _holds(relation: str, left: float, right: float, tolerance: float) -> bool:
    if relation == "equal":
        return abs(left - right) <= tolerance + DUST
    if relation == "greater_than":
        return left > right + tolerance
    if relation == "greater_or_equal":
        return left + tolerance + DUST >= right
    return False


def _structure_errors(
    case: dict, scene: dict, comparisons: dict[str, list[dict]]
) -> list[str]:
    assertions = case["expected_epochspec_assertions"]
    found: list[str] = []
    if scene.get("version") != "1.0":
        found.append(f"version is {scene.get('version')!r}")
    if scene["viewport"]["scale_mode"] != assertions["scale_mode"]:
        found.append(
            f"scale_mode is {scene['viewport']['scale_mode']}, expected {assertions['scale_mode']}"
        )
    tracks = {track["id"] for track in scene["tracks"]}
    missing = [track for track in assertions["required_tracks"] if track not in tracks]
    if missing:
        found.append("missing tracks: " + ", ".join(missing))
    count = len(scene["items"])
    if count < assertions["minimum_entities"]:
        found.append(f"{count} entities, minimum is {assertions['minimum_entities']}")
    found.extend(_warning_errors(scene, assertions["coverage_warning"]))
    for overlay_id in assertions.get("required_overlays") or []:
        found.extend(_overlay_errors(scene, comparisons, overlay_id))
    return found


def _warning_errors(scene: dict, spec: dict) -> list[str]:
    warning = scene["meta"].get("coverage_warning")
    present = isinstance(warning, str) and bool(warning)
    if present != spec["present"]:
        state = "present" if present else "absent"
        return [f"coverage_warning is {state}"]
    if not present:
        return []
    found: list[str] = []
    for needle in spec.get("contains") or []:
        if needle not in warning:
            found.append(f"coverage_warning missing {needle!r}")
    for needle in spec.get("excludes") or []:
        if needle in warning:
            found.append(f"coverage_warning unexpectedly contains {needle!r}")
    return found


def _overlay_errors(scene: dict, comparisons: dict[str, list[dict]], overlay_id: str) -> list[str]:
    overlays = {overlay["id"]: overlay for overlay in scene["overlays"]}
    overlay = overlays.get(overlay_id)
    if overlay is None:
        return [f"overlay {overlay_id} is not in the scene"]
    stored = comparisons.get(overlay_id)
    if stored is None:
        return [f"overlay {overlay_id} is not a seeded comparison"]
    scene_spans = overlay["spans"]
    if len(scene_spans) != len(stored):
        return [f"overlay {overlay_id} has {len(scene_spans)} spans, database has {len(stored)}"]
    found: list[str] = []
    for index, (scene_span, row_span) in enumerate(zip(scene_spans, stored, strict=True)):
        for key in ("start_bp", "end_bp"):
            if abs(float(scene_span[key]) - float(row_span[key])) > DUST:
                found.append(f"overlay {overlay_id} span {index} {key} drifted from the database")
        scene_ids = list(scene_span.get("item_ids") or [])
        row_ids = [str(item_id) for item_id in row_span.get("item_ids") or []]
        if scene_ids != row_ids:
            found.append(f"overlay {overlay_id} span {index} item_ids drifted from the database")
    return found


def report(results: list[CaseResult]) -> int:
    failed = [result for result in results if not result.passed]
    print("Day-0 golden evals")
    print(f"{'case':<44} {'category':<16} {'result':<6} {'ms':>8}")
    for result in results:
        status = "PASS" if result.passed else "FAIL"
        print(f"{result.case_id:<44} {result.category:<16} {status:<6} {result.elapsed_ms:8.1f}")
    print(f"{len(results) - len(failed)} passed, {len(failed)} failed, {len(results)} scenes checked")
    hook_names = [hook.name for hook in results[0].hooks] if results else []
    if hook_names:
        print("hooks skipped until v0.3: " + ", ".join(hook_names))
    for result in failed:
        print(f"FAIL {result.case_id}")
        for error in result.errors:
            print(f"  - {error}")
    return 1 if failed else 0


def public_error(exc: Exception) -> str:
    text_value = str(exc)
    if "://" in text_value:
        return "database connection failed. Check DATABASE_URL, migrations, and the seed."
    return f"{type(exc).__name__}: {text_value}"


async def run(settings: Settings, cases: list[dict]) -> int:
    validator = schema_validator()
    engine = create_async_engine(settings.database_url)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with factory() as session:
            rows = await load_rows(session)
            comparisons = await load_comparisons(session)
            results = [
                await evaluate(session, case, rows, comparisons, validator) for case in cases
            ]
    finally:
        await engine.dispose()
    return report(results)


def main() -> int:
    try:
        cases = load_cases()
        settings = Settings.from_env()
    except (GoldenFileError, ConfigError) as exc:
        print(public_error(exc), file=sys.stderr)
        return 2
    try:
        return asyncio.run(run(settings, cases))
    except (LayoutError, OSError, SQLAlchemyError, TimeoutError) as exc:
        print(public_error(exc), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

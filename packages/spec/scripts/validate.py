#!/usr/bin/env python3
"""Validate EpochSpec v1 fixtures, and check that brand tokens stay wired.

Runs three checks:

1. Every JSON file in ``packages/spec/fixtures`` validates against
   ``epochspec.v1.schema.json`` (Draft 2020-12).
2. The same file loads as the Pydantic ``SceneSpec`` model, and dumping
   that model still validates. This catches drift between the schema and
   ``python/epochspec/models.py``.
3. ``tokens.json`` gives every track color a hex and a human-readable name,
   fixture ``color_token`` values exist in that map, and ``brand.config.ts``
   uses the Paper hex.

Exit status is 0 only when every check passes.
"""

from __future__ import annotations

import json
import re
import sys
from datetime import datetime
from pathlib import Path

from jsonschema import Draft202012Validator
from jsonschema.exceptions import ValidationError
from pydantic import ValidationError as ModelError

ROOT = Path(__file__).resolve().parents[3]
SPEC = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(SPEC / "python"))

from epochspec.models import SceneSpec  # noqa: E402

HEX = re.compile(r"^#[0-9A-Fa-f]{6}$")
THEME = re.compile(r'themeColor:\s*"(#[0-9A-Fa-f]{6})"')


def main() -> int:
    errors: list[str] = []
    schema = json.loads((SPEC / "epochspec.v1.schema.json").read_text(encoding="utf-8"))
    validator = Draft202012Validator(schema)
    fixtures = sorted((SPEC / "fixtures").glob("*.json"))
    if not fixtures:
        errors.append("no fixtures found")

    for path in fixtures:
        data = json.loads(path.read_text(encoding="utf-8"))
        label = path.name
        schema_errors = sorted(validator.iter_errors(data), key=_error_path)
        if schema_errors:
            for err in schema_errors:
                errors.append(f"{label} schema: {_format_schema_error(err)}")
            continue
        try:
            model = SceneSpec.model_validate(data)
        except ModelError as exc:
            errors.append(f"{label} pydantic: {exc}")
            continue
        dumped = model.model_dump(mode="json", exclude_none=True)
        round_trip = sorted(validator.iter_errors(dumped), key=_error_path)
        if round_trip:
            for err in round_trip:
                errors.append(f"{label} round-trip: {_format_schema_error(err)}")
            continue
        errors.extend(_scene_sanity(label, data))
        print(f"ok {label}")

    tokens = json.loads((ROOT / "tokens.json").read_text(encoding="utf-8"))
    errors.extend(_brand(tokens, fixtures))
    errors.extend(_teaching_invariants(fixtures))
    errors.extend(_contract_parity(schema))

    if errors:
        print(f"\n{len(errors)} error(s):", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
        return 1

    print("ok brand tokens, marks, and teaching invariants")
    return 0


def _scene_sanity(label: str, data: dict) -> list[str]:
    found: list[str] = []
    try:
        datetime.fromisoformat(data["meta"]["generated_at"].replace("Z", "+00:00"))
    except ValueError:
        found.append(f"{label}: meta.generated_at is not ISO 8601")
    for item in data["items"]:
        for source in item.get("sources") or []:
            url = source.get("url")
            if url and not url.startswith("https://"):
                found.append(f"{label}: {item['id']} source url must be https")
    return found


def _brand(tokens: dict, fixtures: list[Path]) -> list[str]:
    found: list[str] = []
    tracks = tokens.get("color", {}).get("track", {})
    surfaces = tokens.get("color", {}).get("surface", {})
    if not tracks:
        return ["tokens.json has no color.track entries"]

    for key, entry in tracks.items():
        if not isinstance(entry, dict):
            found.append(f"track {key} is not an object")
            continue
        name = entry.get("name")
        hex_value = entry.get("hex")
        if not isinstance(name, str) or not name.strip():
            found.append(f"track {key} is missing a human-readable name")
        if not isinstance(hex_value, str) or HEX.fullmatch(hex_value) is None:
            found.append(f"track {key} is missing a #RRGGBB hex")

    paper = surfaces.get("paper", {}).get("hex")
    ink = surfaces.get("ink", {}).get("hex")
    seal = surfaces.get("seal", {}).get("hex")
    brand_text = (ROOT / "brand.config.ts").read_text(encoding="utf-8")
    match = THEME.search(brand_text)
    if match is None:
        found.append("brand.config.ts has no themeColor hex")
    elif match.group(1) != paper:
        found.append(
            f"brand themeColor {match.group(1)} does not match tokens paper {paper}"
        )

    logo = (ROOT / "brand" / "logo.svg").read_text(encoding="utf-8")
    favicon = (ROOT / "brand" / "favicon.svg").read_text(encoding="utf-8")
    if ink and ink not in logo:
        found.append("logo.svg does not use the ink hex")
    if seal and seal not in logo:
        found.append("logo.svg does not use the seal hex")
    if paper and paper not in favicon:
        found.append("favicon.svg does not use the paper hex")

    for path in fixtures:
        data = json.loads(path.read_text(encoding="utf-8"))
        for track in data["tracks"]:
            token = track["color_token"]
            if token not in tracks:
                found.append(f"{path.name}: unknown color_token {token}")
    return found


def _teaching_invariants(fixtures: list[Path]) -> list[str]:
    by_name = {path.name: json.loads(path.read_text(encoding="utf-8")) for path in fixtures}
    found: list[str] = []
    cosmic = by_name.get("big-bang-to-present.json")
    compare = by_name.get("dinosaurs-vs-roman-empire.json")
    if cosmic is None or compare is None:
        return ["missing a required fixture"]

    cosmic_items = {item["id"]: item for item in cosmic["items"]}
    bang = cosmic_items["big-bang"]
    phanerozoic = cosmic_items["phanerozoic"]
    scripts = cosmic_items["early-scripts"]
    if bang["start_bp"] != 13_787_000_000 or bang["end_bp"] != 13_787_000_000:
        found.append("big bang anchor must be 13,787,000,000 bp")
    if bang["uncertainty_years"] != 20_000_000:
        found.append("big bang uncertainty must be 20 million years")
    if phanerozoic["start_bp"] / bang["start_bp"] >= 0.05:
        found.append("Phanerozoic should be under 5% of the age of the universe")
    if cosmic["viewport"]["scale_mode"] != "log":
        found.append("cosmic fixture must use log scale")
    if not any(item["status"] == "staged" for item in cosmic["items"]):
        found.append("cosmic fixture needs one staged item so quarantine is exercised")
    if scripts["start_bp"] != 1999 + 3400:
        found.append("early scripts must start at 3400 BCE on the b2k clock")

    items = {item["id"]: item for item in compare["items"]}
    stego = items["stegosaurus"]
    trex = items["tyrannosaurus-rex"]
    rome = items["western-roman-empire"]
    han = items["han-dynasty"]
    dinosaurs = items["non-avian-dinosaurs"]
    gap = stego["end_bp"] - trex["start_bp"]
    since_trex = trex["end_bp"]
    if gap <= since_trex:
        found.append("Stegosaurus-to-T. rex gap must exceed T. rex-to-present")
    dinosaur_years = dinosaurs["start_bp"] - dinosaurs["end_bp"]
    rome_years = rome["start_bp"] - rome["end_bp"]
    if rome_years <= 0 or dinosaur_years <= rome_years * 1000:
        found.append("dinosaur span must dwarf the Western Roman Empire")
    overlaps = han["start_bp"] > rome["end_bp"] and rome["start_bp"] > han["end_bp"]
    if not overlaps:
        found.append("Han dynasty must overlap the Western Roman Empire")
    if compare["viewport"]["scale_mode"] != "linear":
        found.append("dinosaur comparison must use linear scale")
    if rome["start_bp"] != 1999 + 27 or rome["end_bp"] != 2000 - 476:
        found.append("Western Roman Empire bounds do not match 27 BCE–476 CE")
    return found


def _contract_parity(schema: dict) -> list[str]:
    """Every schema property exists on the TypeScript interface and the Pydantic class."""
    types = (SPEC / "src" / "types.ts").read_text(encoding="utf-8")
    models = (SPEC / "python" / "epochspec" / "models.py").read_text(encoding="utf-8")
    pairs = {
        "Viewport": schema["$defs"]["viewport"]["properties"],
        "Track": schema["$defs"]["track"]["properties"],
        "SceneItem": schema["$defs"]["item"]["properties"],
        "Source": schema["$defs"]["source"]["properties"],
        "Overlay": schema["$defs"]["overlay"]["properties"],
        "OverlaySpan": schema["$defs"]["overlaySpan"]["properties"],
        "Suggestion": schema["$defs"]["suggestion"]["properties"],
        "SceneMeta": schema["properties"]["meta"]["properties"],
        "SceneSpec": schema["properties"],
    }
    found: list[str] = []
    for name, props in pairs.items():
        ts_body = _ts_block(types, name)
        py_body = _py_block(models, name)
        if not ts_body:
            found.append(f"types.ts is missing interface {name}")
        if not py_body:
            found.append(f"models.py is missing class {name}")
        for prop in props:
            if ts_body and re.search(rf"^\s+{prop}\??:", ts_body, re.M) is None:
                found.append(f"types.ts {name} is missing {prop}")
            if py_body and re.search(rf"^\s+{prop}:", py_body, re.M) is None:
                found.append(f"models.py {name} is missing {prop}")
    if not found:
        print("ok schema, TypeScript, and Pydantic field parity")
    return found


def _ts_block(text: str, name: str) -> str:
    match = re.search(rf"interface {name}\b", text)
    if match is None:
        return ""
    start = text.find("{", match.end())
    end = text.find("\n}", start)
    return text[start:end]


def _py_block(text: str, name: str) -> str:
    match = re.search(rf"^class {name}\b.*$", text, re.M)
    if match is None:
        return ""
    nxt = re.search(r"^class ", text[match.end() :], re.M)
    end = match.end() + nxt.start() if nxt else len(text)
    return text[match.end() : end]


def _error_path(error: ValidationError) -> str:
    return "/".join(str(part) for part in error.absolute_path)


def _format_schema_error(error: ValidationError) -> str:
    path = _error_path(error) or "(root)"
    return f"{path}: {error.message}"


if __name__ == "__main__":
    sys.exit(main())

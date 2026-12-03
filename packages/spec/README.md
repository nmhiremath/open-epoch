# EpochSpec v1

The scene contract shared by `apps/web` and `apps/api`. One JSON document, a `SceneSpec`, describes everything either side needs to draw or to answer: the window, the tracks, the items, the comparison overlays, the suggested next questions, and a short `meta` block.

| File | Role |
| --- | --- |
| `epochspec.v1.schema.json` | Contract of record (JSON Schema draft 2020-12). |
| `src/types.ts` | TypeScript. Same fields. |
| `python/epochspec/models.py` | Pydantic v2. Same fields, plus referential checks. |
| `fixtures/` | Golden scenes. Both must validate. |
| `scripts/validate.py` | Schema, Pydantic, field parity, brand tokens, teaching claims. |

## Time

Years before 2000 CE, as a float64. Larger `start_bp` is earlier. `0` is the start of 2000 CE.

```
Y CE  → 2000 − Y
Y BCE → 1999 + Y
```

`scale_units` is always `years_before_2000ce`. Do not store radiocarbon BP (1950) or a JavaScript `Date`. The long form is [ADR 001](../../docs/adr/001-epochspec-architecture.md).

## Fixtures

- `fixtures/big-bang-to-present.json` — log view from 13.787 Ga to the present. Cosmic, geologic, evolutionary, and human anchors, plus one `staged` row.
- `fixtures/dinosaurs-vs-roman-empire.json` — linear comparison. The gap from Stegosaurus to *T. rex* is longer than *T. rex* to the present, and the Han dynasty overlaps the Western Roman Empire.

Track `color_token` values are keys in the root `tokens.json`, never hex.

## Check

```bash
python3 -m pip install "pydantic>=2" "jsonschema>=4"
python3 packages/spec/scripts/validate.py
```

Unknown fields are rejected. A period must have a duration. Item, track, overlay, and parent ids must resolve, and parent chains must not cycle. A `timeline` suggestion must carry a viewport. A `comparison` overlay needs two spans.

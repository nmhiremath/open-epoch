# ADR 001 — EpochSpec architecture

**Status:** Accepted (v0.1a foundation)

Two applications will be built in parallel: a renderer and an API. They stay aligned only if neither owns the scene format.

## Decision

`apps/web` and `apps/api` are decoupled by a single contract, **EpochSpec v1**, in `packages/spec`. The JSON Schema is the contract of record. `src/types.ts` and `python/epochspec/models.py` match it field for field. `packages/spec/scripts/validate.py` fails if a fixture, a token, or that field list drifts.

### Two entities

| | Responsibility |
| --- | --- |
| `apps/web` | Draw a `SceneSpec`. Pan, zoom, linear/log, the ruler, overlays. No historical literals and no hex values in components. |
| `apps/api` | FastAPI and Strawberry GraphQL. Compose a `SceneSpec` from Postgres. Later: `SSE /chat/stream` orchestrated with LangGraph. |

GraphQL may use camelCase (`startBp`, `scaleMode`, `coverageWarning`). The JSON contract stays snake_case. The API translates at the edge. It does not invent a second schema.

The database may store periods and events in separate tables. Both serialize as `items[]`. `kind` is `"period"` or `"event"`. A column named `domain` or `region`, if the API keeps one, maps to `system` or `spatial_scope` on the way out.

### Time

Every bound is a float64 count of **years before 2000 CE** (the geologic b2k zero). Larger `start_bp` is earlier. `0` is the start of 2000 CE. Dates after that year are negative.

```
bp = 2000 − astronomical_year
astronomical year of Y CE  = Y
astronomical year of Y BCE = 1 − Y
```

So 27 BCE is 2026 and 476 CE is 1524. A geologic age in Ma is multiplied by 1,000,000. The Holocene base on the ICS chart, 0.0117 Ma, is 11,700 on this clock with no extra conversion.

This is not radiocarbon BP, which counts from 1950. A calibrated radiocarbon age converts by subtracting 50 years, and the calibration itself is a separate problem the schema does not hide. It is also not a JavaScript `Date`. `Date` cannot represent deep time, and the web renderer must not use it as the domain.

`precision` (`ga`, `ma`, `ka`, `century`, `year`, `day`) is how the bound should be spoken. `uncertainty_years` is the half-width of the less precise bound, not a second duration. When a living species uses `end_bp: 0`, the notes say the uncertainty belongs to the origin.

`scale_mode` is chosen for the claim. **Log** when the viewport spans many orders of magnitude and the question is “where does this sit?”. **Linear** when the claim is proportional length. The cosmic fixture is log. The dinosaur comparison is linear, because a log axis would hide the inequality it exists to show.

### Facets, not one tree

Items follow the spirit of [PeriodO](https://perio.do): a period is a claim with a spatial extent and a bibliographic authority, not a node that must hang under a single world chronology.

- `system` — cosmological, planetary, geologic, biological, historical, or a later pack’s term. Open vocabulary.
- `spatial_scope` — where it applies. “Bronze Age” in the Indus is not a child of “Bronze Age” in Europe.
- `parent_id` — optional broader item. Cycles are invalid. Cross-track parents are allowed.
- `scale_level` — 0 is coarsest. Finer ranks appear as the viewport narrows.
- `pack_ids` — topic packs. The API may filter on them. Empty means “in no pack yet,” not “global.”

`significance_tier` runs from 1 (landmark, kept on the widest views) to 5 (peripheral, dropped first). A starting cull for the API, tunable without a schema change:

| Viewport span | Tiers in the payload |
| --- | --- |
| > 1 billion years | 1 |
| > 1 million years | 1–2 |
| > 10,000 years | 1–3 |
| > 100 years | 1–4 |
| narrower | 1–5 |

Culling decides what the server sends. Lod fading is separate and happens in the client from `min_span_bp` / `max_span_bp` (see the [design notes](../design/README.md)). An item can be in the payload and still faded.

### Quarantine

`status` is `canonical` or `staged`. Curated seed data is canonical. Anything a model writes later is staged, rendered as unsettled, and excluded from the canonical retrieval set until a person promotes it. The model that wrote a row cannot promote it. The cosmic fixture includes one staged item so the client has a real row to practice on.

`meta.coverage_warning` is how a scene admits it is sparse. `meta.bias_audit_notes` records whose story the framing might erase. Both are optional. Silence is not a claim of completeness.

### Day-0 golden eval bar

The bar exists before any language model is wired, so “we will test later” cannot be the plan.

Today the bar is structural, and it is already enforced:

- Every fixture validates against `epochspec.v1.schema.json` and the Pydantic model.
- The validator checks the teaching claims in the fixtures: the Phanerozoic is a thin slice of cosmic time; the Stegosaurus-to-*T. rex* gap is longer than *T. rex*-to-present; the Han dynasty overlaps the Western Roman Empire; the cosmic scene is log and the comparison is linear.
- A scene that fails validation is not servable. A staged item is not narration-safe.

Issue #6 adds the question harness (expected entities, spans, and tolerances) on top of this bar. It does not replace it. Live model calls stay out of CI until chat exists, and even then a failing eval cannot be merged as canonical content.

## Consequences

- Web and API work can proceed against the fixtures with no shared database.
- A new field is a change to three files plus this decision’s amendment, not a private interface in one app.
- Track color is a token name. Hex lives only in `tokens.json`, which also holds the spoken color name so narration and canvas cannot diverge.
- The contract will feel strict about ids, unknown fields, and time order. That strictness is the product.

# apps/api

FastAPI and Strawberry GraphQL. This service reads periods, events, presets, and comparisons from Postgres and returns an [EpochSpec v1](../../packages/spec/README.md) scene. The web app is a separate package and is not part of this tree.

A scene is the JSON Schema document: snake_case, `version` `"1.0"`, time in years before 2000 CE. GraphQL arguments are camelCase (`startBp`, `endBp`, `scaleMode`, `packs`). The `scene` field is that document, not a second shape. Track colors are keys from `tokens.json` (`indigo`, `ochre`, `sage`, `terracotta`). Hex stays in the token file.

Curated rows are `canonical`. The `status` column defaults to `canonical`. Anything a model writes later must be inserted as `staged`; `scene` does not return staged rows.

## Run locally

Postgres, Python 3.11+, and a `DATABASE_URL`. The URL may be `postgresql://` or `postgresql+asyncpg://`. This package does not invent a password. Copy the placeholders in the repo `.env.example` and point them at your own database.

```bash
python3 -m pip install -e ../../packages/spec/python
python3 -m pip install -e ".[dev]"
export DATABASE_URL=postgresql://127.0.0.1:5432/open_epoch
export API_CORS_ORIGINS=http://localhost:3000
alembic upgrade head
python3 -m open_epoch_api.seed
python3 -m uvicorn open_epoch_api.main:app --reload --port 8000
```

`GET /health` returns `{"status":"ok","database":"connected"}` when `SELECT 1` succeeds, and HTTP 503 when it does not.

`POST /graphql` and `GET /graphql` serve the schema. A wide log view:

```graphql
{
  scene(startBp: 14000000000, endBp: 0, scaleMode: LOG) 
}
```

`presets` and `comparisons` are the curated reads. `scaleMode` defaults to `LOG`.

The seed is idempotent. Running it twice updates the same slugs and does not add rows. It loads 107 periods and 29 events (136 anchors) from 13.787 billion years before 2000 CE to the present, 7 presets, and 4 comparisons:

- Stegosaurus to *T. rex* (80 million years) against *T. rex* to the year 2000 (66 million years).
- The non-avian dinosaur span against the 502-year Western Roman Empire.
- Cleopatra's death closer to the Apollo 11 landing than to the Great Pyramid.
- The Uruk period (900 years) and the Mature Indus cities (700 years) each outlast the industrial era up to 2000 (240 years).

Presets cover the cosmic log view, Earth in deep time, dinosaurs and empires, ancient civilizations across regions, the Holocene, the classical states, and the modern era. Anchors keep the ICS eon–era–period–epoch ranks, the big five extinctions, and human history across South Asia, East Asia, the Middle East and North Africa, Sub-Saharan Africa, Europe, the Americas, and Oceania. Bronze and iron ages are regional. They are not one global tree.

`python3 apps/api/scripts/audit_seed.py` (from the repo root) checks every row and the generated scenes against EpochSpec v1, rejects duplicate slugs or titles, and exits non-zero if a deep-time era or one of those seven regions falls below its minimum, or if Europe/Western entries exceed 30 percent of the regionally assigned human-history rows.

## What `scene` keeps

An item is included when its interval overlaps `[endBp, startBp]` (larger `start_bp` is earlier), its `pack_ids` hit `packs` when that argument is non-empty, and its `significance_tier` survives the viewport span. The thresholds are the ones in [ADR 001](../../docs/adr/001-epochspec-architecture.md):

| Viewport span | Tiers kept |
| --- | --- |
| > 1 billion years | 1 |
| > 1 million years | 1–2 |
| > 10,000 years | 1–3 |
| > 100 years | 1–4 |
| narrower | 1–5 |

`parent_id` is dropped when the parent was culled, so the document still validates. A comparison overlay is included only when every item it names is in the scene. `min_span_bp` and `max_span_bp` are copied for the client; they are not a second server filter.

`meta.coverage_warning` is set when the culled scene is thin (fewer than four items, or fewer than twelve across more than a billion years) or when the only named historical region in view is a single place. `meta.bias_audit_notes` names the regions that are actually present. A scene that fails the JSON Schema or the Pydantic model is not returned.

Events store `domain` and `region`. Those become `system` and `spatial_scope` on the way out. `parent_id` may name a period or an event, so it is a slug rather than a foreign key.

## Tests

`pytest` needs a local Postgres it can log into without a password in the repo. The default is peer auth over the Unix socket, database `open_epoch_pytest`, role `ubuntu`:

```bash
export TEST_DATABASE_URL=postgresql+asyncpg://ubuntu@/open_epoch_pytest?host=/var/run/postgresql
python3 -m pytest
```

The fixture creates that database if the role can, drops and recreates `public`, runs `alembic upgrade head`, and seeds. Set `TEST_DATABASE_URL` to any other Postgres URL when peer auth is not how your machine is set up. The suite does not read a password out of a committed file.

```bash
python3 apps/api/scripts/audit_seed.py      # from the repo root; no database required
python3 apps/api/evals/run_evals.py         # needs DATABASE_URL after migrate and seed
python3 packages/spec/scripts/validate.py   # from the repo root; unchanged by this app
```

`run_evals.py` builds one scene per question in `evals/golden_questions.json` and checks EpochSpec compliance and the date math. Hosting for this image, the web app, and Postgres is in [deployments](../../docs/process/deployments.md).

## Image

Cloud provisioning is out of scope. The Dockerfile is the image definition only. Build it from the repository root so the schema and `tokens.json` are in the context:

```bash
docker build -f apps/api/Dockerfile -t open-epoch-api .
```

`OPEN_EPOCH_ROOT` inside the image points at those two files. Provide `DATABASE_URL` and `API_CORS_ORIGINS` at run time. Migrate and seed as a separate step; the process does not do either on startup.

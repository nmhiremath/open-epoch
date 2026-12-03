# Open Epoch

A login-free atlas of deep time. Open Epoch lets a curious person feel how empty the past is, how wide the uncertainty is, and how many sources disagree — without an account.

The public name is **Open Epoch**. Code, packages, and this repository stay `open-epoch`.

## Vision

History on a screen usually looks like a list, or like a timeline that gives the last century half the pixels. Both hide the thing worth seeing: proportion.

Open Epoch is a horizontal atlas. Time runs from earlier on the left to later on the right. A scene is data, not a drawing baked into the client. The same `SceneSpec` can be a log view of 13.8 billion years or a linear comparison in which the gap between Stegosaurus and *T. rex* is longer than the gap between *T. rex* and us.

Two rules keep that honest:

- Bounds carry a precision and an uncertainty. The UI is not allowed to look more exact than the record.
- More than one place and more than one source can occupy the same years. A Rome-only human track is a bug.

## Architecture

The web app and the API share one contract and no schema of their own. `packages/spec` is that contract: JSON Schema, TypeScript types, and Pydantic models for EpochSpec v1.

```mermaid
flowchart LR
  Web["apps/web — Next.js renderer on Vercel"]
  API["apps/api — FastAPI and Strawberry on Cloud Run"]
  DB["Postgres and pgvector on Supabase"]
  Spec["packages/spec — EpochSpec v1"]

  Web -->|"GraphQL and SSE"| API
  API --> DB
  Spec -.->|"SceneSpec contract"| Web
  Spec -.->|"SceneSpec contract"| API
```

`apps/web` only renders a scene. `apps/api` is the only writer: FastAPI, Strawberry GraphQL, and a later `SSE /chat/stream` path orchestrated with LangGraph. Postgres holds periods, events, and embeddings. Both apps live in this repository and read the scene contract from `packages/spec`.

## Repository

```
open-epoch/
├── apps/
│   ├── api/                 # FastAPI, GraphQL, seed, golden evals
│   └── web/                 # Next.js canvas
├── brand/                   # logo.svg, favicon.svg
├── docs/
│   ├── adr/                 # 001 — EpochSpec architecture
│   ├── design/              # visual language and LOD zoom
│   ├── prd/                 # v0.1 product scope
│   └── process/             # story → PR → human merge, deployments
├── packages/
│   └── spec/                # EpochSpec v1 schema, types, models, fixtures
├── .cursor/rules/           # pointers for coding agents
├── .github/workflows/       # ci.yml — contract, web, and API
├── brand.config.ts          # public name, tagline, metadata
├── tokens.json              # paper, ink, and named track colors
└── .env.example             # placeholders only
```

| Path | Role |
| --- | --- |
| `brand.config.ts` | Name, tagline, and social/metadata defaults. |
| `tokens.json` | Surface palette, type, spacing, and track colors. Every track color has a hex and a spoken name. |
| `packages/spec/epochspec.v1.schema.json` | The scene contract. |
| `packages/spec/fixtures/` | Golden scenes for offline UI work. |

## Quickstart

The contract check does not need a database:

```bash
python3 -m pip install "pydantic>=2" "jsonschema>=4"
python3 packages/spec/scripts/validate.py
```

A clean run validates both fixtures against the JSON Schema and the Pydantic models, checks that TypeScript and Python still carry every schema field, and confirms each track color has a name and a hex.

To run the API and the canvas, point `DATABASE_URL` at a Postgres database you control. The full note, including Vercel, Supabase, and Cloud Run, is [Deployments](docs/process/deployments.md).

```bash
export DATABASE_URL=postgresql://127.0.0.1:5432/open_epoch
export API_CORS_ORIGINS=http://localhost:3000
export NEXT_PUBLIC_API_URL=http://localhost:8000
python3 -m pip install -e packages/spec/python -e "apps/api[dev]"
( cd apps/api && alembic upgrade head )
python3 -m open_epoch_api.seed
python3 -m uvicorn open_epoch_api.main:app --port 8000
```

In another shell, `cd apps/web && npm ci && npm run dev`. The atlas is at `http://localhost:3000`.

Read next:

- [Product scope](docs/prd/v0.1.md)
- [Architecture decision](docs/adr/001-epochspec-architecture.md)
- [Visual language](docs/design/README.md)
- [How we ship](docs/process/swe-workflow.md)
- [Deployments](docs/process/deployments.md)
- [EpochSpec v1](packages/spec/README.md)

## Milestone

**Now — v0.1.** A seeded Postgres catalog, a GraphQL scene API, and a Next.js canvas with the detail drawer and shareable links. GitHub Actions runs the EpochSpec contract, the web typecheck and build, the API lint and tests, and the golden-eval harness on every pull request.

**Next.** v0.2 is free roam and topic packs. v0.3 is session chat. Model-written rows stay `staged` until a person promotes them. See the [PRD](docs/prd/v0.1.md) for what is deliberately not in v0.1.

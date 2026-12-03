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

`apps/web` only renders a scene. `apps/api` is the only writer: FastAPI, Strawberry GraphQL, and a later `SSE /chat/stream` path orchestrated with LangGraph. Postgres holds periods, events, and embeddings. Neither app is scaffolded yet.

## Repository

```
open-epoch/
├── apps/
│   ├── api/                 # Issue #2 — FastAPI walking skeleton
│   └── web/                 # Issue #3 — Next.js walking skeleton
├── brand/                   # logo.svg, favicon.svg
├── docs/
│   ├── adr/                 # 001 — EpochSpec architecture
│   ├── design/              # visual language and LOD zoom
│   ├── prd/                 # v0.1 product scope
│   └── process/             # story → PR → human merge
├── packages/
│   └── spec/                # EpochSpec v1 schema, types, models, fixtures
├── .cursor/rules/           # pointers for coding agents
├── .github/workflows/       # contract check (full CI is issue #6)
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

No application servers in this milestone. The check that matters is the contract:

```bash
python3 -m pip install "pydantic>=2" "jsonschema>=4"
python3 packages/spec/scripts/validate.py
```

A clean run validates both fixtures against the JSON Schema and the Pydantic models, checks that TypeScript and Python still carry every schema field, and confirms each track color has a name and a hex.

Read next:

- [Product scope](docs/prd/v0.1.md)
- [Architecture decision](docs/adr/001-epochspec-architecture.md)
- [Visual language](docs/design/README.md)
- [How we ship](docs/process/swe-workflow.md)
- [EpochSpec v1](packages/spec/README.md)

## Milestone

**Now — v0.1a foundation.** Monorepo, brand, Phase 0 docs, and the EpochSpec v1 contract. Web and API are placeholders.

**Next.** [#2](https://github.com/nmhiremath/open-epoch/issues/2) serves scenes from Postgres. [#3](https://github.com/nmhiremath/open-epoch/issues/3) draws them on a canvas. v0.1b adds the broader seed, the detail drawer, and the golden-eval harness. See the [PRD](docs/prd/v0.1.md) for what is deliberately not in v0.1.

# Deployments

v0.1 is three pieces that share one contract. The browser is a Next.js app on Vercel. The API is the container in `apps/api/Dockerfile`, running on Google Cloud Run. Postgres is Supabase. `packages/spec` is the scene contract, not a service. The web app imports its types. The API imports its models.

This page names environment variables. It does not contain passwords, tokens, project ids, or connection strings. Put those in the host's secret store, or in a local `.env` that is gitignored.

```mermaid
flowchart LR
  Browser["Browser"]
  Web["Vercel — apps/web"]
  API["Cloud Run — apps/api"]
  DB["Supabase Postgres"]

  Browser --> Web
  Web -->|"NEXT_PUBLIC_API_URL"| API
  API -->|"DATABASE_URL"| DB
```

A scene request is a GraphQL POST from the browser to the API origin. The API reads canonical rows and returns an EpochSpec v1 document. The web app does not invent events when that call succeeds.

## Run v0.1 locally

Postgres, Python 3.11+, and Node 22. Create a database you control. The commands below assume it is `open_epoch` on localhost. A socket URL works too when your machine uses peer auth: `postgresql://USER@/open_epoch?host=/var/run/postgresql`. Do not commit either URL.

From the repository root:

```bash
export DATABASE_URL=postgresql://127.0.0.1:5432/open_epoch
export API_CORS_ORIGINS=http://localhost:3000
export NEXT_PUBLIC_API_URL=http://localhost:8000

python3 -m pip install -e packages/spec/python -e "apps/api[dev]"
( cd apps/api && alembic upgrade head )
python3 -m open_epoch_api.seed
python3 -m uvicorn open_epoch_api.main:app --port 8000
```

`GET http://localhost:8000/health` returns `{"status":"ok","database":"connected"}` when the database accepts `SELECT 1`.

In a second shell:

```bash
cd apps/web
npm ci
npm run dev
```

The atlas is at `http://localhost:3000`. With `NEXT_PUBLIC_API_URL` unset, the canvas uses the fixtures in `packages/spec/fixtures/` and does not call the API.

Checks that do not need a browser:

```bash
python3 packages/spec/scripts/validate.py
python3 apps/api/scripts/audit_seed.py
python3 apps/api/evals/run_evals.py
```

`run_evals.py` needs the migrated, seeded database in `DATABASE_URL`. The seed is idempotent. Running it a second time updates the same slugs.

## Vercel

`apps/web` is the Vercel project.

- Root directory: `apps/web`.
- Framework: Next.js. Production branch: `main`.
- Pull requests get preview deployments. Production builds from `main`.
- Set `NEXT_PUBLIC_API_URL` for Production and for Preview. The value is the Cloud Run origin, with no path. Next inlines `NEXT_PUBLIC_*` at build time, so a change needs a new build.
- The preview origin changes with the branch. Copy that origin into the API's `API_CORS_ORIGINS` before the browser can call the API from the preview. The API allows an explicit list, not a wildcard.

The web app has no server secret. It only needs the API origin.

## Supabase

Supabase is the managed Postgres. v0.1 uses ordinary tables: periods, events, presets, and comparisons. The migrations do not create a vector column. pgvector can be enabled on the same database later, when retrieval exists. It is not part of bringing v0.1 up.

- Create a project and take the Postgres connection string from the Supabase dashboard.
- Store it as `DATABASE_URL` on Cloud Run and in your local shell. The API accepts `postgres://`, `postgresql://`, and `postgresql+asyncpg://`.
- If the project restricts database connections by network, allow the Cloud Run service to connect. Do not paste the string into a commit.
- Apply the schema and the catalog once, from a checkout that has the same `DATABASE_URL`:

```bash
( cd apps/api && alembic upgrade head )
python3 -m open_epoch_api.seed
```

The running container does not migrate or seed on startup.

## Google Cloud Run

The image is built from the repository root so the schema and `tokens.json` are in the build context:

```bash
docker build -f apps/api/Dockerfile -t open-epoch-api .
```

Push that image to Artifact Registry in the Google Cloud project, then deploy it to Cloud Run. The image listens on `PORT`. Cloud Run sets `PORT`. The Dockerfile defaults it to 8080.

On the service, set:

- `DATABASE_URL` — the Supabase connection string, as a secret.
- `API_CORS_ORIGINS` — the Vercel production origin and any preview origins, comma-separated.

Leave `LLM_API_KEY` unset. Session chat is not in v0.1.

`GCP_PROJECT_ID` and `GCP_REGION` are inputs to `gcloud` and to the Artifact Registry path. The API process does not read them.

Migrate and seed as a one-off against that same `DATABASE_URL` before sending traffic. A new container must not be the thing that invents a database URL or a catalog.

## Variables

| Name | Read by | Role |
| --- | --- | --- |
| `DATABASE_URL` | API, Alembic, seed, evals | Postgres connection string. |
| `API_CORS_ORIGINS` | API | Comma-separated browser origins allowed to call the API. |
| `NEXT_PUBLIC_API_URL` | Web, at build time | API origin, no path. |
| `LLM_API_KEY` | nothing in v0.1 | Leave unset until session chat. |
| `OPEN_EPOCH_ROOT` | API, when set | Checkout or image root that holds `tokens.json` and the schema. The Docker image sets it. |
| `PORT` | API process | Port the container listens on. Cloud Run sets it. |
| `GCP_PROJECT_ID` | deploy commands | Google Cloud project for Cloud Run and Artifact Registry. |
| `GCP_REGION` | deploy commands | Region for the Cloud Run service. |
| `TEST_DATABASE_URL` | API tests | Postgres URL for `pytest`. CI sets it. Not a production setting. |

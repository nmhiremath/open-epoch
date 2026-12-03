# How a change ships

One path, from idea to a merge a person performs: **Story → Task → PR → CI / review → HITL merge**.

Agents may open the work. A person merges it. A green check is necessary and not sufficient.

## The path

1. **Story.** A short issue in the voice of the reader. Who is served, what they should feel or be able to do, and what would make the change a mistake. Product shape lives in [the v0.1 PRD](../prd/v0.1.md).
2. **Task.** One issue, small enough for one pull request. It states scope, out of scope, dependencies, and acceptance criteria that can be checked. This repository’s foundation issue is the pattern.
3. **PR.** A branch off `main`, one task, a summary of what changed, and a test plan. Link the issue with `Closes #N` when the PR finishes it.
4. **CI / review.** [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) runs on every pull request and on every push to `main`. The contract job runs `packages/spec/scripts/validate.py`. The web job typechecks, tests, and builds `apps/web`. The API job lints with ruff, migrates and seeds Postgres, and runs `audit_seed.py`, `pytest`, and the golden-eval harness. Reviewers read the diff against the acceptance criteria, the [design notes](../design/README.md), and the [architecture decision](../adr/001-epochspec-architecture.md). A green check is necessary and not sufficient.
5. **HITL merge.** A person merges to `main`. Agents do not merge their own pull requests. Staging rows (`status: "staged"`) follow the same rule: a model may propose, a person promotes.

## Definition of Ready

A task can be started when all of these are true:

- The reader and the behavior are named.
- Acceptance criteria are checkable, not a vibe.
- Out of scope is explicit, including anything that belongs to a later issue.
- Dependencies are either done or called out as fixtures the work may use in parallel.
- Nothing in the issue is a secret, a credential, or a private note. This repository is public.

## Definition of Done

A task is done when all of these are true:

- Every acceptance criterion is met and described in the PR.
- `python3 packages/spec/scripts/validate.py` passes if the change touches scenes, tokens, or the contract.
- New scene fields landed in the JSON Schema, `packages/spec/src/types.ts`, and `packages/spec/python/epochspec/models.py` together. One of the three is a bug.
- Docs that the change makes wrong are updated in the same PR. The README shell below is refreshed only when a milestone actually changes the public map.
- The diff contains no `.env` files, tokens, or private notes. `.env.example` stays placeholders.

## Pull requests

- Branches for agent work use `cursor/<short-topic>-<suffix>`. Keep the name lowercase.
- The subject line says what changed, in the imperative.
- The body says what a reviewer should look at and how it was checked.
- One task per PR. A drive-by rewrite of an unrelated doc is a separate change.
- `Closes #N` only when the issue’s criteria are actually met.

## Evergreen shell, milestone refresh

The root [README](../../README.md) is a shell, not a changelog. These sections stay, in this order, and keep their jobs:

| Section | Job |
| --- | --- |
| Opening | One paragraph: what Open Epoch is, and the public name versus `open-epoch`. |
| Vision | Why proportion, uncertainty, and multiple viewpoints matter. |
| Architecture | The Mermaid diagram of web, API, database, and `packages/spec`. |
| Repository | The directory map. Paths must match the tree. |
| Quickstart | The shortest command that proves the contract. |
| Milestone | What is true *now*, plus pointers. Not a history. |

When a milestone ships, **refresh** the Milestone section and any path the map got wrong. Do not append a release diary to the README, and do not rewrite the shell from scratch because a sentence could be livelier. The PRD and ADRs hold the history. The README holds the current map.

## What does not belong in git

Real `DATABASE_URL` values, API keys, billing notes, and personal scratch files. If a value would be harmful in a public clone, it does not go in the diff. Placeholders live in `.env.example` and nowhere else.

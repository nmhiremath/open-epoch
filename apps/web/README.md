# apps/web

The walking skeleton for Open Epoch: a Next.js (App Router) canvas that draws an EpochSpec scene. It does not invent events, dates, or colors. Scenes come from EpochSpec, colors from `tokens.json`, and the public name from `brand.config.ts`.

## Run

```bash
cd apps/web
npm install
npm test
npm run typecheck
npm run dev
```

The dev server is at `http://localhost:3000`. With `NEXT_PUBLIC_API_URL` unset, the atlas merges the golden fixtures in `packages/spec/fixtures/` and works offline. Presets and comparisons are derived from those fixtures.

Set `NEXT_PUBLIC_API_URL` (see the repo `.env.example`) to fetch a live scene from the API. The client `POST`s to `${NEXT_PUBLIC_API_URL}/graphql`. `scene` is an EpochSpec JSON document (snake_case). Arguments are camelCase, and `ScaleMode` is `LOG` or `LINEAR`:

```graphql
query Scene($startBp: Float!, $endBp: Float!, $scaleMode: ScaleMode!, $packs: [String!]) {
  scene(startBp: $startBp, endBp: $endBp, scaleMode: $scaleMode, packs: $packs)
}

query Catalog {
  presets { id title summary startBp endBp scaleMode focusBp packs }
  comparisons { id label note spans { label startBp endBp itemIds } }
}
```

If a request fails or the payload is not usable, that query falls back to the fixtures and is not asked again until reload. A live catalog replaces fixture rows that share an id. Fixture rows the seed does not list yet stay on the panel.

## Interaction

Drag the timeline to pan. Scroll or pinch to zoom on the pointer. The scale control switches `log` and `linear` without moving the year window. Keyboard, when the timeline has focus: arrows pan, `+` and `-` zoom.

Click a period bar or a point event to open its detail drawer (uncertainty, taxonomy, sources). Escape, the close control, or a click on empty paper dismisses it.

The side panel lists curated presets and comparisons. Choosing one eases the window to that view and, for a comparison, draws its bracket. Copy link writes the current URL.

The address bar stores `start`, `end`, `scale`, and optional `packs`, `item`, and `compare`. A continuous pan or zoom updates that URL in place. A new Back entry is pushed on the first movement of a gesture, then replaced until the view has been still for about 1.5 seconds — or immediately when a preset, comparison, scale, or item is chosen. Back and Forward restore the window, the scale, the active comparison, and the open item.

Time is a float64 count of years before 2000 CE. The renderer does not use `Date`.

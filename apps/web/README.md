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

The dev server is at `http://localhost:3000`. With `NEXT_PUBLIC_API_URL` unset, the atlas loads the golden fixtures in `packages/spec/fixtures/` and works offline.

Set `NEXT_PUBLIC_API_URL` (see the repo `.env.example`) to fetch a live scene from the API walking skeleton. The client `POST`s to `${NEXT_PUBLIC_API_URL}/graphql`:

```graphql
query Scene($startBp: Float!, $endBp: Float!, $scaleMode: ScaleMode!) {
  scene(startBp: $startBp, endBp: $endBp, scaleMode: $scaleMode) { ... }
}
```

`ScaleMode` is `LOG` or `LINEAR`. Fields are camelCase. If the request fails or the payload is not a valid scene, the fixture for the active preset is used and the API is not asked again until reload.

## Interaction

Drag the timeline to pan. Scroll or pinch to zoom on the pointer. The scale control switches `log` and `linear` without moving the year window. The two scene buttons load the cosmic fixture and the dinosaur comparison. Keyboard: arrows pan, `+` and `-` zoom, when the timeline has focus.

Time is a float64 count of years before 2000 CE. The renderer does not use `Date`.

# Visual language

Open Epoch should look like a well-printed atlas page: warm paper, ink, a hairline rule, and one seal-red tick for the mark. Color is how a reader tells tracks apart. It is not decoration.

The public name and metadata live in `brand.config.ts`. Every color, the type pairing, spacing, and corner radius live in `tokens.json`. Components read those files. They do not restate them.

## Tokens

`tokens.json` has two color groups.

**Surface.** `paper`, `paper-raised`, `ink`, `ink-soft`, `graphite`, `hairline`, `rule`, and `seal`. Paper (`#F3EEE4`) is also `themeColor` in `brand.config.ts`. Seal is the logo tick and rare emphasis. It is not a track color, and it is never a gradient.

**Track.** The only colors a timeline may paint. Each entry has a `hex` and a `name`:

| Token | Name | Use |
| --- | --- | --- |
| `ochre` | Ochre | Earth and geologic time |
| `cobalt` | Cobalt | A second cool track, when a scene needs one |
| `terracotta` | Terracotta | Human history |
| `sage` | Sage | Life |
| `slate` | Slate | Boundaries and quiet comparison marks |
| `indigo` | Indigo | Cosmos. A muted ink, not a glow |
| `umber` | Umber | Spare earth tone for a later pack |

A scene stores `color_token: "sage"`. The canvas looks up Sage’s hex. A narrator says “the Sage track,” never a hex and never a synonym invented at sentence time. If a new track color is needed, it is added to `tokens.json` with both fields. A hex in a component is a bug.

Type is an editorial pairing: **Newsreader** for display, **Source Serif 4** for reading, **Public Sans** for UI chrome, **IBM Plex Mono** for years and uncertainties. Numbers are tabular and monospaced so a bound does not reflow as it changes. Spacing is a 4-pixel grid. Radius stops at 4 pixels. Cards are frames, not pills.

## Horizontal semantic zoom

Time moves left to right for a left-to-right reader: larger `start_bp` on the left, the year 2000 on the right. The interaction is the Scale of the Universe turned on its side. Zoom changes which *ideas* are visible, not just the font size.

Two mechanisms, and they are not the same:

- **Server culling** uses `significance_tier` and `scale_level`. Landmarks (tier 1, coarse `scale_level`) survive a viewport of billions of years. Peripheral rows drop out of the payload. The starting thresholds are in [ADR 001](../adr/001-epochspec-architecture.md).
- **Client LOD** uses `min_span_bp` and `max_span_bp` when the item has them. Full opacity only while the viewport span sits inside that window. Outside it, the mark fades. It does not pop. Missing bounds mean “no limit on that side.”

Labels that would collide fade with their mark. The canvas does not stack them into a pile and does not hide the collision with a hover-only tooltip as the primary fix.

**Linear** makes equal years equal pixels. Use it when the sentence is “this lasted longer than that.” **Log** keeps a cosmic span and a human span on one axis. Use it when the sentence is “where does this sit?”. The toggle preserves `focus_bp`.

Sub-pixel spans still need a voice. A 502-year empire on a 250-million-year linear axis will not have pixels. The overlay’s label and note carry the comparison; the hairline shows *where* it sits.

## The ruler

Graduations follow the viewport span, in order:

| Span (years) | Graduation |
| --- | --- |
| ≥ 1,000,000,000 | Ga |
| ≥ 1,000,000 | Ma |
| ≥ 10,000 | ka |
| ≥ 2,000 | Millennia |
| ≥ 500 | Centuries |
| ≥ 20 | Decades |
| narrower | Years |

Ticks are hairlines. Labels use the data face. The unit changes with the zoom; the axis does not sprout a second scale. Speak bounds at the item’s `precision`, not at the full float.

## Anti-patterns

**Generic “AI” styling.** No purple neon, no gradient meshes, no glow, no glassmorphism, no sparkle marks, no three-column grid of fake statistics. If a screen could belong to any chatbot, it is wrong. The test is a printed page: paper, ink, a rule, a named pigment.

**Recency bias.** Do not give the last 2,000 years half of a cosmic axis. That is what the linear/log pair is for. Do not fill empty deep time with decorative events so the screen looks busy. Emptiness is the observation. Set `coverage_warning` when the seed is thin.

**Western-source bias.** A comparison that uses the Roman Empire as “human history” is unfinished. Put a contemporary on the scene (the Han dynasty, in the dinosaur fixture) or say, in `bias_audit_notes`, who is missing. Do not hang regional periods under one fake global parent. `spatial_scope` is a facet.

**False precision and unnamed color.** Do not render more digits than `precision` allows. Do not drop the uncertainty. Do not paint a track with a one-off hex, and do not let narration call Ochre “gold” or “orange.” The token’s `name` is the word.

import type { OverlaySpan, SceneItem, SceneSpec, ScaleMode, Suggestion, Viewport } from "./epochspec";

/**
 * Curated windows and comparisons.
 *
 * The four ids shared with the API seed (`big-bang-to-present`,
 * `dinosaurs-and-empires`, `holocene-worlds`, `classical-states`, and the
 * two comparison ids) read their bounds from the golden fixtures, so a
 * live payload and the offline atlas name the same views. Earth and the
 * modern era, plus the cosmic and classical brackets, are derived the
 * same way for the eras the seed does not list yet. A live catalog
 * replaces any id it knows and keeps the rest.
 */
export interface ExplorePreset {
  id: string;
  title: string;
  summary: string;
  viewport: Viewport;
  packs: string[];
}

export interface ExploreComparison {
  id: string;
  label: string;
  note: string;
  spans: OverlaySpan[];
  viewport: Viewport;
  packs: string[];
}

export interface ExploreCatalog {
  presets: ExplorePreset[];
  comparisons: ExploreComparison[];
}

function mustItem(scene: SceneSpec, id: string): SceneItem {
  const item = scene.items.find((entry) => entry.id === id);
  if (!item) throw new Error(`Fixture is missing item ${id}.`);
  return item;
}

function mustSuggestion(scene: SceneSpec, id: string): Suggestion & { viewport: Viewport } {
  const suggestion = scene.suggestions.find((entry) => entry.id === id);
  if (!suggestion?.viewport) {
    throw new Error(`Fixture is missing a viewport on suggestion ${id}.`);
  }
  return suggestion as Suggestion & { viewport: Viewport };
}

function copyViewport(viewport: Viewport): Viewport {
  return {
    start_bp: viewport.start_bp,
    end_bp: viewport.end_bp,
    scale_mode: viewport.scale_mode,
    ...(viewport.focus_bp !== undefined ? { focus_bp: viewport.focus_bp } : {}),
  };
}

function windowToPresent(earlyBp: number, scale: ScaleMode, focusBp: number): Viewport {
  const start = earlyBp + Math.abs(earlyBp) * 0.04;
  const focus = Math.min(start, Math.max(0, focusBp));
  return { start_bp: start, end_bp: 0, scale_mode: scale, focus_bp: focus };
}

export function buildFixtureCatalog(cosmic: SceneSpec, detail: SceneSpec): ExploreCatalog {
  const earth = mustItem(cosmic, "earth-forms");
  const holocene = mustItem(cosmic, "holocene");
  const holoceneView = mustSuggestion(cosmic, "holocene-linear");
  const classical = mustSuggestion(detail, "rome-beside-han");
  const rome = mustItem(detail, "western-roman-empire");
  const han = mustItem(detail, "han-dynasty");
  const cosmicOverlay = cosmic.overlays.find((overlay) => overlay.id === "cosmic-slices");
  const stegoOverlay = detail.overlays.find((overlay) => overlay.id === "stegosaurus-trex-rome");
  const spanOverlay = detail.overlays.find((overlay) => overlay.id === "dinosaur-span-vs-rome");
  if (!cosmicOverlay || !stegoOverlay || !spanOverlay) {
    throw new Error("Fixture is missing a comparison overlay.");
  }
  if (!cosmic.meta.query || !detail.meta.query) {
    throw new Error("Fixture is missing meta.query.");
  }

  const modernStart = classical.viewport.end_bp + Math.abs(classical.viewport.end_bp) * 0.06;
  const modernFocus = Math.min(modernStart, Math.max(0, classical.viewport.end_bp));

  const presets: ExplorePreset[] = [
    {
      id: "big-bang-to-present",
      title: "Big Bang to the present",
      summary: cosmic.meta.query,
      viewport: copyViewport(cosmic.viewport),
      packs: [],
    },
    {
      id: "earth-and-geologic",
      title: "Earth and geologic time",
      summary: earth.summary,
      viewport: windowToPresent(earth.start_bp + earth.uncertainty_years, "log", earth.start_bp),
      packs: [],
    },
    {
      id: "dinosaurs-and-empires",
      title: "Dinosaurs and empires",
      summary: detail.meta.query,
      viewport: copyViewport(detail.viewport),
      packs: [],
    },
    {
      id: "holocene-worlds",
      title: "Holocene worlds",
      summary: holoceneView.prompt,
      viewport: copyViewport(holoceneView.viewport),
      packs: [],
    },
    {
      id: "classical-states",
      title: "States of the classical world",
      summary: classical.prompt,
      viewport: copyViewport(classical.viewport),
      packs: [],
    },
    {
      id: "modern-era",
      title: "Modern era",
      summary: `A linear close-up on the most recent stretch of the ${holocene.title}.`,
      viewport: {
        start_bp: modernStart,
        end_bp: 0,
        scale_mode: "linear",
        focus_bp: modernFocus,
      },
      packs: [],
    },
  ];

  const comparisons: ExploreComparison[] = [
    {
      id: cosmicOverlay.id,
      label: cosmicOverlay.label,
      note: cosmicOverlay.note ?? cosmicOverlay.label,
      spans: cosmicOverlay.spans.map((span) => ({ ...span })),
      viewport: copyViewport(cosmic.viewport),
      packs: [],
    },
    {
      id: "stegosaurus-to-trex-vs-present",
      label: stegoOverlay.label,
      note: stegoOverlay.note ?? stegoOverlay.label,
      spans: stegoOverlay.spans.map((span) => ({ ...span })),
      viewport: copyViewport(detail.viewport),
      packs: [],
    },
    {
      id: "dinosaur-span-vs-roman-empire",
      label: spanOverlay.label,
      note: spanOverlay.note ?? spanOverlay.label,
      spans: spanOverlay.spans.map((span) => ({ ...span })),
      viewport: copyViewport(detail.viewport),
      packs: [],
    },
    {
      id: classical.id,
      label: `${rome.title} and ${han.title}`,
      note: classical.prompt,
      spans: [rome, han].map((item) => ({
        label: item.title,
        start_bp: item.start_bp,
        end_bp: item.end_bp,
        item_ids: [item.id],
      })),
      viewport: copyViewport(classical.viewport),
      packs: [],
    },
  ];

  return { presets, comparisons };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function pick(record: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
}

function num(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function scaleMode(value: unknown): ScaleMode | null {
  if (value === "log" || value === "LOG") return "log";
  if (value === "linear" || value === "LINEAR") return "linear";
  return null;
}

function stringList(value: unknown): string[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return null;
  const items: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string" || entry.length === 0) return null;
    items.push(entry);
  }
  return items;
}

function viewportFromParts(
  start: number,
  end: number,
  scale: ScaleMode,
  focus: number | null,
): Viewport | null {
  if (!(start > end)) return null;
  const viewport: Viewport = { start_bp: start, end_bp: end, scale_mode: scale };
  if (focus !== null && focus <= start && focus >= end) viewport.focus_bp = focus;
  return viewport;
}

/** A window that shows every span, with a little paper around the brackets. */
export function viewportCovering(spans: readonly OverlaySpan[]): Viewport {
  const startEdge = Math.max(...spans.map((span) => span.start_bp));
  const endEdge = Math.min(...spans.map((span) => span.end_bp));
  const span = Math.max(startEdge - endEdge, 1);
  const pad = span * 0.08;
  let end = endEdge <= 0 ? endEdge - Math.min(pad, 2_000) : Math.max(0, endEdge - pad);
  const start = startEdge + pad;
  if (!(start > end)) {
    end = endEdge;
  }
  const scale = scaleForComparison(spans);
  const focus = Math.min(Math.max(start, endEdge), Math.max(end, (start + end) / 2));
  return {
    start_bp: start > end ? start : startEdge,
    end_bp: start > end ? end : endEdge,
    scale_mode: scale,
    focus_bp: focus,
  };
}

function scaleForComparison(spans: readonly OverlaySpan[]): ScaleMode {
  const start = Math.max(...spans.map((span) => span.start_bp));
  const end = Math.min(...spans.map((span) => span.end_bp));
  const window = start - end;
  const shortest = Math.min(...spans.map((span) => span.start_bp - span.end_bp));
  if (shortest < 10_000 && window > 1_000_000) return "linear";
  if (window >= 1_000_000_000) return "log";
  return "linear";
}

function normalizePreset(value: unknown): ExplorePreset | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = str(pick(record, "id"));
  const title = str(pick(record, "title", "label"));
  const summary = str(pick(record, "summary", "prompt")) ?? title;
  const start = num(pick(record, "start_bp", "startBp"));
  const end = num(pick(record, "end_bp", "endBp"));
  const scale = scaleMode(pick(record, "scale_mode", "scaleMode"));
  if (!id || !title || !summary || start === null || end === null || !scale) return null;
  const focusRaw = pick(record, "focus_bp", "focusBp");
  const focus = focusRaw === undefined ? null : num(focusRaw);
  if (focusRaw !== undefined && focus === null) return null;
  const viewport = viewportFromParts(start, end, scale, focus);
  const packs = stringList(pick(record, "packs", "pack_ids", "packIds") ?? []);
  if (!viewport || !packs) return null;
  return { id, title, summary, viewport, packs };
}

function normalizeSpans(value: unknown): OverlaySpan[] | null {
  if (!Array.isArray(value)) return null;
  const spans: OverlaySpan[] = [];
  for (const entry of value) {
    const span = asRecord(entry);
    if (!span) return null;
    const start = num(pick(span, "start_bp", "startBp"));
    const end = num(pick(span, "end_bp", "endBp"));
    if (start === null || end === null || start < end) return null;
    const label = str(pick(span, "label"));
    const itemIds = stringList(pick(span, "item_ids", "itemIds") ?? []);
    if (!itemIds) return null;
    spans.push({
      start_bp: start,
      end_bp: end,
      ...(label ? { label } : {}),
      ...(itemIds.length > 0 ? { item_ids: itemIds } : {}),
    });
  }
  return spans;
}

function normalizeComparison(value: unknown): ExploreComparison | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = str(pick(record, "id"));
  const label = str(pick(record, "label", "title"));
  const note = str(pick(record, "note", "summary", "prompt")) ?? label;
  const spans = normalizeSpans(pick(record, "spans"));
  if (!id || !label || !note || !spans || spans.length < 2) return null;
  const packs = stringList(pick(record, "packs") ?? []) ?? [];
  const viewportRecord = asRecord(pick(record, "viewport"));
  let viewport: Viewport | null = null;
  if (viewportRecord) {
    const start = num(pick(viewportRecord, "start_bp", "startBp"));
    const end = num(pick(viewportRecord, "end_bp", "endBp"));
    const scale = scaleMode(pick(viewportRecord, "scale_mode", "scaleMode"));
    const focus = num(pick(viewportRecord, "focus_bp", "focusBp"));
    if (start === null || end === null || !scale) return null;
    viewport = viewportFromParts(start, end, scale, focus);
  }
  return {
    id,
    label,
    note,
    spans,
    viewport: viewport ?? viewportCovering(spans),
    packs,
  };
}

function catalogRoot(input: unknown): Record<string, unknown> | null {
  const record = asRecord(input);
  if (!record) return null;
  const data = asRecord(record.data);
  if (data && (data.presets !== undefined || data.comparisons !== undefined)) return data;
  if (record.presets !== undefined || record.comparisons !== undefined) return record;
  return null;
}

/** GraphQL `presets` and `comparisons`, camelCase or snake_case. */
export function normalizeCatalog(input: unknown): ExploreCatalog | null {
  const root = catalogRoot(input);
  if (!root || !Array.isArray(root.presets)) return null;
  const presets = root.presets
    .map((entry) => normalizePreset(entry))
    .filter((preset): preset is ExplorePreset => preset !== null);
  if (presets.length === 0) return null;
  const comparisons = Array.isArray(root.comparisons)
    ? root.comparisons
        .map((entry) => normalizeComparison(entry))
        .filter((comparison): comparison is ExploreComparison => comparison !== null)
    : [];
  return { presets, comparisons };
}

/**
 * Live rows replace fixture rows with the same id. Fixture rows the
 * service does not know about stay, so Earth, the modern era, and the
 * extra brackets remain when the seed is the shorter v0.1a list.
 * The fixture viewport for a shared comparison is kept: the service
 * does not send a window, and the bracket still needs a place to land.
 */
export function mergeCatalog(base: ExploreCatalog, remote: ExploreCatalog): ExploreCatalog {
  const presets = base.presets.map((preset) => remote.presets.find((item) => item.id === preset.id) ?? preset);
  for (const preset of remote.presets) {
    if (!presets.some((item) => item.id === preset.id)) presets.push(preset);
  }
  const comparisons = base.comparisons.map((comparison) => {
    const next = remote.comparisons.find((item) => item.id === comparison.id);
    if (!next) return comparison;
    return { ...comparison, label: next.label, note: next.note, spans: next.spans, packs: next.packs };
  });
  for (const comparison of remote.comparisons) {
    if (!comparisons.some((item) => item.id === comparison.id)) comparisons.push(comparison);
  }
  return { presets, comparisons };
}

export function sceneWithComparison(scene: SceneSpec, comparison: ExploreComparison | null): SceneSpec {
  if (!comparison) return { ...scene, overlays: [] };
  return {
    ...scene,
    overlays: [
      {
        id: comparison.id,
        kind: "comparison",
        label: comparison.label,
        note: comparison.note,
        spans: comparison.spans,
      },
    ],
  };
}

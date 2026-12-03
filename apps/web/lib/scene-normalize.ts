import { EPOCHSPEC_VERSION, type ScaleMode, type SceneSpec } from "./epochspec";

/**
 * GraphQL speaks camelCase at the edge (`startBp`, `scaleMode`, `coverageWarning`).
 * The scene the canvas holds is the snake_case EpochSpec document. This module
 * accepts either spelling so a live payload and a fixture take the same path.
 */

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

function strList(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const items: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string" || entry.length === 0) return null;
    items.push(entry);
  }
  return items;
}

function scaleMode(value: unknown): ScaleMode | null {
  if (value === "log" || value === "LOG") return "log";
  if (value === "linear" || value === "LINEAR") return "linear";
  return null;
}

function optionalStr(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  return str(value) ?? undefined;
}

export function normalizeScene(input: unknown): SceneSpec | null {
  const root = unwrap(input);
  if (!root) return null;
  if (pick(root, "version") !== EPOCHSPEC_VERSION) return null;

  const viewport = asRecord(pick(root, "viewport"));
  if (!viewport) return null;
  const startBp = num(pick(viewport, "start_bp", "startBp"));
  const endBp = num(pick(viewport, "end_bp", "endBp"));
  const mode = scaleMode(pick(viewport, "scale_mode", "scaleMode"));
  if (startBp === null || endBp === null || mode === null) return null;
  if (startBp <= endBp) return null;
  const focusRaw = num(pick(viewport, "focus_bp", "focusBp"));
  if (focusRaw !== null && (focusRaw < endBp || focusRaw > startBp)) return null;

  const tracks = normalizeTracks(pick(root, "tracks"));
  const items = normalizeItems(pick(root, "items"));
  const overlays = normalizeOverlays(pick(root, "overlays"));
  const suggestions = normalizeSuggestions(pick(root, "suggestions"));
  const meta = normalizeMeta(pick(root, "meta"));
  if (!tracks || !items || !overlays || !suggestions || !meta) return null;
  if (tracks.length === 0 || items.length === 0) return null;

  return {
    version: EPOCHSPEC_VERSION,
    viewport: {
      start_bp: startBp,
      end_bp: endBp,
      scale_mode: mode,
      ...(focusRaw !== null ? { focus_bp: focusRaw } : {}),
    },
    tracks,
    items,
    overlays,
    suggestions,
    meta,
  };
}

function unwrap(input: unknown): Record<string, unknown> | null {
  if (typeof input === "string") {
    try {
      return unwrap(JSON.parse(input) as unknown);
    } catch {
      return null;
    }
  }
  const record = asRecord(input);
  if (!record) return null;
  const data = asRecord(record.data);
  if (data) {
    const scene = data.scene;
    if (typeof scene === "string") return unwrap(scene);
    const nested = asRecord(scene);
    if (nested) return nested;
  }
  if (typeof record.scene === "string") return unwrap(record.scene);
  const nested = asRecord(record.scene);
  if (nested && pick(nested, "version") !== undefined) return nested;
  return record;
}

function normalizeTracks(value: unknown): SceneSpec["tracks"] | null {
  if (!Array.isArray(value)) return null;
  const tracks: SceneSpec["tracks"] = [];
  for (const entry of value) {
    const record = asRecord(entry);
    if (!record) return null;
    const id = str(pick(record, "id"));
    const label = str(pick(record, "label"));
    const colorToken = str(pick(record, "color_token", "colorToken"));
    const order = num(pick(record, "order"));
    if (!id || !label || !colorToken || order === null) return null;
    const packId = optionalStr(pick(record, "pack_id", "packId"));
    const system = optionalStr(pick(record, "system"));
    const spatial = optionalStr(pick(record, "spatial_scope", "spatialScope"));
    tracks.push({
      id,
      label,
      color_token: colorToken,
      order,
      ...(packId ? { pack_id: packId } : {}),
      ...(system ? { system } : {}),
      ...(spatial ? { spatial_scope: spatial } : {}),
    });
  }
  return tracks;
}

function normalizeItems(value: unknown): SceneSpec["items"] | null {
  if (!Array.isArray(value)) return null;
  const items: SceneSpec["items"] = [];
  for (const entry of value) {
    const record = asRecord(entry);
    if (!record) return null;
    const id = str(pick(record, "id"));
    const kind = pick(record, "kind");
    const trackId = str(pick(record, "track_id", "trackId"));
    const title = str(pick(record, "title"));
    const summary = str(pick(record, "summary"));
    const startBp = num(pick(record, "start_bp", "startBp"));
    const endBp = num(pick(record, "end_bp", "endBp"));
    const precision = pick(record, "precision");
    const uncertainty = num(pick(record, "uncertainty_years", "uncertaintyYears"));
    const system = str(pick(record, "system"));
    const spatial = str(pick(record, "spatial_scope", "spatialScope"));
    const scaleLevel = num(pick(record, "scale_level", "scaleLevel"));
    const packIds = strList(pick(record, "pack_ids", "packIds"));
    const tier = num(pick(record, "significance_tier", "significanceTier"));
    const status = pick(record, "status");
    if (
      !id ||
      (kind !== "period" && kind !== "event") ||
      !trackId ||
      !title ||
      !summary ||
      startBp === null ||
      endBp === null ||
      startBp < endBp ||
      !isPrecision(precision) ||
      uncertainty === null ||
      uncertainty < 0 ||
      !system ||
      !spatial ||
      scaleLevel === null ||
      !packIds ||
      tier === null ||
      tier < 1 ||
      tier > 5 ||
      (status !== "canonical" && status !== "staged")
    ) {
      return null;
    }
    const minSpan = num(pick(record, "min_span_bp", "minSpanBp"));
    const maxSpan = num(pick(record, "max_span_bp", "maxSpanBp"));
    const parentId = optionalStr(pick(record, "parent_id", "parentId"));
    const notes = optionalStr(pick(record, "perspective_notes", "perspectiveNotes"));
    const aliases = strList(pick(record, "aliases") ?? []);
    const tags = strList(pick(record, "tags") ?? []);
    const sources = normalizeSources(pick(record, "sources"));
    if (!aliases || !tags || !sources) return null;
    items.push({
      id,
      kind,
      track_id: trackId,
      title,
      summary,
      start_bp: startBp,
      end_bp: endBp,
      precision,
      uncertainty_years: uncertainty,
      system,
      spatial_scope: spatial,
      scale_level: scaleLevel,
      pack_ids: packIds,
      significance_tier: tier as SceneSpec["items"][number]["significance_tier"],
      status,
      ...(parentId ? { parent_id: parentId } : {}),
      ...(minSpan !== null ? { min_span_bp: minSpan } : {}),
      ...(maxSpan !== null ? { max_span_bp: maxSpan } : {}),
      ...(notes ? { perspective_notes: notes } : {}),
      ...(aliases.length > 0 ? { aliases } : {}),
      ...(tags.length > 0 ? { tags } : {}),
      ...(sources.length > 0 ? { sources } : {}),
    });
  }
  return items;
}

function isPrecision(value: unknown): value is SceneSpec["items"][number]["precision"] {
  return (
    value === "ga" ||
    value === "ma" ||
    value === "ka" ||
    value === "century" ||
    value === "year" ||
    value === "day"
  );
}

function normalizeSources(value: unknown): SceneSpec["items"][number]["sources"] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) return null;
  const sources: NonNullable<SceneSpec["items"][number]["sources"]> = [];
  for (const entry of value) {
    const record = asRecord(entry);
    if (!record) return null;
    const title = str(pick(record, "title"));
    if (!title) return null;
    const url = optionalStr(pick(record, "url"));
    const citation = optionalStr(pick(record, "citation"));
    const perspective = optionalStr(pick(record, "perspective"));
    sources.push({
      title,
      ...(url ? { url } : {}),
      ...(citation ? { citation } : {}),
      ...(perspective ? { perspective } : {}),
    });
  }
  return sources;
}

function normalizeOverlays(value: unknown): SceneSpec["overlays"] | null {
  if (!Array.isArray(value)) return null;
  const overlays: SceneSpec["overlays"] = [];
  for (const entry of value) {
    const record = asRecord(entry);
    if (!record) return null;
    const id = str(pick(record, "id"));
    const kind = pick(record, "kind");
    const label = str(pick(record, "label"));
    const spansValue = pick(record, "spans");
    if (!id || (kind !== "bracket" && kind !== "comparison") || !label || !Array.isArray(spansValue)) {
      return null;
    }
    const spans: SceneSpec["overlays"][number]["spans"] = [];
    for (const spanEntry of spansValue) {
      const span = asRecord(spanEntry);
      if (!span) return null;
      const startBp = num(pick(span, "start_bp", "startBp"));
      const endBp = num(pick(span, "end_bp", "endBp"));
      if (startBp === null || endBp === null || startBp < endBp) return null;
      const spanLabel = optionalStr(pick(span, "label"));
      const itemIds = strList(pick(span, "item_ids", "itemIds") ?? []);
      if (!itemIds) return null;
      spans.push({
        start_bp: startBp,
        end_bp: endBp,
        ...(spanLabel ? { label: spanLabel } : {}),
        ...(itemIds.length > 0 ? { item_ids: itemIds } : {}),
      });
    }
    if (kind === "comparison" && spans.length < 2) return null;
    if (kind === "bracket" && spans.length !== 1) return null;
    const note = optionalStr(pick(record, "note"));
    overlays.push({
      id,
      kind,
      label,
      spans,
      ...(note ? { note } : {}),
    });
  }
  return overlays;
}

function normalizeSuggestions(value: unknown): SceneSpec["suggestions"] | null {
  if (!Array.isArray(value)) return null;
  const suggestions: SceneSpec["suggestions"] = [];
  for (const entry of value) {
    const record = asRecord(entry);
    if (!record) return null;
    const id = str(pick(record, "id"));
    const kind = pick(record, "kind");
    const prompt = str(pick(record, "prompt"));
    if (!id || (kind !== "question" && kind !== "timeline") || !prompt) return null;
    const viewportRecord = asRecord(pick(record, "viewport"));
    let viewport: SceneSpec["viewport"] | undefined;
    if (viewportRecord) {
      const startBp = num(pick(viewportRecord, "start_bp", "startBp"));
      const endBp = num(pick(viewportRecord, "end_bp", "endBp"));
      const mode = scaleMode(pick(viewportRecord, "scale_mode", "scaleMode"));
      if (startBp === null || endBp === null || mode === null || startBp <= endBp) return null;
      const focus = num(pick(viewportRecord, "focus_bp", "focusBp"));
      viewport = {
        start_bp: startBp,
        end_bp: endBp,
        scale_mode: mode,
        ...(focus !== null ? { focus_bp: focus } : {}),
      };
    }
    if (kind === "timeline" && !viewport) return null;
    suggestions.push({
      id,
      kind,
      prompt,
      ...(viewport ? { viewport } : {}),
    });
  }
  return suggestions;
}

function normalizeMeta(value: unknown): SceneSpec["meta"] | null {
  const record = asRecord(value);
  if (!record) return null;
  const generatedAt = str(pick(record, "generated_at", "generatedAt"));
  const units = pick(record, "scale_units", "scaleUnits");
  if (!generatedAt || units !== "years_before_2000ce") return null;
  const query = optionalStr(pick(record, "query"));
  const bias = optionalStr(pick(record, "bias_audit_notes", "biasAuditNotes"));
  const coverage = optionalStr(pick(record, "coverage_warning", "coverageWarning"));
  return {
    generated_at: generatedAt,
    scale_units: "years_before_2000ce",
    ...(query ? { query } : {}),
    ...(bias ? { bias_audit_notes: bias } : {}),
    ...(coverage ? { coverage_warning: coverage } : {}),
  };
}

/** Significance tiers the API is expected to keep for a viewport span. */
export function tierCeiling(spanYears: number): number {
  if (spanYears > 1_000_000_000) return 1;
  if (spanYears > 1_000_000) return 2;
  if (spanYears > 10_000) return 3;
  if (spanYears > 100) return 4;
  return 5;
}

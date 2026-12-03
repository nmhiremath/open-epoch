/**
 * EpochSpec v1 types. Field-for-field with `epochspec.v1.schema.json`.
 * Do not add a property here that the schema does not define.
 *
 * Time is years before 2000 CE (float64). Larger `start_bp` is earlier.
 * Zero is the start of 2000 CE. This is not a JavaScript `Date`.
 */

export const EPOCHSPEC_VERSION = "1.0" as const;

export type EpochSpecVersion = typeof EPOCHSPEC_VERSION;

export type ScaleMode = "linear" | "log";

export type Precision = "ga" | "ma" | "ka" | "century" | "year" | "day";

export type ItemKind = "period" | "event";

export type ItemStatus = "canonical" | "staged";

export type OverlayKind = "bracket" | "comparison";

export type SuggestionKind = "question" | "timeline";

export type ScaleUnits = "years_before_2000ce";

/** 1 is a landmark. 5 is peripheral detail. */
export type SignificanceTier = 1 | 2 | 3 | 4 | 5;

export interface Viewport {
  start_bp: number;
  end_bp: number;
  scale_mode: ScaleMode;
  focus_bp?: number;
}

export interface Source {
  title: string;
  url?: string;
  citation?: string;
  perspective?: string;
}

export interface Track {
  id: string;
  label: string;
  color_token: string;
  order: number;
  pack_id?: string;
  system?: string;
  spatial_scope?: string;
}

export interface SceneItem {
  id: string;
  kind: ItemKind;
  track_id: string;
  title: string;
  summary: string;
  start_bp: number;
  end_bp: number;
  precision: Precision;
  uncertainty_years: number;
  system: string;
  spatial_scope: string;
  parent_id?: string;
  scale_level: number;
  pack_ids: string[];
  significance_tier: SignificanceTier;
  min_span_bp?: number;
  max_span_bp?: number;
  sources?: Source[];
  perspective_notes?: string;
  aliases?: string[];
  tags?: string[];
  status: ItemStatus;
}

export interface OverlaySpan {
  label?: string;
  start_bp: number;
  end_bp: number;
  item_ids?: string[];
}

export interface Overlay {
  id: string;
  kind: OverlayKind;
  label: string;
  note?: string;
  spans: OverlaySpan[];
}

export interface Suggestion {
  id: string;
  kind: SuggestionKind;
  prompt: string;
  viewport?: Viewport;
}

export interface SceneMeta {
  query?: string;
  generated_at: string;
  scale_units: ScaleUnits;
  bias_audit_notes?: string;
  coverage_warning?: string;
}

export interface SceneSpec {
  version: EpochSpecVersion;
  viewport: Viewport;
  tracks: Track[];
  items: SceneItem[];
  overlays: Overlay[];
  suggestions: Suggestion[];
  meta: SceneMeta;
}

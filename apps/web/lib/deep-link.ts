import type { ScaleMode } from "./epochspec";

/**
 * The shareable view. `start` / `end` are years before 2000 CE.
 * `compare` is a preset id or a comparison id. Packs are topic slugs.
 */
export interface ViewLink {
  start: number;
  end: number;
  scale: ScaleMode;
  packs: string[];
  item: string | null;
  compare: string | null;
}

export interface ViewQuery {
  start: number | null;
  end: number | null;
  scale: ScaleMode | null;
  packs: string[];
  item: string | null;
  compare: string | null;
}

const SLUG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

export type QueryInput = URLSearchParams | Record<string, string | string[] | undefined>;

function first(value: string | string[] | null | undefined): string | null {
  if (Array.isArray(value)) return value[0] ?? null;
  if (typeof value === "string") return value;
  return null;
}

function read(input: QueryInput, key: string): string | null {
  if (typeof URLSearchParams !== "undefined" && input instanceof URLSearchParams) {
    return input.get(key);
  }
  return first((input as Record<string, string | string[] | undefined>)[key]);
}

export function slugParam(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return SLUG.test(trimmed) ? trimmed : null;
}

function scaleParam(value: string | null): ScaleMode | null {
  if (!value) return null;
  const token = value.trim().toLowerCase();
  if (token === "linear" || token === "log") return token;
  return null;
}

function yearParam(value: string | null): number | null {
  if (!value || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function parsePacks(value: string | null): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  for (const part of value.split(",")) {
    const token = slugParam(part);
    if (token) seen.add(token);
  }
  return [...seen].sort();
}

export function parseViewQuery(input: QueryInput): ViewQuery {
  const start = yearParam(read(input, "start"));
  const end = yearParam(read(input, "end"));
  const ordered = start !== null && end !== null && start > end;
  return {
    start: ordered ? start : null,
    end: ordered ? end : null,
    scale: scaleParam(read(input, "scale")),
    packs: parsePacks(read(input, "packs")),
    item: slugParam(read(input, "item")),
    compare: slugParam(read(input, "compare")),
  };
}

function formatNumber(value: number): string {
  if (Object.is(value, -0)) return "0";
  return String(value);
}

function cleanPacks(packs: readonly string[]): string[] {
  return [...new Set(packs.filter((pack) => SLUG.test(pack)))].sort();
}

/** Canonical query string. Param order is start, end, scale, packs, item, compare. */
export function serializeViewQuery(view: ViewLink): string {
  const params = new URLSearchParams();
  params.set("start", formatNumber(view.start));
  params.set("end", formatNumber(view.end));
  params.set("scale", view.scale);
  const packs = cleanPacks(view.packs);
  if (packs.length > 0) params.set("packs", packs.join(","));
  if (view.item && SLUG.test(view.item)) params.set("item", view.item);
  if (view.compare && SLUG.test(view.compare)) params.set("compare", view.compare);
  return params.toString();
}

export function viewKey(view: ViewLink): string {
  return serializeViewQuery(view);
}

export function viewHref(view: ViewLink, origin?: string): string {
  const query = serializeViewQuery(view);
  const path = query ? `/?${query}` : "/";
  if (!origin) return path;
  return new URL(path, origin).toString();
}

export function viewFromUnknown(value: unknown): ViewLink | null {
  if (value === null || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const start = typeof record.start === "number" && Number.isFinite(record.start) ? record.start : null;
  const end = typeof record.end === "number" && Number.isFinite(record.end) ? record.end : null;
  const scale = record.scale === "linear" || record.scale === "log" ? record.scale : null;
  if (start === null || end === null || scale === null || !(start > end)) return null;
  const packs = Array.isArray(record.packs)
    ? record.packs.filter((pack): pack is string => typeof pack === "string" && SLUG.test(pack))
    : [];
  return {
    start,
    end,
    scale,
    packs: [...new Set(packs)].sort(),
    item: typeof record.item === "string" ? slugParam(record.item) : null,
    compare: typeof record.compare === "string" ? slugParam(record.compare) : null,
  };
}

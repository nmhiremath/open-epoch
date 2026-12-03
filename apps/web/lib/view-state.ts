import { cameraFromViewport, type Camera } from "./camera";
import type { ViewLink, ViewQuery } from "./deep-link";
import type { ExploreCatalog, ExploreComparison, ExplorePreset } from "./explore-catalog";

export function findPreset(catalog: ExploreCatalog, id: string | null): ExplorePreset | undefined {
  if (!id) return undefined;
  return catalog.presets.find((preset) => preset.id === id);
}

export function findComparison(
  catalog: ExploreCatalog,
  id: string | null,
): ExploreComparison | undefined {
  if (!id) return undefined;
  return catalog.comparisons.find((comparison) => comparison.id === id);
}

/**
 * URL edges win when they are present, so a shared link restores the
 * exact window. A bare `compare` id uses that preset or comparison's
 * window and packs.
 */
export function resolveViewLink(query: ViewQuery, catalog: ExploreCatalog): ViewLink {
  const home = catalog.presets[0];
  if (!home) throw new Error("Explore catalog has no presets.");
  const preset = findPreset(catalog, query.compare);
  const comparison = findComparison(catalog, query.compare);
  const entry = preset ?? comparison;
  const bare = query.start === null || query.end === null;
  return {
    start: query.start ?? entry?.viewport.start_bp ?? home.viewport.start_bp,
    end: query.end ?? entry?.viewport.end_bp ?? home.viewport.end_bp,
    scale: query.scale ?? entry?.viewport.scale_mode ?? home.viewport.scale_mode,
    packs: query.packs.length > 0 ? [...query.packs] : bare && entry ? [...entry.packs] : [],
    item: query.item,
    compare: query.compare,
  };
}

export function cameraForLink(link: ViewLink, catalog: ExploreCatalog): Camera {
  const viewport =
    findPreset(catalog, link.compare)?.viewport ?? findComparison(catalog, link.compare)?.viewport;
  const focus =
    viewport && viewport.start_bp === link.start && viewport.end_bp === link.end
      ? viewport.focus_bp
      : undefined;
  return cameraFromViewport({
    start_bp: link.start,
    end_bp: link.end,
    scale_mode: link.scale,
    ...(focus !== undefined ? { focus_bp: focus } : {}),
  });
}

export function linkFromCamera(camera: Camera, view: ViewLink): ViewLink {
  return {
    start: camera.startBp,
    end: camera.endBp,
    scale: camera.scaleMode,
    packs: view.packs,
    item: view.item,
    compare: view.compare,
  };
}

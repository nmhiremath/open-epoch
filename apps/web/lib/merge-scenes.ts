import type { SceneItem, SceneSpec, Track } from "./epochspec";

export interface MergedAtlas {
  /** Cosmic fixture plus items that exist only on the detail fixture. */
  scene: SceneSpec;
  detailIds: ReadonlySet<string>;
  /** Viewport span of the detail fixture. Wider views hide those items. */
  detailSpanBp: number;
}

/**
 * One atlas offline. The cosmic fixture stays the base scene, so its
 * viewport, meta, and track order are unchanged. Items and tracks that
 * exist only on the detail fixture are appended.
 */
export function mergeScenes(primary: SceneSpec, detail: SceneSpec): MergedAtlas {
  const primaryIds = new Set(primary.items.map((item) => item.id));
  const detailIds = new Set<string>();
  const items = [...primary.items];
  for (const item of detail.items) {
    if (primaryIds.has(item.id)) continue;
    items.push(item);
    detailIds.add(item.id);
  }

  const tracks = [...primary.tracks];
  const trackIds = new Set(tracks.map((track) => track.id));
  let order = tracks.reduce((max, track) => Math.max(max, track.order), 0);
  for (const track of [...detail.tracks].sort((a, b) => a.order - b.order)) {
    if (trackIds.has(track.id)) continue;
    order += 1;
    tracks.push({ ...track, order });
    trackIds.add(track.id);
  }

  const overlays = [...primary.overlays];
  const overlayIds = new Set(overlays.map((overlay) => overlay.id));
  for (const overlay of detail.overlays) {
    if (overlayIds.has(overlay.id)) continue;
    overlays.push(overlay);
    overlayIds.add(overlay.id);
  }

  const suggestions = [...primary.suggestions];
  const suggestionIds = new Set(suggestions.map((suggestion) => suggestion.id));
  for (const suggestion of detail.suggestions) {
    if (suggestionIds.has(suggestion.id)) continue;
    suggestions.push(suggestion);
  }

  return {
    scene: { ...primary, tracks, items, overlays, suggestions },
    detailIds,
    detailSpanBp: detail.viewport.start_bp - detail.viewport.end_bp,
  };
}

export function locateItem(
  scene: SceneSpec,
  id: string | null,
): { item: SceneItem; track: Track } | null {
  if (!id) return null;
  const item = scene.items.find((entry) => entry.id === id) ?? null;
  if (!item) return null;
  const track = scene.tracks.find((entry) => entry.id === item.track_id) ?? null;
  if (!track) return null;
  return { item, track };
}

/**
 * What the canvas should draw from the merged fixture.
 * Detail-only rows stay hidden on a cosmic span so the wide view keeps
 * the emptiness of the cosmic fixture. An explicit pack, or the item
 * open in the drawer, brings a hidden row back.
 */
export function presentScene(
  merged: MergedAtlas,
  spanBp: number,
  packs: readonly string[],
  pinnedId: string | null,
): SceneSpec {
  const hideDetail = spanBp > merged.detailSpanBp * 1.02;
  const allow = new Set(packs);
  const items = merged.scene.items.filter((item) => {
    if (pinnedId && item.id === pinnedId) return true;
    if (allow.size > 0 && !item.pack_ids.some((id) => allow.has(id))) return false;
    if (hideDetail && merged.detailIds.has(item.id) && allow.size === 0) return false;
    return true;
  });
  const used = new Set(items.map((item) => item.track_id));
  const tracks = merged.scene.tracks.filter((track) => used.has(track.id));
  return { ...merged.scene, items, tracks };
}

export function filterPacks(scene: SceneSpec, packs: readonly string[], pinnedId: string | null): SceneSpec {
  if (packs.length === 0) return scene;
  const allow = new Set(packs);
  const items = scene.items.filter(
    (item) => item.id === pinnedId || item.pack_ids.some((id) => allow.has(id)),
  );
  const used = new Set(items.map((item) => item.track_id));
  const tracks = scene.tracks.filter((track) => used.has(track.id));
  return { ...scene, items, tracks };
}

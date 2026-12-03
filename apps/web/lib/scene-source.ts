import bigBangFixture from "../../../packages/spec/fixtures/big-bang-to-present.json";
import dinosaursFixture from "../../../packages/spec/fixtures/dinosaurs-vs-roman-empire.json";

import type { Camera } from "./camera";
import type { SceneSpec } from "./epochspec";
import {
  buildFixtureCatalog,
  mergeCatalog,
  normalizeCatalog,
  type ExploreCatalog,
} from "./explore-catalog";
import { mergeScenes, type MergedAtlas } from "./merge-scenes";
import { normalizeScene, tierCeiling } from "./scene-normalize";

/**
 * The two golden scenes. The atlas merges them when the API is quiet.
 * Labels for the explore panel live in `explore-catalog`, derived from
 * these documents, not in the canvas components.
 */
const FIXTURES = {
  "big-bang-to-present": requireScene(bigBangFixture),
  "dinosaurs-vs-roman-empire": requireScene(dinosaursFixture),
} as const;

export type FixtureId = keyof typeof FIXTURES;

function requireScene(value: unknown): SceneSpec {
  const scene = normalizeScene(value);
  if (!scene) {
    throw new Error("EpochSpec fixture did not normalize. The contract and the loader disagree.");
  }
  return scene;
}

export function fixtureScene(id: FixtureId): SceneSpec {
  return FIXTURES[id];
}

let cachedMerged: MergedAtlas | null = null;
let cachedCatalog: ExploreCatalog | null = null;

export function mergedFixture(): MergedAtlas {
  if (!cachedMerged) {
    cachedMerged = mergeScenes(
      fixtureScene("big-bang-to-present"),
      fixtureScene("dinosaurs-vs-roman-empire"),
    );
  }
  return cachedMerged;
}

export function fixtureCatalog(): ExploreCatalog {
  if (!cachedCatalog) {
    cachedCatalog = buildFixtureCatalog(
      fixtureScene("big-bang-to-present"),
      fixtureScene("dinosaurs-vs-roman-empire"),
    );
  }
  return cachedCatalog;
}

/**
 * `scene` is the EpochSpec document itself (a JSON scalar, snake_case).
 * Arguments are camelCase. `packs` is omitted from the filter by sending
 * null — an empty list would ask the API to keep nothing.
 */
export const SCENE_QUERY = /* GraphQL */ `
  query Scene($startBp: Float!, $endBp: Float!, $scaleMode: ScaleMode!, $packs: [String!]) {
    scene(startBp: $startBp, endBp: $endBp, scaleMode: $scaleMode, packs: $packs)
  }
`;

export const CATALOG_QUERY = /* GraphQL */ `
  query Catalog {
    presets {
      id
      title
      summary
      startBp
      endBp
      scaleMode
      focusBp
      packs
    }
    comparisons {
      id
      label
      note
      spans {
        label
        startBp
        endBp
        itemIds
      }
    }
  }
`;

export function graphqlEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/$/, "");
  if (trimmed.endsWith("/graphql")) return trimmed;
  return `${trimmed}/graphql`;
}

export function apiBaseUrl(): string | null {
  const value = process.env.NEXT_PUBLIC_API_URL;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

let sceneApiDisabled = false;
let catalogApiDisabled = false;

export function resetApiAvailability(): void {
  sceneApiDisabled = false;
  catalogApiDisabled = false;
}

async function postGraphQL(
  query: string,
  variables: Record<string, unknown> | undefined,
  signal: AbortSignal,
): Promise<unknown> {
  const base = apiBaseUrl();
  if (!base) throw new Error("API URL is not configured.");
  const response = await fetch(graphqlEndpoint(base), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify(variables ? { query, variables } : { query }),
    signal,
  });
  if (!response.ok) {
    throw new Error(`GraphQL request failed (${response.status}).`);
  }
  return response.json();
}

async function fetchScene(camera: Camera, packs: readonly string[], signal: AbortSignal): Promise<SceneSpec> {
  const payload = await postGraphQL(
    SCENE_QUERY,
    {
      startBp: camera.startBp,
      endBp: camera.endBp,
      scaleMode: camera.scaleMode === "log" ? "LOG" : "LINEAR",
      packs: packs.length > 0 ? [...packs] : null,
    },
    signal,
  );
  const scene = normalizeScene(payload);
  if (!scene) throw new Error("Scene response was not an EpochSpec document.");
  return scene;
}

async function fetchCatalog(signal: AbortSignal): Promise<ExploreCatalog> {
  const payload = await postGraphQL(CATALOG_QUERY, undefined, signal);
  const catalog = normalizeCatalog(payload);
  if (!catalog) throw new Error("Catalog response had no presets.");
  return catalog;
}

export interface LoadedScene {
  scene: SceneSpec;
  source: "graphql" | "fixture";
}

/**
 * Try the live scene, then the merged golden fixtures. A failed API
 * disables further scene attempts for the page session so zooming stays
 * on the fixture instead of waiting on a dead host.
 */
export async function loadScene(camera: Camera, packs: readonly string[] = []): Promise<LoadedScene> {
  const fixture = mergedFixture().scene;
  if (!apiBaseUrl() || sceneApiDisabled) return { scene: fixture, source: "fixture" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 800);
  try {
    const scene = await fetchScene(camera, packs, controller.signal);
    return { scene, source: "graphql" };
  } catch {
    sceneApiDisabled = true;
    return { scene: fixture, source: "fixture" };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Live presets and comparisons when the API answers; otherwise the
 * fixture catalog. A live list replaces shared ids and keeps fixture
 * rows the seed does not have yet.
 */
export async function loadCatalog(): Promise<ExploreCatalog> {
  const fixture = fixtureCatalog();
  if (!apiBaseUrl() || catalogApiDisabled) return fixture;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 800);
  try {
    const remote = await fetchCatalog(controller.signal);
    return mergeCatalog(fixture, remote);
  } catch {
    catalogApiDisabled = true;
    return fixture;
  } finally {
    clearTimeout(timer);
  }
}

export function shouldRefetch(previous: Camera, next: Camera): boolean {
  if (previous.scaleMode !== next.scaleMode) return false;
  if (tierCeiling(previous.startBp - previous.endBp) !== tierCeiling(next.startBp - next.endBp)) {
    return true;
  }
  const previousSpan = previous.startBp - previous.endBp;
  const nextSpan = next.startBp - next.endBp;
  const spanRatio = nextSpan / previousSpan;
  if (spanRatio < 0.7 || spanRatio > 1.4) return true;
  const shift = Math.abs(next.startBp - previous.startBp);
  return shift > previousSpan * 0.35;
}

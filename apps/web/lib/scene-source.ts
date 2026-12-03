import bigBangFixture from "../../../packages/spec/fixtures/big-bang-to-present.json";
import dinosaursFixture from "../../../packages/spec/fixtures/dinosaurs-vs-roman-empire.json";

import type { Camera } from "./camera";
import type { SceneSpec } from "./epochspec";
import { normalizeScene, tierCeiling } from "./scene-normalize";

/**
 * Preset buttons load these two golden scenes. Labels live next to the
 * fixture ids, not in the canvas components. The components render the
 * list they are given.
 */
export const presets = [
  { id: "big-bang-to-present", label: "Big Bang to Present" },
  { id: "dinosaurs-vs-roman-empire", label: "Dinosaurs vs. Roman Empire" },
] as const;

export type PresetId = (typeof presets)[number]["id"];

const FIXTURES: Record<PresetId, SceneSpec> = {
  "big-bang-to-present": requireScene(bigBangFixture),
  "dinosaurs-vs-roman-empire": requireScene(dinosaursFixture),
};

function requireScene(value: unknown): SceneSpec {
  const scene = normalizeScene(value);
  if (!scene) {
    throw new Error("EpochSpec fixture did not normalize. The contract and the loader disagree.");
  }
  return scene;
}

export function fixtureScene(id: PresetId): SceneSpec {
  return FIXTURES[id];
}

export function isPresetId(value: string): value is PresetId {
  return Object.prototype.hasOwnProperty.call(FIXTURES, value);
}

/**
 * Issue #2 serves this query at `${NEXT_PUBLIC_API_URL}/graphql`.
 * Enum members follow the issue text (`LOG` / `LINEAR`). Field names are
 * camelCase. The normalizer also accepts the snake_case document, so a
 * scalar JSON scene still loads.
 */
const SCENE_QUERY = /* GraphQL */ `
  query Scene($startBp: Float!, $endBp: Float!, $scaleMode: ScaleMode!) {
    scene(startBp: $startBp, endBp: $endBp, scaleMode: $scaleMode) {
      version
      viewport {
        startBp
        endBp
        scaleMode
        focusBp
      }
      tracks {
        id
        label
        colorToken
        order
        packId
        system
        spatialScope
      }
      items {
        id
        kind
        trackId
        title
        summary
        startBp
        endBp
        precision
        uncertaintyYears
        system
        spatialScope
        parentId
        scaleLevel
        packIds
        significanceTier
        minSpanBp
        maxSpanBp
        status
        perspectiveNotes
        aliases
        tags
        sources {
          title
          url
          citation
          perspective
        }
      }
      overlays {
        id
        kind
        label
        note
        spans {
          label
          startBp
          endBp
          itemIds
        }
      }
      suggestions {
        id
        kind
        prompt
        viewport {
          startBp
          endBp
          scaleMode
          focusBp
        }
      }
      meta {
        query
        generatedAt
        scaleUnits
        biasAuditNotes
        coverageWarning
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

let apiDisabled = false;

export function resetApiAvailability(): void {
  apiDisabled = false;
}

async function fetchScene(camera: Camera, signal: AbortSignal): Promise<SceneSpec> {
  const base = apiBaseUrl();
  if (!base) throw new Error("API URL is not configured.");
  const response = await fetch(graphqlEndpoint(base), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      query: SCENE_QUERY,
      variables: {
        startBp: camera.startBp,
        endBp: camera.endBp,
        scaleMode: camera.scaleMode === "log" ? "LOG" : "LINEAR",
      },
    }),
    signal,
  });
  if (!response.ok) {
    throw new Error(`Scene request failed (${response.status}).`);
  }
  const payload: unknown = await response.json();
  const scene = normalizeScene(payload);
  if (!scene) throw new Error("Scene response was not an EpochSpec document.");
  return scene;
}

export interface LoadedScene {
  scene: SceneSpec;
  source: "graphql" | "fixture";
}

/**
 * Try the live scene, then the golden fixture. A failed API disables further
 * attempts for the page session so zooming stays on the fixture instead of
 * waiting on a dead host. The fixture still carries every item; client LOD
 * does the fading the server would have culled.
 */
export async function loadScene(id: PresetId, camera: Camera): Promise<LoadedScene> {
  const fixture = fixtureScene(id);
  if (!apiBaseUrl() || apiDisabled) return { scene: fixture, source: "fixture" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 800);
  try {
    const scene = await fetchScene(camera, controller.signal);
    return { scene, source: "graphql" };
  } catch {
    apiDisabled = true;
    return { scene: fixture, source: "fixture" };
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

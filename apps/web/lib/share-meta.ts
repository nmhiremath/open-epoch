import type { Metadata } from "next";

import brand from "../../../brand.config";

import { parseViewQuery, type QueryInput, type ViewQuery } from "./deep-link";
import { formatWindowEdge } from "./format";
import { fixtureCatalog, mergedFixture } from "./scene-source";
import { findComparison, findPreset, resolveViewLink } from "./view-state";

export interface ShareCopy {
  title: string;
  description: string;
}

function isHome(query: ViewQuery): boolean {
  const home = fixtureCatalog().presets[0];
  if (!home) return true;
  if (query.item || query.compare || query.packs.length > 0) return false;
  if (query.scale && query.scale !== home.viewport.scale_mode) return false;
  if (query.start !== null && query.start !== home.viewport.start_bp) return false;
  if (query.end !== null && query.end !== home.viewport.end_bp) return false;
  return true;
}

/** Title and description for a shared link. Facts come from the fixtures. */
export function describeShare(params: QueryInput): ShareCopy {
  const query = parseViewQuery(params);
  const catalog = fixtureCatalog();
  const comparison = findComparison(catalog, query.compare);
  if (comparison) {
    return { title: comparison.label, description: comparison.note || brand.metadata.description };
  }
  const preset = findPreset(catalog, query.compare);
  if (preset) {
    return { title: preset.title, description: preset.summary || brand.metadata.description };
  }
  if (query.item) {
    const item = mergedFixture().scene.items.find((entry) => entry.id === query.item);
    if (item) return { title: item.title, description: item.summary };
  }
  const link = resolveViewLink(query, catalog);
  const span = link.start - link.end;
  return {
    title: `${formatWindowEdge(link.start, span)} – ${formatWindowEdge(link.end, span)}`,
    description: brand.metadata.description,
  };
}

export function metadataForShare(params: QueryInput): Metadata {
  const query = parseViewQuery(params);
  if (isHome(query)) {
    return {
      title: { absolute: brand.metadata.title },
      description: brand.metadata.description,
      openGraph: {
        title: brand.name,
        description: brand.metadata.description,
        type: brand.social.ogType,
        locale: brand.metadata.locale,
      },
      twitter: {
        card: brand.social.twitterCard,
        title: brand.name,
        description: brand.metadata.description,
      },
    };
  }
  const copy = describeShare(params);
  const socialTitle = `${copy.title} · ${brand.name}`;
  return {
    title: { absolute: socialTitle },
    description: copy.description,
    openGraph: {
      title: socialTitle,
      description: copy.description,
      type: brand.social.ogType,
      locale: brand.metadata.locale,
    },
    twitter: {
      card: brand.social.twitterCard,
      title: socialTitle,
      description: copy.description,
    },
  };
}

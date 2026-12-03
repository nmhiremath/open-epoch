import { readFileSync } from "node:fs";
import path from "node:path";

import brand from "../../../brand.config";
import { Atlas } from "../components/Atlas";
import { parseViewQuery } from "../lib/deep-link";
import { metadataForShare } from "../lib/share-meta";
import { fixtureCatalog } from "../lib/scene-source";
import { resolveViewLink } from "../lib/view-state";

type Search = Record<string, string | string[] | undefined>;

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  return metadataForShare(await searchParams);
}

function brandMark(): string {
  return readFileSync(path.join(process.cwd(), "../../brand/logo.svg"), "utf8");
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const params = await searchParams;
  const initialView = resolveViewLink(parseViewQuery(params), fixtureCatalog());
  return <Atlas logoSvg={brandMark()} name={brand.name} tagline={brand.tagline} initialView={initialView} />;
}

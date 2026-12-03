import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  parseViewQuery,
  serializeViewQuery,
  viewFromUnknown,
  viewHref,
  viewKey,
  type ViewLink,
} from "../lib/deep-link";
import { CATALOG_QUERY, SCENE_QUERY, fixtureCatalog } from "../lib/scene-source";
import { metadataForShare } from "../lib/share-meta";
import { resolveViewLink } from "../lib/view-state";

const sample: ViewLink = {
  start: 12_000,
  end: 0,
  scale: "linear",
  packs: ["human-history", "earth-system"],
  item: "early-scripts",
  compare: "holocene-worlds",
};

describe("deep link", () => {
  it("round-trips a full view and omits empty optional params", () => {
    const query = serializeViewQuery(sample);
    assert.equal(
      query,
      "start=12000&end=0&scale=linear&packs=earth-system%2Chuman-history&item=early-scripts&compare=holocene-worlds",
    );
    const parsed = parseViewQuery(new URLSearchParams(query));
    assert.equal(parsed.start, 12_000);
    assert.equal(parsed.end, 0);
    assert.equal(parsed.scale, "linear");
    assert.deepEqual(parsed.packs, ["earth-system", "human-history"]);
    assert.equal(parsed.item, "early-scripts");
    assert.equal(parsed.compare, "holocene-worlds");
    assert.equal(viewKey(sample), query);

    const bare = serializeViewQuery({
      start: 14_000_000_000,
      end: 0,
      scale: "log",
      packs: [],
      item: null,
      compare: null,
    });
    assert.equal(bare, "start=14000000000&end=0&scale=log");
    assert.equal(viewHref(sample).startsWith("/?start=12000"), true);
  });

  it("rejects a reversed window, a bad scale, and a non-slug", () => {
    const parsed = parseViewQuery({
      start: "0",
      end: "10",
      scale: "LOG",
      packs: "human-history,,nope value,life",
      item: "Not A Slug",
      compare: "dinosaurs-and-empires",
    });
    assert.equal(parsed.start, null);
    assert.equal(parsed.end, null);
    assert.equal(parsed.scale, "log");
    assert.deepEqual(parsed.packs, ["human-history", "life"]);
    assert.equal(parsed.item, null);
    assert.equal(parsed.compare, "dinosaurs-and-empires");
  });

  it("reads a history state and ignores a broken one", () => {
    const restored = viewFromUnknown(sample);
    assert.deepEqual(restored?.packs, ["earth-system", "human-history"]);
    assert.equal(viewFromUnknown({ start: 1, end: 2, scale: "linear" }), null);
    assert.equal(viewFromUnknown(null), null);
  });

  it("lets URL edges win over a preset, and a bare compare id use the preset window", () => {
    const catalog = fixtureCatalog();
    const bare = resolveViewLink({ start: null, end: null, scale: null, packs: [], item: null, compare: "dinosaurs-and-empires" }, catalog);
    assert.equal(bare.start, 250_000_000);
    assert.equal(bare.end, 0);
    assert.equal(bare.scale, "linear");
    assert.equal(bare.compare, "dinosaurs-and-empires");

    const exact = resolveViewLink(
      { start: 100, end: 0, scale: "log", packs: ["life"], item: "phanerozoic", compare: "dinosaurs-and-empires" },
      catalog,
    );
    assert.equal(exact.start, 100);
    assert.equal(exact.scale, "log");
    assert.deepEqual(exact.packs, ["life"]);
    assert.equal(exact.item, "phanerozoic");
  });
});

describe("share metadata", () => {
  it("names a preset, a comparison, and an item from the fixtures", () => {
    const preset = metadataForShare({ compare: "dinosaurs-and-empires" });
    assert.deepEqual(preset.title, { absolute: "Dinosaurs and empires · Open Epoch" });
    assert.equal(preset.openGraph?.title, "Dinosaurs and empires · Open Epoch");
    assert.match(String(preset.description), /Stegosaurus/);

    const comparison = metadataForShare({ compare: "cosmic-slices" });
    assert.deepEqual(comparison.title, { absolute: "Three slices of the same present · Open Epoch" });
    assert.equal(comparison.openGraph?.title, "Three slices of the same present · Open Epoch");

    const item = metadataForShare({ item: "homo-sapiens", start: "500000", end: "0", scale: "linear" });
    assert.deepEqual(item.title, { absolute: "Homo sapiens · Open Epoch" });
    assert.match(String(item.description), /Jebel Irhoud/);

    const home = metadataForShare({});
    assert.deepEqual(home.title, { absolute: "Open Epoch" });
    assert.equal(home.openGraph?.title, "Open Epoch");

    const windowOnly = metadataForShare({ start: "250000000", end: "0", scale: "linear" });
    assert.deepEqual(windowOnly.title, { absolute: "250 Ma – present · Open Epoch" });
  });
});

describe("graphql queries", () => {
  it("asks for a JSON scene and for presets and comparisons", () => {
    assert.match(SCENE_QUERY, /scene\(startBp:/);
    assert.match(SCENE_QUERY, /\$packs: \[String!\]/);
    assert.doesNotMatch(SCENE_QUERY, /viewport\s*\{/);
    assert.match(CATALOG_QUERY, /presets\s*\{/);
    assert.match(CATALOG_QUERY, /comparisons\s*\{/);
    assert.match(CATALOG_QUERY, /scaleMode/);
    assert.match(CATALOG_QUERY, /itemIds/);
  });
});

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import { mergeCatalog, normalizeCatalog } from "../lib/explore-catalog";
import { locateItem, presentScene } from "../lib/merge-scenes";
import { normalizeScene } from "../lib/scene-normalize";
import { fixtureCatalog, mergedFixture } from "../lib/scene-source";

describe("explore catalog", () => {
  it("offers six presets and four comparisons from the fixtures", () => {
    const catalog = fixtureCatalog();
    assert.equal(catalog.presets.length, 6);
    assert.equal(catalog.comparisons.length, 4);
    const presetIds = catalog.presets.map((preset) => preset.id);
    assert.deepEqual(presetIds, [
      "big-bang-to-present",
      "earth-and-geologic",
      "dinosaurs-and-empires",
      "holocene-worlds",
      "classical-states",
      "modern-era",
    ]);
    assert.deepEqual(
      catalog.comparisons.map((comparison) => comparison.id),
      [
        "cosmic-slices",
        "stegosaurus-to-trex-vs-present",
        "dinosaur-span-vs-roman-empire",
        "rome-beside-han",
      ],
    );

    for (const preset of catalog.presets) {
      assert.ok(preset.title.length > 0);
      assert.ok(preset.summary.length > 0);
      assert.ok(preset.viewport.start_bp > preset.viewport.end_bp);
    }
    for (const comparison of catalog.comparisons) {
      assert.ok(comparison.spans.length >= 2);
      assert.ok(comparison.viewport.start_bp > comparison.viewport.end_bp);
      assert.ok(comparison.note.length > 0);
    }

    const byId = Object.fromEntries(catalog.presets.map((preset) => [preset.id, preset]));
    assert.equal(byId["big-bang-to-present"]?.viewport.scale_mode, "log");
    assert.equal(byId["dinosaurs-and-empires"]?.viewport.scale_mode, "linear");
    assert.equal(byId["dinosaurs-and-empires"]?.viewport.start_bp, 250_000_000);
    assert.equal(byId["earth-and-geologic"]?.viewport.scale_mode, "log");
    assert.ok((byId["earth-and-geologic"]?.viewport.start_bp ?? 0) < 14_000_000_000);
    assert.equal(byId["modern-era"]?.viewport.scale_mode, "linear");
    assert.equal(byId["modern-era"]?.viewport.end_bp, 0);
    const classicalEnd = byId["classical-states"]?.viewport.end_bp ?? 0;
    const modernStart = byId["modern-era"]?.viewport.start_bp ?? 0;
    assert.ok(modernStart > classicalEnd);
    assert.ok(modernStart < (byId["holocene-worlds"]?.viewport.start_bp ?? 0));
  });

  it("lets a live catalog replace shared ids and keep fixture-only rows", () => {
    const remote = normalizeCatalog({
      data: {
        presets: [
          {
            id: "big-bang-to-present",
            title: "Big Bang to the present",
            summary: "Log scale from 14 billion years before 2000 CE to the year 2000.",
            startBp: 14_000_000_000,
            endBp: 0,
            scaleMode: "LOG",
            focusBp: 315_000,
            packs: [],
          },
          {
            id: "from-the-api",
            title: "An extra window",
            summary: "Added by the service.",
            startBp: 1_000_000,
            endBp: 0,
            scaleMode: "LINEAR",
            focusBp: null,
            packs: ["life"],
          },
        ],
        comparisons: [
          {
            id: "dinosaur-span-vs-roman-empire",
            label: "Dinosaur span beside the Roman Empire",
            note: "Linear scale is what makes the empire a hairline.",
            spans: [
              {
                label: "Non-avian dinosaurs",
                startBp: 233_230_000,
                endBp: 66_000_000,
                itemIds: ["non-avian-dinosaurs"],
              },
              {
                label: "Western Roman Empire",
                startBp: 2026,
                endBp: 1524,
                itemIds: ["western-roman-empire"],
              },
            ],
          },
        ],
      },
    });
    assert.ok(remote);
    const merged = mergeCatalog(fixtureCatalog(), remote);
    assert.equal(merged.presets.length, 7);
    assert.equal(
      merged.presets.find((preset) => preset.id === "big-bang-to-present")?.summary,
      "Log scale from 14 billion years before 2000 CE to the year 2000.",
    );
    assert.equal(merged.presets.find((preset) => preset.id === "from-the-api")?.viewport.scale_mode, "linear");
    assert.ok(merged.comparisons.some((comparison) => comparison.id === "cosmic-slices"));
    assert.equal(
      merged.comparisons.find((comparison) => comparison.id === "dinosaur-span-vs-roman-empire")?.label,
      "Dinosaur span beside the Roman Empire",
    );
    assert.equal(merged.comparisons.length, 4);
  });

  it("hides detail-only items on a cosmic span and shows them when the window narrows", () => {
    const merged = mergedFixture();
    const wide = presentScene(merged, 14_000_000_000, [], null);
    const close = presentScene(merged, merged.detailSpanBp, [], null);
    assert.equal(wide.items.some((item) => item.id === "stegosaurus"), false);
    assert.equal(wide.items.some((item) => item.id === "phanerozoic"), true);
    assert.equal(close.items.some((item) => item.id === "stegosaurus"), true);
    assert.equal(close.items.some((item) => item.id === "han-dynasty"), true);
    const pinned = presentScene(merged, 14_000_000_000, [], "stegosaurus");
    assert.ok(locateItem(pinned, "stegosaurus"));
  });
});

describe("scene envelope", () => {
  it("normalizes the JSON document the API returns under data.scene", () => {
    const raw = JSON.parse(
      readFileSync(
        new URL("../../../packages/spec/fixtures/big-bang-to-present.json", import.meta.url),
        "utf8",
      ),
    ) as unknown;
    const scene = normalizeScene({ data: { scene: raw } });
    assert.ok(scene);
    assert.equal(scene?.items.some((item) => item.id === "big-bang"), true);
    assert.equal(scene?.viewport.scale_mode, "log");
  });
});

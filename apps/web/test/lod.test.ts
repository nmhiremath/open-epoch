import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { lodOpacity, packIntervals, resolveLabelOpacity } from "../lib/lod";

describe("level of detail", () => {
  it("is fully visible inside the span window and fades outside it", () => {
    assert.equal(lodOpacity(1_000, 100, 10_000), 1);
    assert.ok(lodOpacity(20_000, 100, 10_000) < 1);
    assert.ok(lodOpacity(20_000, 100, 10_000) > 0);
    assert.equal(lodOpacity(80_000, 100, 10_000), 0);
    assert.ok(lodOpacity(40, 100, 10_000) < 1);
    assert.equal(lodOpacity(1, 100, 10_000), 0);
  });

  it("treats a missing bound as no limit on that side", () => {
    assert.equal(lodOpacity(1e12, undefined, undefined), 1);
    assert.equal(lodOpacity(1, 100, undefined), 0);
    assert.equal(lodOpacity(1e12, undefined, 10), 0);
  });

  it("fades smoothly as the viewport grows past the maximum", () => {
    const max = 1_000;
    let previous = lodOpacity(max, undefined, max);
    for (const span of [1_200, 2_000, 4_000, 7_000]) {
      const opacity = lodOpacity(span, undefined, max);
      assert.ok(opacity < previous);
      previous = opacity;
    }
  });
});

describe("label collision", () => {
  it("keeps the more significant label and drops the one that would pile on it", () => {
    const kept = resolveLabelOpacity([
      { id: "landmark", x: 0, y: 0, width: 80, height: 16, priority: 1, opacity: 1 },
      { id: "detail", x: 10, y: 0, width: 70, height: 16, priority: 5, opacity: 1 },
      { id: "apart", x: 200, y: 0, width: 40, height: 16, priority: 5, opacity: 1 },
    ]);
    assert.equal(kept.get("landmark"), 1);
    assert.equal(kept.get("detail"), 0);
    assert.equal(kept.get("apart"), 1);
  });

  it("packs overlapping brackets onto later lanes", () => {
    const lanes = packIntervals([
      { id: "long", start: 0, end: 400 },
      { id: "nested", start: 40, end: 120 },
      { id: "after", start: 420, end: 500 },
    ]);
    assert.equal(lanes.get("long"), 0);
    assert.equal(lanes.get("nested"), 1);
    assert.equal(lanes.get("after"), 0);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";

import type { Camera } from "../lib/camera";
import { buildRuler, unitForSpan } from "../lib/ruler";

function camera(startBp: number, endBp: number, scaleMode: Camera["scaleMode"]): Camera {
  return { startBp, endBp, scaleMode, focusBp: (startBp + endBp) / 2 };
}

describe("ruler units", () => {
  it("follows the span table from Ga down to years", () => {
    assert.equal(unitForSpan(1_000_000_000), "Ga");
    assert.equal(unitForSpan(999_999_999), "Ma");
    assert.equal(unitForSpan(1_000_000), "Ma");
    assert.equal(unitForSpan(999_999), "ka");
    assert.equal(unitForSpan(10_000), "ka");
    assert.equal(unitForSpan(9_999), "millennia");
    assert.equal(unitForSpan(2_000), "millennia");
    assert.equal(unitForSpan(1_999), "centuries");
    assert.equal(unitForSpan(500), "centuries");
    assert.equal(unitForSpan(499), "decades");
    assert.equal(unitForSpan(20), "decades");
    assert.equal(unitForSpan(19), "years");
  });
});

describe("ruler ticks", () => {
  it("labels a linear cosmic window in Ga, earlier on the left", () => {
    const ruler = buildRuler(camera(14_000_000_000, 0, "linear"), 980);
    assert.equal(ruler.unit, "Ga");
    const labels = ruler.ticks.filter((tick) => tick.label).map((tick) => tick.label);
    assert.ok(labels.some((label) => label?.endsWith("Ga")));
    assert.ok(labels.includes("present"));
    const xs = ruler.ticks.filter((tick) => tick.label).map((tick) => tick.x);
    for (let i = 1; i < xs.length; i += 1) assert.ok(xs[i] > xs[i - 1]);
    for (let i = 1; i < xs.length; i += 1) assert.ok(xs[i] - xs[i - 1] >= 48);
  });

  it("labels a log cosmic window across magnitudes without piled labels", () => {
    const ruler = buildRuler(camera(14_000_000_000, 0, "log"), 980);
    const labels = ruler.ticks.filter((tick) => tick.label);
    const text = labels.map((tick) => tick.label).join(" ");
    assert.match(text, /Ga/);
    assert.match(text, /Ma|ka/);
    assert.ok(!text.includes("CE") && !text.includes("BCE"));
    assert.ok(labels.length >= 6);
    for (let i = 1; i < labels.length; i += 1) {
      assert.ok(labels[i].x > labels[i - 1].x);
      assert.ok(labels[i].x - labels[i - 1].x >= 36, text);
    }
  });

  it("speaks a classical window in calendar years", () => {
    const ruler = buildRuler(camera(2299, 1500, "linear"), 900);
    assert.equal(ruler.unit, "centuries");
    const labels = ruler.ticks.flatMap((tick) => (tick.label ? [tick.label] : []));
    assert.ok(labels.some((label) => label.endsWith("BCE")));
    assert.ok(labels.some((label) => label.endsWith("CE")));
    assert.ok(labels.includes("1 CE"));
    assert.ok(!labels.some((label) => label.includes(".")));
  });

  it("does not use a Date and stays finite across the year 2000", () => {
    const ruler = buildRuler(camera(12, -2, "linear"), 600);
    assert.equal(ruler.unit, "years");
    for (const tick of ruler.ticks) {
      assert.ok(Number.isFinite(tick.bp));
      assert.ok(Number.isFinite(tick.x));
    }
    const labels = ruler.ticks.flatMap((tick) => (tick.label ? [tick.label] : []));
    assert.ok(labels.some((label) => label.includes("CE")));
  });
});

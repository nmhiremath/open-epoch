import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { cameraFromViewport } from "../lib/camera";
import { drawTimeline, type DrawFonts, type DrawPalette } from "../lib/draw-timeline";
import { fixtureScene } from "../lib/scene-source";
import { hitTest, type HitTarget } from "../lib/hit-test";
import { surface, trackColor } from "../lib/theme";

const fonts: DrawFonts = {
  body: "13px serif",
  ui: "12px sans-serif",
  data: "11px monospace",
};

const palette: DrawPalette = {
  paper: surface.paper.hex,
  paperRaised: surface["paper-raised"].hex,
  ink: surface.ink.hex,
  inkSoft: surface["ink-soft"].hex,
  graphite: surface.graphite.hex,
  hairline: surface.hairline.hex,
  rule: surface.rule.hex,
  seal: surface.seal.hex,
  track: trackColor,
};

function fakeContext(): CanvasRenderingContext2D {
  const noop = () => undefined;
  return {
    font: "",
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    globalAlpha: 1,
    textAlign: "left",
    textBaseline: "alphabetic",
    measureText: (text: string) => ({ width: text.length * 7 }),
    setLineDash: noop,
    clearRect: noop,
    fillRect: noop,
    strokeRect: noop,
    fillText: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    stroke: noop,
    fill: noop,
    arc: noop,
    rect: noop,
    clip: noop,
    save: noop,
    restore: noop,
    translate: noop,
  } as unknown as CanvasRenderingContext2D;
}

function draw(sceneId: "big-bang-to-present" | "dinosaurs-vs-roman-empire") {
  const scene = fixtureScene(sceneId);
  return drawTimeline(
    fakeContext(),
    1100,
    720,
    scene,
    cameraFromViewport(scene.viewport),
    palette,
    fonts,
  );
}

describe("hit testing", () => {
  it("prefers the smaller target and misses empty paper", () => {
    const targets: HitTarget[] = [
      { id: "wide", kind: "period", x: 0, y: 0, width: 200, height: 40, priority: 1 },
      { id: "point", kind: "event", x: 12, y: 8, width: 16, height: 16, priority: 3 },
    ];
    assert.equal(hitTest(targets, 16, 14), "point");
    assert.equal(hitTest(targets, 160, 20), "wide");
    assert.equal(hitTest(targets, 400, 400), null);
  });

  it("hits a period bar and a point event on the cosmic scene", () => {
    const frame = draw("big-bang-to-present");
    const phanerozoic = frame.hits.filter((hit) => hit.id === "phanerozoic");
    assert.ok(phanerozoic.length > 0);
    const bar = phanerozoic.reduce((best, hit) => (hit.width > best.width ? hit : best));
    assert.equal(hitTest(frame.hits, bar.x + bar.width / 2, bar.y + bar.height / 2), "phanerozoic");

    const bang = frame.hits.find((hit) => hit.id === "big-bang" && hit.kind === "event");
    assert.ok(bang);
    assert.equal(hitTest(frame.hits, bang.x + bang.width / 2, bang.y + bang.height / 2), "big-bang");
    assert.equal(hitTest(frame.hits, 4, 4), null);
  });

  it("keeps a short empire clickable on a long linear axis", () => {
    const scene = fixtureScene("dinosaurs-vs-roman-empire");
    const frame = drawTimeline(
      fakeContext(),
      1100,
      720,
      scene,
      cameraFromViewport({ start_bp: 5_000_000, end_bp: 0, scale_mode: "linear", focus_bp: 1775 }),
      palette,
      fonts,
    );
    const rome = frame.hits.filter((hit) => hit.id === "western-roman-empire");
    assert.ok(rome.length > 0);
    assert.ok(rome.some((hit) => hit.width >= 14));
    const bar = rome.reduce((best, hit) => (hit.width * hit.height < best.width * best.height ? hit : best));
    assert.equal(
      hitTest(frame.hits, bar.x + bar.width / 2, bar.y + bar.height / 2),
      "western-roman-empire",
    );
  });
});

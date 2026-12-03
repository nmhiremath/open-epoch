import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cameraFromViewport,
  panByPixels,
  toggleScale,
  zoomAt,
  type Camera,
} from "../lib/camera";
import { logCoordinate, logCoordinateInverse, projectBp, unprojectX } from "../lib/scale";

const COSMIC: Camera = {
  startBp: 14_000_000_000,
  endBp: 0,
  scaleMode: "linear",
  focusBp: 315_000,
};

function near(actual: number, expected: number, label: string) {
  const scale = Math.max(1, Math.abs(actual), Math.abs(expected));
  assert.ok(Math.abs(actual - expected) / scale < 1e-6, `${label}: ${actual} vs ${expected}`);
}

describe("log coordinate", () => {
  it("is defined at the present and after 2000 CE", () => {
    assert.equal(logCoordinate(0), 0);
    assert.ok(logCoordinate(-10) < 0);
    assert.ok(Number.isFinite(logCoordinateInverse(logCoordinate(-10))));
  });

  it("round-trips deep time", () => {
    for (const bp of [1, 66_000_000, 13_787_000_000, -25]) {
      near(logCoordinateInverse(logCoordinate(bp)), bp, String(bp));
    }
  });
});

describe("projection", () => {
  it("puts earlier years on the left and the present on the right", () => {
    const width = 1000;
    const bigBang = projectBp(13_787_000_000, COSMIC, width);
    const present = projectBp(0, COSMIC, width);
    assert.ok(bigBang < present);
    near(present, width, "present");
    near(projectBp(COSMIC.startBp, COSMIC, width), 0, "left edge");
  });

  it("round-trips pixels on linear and log windows, including year 0", () => {
    for (const scaleMode of ["linear", "log"] as const) {
      const camera = { ...COSMIC, scaleMode };
      for (const x of [0, 1, 250, 500, 999]) {
        const bp = unprojectX(x, camera, 1000);
        near(projectBp(bp, camera, 1000), x, `${scaleMode} ${x}`);
        assert.ok(Number.isFinite(bp));
      }
    }
  });
});

describe("camera", () => {
  it("keeps the fixture window and focus", () => {
    const camera = cameraFromViewport({
      start_bp: 14_000_000_000,
      end_bp: 0,
      scale_mode: "log",
      focus_bp: 315_000,
    });
    assert.equal(camera.startBp, 14_000_000_000);
    assert.equal(camera.endBp, 0);
    assert.equal(camera.focusBp, 315_000);
    assert.equal(camera.scaleMode, "log");
  });

  it("toggles scale without moving the window or the focus year", () => {
    const next = toggleScale(COSMIC, "log");
    assert.equal(next.scaleMode, "log");
    assert.equal(next.startBp, COSMIC.startBp);
    assert.equal(next.endBp, COSMIC.endBp);
    assert.equal(next.focusBp, COSMIC.focusBp);
    assert.equal(toggleScale(next, "log"), next);
  });

  it("zooms around the pointer year", () => {
    for (const scaleMode of ["linear", "log"] as const) {
      const camera = { ...COSMIC, scaleMode };
      const width = 800;
      const x = 640;
      const anchor = unprojectX(x, camera, width);
      const zoomed = zoomAt(camera, anchor, 1.4);
      near(unprojectX(x, zoomed, width), anchor, scaleMode);
      assert.ok(zoomed.startBp - zoomed.endBp < camera.startBp - camera.endBp);
      assert.ok(zoomed.focusBp <= zoomed.startBp && zoomed.focusBp >= zoomed.endBp);
    }
  });

  it("pans with the paper", () => {
    const width = 500;
    const room: Camera = {
      startBp: 5_000_000,
      endBp: 4_000_000,
      scaleMode: "linear",
      focusBp: 4_500_000,
    };
    const panned = panByPixels(room, width, width);
    near(panned.endBp, room.startBp, "old left edge");
    assert.ok(panned.startBp > room.startBp);
  });

  it("does not invert or collapse the window", () => {
    let camera = COSMIC;
    for (let i = 0; i < 80; i += 1) camera = zoomAt(camera, 2_000, 1.8);
    assert.ok(camera.startBp > camera.endBp);
    assert.ok(camera.startBp - camera.endBp >= 1 - 1e-6);
    const aroundZero = zoomAt(
      { startBp: 40, endBp: -10, scaleMode: "log", focusBp: 0 },
      0,
      1.2,
    );
    assert.ok(Number.isFinite(aroundZero.startBp));
    assert.ok(aroundZero.startBp > aroundZero.endBp);
  });
});

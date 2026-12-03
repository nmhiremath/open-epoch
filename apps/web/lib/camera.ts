import type { ScaleMode, Viewport } from "./epochspec";
import { logCoordinate, logCoordinateInverse, type TimeWindow } from "./scale";

/** One year is the closest the walking skeleton resolves. */
export const MIN_SPAN_BP = 1;
/** Far enough to hold the 14 Ga fixture with a margin of empty deep time. */
export const MAX_SPAN_BP = 20_000_000_000;
export const MAX_START_BP = 20_000_000_000;
/** A short reach past 2000 CE so the present is not glued to the edge. */
export const MIN_END_BP = -2_000;

export interface Camera extends TimeWindow {
  scaleMode: ScaleMode;
  /** Year that stays the viewport's focus across pan, zoom, and scale toggles. */
  focusBp: number;
}

function finiteCamera(camera: Camera): boolean {
  return (
    Number.isFinite(camera.startBp) &&
    Number.isFinite(camera.endBp) &&
    Number.isFinite(camera.focusBp)
  );
}

/**
 * Keep the window ordered, inside the atlas bounds, and at a usable span.
 * The focus year is pulled back inside the window if a clamp shoves it out.
 */
export function clampCamera(camera: Camera): Camera {
  if (!finiteCamera(camera)) {
    return {
      startBp: MAX_SPAN_BP,
      endBp: 0,
      scaleMode: camera.scaleMode,
      focusBp: 0,
    };
  }

  let { startBp, endBp, focusBp, scaleMode } = camera;
  if (endBp > startBp) {
    const swap = startBp;
    startBp = endBp;
    endBp = swap;
  }

  let span = startBp - endBp;
  const anchor = Math.min(Math.max(focusBp, endBp), startBp);
  const fraction = span === 0 ? 0.5 : (startBp - anchor) / span;

  if (span < MIN_SPAN_BP) span = MIN_SPAN_BP;
  if (span > MAX_SPAN_BP) span = MAX_SPAN_BP;

  startBp = anchor + fraction * span;
  endBp = startBp - span;

  if (startBp > MAX_START_BP) {
    const shift = startBp - MAX_START_BP;
    startBp -= shift;
    endBp -= shift;
  }
  if (endBp < MIN_END_BP) {
    const shift = MIN_END_BP - endBp;
    startBp += shift;
    endBp += shift;
  }
  if (startBp > MAX_START_BP) startBp = MAX_START_BP;
  if (endBp < MIN_END_BP) endBp = MIN_END_BP;
  if (startBp - endBp < MIN_SPAN_BP) {
    startBp = Math.min(MAX_START_BP, endBp + MIN_SPAN_BP);
  }

  focusBp = Math.min(Math.max(focusBp, endBp), startBp);
  return { startBp, endBp, scaleMode, focusBp };
}

export function cameraFromViewport(viewport: Viewport): Camera {
  const focus =
    viewport.focus_bp ?? (viewport.start_bp + viewport.end_bp) / 2;
  return clampCamera({
    startBp: viewport.start_bp,
    endBp: viewport.end_bp,
    scaleMode: viewport.scale_mode,
    focusBp: focus,
  });
}

/**
 * Scale mode changes the projection only. The year window and `focusBp`
 * stay put, so a cosmic log view and its linear twin describe the same span.
 */
export function toggleScale(camera: Camera, scaleMode: ScaleMode): Camera {
  if (camera.scaleMode === scaleMode) return camera;
  return { ...camera, scaleMode };
}

/**
 * Zoom around `anchorBp`. `factor` > 1 moves closer (the span shrinks).
 * Linear zoom divides the year span. Log zoom divides the log span, which
 * is what keeps the year under the pointer from sliding sideways.
 */
export function zoomAt(camera: Camera, anchorBp: number, factor: number): Camera {
  if (!Number.isFinite(factor) || factor <= 0 || factor === 1) return camera;
  const safeFactor = Math.min(1.8, Math.max(1 / 1.8, factor));

  if (camera.scaleMode === "linear") {
    return clampCamera({
      ...camera,
      startBp: anchorBp + (camera.startBp - anchorBp) / safeFactor,
      endBp: anchorBp + (camera.endBp - anchorBp) / safeFactor,
      focusBp: anchorBp,
    });
  }

  const yAnchor = logCoordinate(anchorBp);
  const yStart = logCoordinate(camera.startBp);
  const yEnd = logCoordinate(camera.endBp);
  return clampCamera({
    ...camera,
    startBp: logCoordinateInverse(yAnchor + (yStart - yAnchor) / safeFactor),
    endBp: logCoordinateInverse(yAnchor + (yEnd - yAnchor) / safeFactor),
    focusBp: anchorBp,
  });
}

/**
 * Drag the paper. Positive `dx` (pointer moves right) reveals earlier years,
 * matching a left-to-right atlas with the past on the left.
 */
export function panByPixels(camera: Camera, dx: number, width: number): Camera {
  if (width <= 0 || dx === 0) return camera;

  if (camera.scaleMode === "linear") {
    const shift = (dx / width) * (camera.startBp - camera.endBp);
    return clampCamera({
      ...camera,
      startBp: camera.startBp + shift,
      endBp: camera.endBp + shift,
      focusBp: camera.focusBp + shift,
    });
  }

  const yStart = logCoordinate(camera.startBp);
  const yEnd = logCoordinate(camera.endBp);
  const shift = (dx / width) * (yStart - yEnd);
  return clampCamera({
    ...camera,
    startBp: logCoordinateInverse(yStart + shift),
    endBp: logCoordinateInverse(yEnd + shift),
    focusBp: logCoordinateInverse(logCoordinate(camera.focusBp) + shift),
  });
}

/** Wheel and trackpad pinch share one curve. Positive `deltaY` zooms out. */
export function wheelZoomFactor(deltaY: number, deltaMode: number): number {
  const pixels =
    deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 800 : deltaY;
  const raw = Math.exp(-pixels * 0.0015);
  return Math.min(1.8, Math.max(1 / 1.8, raw));
}

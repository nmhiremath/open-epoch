import type { ScaleMode } from "./epochspec";

/**
 * Log coordinate for years before 2000 CE.
 *
 * `log10(|bp|)` cannot place the present (0) or years after 2000 (negative).
 * A symmetric log with a one-year linear threshold,
 * `sign(bp) * log10(1 + |bp|)`, is defined for every finite year, matches
 * log10 for deep time, and keeps a finite pixel for the year 2000.
 * The projection is a fixed function of `bp`, so pan and zoom are a window
 * on one stable axis rather than a warp that changes shape.
 */
const YEAR = 1;

export function logCoordinate(bp: number): number {
  const sign = bp < 0 ? -1 : 1;
  return sign * Math.log10(1 + Math.abs(bp) / YEAR);
}

export function logCoordinateInverse(y: number): number {
  const sign = y < 0 ? -1 : 1;
  return sign * YEAR * (10 ** Math.abs(y) - 1);
}

export interface TimeWindow {
  startBp: number;
  endBp: number;
  scaleMode: ScaleMode;
}

export function windowSpan(window: TimeWindow): number {
  return window.startBp - window.endBp;
}

/** Map a year to a pixel. Larger `bp` (earlier) is to the left. */
export function projectBp(bp: number, window: TimeWindow, width: number): number {
  if (width === 0) return 0;
  if (window.scaleMode === "linear") {
    const span = windowSpan(window);
    if (span === 0) return 0;
    return ((window.startBp - bp) / span) * width;
  }
  const yStart = logCoordinate(window.startBp);
  const yEnd = logCoordinate(window.endBp);
  const ySpan = yStart - yEnd;
  if (ySpan === 0) return 0;
  return ((yStart - logCoordinate(bp)) / ySpan) * width;
}

/** Map a pixel back to a year. `x` is 0 at the left edge. */
export function unprojectX(x: number, window: TimeWindow, width: number): number {
  if (width === 0) return window.startBp;
  const t = x / width;
  if (window.scaleMode === "linear") {
    return window.startBp - t * windowSpan(window);
  }
  const yStart = logCoordinate(window.startBp);
  const yEnd = logCoordinate(window.endBp);
  return logCoordinateInverse(yStart - t * (yStart - yEnd));
}

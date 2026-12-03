import { clampCamera, type Camera } from "./camera";
import { logCoordinate, logCoordinateInverse } from "./scale";

export const CAMERA_ANIMATION_MS = 700;

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

/** Ease-in-out quadratic. Slow at both ends so a jump across deep time doesn't lurch. */
function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
}

/**
 * Glide `from` toward `to`. Log space is used when either camera is log,
 * so a zoom from billions of years down to a century doesn't spend the
 * whole animation crossing empty deep time in equal-year steps.
 * The destination scale is used for the whole glide.
 */
export function interpolateCamera(from: Camera, to: Camera, t: number): Camera {
  const eased = easeInOut(clamp01(t));
  const mixLog = from.scaleMode === "log" || to.scaleMode === "log";
  const mix = (start: number, end: number) => {
    if (!mixLog) return start + (end - start) * eased;
    const left = logCoordinate(start);
    const right = logCoordinate(end);
    return logCoordinateInverse(left + (right - left) * eased);
  };
  return clampCamera({
    startBp: mix(from.startBp, to.startBp),
    endBp: mix(from.endBp, to.endBp),
    focusBp: mix(from.focusBp, to.focusBp),
    scaleMode: to.scaleMode,
  });
}

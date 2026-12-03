export interface HitTarget {
  id: string;
  kind: "period" | "event";
  /** CSS pixels, origin at the top-left of the timeline. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Lower significance tier wins a tie. 1 is a landmark. */
  priority: number;
}

/**
 * Topmost mark under a pointer. A smaller target wins so a point event
 * or a label stays clickable when it sits on a long period bar.
 */
export function hitTest(targets: readonly HitTarget[], x: number, y: number): string | null {
  let best: HitTarget | null = null;
  let bestArea = Infinity;
  for (const target of targets) {
    if (target.width <= 0 || target.height <= 0) continue;
    if (x < target.x || y < target.y || x > target.x + target.width || y > target.y + target.height) {
      continue;
    }
    const area = target.width * target.height;
    const closer = area < bestArea - 0.5;
    const tie = Math.abs(area - bestArea) <= 0.5 && best !== null && target.priority < best.priority;
    if (best === null || closer || tie) {
      best = target;
      bestArea = area;
    }
  }
  return best?.id ?? null;
}

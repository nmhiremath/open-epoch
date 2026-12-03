/**
 * Client LOD. Full opacity while the viewport span sits inside
 * `[min_span_bp, max_span_bp]`. Outside that window the mark fades over
 * one factor of eight in span, on a log ramp, so it does not pop.
 * A missing bound means no limit on that side.
 */
const FADE_RATIO = 8;

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function smoothstep(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

export function lodOpacity(
  viewportSpan: number,
  minSpanBp?: number,
  maxSpanBp?: number,
): number {
  if (!Number.isFinite(viewportSpan) || viewportSpan <= 0) return 0;
  let opacity = 1;

  if (maxSpanBp != null && maxSpanBp > 0 && viewportSpan > maxSpanBp) {
    const t = Math.log(viewportSpan / maxSpanBp) / Math.log(FADE_RATIO);
    opacity *= 1 - smoothstep(t);
  }
  if (minSpanBp != null && minSpanBp > 0 && viewportSpan < minSpanBp) {
    const t = Math.log(minSpanBp / viewportSpan) / Math.log(FADE_RATIO);
    opacity *= 1 - smoothstep(t);
  }
  return opacity;
}

export interface Interval {
  id: string;
  start: number;
  end: number;
}

/**
 * Greedy lane pack for overlapping marks and bracket labels.
 * Intervals are in the same coordinate (pixels or years). A `gap` keeps
 * neighbors from touching.
 */
export function packIntervals(intervals: Interval[], gap = 0): Map<string, number> {
  const order = intervals
    .map((interval) => ({
      ...interval,
      lo: Math.min(interval.start, interval.end),
      hi: Math.max(interval.start, interval.end),
    }))
    .sort((a, b) => a.lo - b.lo || a.hi - b.hi);

  const laneEnds: number[] = [];
  const lanes = new Map<string, number>();
  for (const interval of order) {
    let lane = laneEnds.findIndex((end) => end + gap <= interval.lo);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(interval.hi);
    } else {
      laneEnds[lane] = interval.hi;
    }
    lanes.set(interval.id, lane);
  }
  return lanes;
}

export interface LabelBox {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Lower priority is kept. Significance tier 1 beats tier 5. */
  priority: number;
  opacity: number;
}

function overlaps(a: LabelBox, b: { x: number; y: number; width: number; height: number }, gap: number): boolean {
  return !(
    a.x + a.width + gap <= b.x ||
    b.x + b.width + gap <= a.x ||
    a.y + a.height + gap <= b.y ||
    b.y + b.height + gap <= a.y
  );
}

/**
 * Labels that would collide fade out. The more significant mark keeps its
 * label. This is the collision rule: the canvas does not stack type into a pile.
 */
export function resolveLabelOpacity(candidates: LabelBox[], gap = 6): Map<string, number> {
  const sorted = [...candidates].sort((a, b) => a.priority - b.priority || b.width - a.width);
  const placed: { x: number; y: number; width: number; height: number }[] = [];
  const result = new Map<string, number>();
  for (const candidate of sorted) {
    if (candidate.opacity <= 0.02 || candidate.width <= 0) {
      result.set(candidate.id, 0);
      continue;
    }
    const hit = placed.some((box) => overlaps(candidate, box, gap));
    if (hit) {
      result.set(candidate.id, 0);
      continue;
    }
    result.set(candidate.id, candidate.opacity);
    placed.push(candidate);
  }
  return result;
}

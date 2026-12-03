import type { Camera } from "./camera";
import { formatCalendarBp, formatGeologicBp, trimNumber } from "./format";
import { projectBp } from "./scale";

/**
 * Graduation chosen from the viewport span. The thresholds are the design
 * table: Ga, Ma, ka, millennia, centuries, decades, years. One axis, one
 * unit. Log views that cover many orders of magnitude label each tick in
 * the unit of that tick, because a single Ga step collapses on a log axis.
 */
export type RulerUnit =
  | "Ga"
  | "Ma"
  | "ka"
  | "millennia"
  | "centuries"
  | "decades"
  | "years";

const UNIT_YEARS: Record<RulerUnit, number> = {
  Ga: 1e9,
  Ma: 1e6,
  ka: 1e3,
  millennia: 1e3,
  centuries: 100,
  decades: 10,
  years: 1,
};

export function unitForSpan(spanYears: number): RulerUnit {
  const span = Math.abs(spanYears);
  if (span >= 1_000_000_000) return "Ga";
  if (span >= 1_000_000) return "Ma";
  if (span >= 10_000) return "ka";
  if (span >= 2_000) return "millennia";
  if (span >= 500) return "centuries";
  if (span >= 20) return "decades";
  return "years";
}

export function unitYears(unit: RulerUnit): number {
  return UNIT_YEARS[unit];
}

/** 1-2-5 step, and never finer than one graduation of the active unit. */
export function niceUnitStep(spanYears: number, unit: RulerUnit, targetTicks: number): number {
  const raw = Math.abs(spanYears) / Math.max(targetTicks, 1) / UNIT_YEARS[unit];
  if (!Number.isFinite(raw) || raw <= 1) return 1;
  const exp = Math.floor(Math.log10(raw));
  const base = 10 ** exp;
  const mantissa = raw / base;
  const factor = mantissa <= 1 ? 1 : mantissa <= 2 ? 2 : mantissa <= 5 ? 5 : 10;
  return factor * base;
}

export interface RulerTick {
  bp: number;
  x: number;
  label: string | null;
  major: boolean;
}

function humanScale(unit: RulerUnit): boolean {
  return (
    unit === "millennia" ||
    unit === "centuries" ||
    unit === "decades" ||
    unit === "years"
  );
}

function magnitudeLabel(bp: number): string {
  if (Math.abs(bp) < 0.5) return "present";
  const abs = Math.abs(bp);
  if (abs >= 1e9) return `${trimNumber(abs / 1e9)} Ga`;
  if (abs >= 1e6) return `${trimNumber(abs / 1e6)} Ma`;
  if (abs >= 1e3) return `${trimNumber(abs / 1e3)} ka`;
  return formatCalendarBp(bp);
}

function geologicLabel(bp: number): string {
  return formatGeologicBp(bp);
}

interface Placed {
  bp: number;
  label: string;
}

function dedupePlaced(ticks: Placed[]): Placed[] {
  const sorted = [...ticks].sort((a, b) => b.bp - a.bp);
  const kept: Placed[] = [];
  for (const tick of sorted) {
    const previous = kept[kept.length - 1];
    if (previous && Math.abs(previous.bp - tick.bp) < 1e-6) continue;
    kept.push(tick);
  }
  return kept;
}

function calendarTicks(camera: Camera, stepYears: number): Placed[] {
  const ticks: Placed[] = [];
  const push = (bp: number, label: string) => {
    if (bp <= camera.startBp + stepYears * 1e-6 && bp >= camera.endBp - stepYears * 1e-6) {
      ticks.push({ bp, label });
    }
  };

  const maxBce = Math.ceil(camera.startBp - 1999);
  const minBce = Math.floor(camera.endBp - 1999);
  if (maxBce >= 1) {
    let year = Math.max(stepYears, Math.ceil(Math.max(minBce, 1) / stepYears) * stepYears);
    for (; year <= maxBce + stepYears; year += stepYears) {
      if (year < 1) continue;
      push(1999 + year, `${year} BCE`);
    }
  }

  const maxCe = Math.ceil(2000 - camera.endBp);
  const minCe = Math.floor(2000 - camera.startBp);
  if (maxCe >= 1) {
    let year = Math.max(stepYears, Math.ceil(Math.max(minCe, 1) / stepYears) * stepYears);
    for (; year <= maxCe + stepYears; year += stepYears) {
      if (year < 1) continue;
      push(2000 - year, `${year} CE`);
    }
  }

  if (stepYears >= 10 && camera.startBp >= 1999 && camera.endBp <= 1999) {
    push(1999, "1 CE");
  }

  return dedupePlaced(ticks);
}

function geologicTicks(camera: Camera, stepYears: number): Placed[] {
  const ticks: Placed[] = [];
  const first = Math.ceil(camera.endBp / stepYears - 1e-9);
  const last = Math.floor(camera.startBp / stepYears + 1e-9);
  for (let index = first; index <= last; index += 1) {
    const bp = index * stepYears;
    ticks.push({ bp, label: geologicLabel(bp) });
  }
  return ticks;
}

function logMagnitudeTicks(camera: Camera): Placed[] {
  const ticks: Placed[] = [];
  const hi = Math.max(camera.startBp, 1);
  const maxExp = Math.ceil(Math.log10(hi));
  const minExp = camera.endBp > 1 ? Math.floor(Math.log10(camera.endBp)) : 0;
  for (let exp = minExp - 1; exp <= maxExp; exp += 1) {
    const base = 10 ** exp;
    for (const mantissa of [1, 2, 5]) {
      const bp = mantissa * base;
      if (bp < camera.endBp || bp > camera.startBp || bp <= 0) continue;
      ticks.push({ bp, label: magnitudeLabel(bp) });
    }
  }
  if (camera.endBp <= 0 && camera.startBp >= 0) {
    ticks.push({ bp: 0, label: "present" });
  }
  return dedupePlaced(ticks);
}

function coversOrdersOfMagnitude(camera: Camera): boolean {
  if (camera.scaleMode !== "log") return false;
  const start = Math.max(camera.startBp, 1);
  const end = Math.max(camera.endBp, 0.25);
  return start / end >= 8;
}

function toPixels(
  camera: Camera,
  plotWidth: number,
  ticks: Placed[],
  major: boolean,
): RulerTick[] {
  return ticks.map((tick) => ({
    bp: tick.bp,
    x: projectBp(tick.bp, camera, plotWidth),
    label: major ? tick.label : null,
    major,
  }));
}

function minorStep(stepYears: number, unit: RulerUnit): number {
  const units = stepYears / UNIT_YEARS[unit];
  const mantissa = units / 10 ** Math.floor(Math.log10(units));
  const parts = Math.abs(mantissa - 2) < 1e-9 ? 4 : 5;
  return stepYears / parts;
}

const LABEL_GAP = 16;

function estimateLabelWidth(label: string, fontSize: number): number {
  return label.length * fontSize * 0.62;
}

function labelRank(bp: number): number {
  if (Math.abs(bp) < 0.5) return -100;
  const log = Math.log10(Math.max(bp, 1e-9));
  const exp = Math.floor(log);
  const mantissa = bp / 10 ** exp;
  const roundness =
    Math.abs(mantissa - 1) < 0.02 ? 0 : Math.abs(mantissa - 2) < 0.02 ? 1 : 2;
  return roundness * 100 - exp;
}

/**
 * Log rulers offer a tick at every 1-2-5 step. Keep the rounder magnitudes
 * when two labels would occupy the same pixels.
 */
function keepPriorityLabels(
  ticks: RulerTick[],
  fontSize: number,
  plotWidth: number,
): RulerTick[] {
  const labeled = ticks.filter(
    (tick) => tick.label && tick.x >= -8 && tick.x <= plotWidth + 8,
  );
  const ordered = [...labeled].sort((a, b) => labelRank(a.bp) - labelRank(b.bp));
  const kept: RulerTick[] = [];
  for (const tick of ordered) {
    const width = estimateLabelWidth(tick.label ?? "", fontSize);
    const left = tick.x - width / 2;
    const right = tick.x + width / 2;
    const clash = kept.some((other) => {
      const otherWidth = estimateLabelWidth(other.label ?? "", fontSize);
      const otherLeft = other.x - otherWidth / 2;
      const otherRight = other.x + otherWidth / 2;
      return left < otherRight + LABEL_GAP && right > otherLeft - LABEL_GAP;
    });
    if (!clash) kept.push(tick);
  }
  return kept.sort((a, b) => a.x - b.x);
}

/**
 * Drop labels that would collide, walking left to right. Evenly spaced
 * linear graduations use this path.
 */
export function keepSeparatedLabels(
  ticks: RulerTick[],
  fontSize: number,
  plotWidth: number,
): RulerTick[] {
  const labeled = ticks
    .filter((tick) => tick.label && tick.x >= -1 && tick.x <= plotWidth + 1)
    .sort((a, b) => a.x - b.x);
  const minors = ticks.filter((tick) => !tick.label);
  const kept: RulerTick[] = [];
  let previousRight = -Infinity;
  for (const tick of labeled) {
    const width = estimateLabelWidth(tick.label ?? "", fontSize);
    const left = tick.x - width / 2;
    const right = tick.x + width / 2;
    if (left < previousRight + LABEL_GAP) continue;
    if (right > plotWidth + 4 && left > plotWidth - 8) continue;
    kept.push(tick);
    previousRight = right;
  }
  const visibleMinors = minors.filter((tick) => tick.x >= 0 && tick.x <= plotWidth);
  return [...kept, ...visibleMinors].sort((a, b) => a.x - b.x);
}

export interface RulerModel {
  unit: RulerUnit;
  ticks: RulerTick[];
}

export function buildRuler(camera: Camera, plotWidth: number, fontSize = 11): RulerModel {
  const span = camera.startBp - camera.endBp;
  const unit = unitForSpan(span);
  if (plotWidth <= 0 || span <= 0) return { unit, ticks: [] };

  if (coversOrdersOfMagnitude(camera)) {
    let magnitudes = logMagnitudeTicks(camera);
    if (unit === "Ga" || unit === "Ma" || unit === "ka") {
      magnitudes = magnitudes.filter((tick) => tick.bp >= 1_000 || Math.abs(tick.bp) < 0.5);
    }
    const projected = toPixels(camera, plotWidth, magnitudes, true);
    return { unit, ticks: keepPriorityLabels(projected, fontSize, plotWidth) };
  }

  const target = Math.max(4, Math.round(plotWidth / 120));
  const stepUnits = niceUnitStep(span, unit, target);
  const stepYears = stepUnits * UNIT_YEARS[unit];
  const majors = humanScale(unit)
    ? calendarTicks(camera, stepYears)
    : geologicTicks(camera, stepYears);

  const ticks = toPixels(camera, plotWidth, majors, true);
  const minorYears = minorStep(stepYears, unit);
  if (!humanScale(unit) && minorYears >= 1 && minorYears < stepYears) {
    const minorCount = Math.round(stepYears / minorYears);
    const first = Math.ceil(camera.endBp / minorYears - 1e-9);
    const last = Math.floor(camera.startBp / minorYears + 1e-9);
    for (let index = first; index <= last; index += 1) {
      if (index % minorCount === 0) continue;
      const bp = index * minorYears;
      const x = projectBp(bp, camera, plotWidth);
      if (x < 0 || x > plotWidth) continue;
      ticks.push({ bp, x, label: null, major: false });
    }
  }

  return { unit, ticks: keepSeparatedLabels(ticks, fontSize, plotWidth) };
}

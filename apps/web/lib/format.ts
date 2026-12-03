import type { Precision } from "./epochspec";

/**
 * Calendar conversion for the b2k clock. Astronomical year 0 is 1 BCE.
 * `bp = 2000 − astronomical_year`. No JavaScript `Date` is involved:
 * `Date` cannot represent deep time and is not the domain.
 */
export function bpToAstronomicalYear(bp: number): number {
  return 2000 - bp;
}

export function formatAstronomicalYear(astronomicalYear: number): string {
  const year = Math.round(astronomicalYear);
  if (year >= 1) return `${year} CE`;
  return `${1 - year} BCE`;
}

export function formatCalendarBp(bp: number): string {
  return formatAstronomicalYear(bpToAstronomicalYear(bp));
}

/** Drop float noise without inventing digits the step does not carry. */
export function trimNumber(value: number, decimals = 2): string {
  if (!Number.isFinite(value)) return "";
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  if (Math.abs(rounded - Math.round(rounded)) < 1e-9) {
    return String(Math.round(rounded));
  }
  return rounded.toFixed(decimals).replace(/0+$/, "").replace(/\.$/, "");
}

export function formatGeologicBp(bp: number): string {
  if (Math.abs(bp) < 0.5) return "present";
  const sign = bp < 0 ? "−" : "";
  const abs = Math.abs(bp);
  if (abs >= 1e9) return `${sign}${trimNumber(abs / 1e9)} Ga`;
  if (abs >= 1e6) return `${sign}${trimNumber(abs / 1e6)} Ma`;
  if (abs >= 1e3) return `${sign}${trimNumber(abs / 1e3)} ka`;
  return formatCalendarBp(bp);
}

const PRECISION_SCALE: Record<Precision, number> = {
  ga: 1e9,
  ma: 1e6,
  ka: 1e3,
  century: 100,
  year: 1,
  day: 1 / 365.25,
};

/**
 * Speak a bound at its `precision`. A `ma` item is not printed as a raw
 * integer of years, and a `year` item is not printed as a fraction of a Ma.
 */
export function formatBound(bp: number, precision: Precision): string {
  if (precision === "century" || precision === "year" || precision === "day") {
    if (precision === "day") {
      const year = bpToAstronomicalYear(bp);
      const whole = Math.trunc(year);
      const fraction = Math.abs(year - whole);
      const day = Math.min(365, Math.max(1, Math.round(fraction * 365.25)));
      return `${formatAstronomicalYear(whole)} day ${day}`;
    }
    return formatCalendarBp(bp);
  }
  const scale = PRECISION_SCALE[precision];
  const amount = bp / scale;
  const unit = precision === "ga" ? "Ga" : precision === "ma" ? "Ma" : "ka";
  if (Math.abs(bp) < 0.5) return "present";
  const decimals = precision === "ka" ? 1 : 3;
  return `${trimNumber(amount, decimals)} ${unit}`;
}

/** Edge label for the readout. Geologic units above 10 ka, calendar years below. */
export function formatWindowEdge(bp: number, spanYears: number): string {
  if (Math.abs(spanYears) >= 10_000) return formatGeologicBp(bp);
  return formatCalendarBp(bp);
}

export function formatSpan(spanYears: number): string {
  const span = Math.abs(spanYears);
  if (span >= 1e9) return `${trimNumber(span / 1e9)} Ga`;
  if (span >= 1e6) return `${trimNumber(span / 1e6)} Ma`;
  if (span >= 1e4) return `${trimNumber(span / 1e3)} ka`;
  if (span >= 100) return `${trimNumber(span, 0)} years`;
  if (span >= 10) return `${trimNumber(span, 1)} years`;
  return `${trimNumber(span, 2)} years`;
}

function countWord(amount: string, singular: string, plural: string): string {
  return `${amount} ${amount === "1" ? singular : plural}`;
}

/**
 * Speak `uncertainty_years` at the item's precision. This is a half-width,
 * not a position on the clock, so year-precision uses a count of years
 * rather than a calendar date.
 */
export function formatUncertainty(years: number, precision: Precision): string {
  const value = Math.abs(years);
  if (precision === "ga" || precision === "ma" || precision === "ka") {
    const scale = precision === "ga" ? 1e9 : precision === "ma" ? 1e6 : 1e3;
    const unit = precision === "ga" ? "Ga" : precision === "ma" ? "Ma" : "ka";
    const decimals = precision === "ka" ? 1 : 3;
    return `${trimNumber(value / scale, decimals)} ${unit}`;
  }
  if (precision === "day") return countWord(trimNumber(value * 365.25, 0), "day", "days");
  if (precision === "century") return countWord(trimNumber(value / 100, 1), "century", "centuries");
  const digits = value >= 10 ? 0 : 1;
  return countWord(trimNumber(value, digits), "year", "years");
}

export function formatItemRange(item: {
  start_bp: number;
  end_bp: number;
  precision: Precision;
}): string {
  const start = formatBound(item.start_bp, item.precision);
  if (item.start_bp === item.end_bp) return start;
  return `${start} – ${formatBound(item.end_bp, item.precision)}`;
}

export interface UncertaintyParts {
  lead: number;
  core: number;
  tail: number;
}

/**
 * Shares of the uncertainty bar. A point is all whisker. A period that is
 * still open at 2000 CE (`end_bp` 0) keeps the half-width on the start,
 * matching the mark drawn on the canvas.
 */
export function uncertaintyParts(item: {
  start_bp: number;
  end_bp: number;
  uncertainty_years: number;
}): UncertaintyParts {
  const point = item.start_bp === item.end_bp;
  const lead = Math.max(item.uncertainty_years, 0);
  const tail = point || item.end_bp !== 0 ? lead : 0;
  const core = point ? 0 : Math.max(item.start_bp - item.end_bp, 0);
  const total = lead + core + tail;
  if (total <= 0) return { lead: 0, core: 1, tail: 0 };
  return { lead: lead / total, core: core / total, tail: tail / total };
}

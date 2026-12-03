import tokens from "../../../tokens.json";

type SurfaceName = keyof typeof tokens.color.surface;
type TrackName = keyof typeof tokens.color.track;

export const surface = tokens.color.surface;
export const trackTokens = tokens.color.track;
export const typography = tokens.typography;
export const radius = tokens.radius;
export const spacing = tokens.spacing;
export const rulerSteps = tokens.ruler.steps;
export const rulerDirection = tokens.ruler.direction;

export interface NamedColor {
  name: string;
  hex: string;
}

export function surfaceColor(name: SurfaceName): NamedColor {
  return surface[name];
}

/** Scenes store a token such as `sage`. The canvas resolves the hex here. */
export function trackColor(token: string): NamedColor {
  if (Object.prototype.hasOwnProperty.call(trackTokens, token)) {
    return trackTokens[token as TrackName];
  }
  return surface.graphite;
}

export function colorVariables(): Record<string, string> {
  const style: Record<string, string> = {};
  for (const [name, value] of Object.entries(surface)) {
    style[`--${name}`] = value.hex;
  }
  for (const [name, value] of Object.entries(trackTokens)) {
    style[`--track-${name}`] = value.hex;
  }
  style["--radius-frame"] = `${radius.frame}px`;
  style["--radius-hairline"] = `${radius.hairline}px`;
  return style;
}

/** A CSS variable for a track token. Unknown tokens fall back to graphite. */
export function trackCssVar(token: string): string {
  if (Object.prototype.hasOwnProperty.call(trackTokens, token)) {
    return `var(--track-${token})`;
  }
  return "var(--graphite)";
}

export function withAlpha(hex: string, alpha: number): string {
  const cleaned = hex.replace("#", "");
  const value = Number.parseInt(cleaned, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** Recolor a brand mark from the surface tokens. No new hex is introduced. */
export function recolorMark(svg: string): string {
  const swaps: Array<[string, string]> = [
    [surface.ink.hex, "var(--ink)"],
    [surface.seal.hex, "var(--seal)"],
    [surface.paper.hex, "var(--paper)"],
  ];
  let painted = svg;
  for (const [hex, next] of swaps) {
    painted = painted.replaceAll(hex, next);
    painted = painted.replaceAll(hex.toLowerCase(), next);
  }
  return painted;
}

export interface CanvasFonts {
  display: string;
  body: string;
  ui: string;
  data: string;
}

function familyFrom(variable: string, fallback: string): string {
  const trimmed = variable.trim();
  if (!trimmed) return fallback;
  return `${trimmed}, ${fallback}`;
}

/** Read the faces `next/font` put on the document, then the token fallbacks. */
export function canvasFonts(style: Pick<CSSStyleDeclaration, "getPropertyValue">): CanvasFonts {
  const display = familyFrom(
    style.getPropertyValue("--font-display"),
    typography.display.fallback,
  );
  const body = familyFrom(style.getPropertyValue("--font-body"), typography.body.fallback);
  const ui = familyFrom(style.getPropertyValue("--font-ui"), typography.ui.fallback);
  const data = familyFrom(style.getPropertyValue("--font-data"), typography.data.fallback);
  return {
    display: `${typography.display.weight} 22px ${display}`,
    body: `${typography.body.weight} 13px ${body}`,
    ui: `500 12px ${ui}`,
    data: `${Math.round(typography.data.weight)} 11px ${data}`,
  };
}

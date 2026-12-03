import type { Camera } from "./camera";
import type { SceneItem, SceneSpec } from "./epochspec";
import type { HitTarget } from "./hit-test";
import { lodOpacity, packIntervals, resolveLabelOpacity, type LabelBox } from "./lod";
import { buildRuler } from "./ruler";
import { projectBp } from "./scale";
import { withAlpha } from "./theme";

export const GUTTER = 136;
const RULER_HEIGHT = 40;
const LANE_HEIGHT = 36;
const BAR_HEIGHT = 9;
const OVERLAY_HEAD = 16;
const OVERLAY_LANE = 26;

export interface DrawFonts {
  body: string;
  ui: string;
  data: string;
}

export interface DrawPalette {
  paper: string;
  paperRaised: string;
  ink: string;
  inkSoft: string;
  graphite: string;
  hairline: string;
  rule: string;
  seal: string;
  track: (token: string) => { hex: string; name: string };
}

export interface PlotFrame {
  plotLeft: number;
  plotWidth: number;
  plotTop: number;
  plotHeight: number;
  hits: HitTarget[];
}

interface TrackBox {
  id: string;
  label: string;
  token: string;
  y: number;
  height: number;
}

interface PlacedItem {
  item: SceneItem;
  lane: number;
  x0: number;
  x1: number;
  opacity: number;
}

function uncertaintySides(item: SceneItem): { start: boolean; end: boolean } {
  if (item.uncertainty_years <= 0) return { start: false, end: false };
  if (item.start_bp === item.end_bp) return { start: true, end: true };
  if (item.end_bp === 0) return { start: true, end: false };
  return { start: true, end: true };
}

function visible(item: SceneItem, camera: Camera): boolean {
  const sides = uncertaintySides(item);
  const early = item.start_bp + (sides.start ? item.uncertainty_years : 0);
  const late = item.end_bp - (sides.end ? item.uncertainty_years : 0);
  return early >= camera.endBp && late <= camera.startBp;
}

function measure(ctx: CanvasRenderingContext2D, text: string, font: string): number {
  ctx.font = font;
  return ctx.measureText(text).width;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}

export function drawTimeline(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  scene: SceneSpec,
  camera: Camera,
  palette: DrawPalette,
  fonts: DrawFonts,
): PlotFrame {
  const plotLeft = GUTTER;
  const plotWidth = Math.max(1, width - plotLeft);
  const span = camera.startBp - camera.endBp;
  const hits: HitTarget[] = [];

  const tracks = [...scene.tracks].sort((a, b) => a.order - b.order);
  const itemsByTrack = new Map<string, SceneItem[]>();
  for (const track of tracks) itemsByTrack.set(track.id, []);
  for (const item of scene.items) {
    const bucket = itemsByTrack.get(item.track_id);
    if (!bucket) continue;
    if (!visible(item, camera)) continue;
    const opacity = lodOpacity(span, item.min_span_bp, item.max_span_bp);
    if (opacity <= 0.02) continue;
    bucket.push(item);
  }

  const placedByTrack = new Map<string, PlacedItem[]>();
  const laneCount = new Map<string, number>();
  for (const track of tracks) {
    const items = itemsByTrack.get(track.id) ?? [];
    const intervals = items.map((item) => {
      const a = projectBp(item.start_bp, camera, plotWidth);
      const b = projectBp(item.end_bp, camera, plotWidth);
      const lo = Math.min(a, b);
      const hi = Math.max(a, b, lo + 8);
      return { id: item.id, start: lo, end: hi };
    });
    const lanes = packIntervals(intervals, 6);
    let count = 1;
    const placed: PlacedItem[] = [];
    for (const item of items) {
      const lane = lanes.get(item.id) ?? 0;
      count = Math.max(count, lane + 1);
      const a = projectBp(item.start_bp, camera, plotWidth);
      const b = projectBp(item.end_bp, camera, plotWidth);
      placed.push({
        item,
        lane,
        x0: Math.min(a, b),
        x1: Math.max(a, b),
        opacity: lodOpacity(span, item.min_span_bp, item.max_span_bp),
      });
    }
    placedByTrack.set(track.id, placed);
    laneCount.set(track.id, count);
  }

  const overlayLayout = layoutOverlays(ctx, scene, camera, plotWidth, fonts);
  const overlayHeight = overlayLayout.height;
  const plotTop = RULER_HEIGHT;
  const plotBottom = Math.max(plotTop + 80, height - overlayHeight);
  const plotHeight = plotBottom - plotTop;

  const minHeights = tracks.map((track) => {
    const marks = placedByTrack.get(track.id)?.length ?? 0;
    const lanes = laneCount.get(track.id) ?? 1;
    if (marks === 0) return 44;
    return Math.max(72, lanes * LANE_HEIGHT + 16);
  });
  const minSum = minHeights.reduce((sum, value) => sum + value, 0);
  const activeCount = minHeights.filter((height, index) => {
    const marks = placedByTrack.get(tracks[index].id)?.length ?? 0;
    return marks > 0;
  }).length;
  const trackBoxes: TrackBox[] = [];
  let cursor = plotTop;
  if (minSum <= plotHeight) {
    const extra = plotHeight - minSum;
    const share = extra / Math.max(activeCount, tracks.length);
    tracks.forEach((track, index) => {
      const marks = placedByTrack.get(track.id)?.length ?? 0;
      const boxHeight = minHeights[index] + (marks > 0 || activeCount === 0 ? share : 0);
      trackBoxes.push({
        id: track.id,
        label: track.label,
        token: track.color_token,
        y: cursor,
        height: boxHeight,
      });
      cursor += boxHeight;
    });
  } else {
    const scale = plotHeight / minSum;
    tracks.forEach((track, index) => {
      const boxHeight = minHeights[index] * scale;
      trackBoxes.push({
        id: track.id,
        label: track.label,
        token: track.color_token,
        y: cursor,
        height: boxHeight,
      });
      cursor += boxHeight;
    });
  }

  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, width, height);

  trackBoxes.forEach((box, index) => {
    if (index % 2 === 1) {
      ctx.fillStyle = palette.paperRaised;
      ctx.fillRect(0, box.y, width, box.height);
    }
    ctx.strokeStyle = palette.hairline;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, Math.round(box.y) + 0.5);
    ctx.lineTo(width, Math.round(box.y) + 0.5);
    ctx.stroke();
  });

  ctx.save();
  ctx.beginPath();
  ctx.rect(plotLeft, 0, plotWidth, height);
  ctx.clip();
  ctx.translate(plotLeft, 0);

  drawRuler(ctx, camera, plotWidth, palette, fonts);
  drawPresent(ctx, camera, plotWidth, plotTop, plotBottom, palette);

  const labelCandidates: LabelBox[] = [];
  const labelText = new Map<string, { text: string; x: number; y: number; font: string }>();

  for (const box of trackBoxes) {
    const placed = placedByTrack.get(box.id) ?? [];
    const lanes = laneCount.get(box.id) ?? 1;
    const stackHeight = lanes * LANE_HEIGHT;
    const stackTop = box.y + Math.max(4, (box.height - stackHeight) / 2);
    const color = palette.track(box.token);

    for (const entry of placed) {
      const laneTop = stackTop + entry.lane * LANE_HEIGHT;
      const barY = laneTop + 20;
      const sides = uncertaintySides(entry.item);
      ctx.globalAlpha = entry.opacity;

      if (sides.start || sides.end) {
        const early = entry.item.start_bp + (sides.start ? entry.item.uncertainty_years : 0);
        const late = entry.item.end_bp - (sides.end ? entry.item.uncertainty_years : 0);
        const ux0 = projectBp(early, camera, plotWidth);
        const ux1 = projectBp(late, camera, plotWidth);
        const left = clamp(Math.min(ux0, ux1), -2, plotWidth + 2);
        const right = clamp(Math.max(ux0, ux1), -2, plotWidth + 2);
        if (right - left >= 3) {
          ctx.fillStyle = withAlpha(color.hex, 0.22);
          ctx.fillRect(left, barY, right - left, BAR_HEIGHT);
        }
      }

      const markLeft = clamp(entry.x0, -2, plotWidth + 2);
      const markRight = clamp(Math.max(entry.x1, entry.x0 + 1), -2, plotWidth + 2);
      const markWidth = Math.max(markRight - markLeft, 1);
      if (entry.item.kind === "event") {
        const x = clamp(entry.x0, 0, plotWidth);
        hits.push({
          id: entry.item.id,
          kind: "event",
          x: plotLeft + x - 12,
          y: laneTop + 4,
          width: 24,
          height: LANE_HEIGHT,
          priority: entry.item.significance_tier,
        });
        ctx.strokeStyle = color.hex;
        ctx.lineWidth = 1.25;
        ctx.setLineDash(entry.item.status === "staged" ? [2, 3] : []);
        ctx.beginPath();
        ctx.moveTo(x + 0.5, laneTop + 8);
        ctx.lineTo(x + 0.5, laneTop + LANE_HEIGHT - 4);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = color.hex;
        ctx.beginPath();
        ctx.arc(x, laneTop + 18, 2.75, 0, Math.PI * 2);
        ctx.fill();
      } else if (markRight > markLeft) {
        const hitWidth = Math.max(markWidth, 14);
        hits.push({
          id: entry.item.id,
          kind: "period",
          x: plotLeft + markLeft + markWidth / 2 - hitWidth / 2,
          y: barY - 10,
          width: hitWidth,
          height: BAR_HEIGHT + 20,
          priority: entry.item.significance_tier,
        });
        ctx.fillStyle = entry.item.status === "staged" ? withAlpha(color.hex, 0.2) : color.hex;
        ctx.fillRect(markLeft, barY, markRight - markLeft, BAR_HEIGHT);
        if (entry.item.status === "staged") {
          ctx.strokeStyle = color.hex;
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.strokeRect(markLeft + 0.5, barY + 0.5, Math.max(markWidth - 1, 0), BAR_HEIGHT - 1);
          ctx.setLineDash([]);
        }
      }
      ctx.globalAlpha = 1;

      const title = entry.item.title;
      const titleWidth = measure(ctx, title, fonts.body);
      let labelX = entry.item.kind === "event" || markWidth < titleWidth + 12 ? entry.x1 + 8 : entry.x0;
      if (labelX + titleWidth > plotWidth - 4) labelX = entry.x0 - titleWidth - 8;
      labelX = clamp(labelX, 0, Math.max(0, plotWidth - titleWidth));
      const labelY = laneTop + 2;
      labelCandidates.push({
        id: entry.item.id,
        x: labelX,
        y: labelY,
        width: titleWidth,
        height: 16,
        priority: entry.item.significance_tier * 10 + entry.item.scale_level,
        opacity: entry.opacity,
      });
      labelText.set(entry.item.id, { text: title, x: labelX, y: labelY + 12, font: fonts.body });
      hits.push({
        id: entry.item.id,
        kind: entry.item.kind,
        x: plotLeft + labelX,
        y: labelY,
        width: Math.max(titleWidth, 1),
        height: 16,
        priority: entry.item.significance_tier,
      });
    }
  }

  const kept = resolveLabelOpacity(labelCandidates, 8);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  for (const candidate of labelCandidates) {
    const opacity = kept.get(candidate.id) ?? 0;
    const text = labelText.get(candidate.id);
    if (!text || opacity <= 0.04) continue;
    ctx.globalAlpha = opacity;
    ctx.font = text.font;
    ctx.fillStyle = palette.ink;
    ctx.fillText(text.text, text.x, text.y);
  }
  ctx.globalAlpha = 1;

  drawOverlays(ctx, overlayLayout, plotBottom, plotWidth, palette, fonts);

  ctx.restore();

  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(plotLeft + 0.5, plotTop);
  ctx.lineTo(plotLeft + 0.5, plotBottom);
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = fonts.ui;
  for (const box of trackBoxes) {
    const color = palette.track(box.token);
    const mid = box.y + box.height / 2;
    ctx.fillStyle = color.hex;
    ctx.fillRect(18, mid - 1.5, 14, 3);
    ctx.fillStyle = palette.ink;
    ctx.fillText(box.label, 40, mid);
  }

  return { plotLeft, plotWidth, plotTop, plotHeight, hits };
}

function drawRuler(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  plotWidth: number,
  palette: DrawPalette,
  fonts: DrawFonts,
) {
  const ruler = buildRuler(camera, plotWidth, 11);
  ctx.strokeStyle = palette.rule;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, RULER_HEIGHT - 0.5);
  ctx.lineTo(plotWidth, RULER_HEIGHT - 0.5);
  ctx.stroke();

  ctx.font = fonts.data;
  ctx.fillStyle = palette.graphite;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  for (const tick of ruler.ticks) {
    const x = Math.round(tick.x) + 0.5;
    ctx.strokeStyle = tick.major ? palette.rule : palette.hairline;
    ctx.beginPath();
    ctx.moveTo(x, tick.major ? RULER_HEIGHT - 12 : RULER_HEIGHT - 7);
    ctx.lineTo(x, RULER_HEIGHT - 0.5);
    ctx.stroke();
    if (!tick.label) continue;
    const width = measure(ctx, tick.label, fonts.data);
    let anchor = tick.x;
    if (anchor - width / 2 < 6) anchor = width / 2 + 6;
    if (anchor + width / 2 > plotWidth - 6) anchor = plotWidth - width / 2 - 6;
    ctx.fillText(tick.label, anchor, 16);
  }
}

function drawPresent(
  ctx: CanvasRenderingContext2D,
  camera: Camera,
  plotWidth: number,
  top: number,
  bottom: number,
  palette: DrawPalette,
) {
  if (camera.endBp > 0 || camera.startBp < 0) return;
  const x = projectBp(0, camera, plotWidth);
  if (x < 0 || x > plotWidth) return;
  ctx.strokeStyle = palette.seal;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(Math.round(x) + 0.5, top);
  ctx.lineTo(Math.round(x) + 0.5, bottom);
  ctx.stroke();
}

interface OverlayGlyph {
  label: string;
  x0: number;
  x1: number;
  lane: number;
  labelX: number;
  labelWidth: number;
}

interface OverlayBlock {
  id: string;
  label: string;
  lanes: number;
  glyphs: OverlayGlyph[];
}

interface OverlayLayout {
  height: number;
  blocks: OverlayBlock[];
}

function layoutOverlays(
  ctx: CanvasRenderingContext2D,
  scene: SceneSpec,
  camera: Camera,
  plotWidth: number,
  fonts: DrawFonts,
): OverlayLayout {
  const blocks: OverlayBlock[] = [];
  let height = scene.overlays.length > 0 ? 8 : 0;
  for (const overlay of scene.overlays) {
    const view = camera.startBp - camera.endBp;
    const glyphs: Omit<OverlayGlyph, "lane">[] = overlay.spans.flatMap((span) => {
      const startsIn = span.start_bp <= camera.startBp && span.start_bp >= camera.endBp;
      const endsIn = span.end_bp <= camera.startBp && span.end_bp >= camera.endBp;
      const duration = span.start_bp - span.end_bp;
      if (!startsIn && !endsIn) return [];
      if (!(startsIn && endsIn) && duration > view * 12) return [];
      const label = span.label ?? overlay.label;
      const labelWidth = measure(ctx, label, fonts.body);
      const a = projectBp(span.start_bp, camera, plotWidth);
      const b = projectBp(span.end_bp, camera, plotWidth);
      const x0 = clamp(Math.min(a, b), -20, plotWidth + 20);
      const x1 = clamp(Math.max(a, b), -20, plotWidth + 20);
      const mid = (Math.max(x0, 0) + Math.min(x1, plotWidth)) / 2;
      let labelX = mid - labelWidth / 2;
      if (x1 - x0 < labelWidth + 8) {
        labelX = x1 + 8;
        if (labelX + labelWidth > plotWidth) labelX = x0 - labelWidth - 8;
      }
      labelX = clamp(labelX, 0, Math.max(0, plotWidth - labelWidth));
      return [{ label, x0, x1, labelX, labelWidth }];
    });
    if (glyphs.length === 0) continue;
    const lanes = packIntervals(
      glyphs.map((glyph, index) => ({
        id: String(index),
        start: Math.min(glyph.x0, glyph.labelX),
        end: Math.max(glyph.x1, glyph.labelX + glyph.labelWidth),
      })),
      10,
    );
    let laneCount = 1;
    const placed: OverlayGlyph[] = glyphs.map((glyph, index) => {
      const lane = lanes.get(String(index)) ?? 0;
      laneCount = Math.max(laneCount, lane + 1);
      return { ...glyph, lane };
    });
    const blockHeight = OVERLAY_HEAD + laneCount * OVERLAY_LANE;
    height += blockHeight;
    blocks.push({ id: overlay.id, label: overlay.label, lanes: laneCount, glyphs: placed });
  }
  if (blocks.length === 0) return { height: 0, blocks };
  return { height, blocks };
}

function drawOverlays(
  ctx: CanvasRenderingContext2D,
  layout: OverlayLayout,
  plotBottom: number,
  plotWidth: number,
  palette: DrawPalette,
  fonts: DrawFonts,
) {
  let y = plotBottom + 8;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  for (const block of layout.blocks) {
    ctx.font = fonts.ui;
    ctx.fillStyle = palette.graphite;
    ctx.fillText(block.label, 0, y + 12);
    for (const glyph of block.glyphs) {
      const row = y + OVERLAY_HEAD + glyph.lane * OVERLAY_LANE;
      const lineY = row + 16;
      const left = clamp(Math.min(glyph.x0, glyph.x1), 0, plotWidth);
      const right = clamp(Math.max(glyph.x0, glyph.x1), 0, plotWidth);
      ctx.strokeStyle = palette.inkSoft;
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (right - left < 2) {
        ctx.moveTo(left + 0.5, row + 4);
        ctx.lineTo(left + 0.5, lineY + 4);
      } else {
        ctx.moveTo(left + 0.5, row + 8);
        ctx.lineTo(left + 0.5, lineY + 4);
        ctx.moveTo(left, lineY + 0.5);
        ctx.lineTo(right, lineY + 0.5);
        ctx.moveTo(right + 0.5, row + 8);
        ctx.lineTo(right + 0.5, lineY + 4);
      }
      ctx.stroke();
      ctx.font = fonts.body;
      ctx.fillStyle = palette.ink;
      ctx.fillText(glyph.label, glyph.labelX, row + 12);
    }
    y += OVERLAY_HEAD + block.lanes * OVERLAY_LANE;
  }
}

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

import {
  formatBound,
  formatCalendarBp,
  formatItemRange,
  formatSpan,
  formatUncertainty,
  formatWindowEdge,
  uncertaintyParts,
} from "../lib/format";
import { normalizeScene } from "../lib/scene-normalize";

describe("calendar clock", () => {
  it("converts the b2k examples from the architecture note", () => {
    assert.equal(formatCalendarBp(2026), "27 BCE");
    assert.equal(formatCalendarBp(1524), "476 CE");
    assert.equal(formatCalendarBp(2201), "202 BCE");
    assert.equal(formatCalendarBp(1780), "220 CE");
    assert.equal(formatCalendarBp(1999), "1 CE");
    assert.equal(formatCalendarBp(2000), "1 BCE");
    assert.equal(formatCalendarBp(0), "2000 CE");
  });

  it("speaks bounds at the item precision", () => {
    assert.equal(formatBound(13_787_000_000, "ga"), "13.787 Ga");
    assert.equal(formatBound(66_000_000, "ma"), "66 Ma");
    assert.equal(formatBound(315_000, "ka"), "315 ka");
    assert.equal(formatBound(0, "ma"), "present");
    assert.equal(formatBound(1524, "year"), "476 CE");
  });

  it("speaks uncertainty as a half-width at the item precision", () => {
    assert.equal(formatUncertainty(20_000_000, "ga"), "0.02 Ga");
    assert.equal(formatUncertainty(600_000, "ma"), "0.6 Ma");
    assert.equal(formatUncertainty(34_000, "ka"), "34 ka");
    assert.equal(formatUncertainty(20, "year"), "20 years");
    assert.equal(formatUncertainty(1, "year"), "1 year");
    assert.equal(formatUncertainty(200, "century"), "2 centuries");
    assert.equal(
      formatItemRange({ start_bp: 538_800_000, end_bp: 0, precision: "ma" }),
      "538.8 Ma – present",
    );
    assert.equal(
      formatItemRange({ start_bp: 13_787_000_000, end_bp: 13_787_000_000, precision: "ga" }),
      "13.787 Ga",
    );
  });

  it("puts an open end's uncertainty on the start only", () => {
    const open = uncertaintyParts({ start_bp: 315_000, end_bp: 0, uncertainty_years: 34_000 });
    assert.equal(open.tail, 0);
    assert.ok(open.lead > 0 && open.core > open.lead);
    const point = uncertaintyParts({
      start_bp: 4_540_000_000,
      end_bp: 4_540_000_000,
      uncertainty_years: 50_000_000,
    });
    assert.equal(point.core, 0);
    assert.equal(point.lead, point.tail);
  });

  it("formats the readout in the unit of the span", () => {
    assert.equal(formatSpan(14_000_000_000), "14 Ga");
    assert.equal(formatSpan(250_000_000), "250 Ma");
    assert.equal(formatSpan(799), "799 years");
    assert.equal(formatWindowEdge(14_000_000_000, 14_000_000_000), "14 Ga");
    assert.equal(formatWindowEdge(0, 14_000_000_000), "present");
    assert.equal(formatWindowEdge(2026, 800), "27 BCE");
  });
});

describe("scene payload", () => {
  it("normalizes both golden fixtures and a camelCase GraphQL payload", () => {
    for (const name of ["big-bang-to-present.json", "dinosaurs-vs-roman-empire.json"]) {
      const raw = JSON.parse(
        readFileSync(new URL(`../../../packages/spec/fixtures/${name}`, import.meta.url), "utf8"),
      ) as unknown;
      const scene = normalizeScene(raw);
      assert.ok(scene);
      assert.equal(scene?.version, "1.0");
      assert.ok(scene && scene.tracks.length > 0);
      assert.ok(scene && scene.items.length > 0);
    }

    const fixture = normalizeScene(
      JSON.parse(
        readFileSync(
          new URL("../../../packages/spec/fixtures/big-bang-to-present.json", import.meta.url),
          "utf8",
        ),
      ),
    );
    assert.ok(fixture);
    const camel = {
      data: {
        scene: {
          version: "1.0",
          viewport: { startBp: 14000000000, endBp: 0, scaleMode: "LOG", focusBp: 315000 },
          tracks: fixture?.tracks.map((track) => ({
            id: track.id,
            label: track.label,
            colorToken: track.color_token,
            order: track.order,
            packId: track.pack_id,
            system: track.system,
            spatialScope: track.spatial_scope,
          })),
          items: fixture?.items.map((item) => ({
            id: item.id,
            kind: item.kind,
            trackId: item.track_id,
            title: item.title,
            summary: item.summary,
            startBp: item.start_bp,
            endBp: item.end_bp,
            precision: item.precision,
            uncertaintyYears: item.uncertainty_years,
            system: item.system,
            spatialScope: item.spatial_scope,
            parentId: item.parent_id,
            scaleLevel: item.scale_level,
            packIds: item.pack_ids,
            significanceTier: item.significance_tier,
            minSpanBp: item.min_span_bp,
            maxSpanBp: item.max_span_bp,
            status: item.status,
            perspectiveNotes: item.perspective_notes,
            aliases: item.aliases,
            tags: item.tags,
            sources: item.sources,
          })),
          overlays: fixture?.overlays.map((overlay) => ({
            id: overlay.id,
            kind: overlay.kind,
            label: overlay.label,
            note: overlay.note,
            spans: overlay.spans.map((span) => ({
              label: span.label,
              startBp: span.start_bp,
              endBp: span.end_bp,
              itemIds: span.item_ids,
            })),
          })),
          suggestions: fixture?.suggestions.map((suggestion) => ({
            id: suggestion.id,
            kind: suggestion.kind,
            prompt: suggestion.prompt,
            viewport: suggestion.viewport
              ? {
                  startBp: suggestion.viewport.start_bp,
                  endBp: suggestion.viewport.end_bp,
                  scaleMode: suggestion.viewport.scale_mode,
                  focusBp: suggestion.viewport.focus_bp,
                }
              : undefined,
          })),
          meta: {
            query: fixture?.meta.query,
            generatedAt: fixture?.meta.generated_at,
            scaleUnits: fixture?.meta.scale_units,
            biasAuditNotes: fixture?.meta.bias_audit_notes,
            coverageWarning: fixture?.meta.coverage_warning,
          },
        },
      },
    };
    const scene = normalizeScene(camel);
    assert.equal(scene?.viewport.scale_mode, "log");
    assert.equal(scene?.viewport.focus_bp, 315000);
    assert.equal(scene?.items.length, fixture?.items.length);
    assert.equal(scene?.meta.coverage_warning, fixture?.meta.coverage_warning);
    assert.equal(scene?.tracks[0]?.color_token, fixture?.tracks[0]?.color_token);
  });

  it("rejects a scene whose window is backwards", () => {
    assert.equal(
      normalizeScene({
        version: "1.0",
        viewport: { start_bp: 0, end_bp: 10, scale_mode: "linear" },
        tracks: [],
        items: [],
        overlays: [],
        suggestions: [],
        meta: { generated_at: "2026-12-03T00:00:00Z", scale_units: "years_before_2000ce" },
      }),
      null,
    );
  });
});

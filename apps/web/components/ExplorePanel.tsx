"use client";

import type { ExploreComparison, ExplorePreset } from "../lib/explore-catalog";

interface ExplorePanelProps {
  presets: readonly ExplorePreset[];
  comparisons: readonly ExploreComparison[];
  activeId: string | null;
  onPreset: (id: string) => void;
  onComparison: (id: string) => void;
}

export function ExplorePanel({
  presets,
  comparisons,
  activeId,
  onPreset,
  onComparison,
}: ExplorePanelProps) {
  return (
    <aside className="explore" aria-label="Presets and comparisons">
      <section>
        <h2>Presets</h2>
        <div role="group" aria-label="Presets">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="explore-button"
              aria-pressed={preset.id === activeId}
              onClick={() => onPreset(preset.id)}
            >
              <span className="explore-title">{preset.title}</span>
              <span className="explore-summary">{preset.summary}</span>
            </button>
          ))}
        </div>
      </section>
      <section>
        <h2>Comparisons</h2>
        <div role="group" aria-label="Comparisons">
          {comparisons.map((comparison) => (
            <button
              key={comparison.id}
              type="button"
              className="explore-button"
              aria-pressed={comparison.id === activeId}
              onClick={() => onComparison(comparison.id)}
            >
              <span className="explore-title">{comparison.label}</span>
              <span className="explore-summary">{comparison.note}</span>
            </button>
          ))}
        </div>
      </section>
    </aside>
  );
}

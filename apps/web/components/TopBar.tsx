"use client";

import { recolorMark } from "../lib/theme";

export interface PresetButton {
  id: string;
  label: string;
}

interface TopBarProps {
  logoSvg: string;
  name: string;
  tagline: string;
  presets: readonly PresetButton[];
  activePreset: string;
  scaleMode: "linear" | "log";
  readout: string;
  onPreset: (id: string) => void;
  onScale: (mode: "linear" | "log") => void;
}

export function TopBar({
  logoSvg,
  name,
  tagline,
  presets,
  activePreset,
  scaleMode,
  readout,
  onPreset,
  onScale,
}: TopBarProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <span
          className="brand-mark"
          aria-hidden="true"
          dangerouslySetInnerHTML={{ __html: recolorMark(logoSvg) }}
        />
        <div className="brand-copy">
          <p className="brand-name">{name}</p>
          <p className="brand-tagline">{tagline}</p>
        </div>
      </div>
      <div className="topbar-controls">
        <div className="scale-toggle" role="group" aria-label="Scale">
          <button
            type="button"
            aria-pressed={scaleMode === "log"}
            onClick={() => onScale("log")}
          >
            Log
          </button>
          <button
            type="button"
            aria-pressed={scaleMode === "linear"}
            onClick={() => onScale("linear")}
          >
            Linear
          </button>
        </div>
        <div className="presets" role="group" aria-label="Scenes">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              aria-pressed={preset.id === activePreset}
              onClick={() => onPreset(preset.id)}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <p className="readout" aria-live="polite">
          {readout}
        </p>
      </div>
    </header>
  );
}

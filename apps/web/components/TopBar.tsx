"use client";

import { recolorMark } from "../lib/theme";

interface TopBarProps {
  logoSvg: string;
  name: string;
  tagline: string;
  scaleMode: "linear" | "log";
  readout: string;
  copied: boolean;
  onScale: (mode: "linear" | "log") => void;
  onCopy: () => void;
}

export function TopBar({
  logoSvg,
  name,
  tagline,
  scaleMode,
  readout,
  copied,
  onScale,
  onCopy,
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
        <button
          type="button"
          className="copy-link"
          data-copied={copied ? "true" : "false"}
          aria-live="polite"
          onClick={onCopy}
        >
          {copied ? "Copied" : "Copy link"}
        </button>
        <p className="readout" aria-live="polite">
          {readout}
        </p>
      </div>
    </header>
  );
}

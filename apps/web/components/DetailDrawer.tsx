"use client";

import { useEffect, useRef } from "react";

import type { SceneItem, Track } from "../lib/epochspec";
import { formatItemRange, formatUncertainty, uncertaintyParts } from "../lib/format";
import { trackColor, trackCssVar } from "../lib/theme";

interface DetailDrawerProps {
  item: SceneItem;
  track: Track;
  onClose: () => void;
}

function sourceHref(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") return parsed.toString();
  } catch {
    return null;
  }
  return null;
}

export function DetailDrawer({ item, track, onClose }: DetailDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const color = trackColor(track.color_token);
  const swatch = trackCssVar(track.color_token);
  const parts = uncertaintyParts(item);
  const uncertainty = formatUncertainty(item.uncertainty_years, item.precision);
  const sources = item.sources ?? [];

  useEffect(() => {
    closeRef.current?.focus();
  }, [item.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside
      className="drawer"
      role="dialog"
      aria-modal="false"
      aria-labelledby="detail-title"
      style={{ ["--swatch" as string]: swatch }}
    >
      <div className="drawer-toolbar">
        <button ref={closeRef} type="button" className="drawer-close" onClick={onClose}>
          Close
        </button>
        {item.status === "staged" ? <span className="badge badge-staged">Staged</span> : null}
      </div>
      <p className="track-line">
        <span className="swatch" style={{ background: swatch }} aria-hidden="true" />
        <span>{color.name}</span>
        <span className="track-label">{track.label}</span>
      </p>
      <h2 id="detail-title">{item.title}</h2>
      <p className="item-range">{formatItemRange(item)}</p>
      <p className="uncertainty-badge">
        <span>± {uncertainty}</span>
        <span className="precision-tag">{item.precision}</span>
      </p>
      <div className="uncertainty-bar" aria-hidden="true">
        {parts.lead > 0 ? (
          <span className="uncertainty-whisker" style={{ flexGrow: parts.lead }} />
        ) : null}
        {parts.core > 0 ? <span className="uncertainty-core" style={{ flexGrow: parts.core }} /> : null}
        {parts.core === 0 ? <span className="uncertainty-point" /> : null}
        {parts.tail > 0 ? (
          <span className="uncertainty-whisker" style={{ flexGrow: parts.tail }} />
        ) : null}
      </div>
      <p className="item-summary">{item.summary}</p>
      <ul className="badges">
        <li>{item.system}</li>
        <li>{item.spatial_scope}</li>
      </ul>
      {item.perspective_notes ? (
        <section className="drawer-section">
          <h3>Perspective</h3>
          <p>{item.perspective_notes}</p>
        </section>
      ) : null}
      {sources.length > 0 ? (
        <section className="drawer-section">
          <h3>Sources</h3>
          <ul className="sources">
            {sources.map((source, index) => {
              const href = sourceHref(source.url);
              return (
                <li key={`${source.title}-${index}`}>
                  {href ? (
                    <a href={href} target="_blank" rel="noreferrer">
                      {source.title}
                    </a>
                  ) : (
                    <span className="source-title">{source.title}</span>
                  )}
                  {source.citation ? <p>{source.citation}</p> : null}
                  {source.perspective ? <p className="source-perspective">{source.perspective}</p> : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </aside>
  );
}

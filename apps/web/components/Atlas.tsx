"use client";

import { useCallback, useEffect, useState } from "react";

import {
  cameraFromViewport,
  toggleScale,
  type Camera,
} from "../lib/camera";
import type { ScaleMode, SceneSpec } from "../lib/epochspec";
import { formatSpan, formatWindowEdge } from "../lib/format";
import {
  fixtureScene,
  isPresetId,
  loadScene,
  presets,
  shouldRefetch,
  type PresetId,
} from "../lib/scene-source";
import type { DrawPalette } from "../lib/draw-timeline";
import { surface, trackColor } from "../lib/theme";

import { TimelineCanvas } from "./TimelineCanvas";
import { TopBar } from "./TopBar";

const palette: DrawPalette = {
  paper: surface.paper.hex,
  paperRaised: surface["paper-raised"].hex,
  ink: surface.ink.hex,
  inkSoft: surface["ink-soft"].hex,
  graphite: surface.graphite.hex,
  hairline: surface.hairline.hex,
  rule: surface.rule.hex,
  seal: surface.seal.hex,
  track: trackColor,
};

interface AtlasProps {
  logoSvg: string;
  name: string;
  tagline: string;
}

function readoutFor(camera: Camera): string {
  const span = camera.startBp - camera.endBp;
  const earlier = formatWindowEdge(camera.startBp, span);
  const later = formatWindowEdge(camera.endBp, span);
  return `${earlier} – ${later} · ${formatSpan(span)}`;
}

export function Atlas({ logoSvg, name, tagline }: AtlasProps) {
  const opening = presets[0].id;
  const [presetId, setPresetId] = useState<PresetId>(opening);
  const [scene, setScene] = useState<SceneSpec>(() => fixtureScene(opening));
  const [camera, setCamera] = useState<Camera>(() =>
    cameraFromViewport(fixtureScene(opening).viewport),
  );
  const [fetched, setFetched] = useState<Camera>(() =>
    cameraFromViewport(fixtureScene(opening).viewport),
  );

  const choosePreset = useCallback((id: string) => {
    if (!isPresetId(id)) return;
    const next = fixtureScene(id);
    const nextCamera = cameraFromViewport(next.viewport);
    setPresetId(id);
    setScene(next);
    setCamera(nextCamera);
    setFetched(nextCamera);
  }, []);

  const chooseScale = useCallback((mode: ScaleMode) => {
    setCamera((current) => toggleScale(current, mode));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const window = cameraFromViewport(fixtureScene(presetId).viewport);
    loadScene(presetId, window).then((loaded) => {
      if (cancelled) return;
      if (loaded.source === "graphql") setScene(loaded.scene);
    });
    return () => {
      cancelled = true;
    };
  }, [presetId]);

  useEffect(() => {
    if (!shouldRefetch(fetched, camera)) return;
    let cancelled = false;
    const snapshot = camera;
    const timer = setTimeout(() => {
      loadScene(presetId, snapshot).then((loaded) => {
        if (cancelled) return;
        setFetched(snapshot);
        if (loaded.source === "graphql") setScene(loaded.scene);
      });
    }, 360);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [camera, fetched, presetId]);

  return (
    <div className="atlas">
      <TopBar
        logoSvg={logoSvg}
        name={name}
        tagline={tagline}
        presets={presets}
        activePreset={presetId}
        scaleMode={camera.scaleMode}
        readout={readoutFor(camera)}
        onPreset={choosePreset}
        onScale={chooseScale}
      />
      <TimelineCanvas scene={scene} camera={camera} palette={palette} onCamera={setCamera} />
      <footer className="plate">
        {scene.meta.query ? <p className="plate-query">{scene.meta.query}</p> : null}
        {scene.overlays.map((overlay) => (
          <p key={overlay.id}>
            <span className="plate-label">{overlay.label}.</span>{" "}
            {overlay.note}
          </p>
        ))}
        {scene.meta.coverage_warning ? (
          <p className="plate-warning">{scene.meta.coverage_warning}</p>
        ) : null}
      </footer>
    </div>
  );
}

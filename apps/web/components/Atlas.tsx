"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { CAMERA_ANIMATION_MS, interpolateCamera } from "../lib/animate-camera";
import { toggleScale, type Camera } from "../lib/camera";
import { parseViewQuery, viewFromUnknown, viewHref, type ViewLink } from "../lib/deep-link";
import { createDwellHistory, timeoutScheduler, type DwellHistory, type HistoryOp } from "../lib/dwell-history";
import { sceneWithComparison, type ExploreCatalog, type ExploreComparison } from "../lib/explore-catalog";
import { formatSpan, formatWindowEdge } from "../lib/format";
import type { DrawPalette } from "../lib/draw-timeline";
import type { SceneSpec, ScaleMode } from "../lib/epochspec";
import { filterPacks, locateItem, presentScene } from "../lib/merge-scenes";
import {
  fixtureCatalog,
  loadCatalog,
  loadScene,
  mergedFixture,
  shouldRefetch,
} from "../lib/scene-source";
import { surface, trackColor } from "../lib/theme";
import { cameraForLink, findComparison, findPreset, linkFromCamera, resolveViewLink } from "../lib/view-state";

import { DetailDrawer } from "./DetailDrawer";
import { ExplorePanel } from "./ExplorePanel";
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
  initialView: ViewLink;
}

function readoutFor(camera: Camera): string {
  const span = camera.startBp - camera.endBp;
  const earlier = formatWindowEdge(camera.startBp, span);
  const later = formatWindowEdge(camera.endBp, span);
  return `${earlier} – ${later} · ${formatSpan(span)}`;
}

function reducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function fallbackCopy(href: string) {
  const input = document.createElement("textarea");
  input.value = href;
  input.setAttribute("readonly", "");
  input.style.position = "fixed";
  input.style.left = "-9999px";
  document.body.appendChild(input);
  input.select();
  document.execCommand("copy");
  input.remove();
}

function sameWindow(a: Camera, b: Camera): boolean {
  return a.startBp === b.startBp && a.endBp === b.endBp && a.scaleMode === b.scaleMode;
}

export function Atlas({ logoSvg, name, tagline, initialView }: AtlasProps) {
  const [catalog, setCatalog] = useState<ExploreCatalog>(() => fixtureCatalog());
  const [view, setView] = useState<ViewLink>(() => {
    const camera = cameraForLink(initialView, fixtureCatalog());
    return {
      ...initialView,
      start: camera.startBp,
      end: camera.endBp,
      scale: camera.scaleMode,
    };
  });
  const [camera, setCamera] = useState<Camera>(() => cameraForLink(initialView, fixtureCatalog()));
  const [scene, setScene] = useState<SceneSpec>(() => mergedFixture().scene);
  const [source, setSource] = useState<"graphql" | "fixture">("fixture");
  const [copied, setCopied] = useState(false);

  const viewRef = useRef(view);
  const cameraRef = useRef(camera);
  const catalogRef = useRef(catalog);
  const animToken = useRef(0);
  const historyRef = useRef<DwellHistory | null>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const fetchedRef = useRef<Camera>(camera);
  const fetchedPacksRef = useRef<string>("");
  const loadedOnce = useRef(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  viewRef.current = view;
  cameraRef.current = camera;
  catalogRef.current = catalog;

  const applyHistory = useCallback((ops: HistoryOp[]) => {
    for (const op of ops) {
      const href = viewHref(op.view);
      if (op.type === "push") window.history.pushState(op.view, "", href);
      else window.history.replaceState(op.view, "", href);
    }
  }, []);

  const publish = useCallback(
    (next: ViewLink, reason: "gesture" | "explicit") => {
      viewRef.current = next;
      setView(next);
      const history = historyRef.current;
      if (!history) return;
      applyHistory(history.observe(next, reason));
    },
    [applyHistory],
  );

  const animateTo = useCallback((target: Camera) => {
    const from = cameraRef.current;
    const token = ++animToken.current;
    if (reducedMotion() || sameWindow(from, target)) {
      cameraRef.current = target;
      setCamera(target);
      return;
    }
    const started = performance.now();
    const step = (now: number) => {
      if (animToken.current !== token) return;
      const t = Math.min(1, (now - started) / CAMERA_ANIMATION_MS);
      const next = interpolateCamera(from, target, t);
      cameraRef.current = next;
      setCamera(next);
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    const history = createDwellHistory({ scheduler: timeoutScheduler });
    history.seed(viewRef.current);
    historyRef.current = history;
    window.history.replaceState(viewRef.current, "", viewHref(viewRef.current));

    const onPop = (event: PopStateEvent) => {
      const restored =
        viewFromUnknown(event.state) ??
        resolveViewLink(parseViewQuery(new URLSearchParams(window.location.search)), catalogRef.current);
      history.observe(restored, "pop");
      viewRef.current = restored;
      setView(restored);
      animateTo(cameraForLink(restored, catalogRef.current));
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      history.dispose();
      if (historyRef.current === history) historyRef.current = null;
    };
  }, [animateTo]);

  useEffect(() => {
    let cancelled = false;
    loadCatalog().then((loaded) => {
      if (!cancelled) setCatalog(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const packsKey = view.packs.join(",");

  useEffect(() => {
    const packsChanged = fetchedPacksRef.current !== packsKey;
    if (loadedOnce.current && !packsChanged && !shouldRefetch(fetchedRef.current, camera)) return;
    let cancelled = false;
    const snapshot = camera;
    const packs = view.packs;
    const timer = setTimeout(
      () => {
        loadScene(snapshot, packs).then((loaded) => {
          if (cancelled) return;
          loadedOnce.current = true;
          fetchedRef.current = snapshot;
          fetchedPacksRef.current = packsKey;
          setSource(loaded.source);
          setScene(loaded.scene);
        });
      },
      loadedOnce.current ? 360 : 0,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [camera, packsKey, view.packs]);

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  const onCamera = useCallback(
    (next: Camera) => {
      animToken.current += 1;
      cameraRef.current = next;
      setCamera(next);
      publish(linkFromCamera(next, viewRef.current), "gesture");
    },
    [publish],
  );

  const chooseScale = useCallback(
    (mode: ScaleMode) => {
      const next = toggleScale(cameraRef.current, mode);
      cameraRef.current = next;
      setCamera(next);
      publish({ ...viewRef.current, start: next.startBp, end: next.endBp, scale: next.scaleMode }, "explicit");
    },
    [publish],
  );

  const goToEntry = useCallback(
    (id: string, kind: "preset" | "comparison") => {
      const current = kind === "preset"
        ? findPreset(catalogRef.current, id)
        : findComparison(catalogRef.current, id);
      if (!current) return;
      const nextView: ViewLink = {
        start: current.viewport.start_bp,
        end: current.viewport.end_bp,
        scale: current.viewport.scale_mode,
        packs: [...current.packs],
        item: null,
        compare: current.id,
      };
      const target = cameraForLink(nextView, catalogRef.current);
      nextView.start = target.startBp;
      nextView.end = target.endBp;
      nextView.scale = target.scaleMode;
      publish(nextView, "explicit");
      animateTo(target);
    },
    [animateTo, publish],
  );

  const onSelect = useCallback(
    (id: string) => {
      if (viewRef.current.item === id) return;
      publish({ ...viewRef.current, item: id }, "explicit");
    },
    [publish],
  );

  const onClear = useCallback(() => {
    if (!viewRef.current.item) return;
    publish({ ...viewRef.current, item: null }, "explicit");
    timelineRef.current?.focus();
  }, [publish]);

  const onCopy = useCallback(() => {
    const href = viewHref(viewRef.current, window.location.origin);
    const done = () => {
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1600);
    };
    const clipboard = navigator.clipboard;
    if (clipboard?.writeText) {
      clipboard.writeText(href).then(done).catch(() => {
        fallbackCopy(href);
        done();
      });
      return;
    }
    fallbackCopy(href);
    done();
  }, []);

  const comparison: ExploreComparison | null = findComparison(catalog, view.compare) ?? null;
  const preset = findPreset(catalog, view.compare);
  const span = camera.startBp - camera.endBp;
  const merged = mergedFixture();
  const base =
    source === "graphql"
      ? filterPacks(scene, view.packs, view.item)
      : presentScene(merged, span, view.packs, view.item);
  const displayed = sceneWithComparison(base, comparison);
  const selected = locateItem(displayed, view.item) ?? locateItem(merged.scene, view.item);

  return (
    <div className="atlas">
      <TopBar
        logoSvg={logoSvg}
        name={name}
        tagline={tagline}
        scaleMode={camera.scaleMode}
        readout={readoutFor(camera)}
        copied={copied}
        onScale={chooseScale}
        onCopy={onCopy}
      />
      <div className="stage">
        <ExplorePanel
          presets={catalog.presets}
          comparisons={catalog.comparisons}
          activeId={view.compare}
          onPreset={(id) => goToEntry(id, "preset")}
          onComparison={(id) => goToEntry(id, "comparison")}
        />
        <div className="stage-main">
          <TimelineCanvas
            containerRef={timelineRef}
            scene={displayed}
            camera={camera}
            palette={palette}
            onCamera={onCamera}
            onSelect={onSelect}
            onClear={onClear}
          />
          {selected ? (
            <DetailDrawer item={selected.item} track={selected.track} onClose={onClear} />
          ) : null}
        </div>
      </div>
      <footer className="plate">
        {comparison ? (
          <p>
            <span className="plate-label">{comparison.label}.</span> {comparison.note}
          </p>
        ) : preset ? (
          <p className="plate-query">{preset.title}</p>
        ) : displayed.meta.query ? (
          <p className="plate-query">{displayed.meta.query}</p>
        ) : null}
        {preset && !comparison ? <p>{preset.summary}</p> : null}
        {displayed.meta.coverage_warning ? (
          <p className="plate-warning">{displayed.meta.coverage_warning}</p>
        ) : null}
      </footer>
    </div>
  );
}

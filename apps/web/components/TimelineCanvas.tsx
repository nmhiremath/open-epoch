"use client";

import { useEffect, useLayoutEffect, useRef, type Ref } from "react";

import type { Camera } from "../lib/camera";
import { panByPixels, wheelZoomFactor, zoomAt } from "../lib/camera";
import { drawTimeline, type DrawFonts, type DrawPalette, type PlotFrame } from "../lib/draw-timeline";
import type { SceneSpec } from "../lib/epochspec";
import { hitTest } from "../lib/hit-test";
import { unprojectX } from "../lib/scale";
import { canvasFonts } from "../lib/theme";

interface TimelineCanvasProps {
  scene: SceneSpec;
  camera: Camera;
  palette: DrawPalette;
  onCamera: (camera: Camera) => void;
  onSelect: (id: string) => void;
  onClear: () => void;
  containerRef?: Ref<HTMLDivElement>;
}

function sameCamera(a: Camera, b: Camera): boolean {
  return (
    a.startBp === b.startBp &&
    a.endBp === b.endBp &&
    a.focusBp === b.focusBp &&
    a.scaleMode === b.scaleMode
  );
}

const EMPTY_FRAME: PlotFrame = {
  plotLeft: 0,
  plotWidth: 1,
  plotTop: 0,
  plotHeight: 1,
  hits: [],
};

const CLICK_SLOP = 5;

function assignRef(ref: Ref<HTMLDivElement> | undefined, node: HTMLDivElement | null) {
  if (!ref) return;
  if (typeof ref === "function") ref(node);
  else ref.current = node;
}

export function TimelineCanvas({
  scene,
  camera,
  palette,
  onCamera,
  onSelect,
  onClear,
  containerRef,
}: TimelineCanvasProps) {
  const localRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cameraRef = useRef(camera);
  const sceneRef = useRef(scene);
  const frameRef = useRef<PlotFrame>(EMPTY_FRAME);
  const fontsRef = useRef<DrawFonts | null>(null);
  const dragging = useRef<{
    x: number;
    originX: number;
    originY: number;
    pointer: number;
  } | null>(null);
  const handlers = useRef({ onCamera, onSelect, onClear });
  handlers.current = { onCamera, onSelect, onClear };

  sceneRef.current = scene;

  const setContainer = (node: HTMLDivElement | null) => {
    localRef.current = node;
    assignRef(containerRef, node);
  };

  const paint = () => {
    const canvas = canvasRef.current;
    const container = localRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = container.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const bufferW = Math.round(width * dpr);
    const bufferH = Math.round(height * dpr);
    if (canvas.width !== bufferW || canvas.height !== bufferH) {
      canvas.width = bufferW;
      canvas.height = bufferH;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!fontsRef.current) {
      fontsRef.current = canvasFonts(getComputedStyle(document.documentElement));
    }
    frameRef.current = drawTimeline(
      ctx,
      width,
      height,
      sceneRef.current,
      cameraRef.current,
      palette,
      fontsRef.current,
    );
  };

  useLayoutEffect(() => {
    if (!sameCamera(cameraRef.current, camera)) cameraRef.current = camera;
    paint();
  });

  useEffect(() => {
    const container = localRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => paint());
    observer.observe(container);
    const refreshFonts = () => {
      fontsRef.current = canvasFonts(getComputedStyle(document.documentElement));
      paint();
    };
    document.fonts.ready.then(refreshFonts).catch(() => undefined);
    document.fonts.addEventListener("loadingdone", refreshFonts);

    const publish = (next: Camera) => {
      cameraRef.current = next;
      paint();
      handlers.current.onCamera(next);
    };

    const pointInContainer = (event: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };

    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = container.getBoundingClientRect();
      const frame = frameRef.current;
      const x = event.clientX - rect.left - frame.plotLeft;
      // On a deep-time axis the last few pixels hold millions of years.
      // A pointer aimed at the edge is aiming at that edge, not at the
      // year buried inside the final pixel.
      const edge = Math.max(10, frame.plotWidth * 0.015);
      let plotX = Math.min(Math.max(x, 0), frame.plotWidth);
      if (x >= frame.plotWidth - edge) plotX = frame.plotWidth;
      else if (x <= edge) plotX = 0;
      const anchor = unprojectX(plotX, cameraRef.current, frame.plotWidth);
      const factor = wheelZoomFactor(event.deltaY, event.deltaMode);
      publish(zoomAt(cameraRef.current, anchor, factor));
    };

    const onPointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      container.setPointerCapture(event.pointerId);
      dragging.current = {
        x: event.clientX,
        originX: event.clientX,
        originY: event.clientY,
        pointer: event.pointerId,
      };
      container.style.cursor = "grabbing";
    };
    const onPointerMove = (event: PointerEvent) => {
      const drag = dragging.current;
      const point = pointInContainer(event);
      if (!drag || drag.pointer !== event.pointerId) {
        const hit = hitTest(frameRef.current.hits, point.x, point.y);
        container.style.cursor = hit ? "pointer" : "grab";
        return;
      }
      const dx = event.clientX - drag.x;
      drag.x = event.clientX;
      const frame = frameRef.current;
      publish(panByPixels(cameraRef.current, dx, frame.plotWidth));
    };
    const endDrag = (event: PointerEvent) => {
      const drag = dragging.current;
      if (!drag || drag.pointer !== event.pointerId) return;
      dragging.current = null;
      const moved = Math.hypot(event.clientX - drag.originX, event.clientY - drag.originY);
      const point = pointInContainer(event);
      const hit = moved <= CLICK_SLOP ? hitTest(frameRef.current.hits, point.x, point.y) : null;
      container.style.cursor = hit ? "pointer" : "grab";
      if (moved > CLICK_SLOP) return;
      if (hit) handlers.current.onSelect(hit);
      else handlers.current.onClear();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const frame = frameRef.current;
      const current = cameraRef.current;
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        publish(panByPixels(current, frame.plotWidth * 0.12, frame.plotWidth));
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        publish(panByPixels(current, -frame.plotWidth * 0.12, frame.plotWidth));
      } else if (event.key === "+" || event.key === "=") {
        event.preventDefault();
        const anchor = unprojectX(frame.plotWidth / 2, current, frame.plotWidth);
        publish(zoomAt(current, anchor, 1.25));
      } else if (event.key === "-" || event.key === "_") {
        event.preventDefault();
        const anchor = unprojectX(frame.plotWidth / 2, current, frame.plotWidth);
        publish(zoomAt(current, anchor, 1 / 1.25));
      }
    };

    container.addEventListener("wheel", onWheel, { passive: false });
    container.addEventListener("pointerdown", onPointerDown);
    container.addEventListener("pointermove", onPointerMove);
    container.addEventListener("pointerup", endDrag);
    container.addEventListener("pointercancel", endDrag);
    container.addEventListener("keydown", onKeyDown);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", refreshFonts);
      container.removeEventListener("wheel", onWheel);
      container.removeEventListener("pointerdown", onPointerDown);
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerup", endDrag);
      container.removeEventListener("pointercancel", endDrag);
      container.removeEventListener("keydown", onKeyDown);
    };
  }, [palette]);

  const plate = scene.meta.query ?? scene.meta.coverage_warning ?? "Timeline";

  return (
    <div
      ref={setContainer}
      className="timeline"
      tabIndex={0}
      role="application"
      aria-label={plate}
    >
      <canvas ref={canvasRef} />
    </div>
  );
}

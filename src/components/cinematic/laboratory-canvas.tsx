"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import {
  LaboratoryWebGLEngine,
  type TelemetrySnapshot,
} from "@/lib/cinematic/engine";

interface LaboratoryCanvasProps {
  progress: number;
  activeChapterIndex: number;
  focusedLayer: number | null;
  blueprintMode: boolean;
  isVisible: boolean;
  onTelemetry?: (snapshot: TelemetrySnapshot) => void;
  onCoreTap?: () => void;
}

function StaticArchitecturalFallback({
  activeChapterIndex,
  blueprintMode,
}: {
  activeChapterIndex: number;
  blueprintMode: boolean;
}) {
  const stroke = blueprintMode ? "#8AD0EC" : "#D4A36A";
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
    >
      <svg
        viewBox="0 0 800 500"
        fill="none"
        className="h-full w-full max-w-4xl opacity-65"
      >
        {/* Subtle orbital / structural grid */}
        <circle
          cx="400"
          cy="250"
          r={activeChapterIndex === 0 ? 18 : 135}
          stroke={stroke}
          strokeOpacity="0.32"
          strokeWidth="1"
        />
        <circle
          cx="400"
          cy="250"
          r="210"
          stroke="#F4F1EA"
          strokeOpacity="0.08"
          strokeWidth="1"
          strokeDasharray="3 6"
        />
        {activeChapterIndex === 0 ? (
          <>
            <circle cx="400" cy="250" r="5" fill="#F4F1EA" />
            <circle cx="400" cy="250" r="36" stroke={stroke} strokeOpacity="0.22" />
          </>
        ) : null}
        {activeChapterIndex === 1 || activeChapterIndex === 4 ? (
          <g stroke={stroke} strokeOpacity="0.35" strokeWidth="1">
            <line x1="260" y1="180" x2="400" y2="250" />
            <line x1="400" y1="250" x2="540" y2="190" />
            <line x1="260" y1="180" x2="320" y2="320" />
            <line x1="320" y1="320" x2="500" y2="330" />
            <line x1="500" y1="330" x2="540" y2="190" />
            <circle cx="260" cy="180" r="3.5" fill="#F4F1EA" />
            <circle cx="400" cy="250" r="4.5" fill={stroke} />
            <circle cx="540" cy="190" r="3.5" fill="#F4F1EA" />
            <circle cx="320" cy="320" r="3.5" fill="#F4F1EA" />
            <circle cx="500" cy="330" r="3.5" fill="#F4F1EA" />
          </g>
        ) : null}
        {activeChapterIndex === 2 || activeChapterIndex === 3 ? (
          <g stroke={stroke} strokeOpacity="0.45" strokeWidth="1">
            <rect x="260" y="140" width="280" height="28" fill="#14171D" fillOpacity="0.55" />
            <rect x="260" y="196" width="280" height="28" fill="#14171D" fillOpacity="0.55" />
            <rect x="260" y="252" width="280" height="28" fill="#14171D" fillOpacity="0.55" />
            <rect x="260" y="308" width="280" height="28" fill="#14171D" fillOpacity="0.55" />
            <line x1="310" y1="140" x2="310" y2="336" strokeOpacity="0.3" />
            <line x1="490" y1="140" x2="490" y2="336" strokeOpacity="0.3" />
          </g>
        ) : null}
      </svg>
    </div>
  );
}

function detectInitialFallbackReason(): string | null {
  if (typeof window === "undefined") return null;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return "reduced-motion";
  }
  try {
    const testCanvas = document.createElement("canvas");
    const gl = testCanvas.getContext("webgl2") || testCanvas.getContext("webgl");
    if (!gl) return "webgl-unavailable";
  } catch {
    return "webgl-unavailable";
  }
  return null;
}

export function LaboratoryCanvas({
  progress,
  activeChapterIndex,
  focusedLayer,
  blueprintMode,
  isVisible,
  onTelemetry,
  onCoreTap,
}: LaboratoryCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LaboratoryWebGLEngine | null>(null);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(
    detectInitialFallbackReason
  );

  useEffect(() => {
    const container = hostRef.current;
    if (!container || fallbackReason) return;

    let engine: LaboratoryWebGLEngine;
    try {
      engine = new LaboratoryWebGLEngine({
        container,
        onContextLost: () => setFallbackReason("context-lost"),
        onContextRestored: () => setFallbackReason(null),
        onTelemetry,
      });
    } catch {
      queueMicrotask(() => setFallbackReason("webgl-init-failed"));
      return;
    }

    engineRef.current = engine;

    const handleVisibility = () => {
      engine.setPaused(document.hidden || !isVisible);
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      engine.dispose();
      engineRef.current = null;
    };
    // Intentionally initialize a single WebGL context per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setProgress(progress);
  }, [progress]);

  useEffect(() => {
    engineRef.current?.setFocusedLayer(focusedLayer);
  }, [focusedLayer]);

  useEffect(() => {
    engineRef.current?.setBlueprintMode(blueprintMode);
  }, [blueprintMode]);

  useEffect(() => {
    engineRef.current?.setPaused(!isVisible || document.hidden);
  }, [isVisible]);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    draggingRef.current = true;
    lastPointerRef.current = { x: event.clientX, y: event.clientY };

    // Subtle hidden interaction: tapping the center singularity during Genesis
    if (activeChapterIndex === 0 && hostRef.current) {
      const rect = hostRef.current.getBoundingClientRect();
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
      if (Math.hypot(nx, ny) < 0.28) {
        onCoreTap?.();
      }
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!hostRef.current) return;
    const rect = hostRef.current.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
    engineRef.current?.setPointer(nx, ny);

    if (draggingRef.current && lastPointerRef.current) {
      const dx = event.clientX - lastPointerRef.current.x;
      const dy = event.clientY - lastPointerRef.current.y;
      engineRef.current?.applyDragDelta(dx, dy);
      lastPointerRef.current = { x: event.clientX, y: event.clientY };
    }
  }

  function handlePointerUp() {
    draggingRef.current = false;
    lastPointerRef.current = null;
  }

  return (
    <div
      ref={hostRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerUp}
      className="absolute inset-0 cursor-grab touch-pan-y active:cursor-grabbing"
    >
      {fallbackReason ? (
        <StaticArchitecturalFallback
          activeChapterIndex={activeChapterIndex}
          blueprintMode={blueprintMode}
        />
      ) : null}
    </div>
  );
}

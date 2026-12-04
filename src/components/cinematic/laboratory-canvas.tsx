"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  type PointerEvent,
  type Ref,
} from "react";
import {
  LaboratoryWebGLEngine,
  type TelemetrySnapshot,
} from "@/lib/cinematic/engine";
import type { QualityTier } from "@/lib/cinematic/performance-controller";

export interface LaboratoryCanvasHandle {
  setProgress: (progress: number) => void;
}

interface LaboratoryCanvasProps {
  ref?: Ref<LaboratoryCanvasHandle>;
  initialTier: QualityTier;
  initialProgress: number;
  activeChapterIndex: number;
  focusedLayer: number | null;
  blueprintMode: boolean;
  isVisible: boolean;
  onFallbackToStatic: () => void;
  onTelemetry?: (snapshot: TelemetrySnapshot) => void;
  onCoreTap?: () => void;
}

export function LaboratoryCanvas({
  ref,
  initialTier,
  initialProgress,
  activeChapterIndex,
  focusedLayer,
  blueprintMode,
  isVisible,
  onFallbackToStatic,
  onTelemetry,
  onCoreTap,
}: LaboratoryCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LaboratoryWebGLEngine | null>(null);
  const isVisibleRef = useRef<boolean>(isVisible);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      setProgress(value: number) {
        engineRef.current?.setProgress(value);
      },
    }),
    []
  );

  useEffect(() => {
    const container = hostRef.current;
    if (!container || initialTier === "static") return;

    let engine: LaboratoryWebGLEngine;
    try {
      engine = new LaboratoryWebGLEngine({
        container,
        initialTier,
        onContextLost: onFallbackToStatic,
        onFallbackToStatic,
        onTelemetry,
      });
      engine.setProgress(initialProgress);
      engine.setFocusedLayer(focusedLayer);
      engine.setBlueprintMode(blueprintMode);
    } catch {
      onFallbackToStatic();
      return;
    }

    engineRef.current = engine;

    const handleVisibility = () => {
      engine.setPaused(document.hidden || !isVisibleRef.current);
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      engine.dispose();
      engineRef.current = null;
    };
    // Initialize a single WebGL rendering context per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setFocusedLayer(focusedLayer);
  }, [focusedLayer]);

  useEffect(() => {
    engineRef.current?.setBlueprintMode(blueprintMode);
  }, [blueprintMode]);

  useEffect(() => {
    isVisibleRef.current = isVisible;
    engineRef.current?.setPaused(!isVisible || document.hidden);
  }, [isVisible]);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    draggingRef.current = true;
    lastPointerRef.current = { x: event.clientX, y: event.clientY };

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
    />
  );
}

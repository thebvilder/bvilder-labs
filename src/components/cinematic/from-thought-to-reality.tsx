"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Compass,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/status-badge";
import { GenerativeAudioEngine } from "@/lib/cinematic/audio-engine";
import {
  computeChapterWeights,
  NARRATIVE_CHAPTERS,
  STUDIO_ARCHITECTURE_MODULES,
} from "@/lib/cinematic/chapters";
import type { TelemetrySnapshot } from "@/lib/cinematic/engine";
import {
  selectInitialQualityTier,
  type QualityTier,
} from "@/lib/cinematic/performance-controller";
import type { Project } from "@/lib/content-schema";
import type { LaboratoryCanvasHandle } from "./laboratory-canvas";

const LazyLaboratoryCanvas = dynamic(
  () =>
    import("./laboratory-canvas").then((mod) => ({
      default: mod.LaboratoryCanvas,
    })),
  { ssr: false }
);

const FILM_GRAIN_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")";

function StaticArchitecturalBackdrop({
  activeChapterIndex,
  focusedLayer,
  blueprintMode,
  onCoreTap,
}: {
  activeChapterIndex: number;
  focusedLayer: number | null;
  blueprintMode: boolean;
  onCoreTap: () => void;
}) {
  const accent = blueprintMode ? "#8AD0EC" : "#D4A36A";
  return (
    <div
      onClick={activeChapterIndex === 0 ? onCoreTap : undefined}
      className="absolute inset-0 flex items-center justify-center overflow-hidden"
    >
      <svg
        viewBox="0 0 800 500"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none h-full w-full max-w-4xl opacity-75 transition-opacity duration-500"
      >
        <circle
          cx="400"
          cy="250"
          r={activeChapterIndex === 0 ? 44 : 155}
          stroke={accent}
          strokeOpacity="0.28"
          strokeWidth="1"
        />
        <circle
          cx="400"
          cy="250"
          r="225"
          stroke="#F4F1EA"
          strokeOpacity="0.08"
          strokeWidth="1"
          strokeDasharray="3 7"
        />

        {activeChapterIndex === 0 ? (
          <g>
            <circle cx="400" cy="250" r="5.5" fill="#F4F1EA" />
            <circle cx="400" cy="250" r="18" stroke={accent} strokeOpacity="0.55" />
            <circle cx="400" cy="250" r="78" stroke={accent} strokeOpacity="0.16" />
          </g>
        ) : null}

        {activeChapterIndex === 1 || activeChapterIndex === 4 ? (
          <g stroke={accent} strokeOpacity="0.38" strokeWidth="1">
            <line x1="240" y1="175" x2="400" y2="250" />
            <line x1="400" y1="250" x2="565" y2="185" />
            <line x1="240" y1="175" x2="305" y2="330" />
            <line x1="305" y1="330" x2="510" y2="335" />
            <line x1="510" y1="335" x2="565" y2="185" />
            <line x1="335" y1="135" x2="400" y2="250" strokeOpacity="0.22" />
            <line x1="400" y1="250" x2="465" y2="130" strokeOpacity="0.22" />
            <circle cx="240" cy="175" r="3.5" fill="#F4F1EA" />
            <circle cx="400" cy="250" r="5" fill={accent} />
            <circle cx="565" cy="185" r="3.5" fill="#F4F1EA" />
            <circle cx="305" cy="330" r="3.5" fill="#F4F1EA" />
            <circle cx="510" cy="335" r="3.5" fill="#F4F1EA" />
            <circle cx="335" cy="135" r="2.5" fill="#F4F1EA" />
            <circle cx="465" cy="130" r="2.5" fill="#F4F1EA" />
          </g>
        ) : null}

        {activeChapterIndex === 2 || activeChapterIndex === 3 ? (
          <g>
            {[0, 1, 2, 3].map((layer) => {
              const y = 310 - layer * 54;
              const isFocused = focusedLayer === layer;
              return (
                <g key={layer}>
                  <rect
                    x="255"
                    y={y}
                    width="290"
                    height="30"
                    fill={isFocused ? "#1B2028" : "#12151B"}
                    fillOpacity={isFocused ? "0.78" : "0.52"}
                    stroke={isFocused ? accent : "#8C877E"}
                    strokeOpacity={isFocused ? "0.95" : "0.38"}
                    strokeWidth="1"
                  />
                </g>
              );
            })}
            <line
              x1="310"
              y1="148"
              x2="310"
              y2="340"
              stroke={accent}
              strokeOpacity="0.34"
            />
            <line
              x1="490"
              y1="148"
              x2="490"
              y2="340"
              stroke={accent}
              strokeOpacity="0.34"
            />
          </g>
        ) : null}
      </svg>
    </div>
  );
}

export function FromThoughtToReality({ projects }: { projects: Project[] }) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<LaboratoryCanvasHandle | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const progressTextRef = useRef<HTMLSpanElement | null>(null);
  const progressValueRef = useRef<number>(0);
  const activeChapterRef = useRef<number>(0);
  const audioRef = useRef<GenerativeAudioEngine | null>(null);
  const keyBufferRef = useRef<string>("");
  const coreTapCountRef = useRef<number>(0);

  const [activeChapterIndex, setActiveChapterIndex] = useState(0);
  const [focusedLayer, setFocusedLayer] = useState<number | null>(1);
  const [isVisible, setIsVisible] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [diagnosticMode, setDiagnosticMode] = useState(false);
  const [blueprintMode, setBlueprintMode] = useState(false);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [webglTier, setWebglTier] = useState<QualityTier>("static");
  const [webglMounted, setWebglMounted] = useState(false);
  const [initialWebglProgress, setInitialWebglProgress] = useState(0);
  const [heroBriefTab, setHeroBriefTab] = useState<"studio" | "proof" | "services">("studio");

  const activeChapter =
    NARRATIVE_CHAPTERS[activeChapterIndex] ?? NARRATIVE_CHAPTERS[0];

  // Progressive interaction-driven WebGL activation (single context, zero background-tab GPU drain):
  // - Initial paint renders the lightweight luminous Genesis visual immediately (0ms WebGL TBT).
  // - On first engagement (cursor movement, touch, wheel, scroll, key, or chapter click),
  //   Three.js hydrates seamlessly at the hardware-appropriate tier (Ultra/High/Balanced/Lite).
  // - Reduced-motion and software-WebGL devices remain cleanly on the Static tier.
  useEffect(() => {
    if (typeof window === "undefined") return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean };
    };

    const tier = selectInitialQualityTier({
      viewportWidth: window.innerWidth,
      hardwareConcurrency: nav.hardwareConcurrency || 4,
      devicePixelRatio: window.devicePixelRatio || 1,
      deviceMemoryGb: nav.deviceMemory,
      prefersReducedMotion: prefersReduced,
      saveData: nav.connection?.saveData,
      webglSupported: true,
    });

    if (tier === "static") {
      return;
    }

    let mounted = false;
    const activateWebGL = () => {
      if (mounted) return;
      mounted = true;
      setWebglTier(tier);
      setInitialWebglProgress(progressValueRef.current);
      setWebglMounted(true);
      cleanupListeners();
    };

    const onEngage = () => activateWebGL();
    const onScrollEngage = () => {
      if (window.scrollY > 2) {
        activateWebGL();
      }
    };
    const cleanupListeners = () => {
      window.removeEventListener("pointermove", onEngage);
      window.removeEventListener("pointerdown", onEngage);
      window.removeEventListener("touchstart", onEngage);
      window.removeEventListener("wheel", onEngage);
      window.removeEventListener("keydown", onEngage);
      window.removeEventListener("scroll", onScrollEngage);
    };

    window.addEventListener("pointermove", onEngage, { passive: true, once: true });
    window.addEventListener("pointerdown", onEngage, { passive: true, once: true });
    window.addEventListener("touchstart", onEngage, { passive: true, once: true });
    window.addEventListener("wheel", onEngage, { passive: true, once: true });
    window.addEventListener("keydown", onEngage, { passive: true, once: true });
    window.addEventListener("scroll", onScrollEngage, { passive: true });

    return () => {
      mounted = true;
      cleanupListeners();
    };
  }, []);

  // Suspend WebGL rendering whenever scrolled offscreen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setIsVisible(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Zero-React-re-render scroll pipeline: updates WebGL, Audio & GPU progress bar imperatively
  useEffect(() => {
    let raf = 0;
    const syncScroll = () => {
      raf = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(el.offsetHeight - window.innerHeight, 1);
      const raw = Math.max(0, Math.min(1, -rect.top / scrollable));
      progressValueRef.current = raw;

      canvasRef.current?.setProgress(raw);

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${raw})`;
      }
      if (progressTextRef.current) {
        progressTextRef.current.textContent = `${Math.round(raw * 100)}%`;
      }

      const weights = computeChapterWeights(raw);
      audioRef.current?.update(weights);

      if (weights.activeChapterIndex !== activeChapterRef.current) {
        activeChapterRef.current = weights.activeChapterIndex;
        setActiveChapterIndex(weights.activeChapterIndex);
      }
    };

    const onScroll = () => {
      if (!raf) {
        raf = window.requestAnimationFrame(syncScroll);
      }
    };

    syncScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  // Subtle unannounced keyboard discoveries (Shift+D diagnostics, Shift+B / "bvilder" blueprint mode)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.shiftKey && event.key.toLowerCase() === "d") {
        setDiagnosticMode((prev) => !prev);
        return;
      }

      if (event.shiftKey && event.key.toLowerCase() === "b") {
        setBlueprintMode((prev) => !prev);
        audioRef.current?.triggerSubtleChime(659.25);
        return;
      }

      if (event.key.length === 1 && /^[a-z]$/i.test(event.key)) {
        keyBufferRef.current = (keyBufferRef.current + event.key.toLowerCase()).slice(-7);
        if (keyBufferRef.current === "bvilder") {
          setBlueprintMode((prev) => !prev);
          audioRef.current?.triggerSubtleChime(587.33);
          keyBufferRef.current = "";
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const handleToggleSound = useCallback(async () => {
    if (!audioRef.current) {
      audioRef.current = new GenerativeAudioEngine();
    }
    const nextEnabled = !soundEnabled;
    const active = await audioRef.current.setMuted(!nextEnabled);
    setSoundEnabled(active);
    if (active) {
      audioRef.current.update(computeChapterWeights(progressValueRef.current));
      audioRef.current.triggerSubtleChime(440);
    }
  }, [soundEnabled]);

  const handleJumpToChapter = useCallback((chapterIndex: number) => {
    const chapter = NARRATIVE_CHAPTERS[chapterIndex];
    const el = sectionRef.current;
    if (!chapter || !el) return;

    const sectionTop = el.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(el.offsetHeight - window.innerHeight, 1);
    const targetY = sectionTop + chapter.targetProgress * scrollable;

    progressValueRef.current = chapter.targetProgress;
    activeChapterRef.current = chapterIndex;
    setActiveChapterIndex(chapterIndex);
    canvasRef.current?.setProgress(chapter.targetProgress);

    if (progressBarRef.current) {
      progressBarRef.current.style.transform = `scaleX(${chapter.targetProgress})`;
    }
    if (progressTextRef.current) {
      progressTextRef.current.textContent = `${Math.round(chapter.targetProgress * 100)}%`;
    }

    window.scrollTo({
      top: targetY,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
    audioRef.current?.triggerSubtleChime(392 + chapterIndex * 44);
  }, []);

  const handleCoreTap = useCallback(() => {
    coreTapCountRef.current += 1;
    if (coreTapCountRef.current >= 5) {
      coreTapCountRef.current = 0;
      setBlueprintMode((prev) => !prev);
      audioRef.current?.triggerSubtleChime(587.33);
    }
  }, []);

  const handleFallbackToStatic = useCallback(() => {
    setWebglMounted(false);
    setWebglTier("static");
  }, []);

  const selectedModule =
    STUDIO_ARCHITECTURE_MODULES[focusedLayer ?? 1] ?? STUDIO_ARCHITECTURE_MODULES[1];

  return (
    <section
      ref={sectionRef}
      aria-label="BVILDER LABS Interactive Experience: From Thought to Reality"
      className="relative min-h-[290vh] border-b border-[var(--color-rule)] bg-[#07080a] md:min-h-[340vh]"
    >
      <div className="sticky top-16 flex h-[calc(100svh-4rem)] min-h-[580px] flex-col justify-between overflow-hidden bg-[#07080a]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: blueprintMode
              ? "radial-gradient(circle at 55% 48%, rgba(86, 152, 184, 0.14) 0%, rgba(7, 8, 10, 0.96) 72%)"
              : "radial-gradient(circle at 55% 48%, rgba(212, 163, 106, 0.085) 0%, rgba(7, 8, 10, 0.96) 72%)",
          }}
        />

        {/* Real-time Three.js WebGL Layer (loaded strictly on hardware-capable devices after idle paint) */}
        {webglMounted && webglTier !== "static" ? (
          <LazyLaboratoryCanvas
            ref={canvasRef}
            initialTier={webglTier}
            initialProgress={initialWebglProgress}
            activeChapterIndex={activeChapterIndex}
            focusedLayer={focusedLayer}
            blueprintMode={blueprintMode}
            isVisible={isVisible}
            onFallbackToStatic={handleFallbackToStatic}
            onTelemetry={setTelemetry}
            onCoreTap={handleCoreTap}
          />
        ) : (
          <StaticArchitecturalBackdrop
            activeChapterIndex={activeChapterIndex}
            focusedLayer={focusedLayer}
            blueprintMode={blueprintMode}
            onCoreTap={handleCoreTap}
          />
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{ backgroundImage: FILM_GRAIN_DATA_URI }}
        />

        {blueprintMode ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 border border-[color:rgba(138,208,236,0.22)]"
            style={{
              backgroundImage:
                "linear-gradient(to right, rgba(138,208,236,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(138,208,236,0.05) 1px, transparent 1px)",
              backgroundSize: "64px 64px",
            }}
          />
        ) : null}

        {/* TOP HUD BAR */}
        <div className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-6 pt-5">
          <button
            type="button"
            onClick={(e) => {
              if (e.detail >= 3) {
                setDiagnosticMode((prev) => !prev);
              }
            }}
            className="text-left font-mono text-[10px] tracking-[0.2em] text-[var(--color-ivory-muted)] uppercase sm:text-[11px]"
          >
            <span className={blueprintMode ? "text-[#8AD0EC]" : "text-[var(--color-brass)]"}>
              {activeChapter.index} / 05
            </span>
            <span className="mx-2 text-[var(--color-ivory-subtle)]">·</span>
            <span>{activeChapter.label}</span>
            <span className="hidden text-[var(--color-ivory-subtle)] sm:inline">
              {" "}
              — {activeChapter.telemetryTag}
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={soundEnabled}
              aria-label={
                soundEnabled
                  ? "Sound On — Mute ambient soundscape"
                  : "Sound Off — Enable ambient soundscape"
              }
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border border-[var(--color-rule)] bg-[color:rgba(11,12,14,0.72)] px-3 py-1.5 font-mono text-[10px] tracking-[0.14em] text-[var(--color-ivory-muted)] uppercase backdrop-blur-sm transition-colors hover:border-[var(--color-rule-strong)] hover:text-[var(--color-ivory)]"
            >
              {soundEnabled ? (
                <Volume2 className="h-3.5 w-3.5 text-[var(--color-brass)]" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {soundEnabled ? "Sound On" : "Sound Off"}
              </span>
            </button>

            <a
              href="#what-we-do"
              className="studio-tactile inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border border-[var(--color-rule-strong)] bg-[color:rgba(11,12,14,0.82)] px-3.5 py-1.5 font-mono text-[10px] tracking-[0.14em] text-[var(--color-ivory)] uppercase backdrop-blur-sm hover:border-[var(--color-brass)] hover:text-[var(--color-brass)] sm:text-[11px]"
            >
              <span>What We Do</span>
              <ArrowDown className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* MAIN EDITORIAL NARRATIVE OVERLAY */}
        <div className="pointer-events-none relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-end px-6 pb-6 md:justify-center md:pb-0">
          <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
            <div
              key={activeChapter.id}
              className="studio-stage-enter pointer-events-auto max-w-2xl lg:col-span-7"
            >
              <p className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.22em] text-[var(--color-brass)] uppercase">
                <span className="studio-diamond" aria-hidden="true" />
                <span>BVILDER LABS · AI-Native Venture Studio</span>
              </p>

              <h1 className="font-editorial mt-3 text-4xl leading-[1.04] font-normal tracking-tight text-[var(--color-ivory)] sm:text-5xl md:text-6xl">
                {activeChapter.headline}
              </h1>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--color-ivory-muted)] sm:text-base">
                {activeChapter.subline}
              </p>

              {activeChapter.id === "genesis" ? (
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <a
                    href="#what-we-do"
                    className="studio-tactile inline-flex items-center gap-2 bg-[var(--color-ivory)] px-5 py-2.5 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase hover:opacity-90"
                  >
                    <span>What BVILDER LABS Builds</span>
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                  <Link
                    href="/security-review"
                    className="studio-tactile inline-flex items-center gap-2 border border-[var(--color-brass)]/70 bg-[color:rgba(212,163,106,0.12)] px-4 py-2.5 font-mono text-[11px] tracking-[0.12em] text-[var(--color-ivory)] uppercase backdrop-blur-sm hover:border-[var(--color-brass)] hover:bg-[color:rgba(212,163,106,0.2)]"
                  >
                    <span>$500 Security Review</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--color-brass)]" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleJumpToChapter(1)}
                    className="studio-tactile inline-flex items-center gap-1.5 border border-[var(--color-rule-strong)] bg-[color:rgba(11,12,14,0.7)] px-3.5 py-2.5 font-mono text-[11px] tracking-[0.12em] text-[var(--color-ivory-muted)] uppercase backdrop-blur-sm hover:border-[var(--color-ivory)] hover:text-[var(--color-ivory)]"
                  >
                    <span>Lab Tour</span>
                    <ArrowDown className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              {activeChapter.id === "beyond" ? (
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href="/projects"
                    className="studio-tactile inline-flex items-center gap-2 bg-[var(--color-ivory)] px-5 py-2.5 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase hover:opacity-90"
                  >
                    <span>Explore Projects</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/security-review"
                    className="studio-tactile inline-flex items-center gap-2 border border-[var(--color-brass)]/70 bg-[color:rgba(11,12,14,0.75)] px-4 py-2.5 text-xs font-medium tracking-[0.14em] text-[var(--color-ivory)] uppercase backdrop-blur-sm hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
                  >
                    <span>$500 Security Review</span>
                  </Link>
                  <Link
                    href="/contact"
                    className="studio-tactile inline-flex items-center gap-2 border border-[var(--color-rule-strong)] bg-[color:rgba(11,12,14,0.75)] px-5 py-2.5 text-xs font-medium tracking-[0.14em] text-[var(--color-ivory)] uppercase backdrop-blur-sm hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
                  >
                    <span>Contact the Lab</span>
                  </Link>
                </div>
              ) : null}
            </div>

            <div className="pointer-events-auto lg:col-span-5">
              {activeChapter.id === "genesis" || activeChapter.id === "beyond" ? (
                <div className="studio-frame studio-stage-enter border border-[var(--color-rule-strong)] bg-[color:rgba(8,9,11,0.88)] backdrop-blur-md">
                  <div className="flex items-center justify-between border-b border-[var(--color-rule)] px-4 py-2.5 font-mono text-[10px] tracking-[0.16em] uppercase">
                    <span className="inline-flex items-center gap-2 text-[var(--color-ivory)]">
                      <span className="studio-beacon inline-block h-1.5 w-1.5 rounded-full bg-[var(--color-sage)]" />
                      <span>STUDIO BRIEFING</span>
                    </span>
                    <span className="text-[var(--color-ivory-subtle)]">BUILT TO WORK</span>
                  </div>

                  <div
                    role="tablist"
                    aria-label="BVILDER LABS quick briefing"
                    className="grid grid-cols-3 border-b border-[var(--color-rule)] font-mono text-[10px] uppercase"
                  >
                    {(
                      [
                        { id: "studio", label: "What We Are" },
                        { id: "proof", label: "Live Proof" },
                        { id: "services", label: "Work With Us" },
                      ] as const
                    ).map((tab) => {
                      const active = heroBriefTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setHeroBriefTab(tab.id)}
                          className={`studio-tactile border-r border-[var(--color-rule)] px-2.5 py-2 tracking-[0.1em] last:border-r-0 ${
                            active
                              ? "bg-[color:rgba(212,163,106,0.14)] text-[var(--color-brass)]"
                              : "text-[var(--color-ivory-subtle)] hover:text-[var(--color-ivory)]"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  <div key={heroBriefTab} className="studio-stage-enter p-4 text-xs">
                    {heroBriefTab === "studio" ? (
                      <div className="space-y-2.5">
                        <p className="leading-relaxed text-[var(--color-ivory-muted)]">
                          We turn expensive operational bottlenecks into{" "}
                          <span className="text-[var(--color-ivory)]">
                            owned software, autonomous security tools, and fixed-scope
                            engineering deliverables
                          </span>{" "}
                          across cybersecurity, fintech, AI, and product film.
                        </p>
                        <div className="grid grid-cols-2 gap-2 border-t border-[var(--color-rule)] pt-2.5 font-mono text-[10px]">
                          <div>
                            <span className="text-[var(--color-ivory-subtle)]">MODEL</span>
                            <p className="mt-0.5 text-[var(--color-ivory)]">
                              Venture Studio + Practice
                            </p>
                          </div>
                          <div>
                            <span className="text-[var(--color-ivory-subtle)]">STANDARD</span>
                            <p className="mt-0.5 text-[var(--color-sage)]">
                              Evidence Over Claims
                            </p>
                          </div>
                        </div>
                      </div>
                    ) : null}

                    {heroBriefTab === "proof" ? (
                      <ul className="space-y-2 font-mono text-[11px]">
                        <li className="flex items-center justify-between gap-2">
                          <Link
                            href="/projects/treasury-guard"
                            className="text-[var(--color-ivory)] hover:text-[var(--color-brass)]"
                          >
                            Treasury Guard (Solana)
                          </Link>
                          <span className="text-[var(--color-sage)]">93/93 TESTS</span>
                        </li>
                        <li className="flex items-center justify-between gap-2">
                          <Link
                            href="/security-review"
                            className="text-[var(--color-ivory)] hover:text-[var(--color-brass)]"
                          >
                            Airlock Security Practice
                          </Link>
                          <span className="text-[var(--color-brass)]">$500 REVIEW</span>
                        </li>
                        <li className="flex items-center justify-between gap-2">
                          <Link
                            href="/projects/the-glass-between"
                            className="text-[var(--color-ivory)] hover:text-[var(--color-brass)]"
                          >
                            The Glass Between (Film)
                          </Link>
                          <span className="text-[var(--color-ivory-muted)]">DELIVERED</span>
                        </li>
                      </ul>
                    ) : null}

                    {heroBriefTab === "services" ? (
                      <div className="space-y-2.5">
                        <p className="leading-relaxed text-[var(--color-ivory-muted)]">
                          Start with a flat-fee{" "}
                          <Link
                            href="/security-review"
                            className="text-[var(--color-brass)] underline underline-offset-2"
                          >
                            $500 Email Fraud Readiness Review
                          </Link>
                          , or commission a fixed-scope engineering sprint or 1080p product
                          film.
                        </p>
                        <div className="flex items-center justify-between border-t border-[var(--color-rule)] pt-2.5 font-mono text-[10px]">
                          <span className="text-[var(--color-ivory-subtle)]">
                            DIRECT INTAKE
                          </span>
                          <Link
                            href="/contact"
                            className="inline-flex items-center gap-1 text-[var(--color-ivory)] hover:text-[var(--color-brass)]"
                          >
                            <span>CONTACT STUDIO</span>
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
              {activeChapter.id === "engineering" ? (
                <div className="border border-[var(--color-rule-strong)] bg-[color:rgba(11,12,14,0.84)] p-4 backdrop-blur-md sm:p-5">
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--color-rule)] pb-3">
                    <span className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-brass)] uppercase">
                      Interactive Stack Inspector
                    </span>
                    <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)]">
                      {webglMounted ? "Drag scene to rotate" : "Select layer"}
                    </span>
                  </div>

                  <div
                    className="mt-3 grid grid-cols-2 gap-1.5"
                    role="tablist"
                    aria-label="Architecture layers"
                  >
                    {STUDIO_ARCHITECTURE_MODULES.map((mod) => {
                      const active = focusedLayer === mod.layerIndex;
                      return (
                        <button
                          key={mod.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onMouseEnter={() => setFocusedLayer(mod.layerIndex)}
                          onClick={() => setFocusedLayer(mod.layerIndex)}
                          className={`border px-2.5 py-2 text-left font-mono text-[10px] transition-colors ${
                            active
                              ? "border-[var(--color-brass)] bg-[color:rgba(212,163,106,0.14)] text-[var(--color-ivory)]"
                              : "border-[var(--color-rule)] text-[var(--color-ivory-muted)] hover:border-[var(--color-rule-strong)]"
                          }`}
                        >
                          {mod.code}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-3.5 space-y-1.5 border-t border-[var(--color-rule)] pt-3">
                    <p className="text-xs font-medium text-[var(--color-ivory)]">
                      {selectedModule.title}
                    </p>
                    <p className="text-[11px] leading-relaxed text-[var(--color-ivory-muted)]">
                      {selectedModule.exampleInStudio}
                    </p>
                    <p className="font-mono text-[10px] text-[var(--color-sage)]">
                      {selectedModule.boundary}
                    </p>
                  </div>
                </div>
              ) : null}

              {activeChapter.id === "lab" ? (
                <div className="space-y-2.5">
                  {projects.slice(0, 2).map((project) => (
                    <Link
                      key={project.slug}
                      href={`/projects/${project.slug}`}
                      className="group block border border-[var(--color-rule-strong)] bg-[color:rgba(11,12,14,0.84)] p-4 backdrop-blur-md transition-colors hover:border-[var(--color-brass)]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={project.status} label={project.statusDetail} />
                        <ArrowUpRight
                          className="h-3.5 w-3.5 text-[var(--color-ivory-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--color-brass)]"
                          aria-hidden="true"
                        />
                      </div>
                      <p className="font-editorial mt-2.5 text-xl text-[var(--color-ivory)]">
                        {project.name}
                      </p>
                      <p className="mt-1 line-clamp-2 text-xs text-[var(--color-ivory-muted)]">
                        {project.summary}
                      </p>
                    </Link>
                  ))}
                </div>
              ) : null}

              {activeChapter.id === "intelligence" ? (
                <div className="hidden border border-[var(--color-rule)] bg-[color:rgba(11,12,14,0.72)] p-4 backdrop-blur-md lg:block">
                  <div className="flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] text-[var(--color-ivory-muted)] uppercase">
                    <Compass
                      className="h-3.5 w-3.5 text-[var(--color-brass)]"
                      aria-hidden="true"
                    />
                    <span>Interactive Network Field</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                    Move cursor or drag across the viewport to perturb topology connections
                    and inspect the 3D relational graph.
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* BOTTOM CHAPTER SCRUBBER RAIL (GPU-composited scaleX progress bar) */}
        <div className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-5">
          <div className="flex flex-col gap-3 border-t border-[var(--color-rule)] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <nav
              aria-label="Narrative chapters"
              className="flex flex-wrap items-center gap-1.5 sm:gap-2"
            >
              {NARRATIVE_CHAPTERS.map((chapter, idx) => {
                const active = idx === activeChapterIndex;
                return (
                  <button
                    key={chapter.id}
                    type="button"
                    aria-current={active ? "step" : undefined}
                    onClick={() => handleJumpToChapter(idx)}
                    className={`inline-flex items-center gap-1.5 border px-2.5 py-1 font-mono text-[10px] tracking-[0.12em] uppercase transition-colors ${
                      active
                        ? "border-[var(--color-ivory)] bg-[var(--color-ivory)] font-medium text-[var(--color-canvas)]"
                        : "border-[var(--color-rule)] bg-[color:rgba(11,12,14,0.65)] text-[var(--color-ivory-muted)] hover:border-[var(--color-rule-strong)] hover:text-[var(--color-ivory)]"
                    }`}
                  >
                    <span>{chapter.index}</span>
                    <span className="hidden sm:inline">{chapter.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-3 font-mono text-[10px] text-[var(--color-ivory-subtle)]">
              <div className="h-1 w-24 overflow-hidden bg-[var(--color-rule)]">
                <div
                  ref={progressBarRef}
                  className="h-full origin-left will-change-transform"
                  style={{
                    transform: "scaleX(0)",
                    backgroundColor: blueprintMode ? "#8AD0EC" : "#D4A36A",
                  }}
                />
              </div>
              <span ref={progressTextRef} className="tabular-nums-clean">
                0%
              </span>
            </div>
          </div>
        </div>

        {/* UNANNOUNCED LAB DIAGNOSTICS HUD (Shift+D or triple-click chapter telemetry) */}
        {diagnosticMode ? (
          <aside
            aria-label="Technical diagnostic telemetry"
            className="absolute top-16 left-6 z-20 w-64 border border-[color:rgba(138,208,236,0.4)] bg-[color:rgba(7,8,10,0.92)] p-3.5 font-mono text-[10px] text-[#DCEEF5] backdrop-blur-md"
          >
            <div className="flex items-center justify-between border-b border-[color:rgba(138,208,236,0.22)] pb-2">
              <span className="tracking-[0.16em] text-[#8AD0EC] uppercase">
                LAB DIAGNOSTICS
              </span>
              <button
                type="button"
                onClick={() => setDiagnosticMode(false)}
                className="text-[var(--color-ivory-subtle)] hover:text-[var(--color-ivory)]"
              >
                [CLOSE]
              </button>
            </div>
            <dl className="mt-2.5 space-y-1.5 tabular-nums-clean">
              <div className="flex justify-between">
                <dt className="text-[var(--color-ivory-subtle)]">TIER</dt>
                <dd className="uppercase">{telemetry?.qualityTier ?? webglTier}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-ivory-subtle)]">DPR</dt>
                <dd>{telemetry ? `${telemetry.effectiveDpr}x` : "—"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-ivory-subtle)]">FPS / TARGET</dt>
                <dd>
                  {telemetry?.fps ?? "—"} / {telemetry?.targetFps ?? "—"}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-ivory-subtle)]">P95 FRAME</dt>
                <dd>{telemetry ? `${telemetry.p95FrameMs}ms` : "—"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-ivory-subtle)]">DROPPED</dt>
                <dd>{telemetry?.droppedFrames ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-ivory-subtle)]">PARTICLES</dt>
                <dd>{telemetry?.particleCount ?? 0}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-ivory-subtle)]">CAM Z</dt>
                <dd>{telemetry?.cameraZ ?? "—"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-ivory-subtle)]">BLUEPRINT</dt>
                <dd>{blueprintMode ? "ACTIVE" : "OFF"}</dd>
              </div>
            </dl>
          </aside>
        ) : null}
      </div>
    </section>
  );
}

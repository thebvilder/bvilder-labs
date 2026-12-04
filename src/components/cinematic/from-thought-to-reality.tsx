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
import type { Project } from "@/lib/content-schema";

const LazyLaboratoryCanvas = dynamic(
  () =>
    import("./laboratory-canvas").then((mod) => ({
      default: mod.LaboratoryCanvas,
    })),
  { ssr: false }
);

const FILM_GRAIN_DATA_URI =
  "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")";

export function FromThoughtToReality({ projects }: { projects: Project[] }) {
  const sectionRef = useRef<HTMLElement | null>(null);
  const audioRef = useRef<GenerativeAudioEngine | null>(null);
  const keyBufferRef = useRef<string>("");
  const coreTapCountRef = useRef<number>(0);

  const [progress, setProgress] = useState(0);
  const [focusedLayer, setFocusedLayer] = useState<number | null>(1);
  const [isVisible, setIsVisible] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [diagnosticMode, setDiagnosticMode] = useState(false);
  const [blueprintMode, setBlueprintMode] = useState(false);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot | null>(null);
  const [webglReady, setWebglReady] = useState(false);

  // Defer WebGL hydration until after initial interactive paint for low mobile TBT
  useEffect(() => {
    let cancelled = false;
    const enable = () => {
      if (!cancelled) setWebglReady(true);
    };

    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      const id = window.requestIdleCallback(enable, { timeout: 1200 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback(id);
      };
    }

    const timer = setTimeout(enable, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const weights = computeChapterWeights(progress);
  const activeChapter =
    NARRATIVE_CHAPTERS[weights.activeChapterIndex] ?? NARRATIVE_CHAPTERS[0];

  // Observe whether the cinematic stage is on screen (suspends WebGL when scrolled away)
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

  // Scroll-linked progress calculation (passive scroll listener, zero layout thrash)
  useEffect(() => {
    let raf = 0;
    const updateScroll = () => {
      raf = 0;
      const el = sectionRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(el.offsetHeight - window.innerHeight, 1);
      const raw = Math.max(0, Math.min(1, -rect.top / scrollable));
      setProgress(raw);
    };

    const onScroll = () => {
      if (!raf) {
        raf = window.requestAnimationFrame(updateScroll);
      }
    };

    updateScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  // Sync generative Web Audio soundscape with chapter weights
  useEffect(() => {
    audioRef.current?.update(weights);
  }, [weights]);

  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  // Subtle unannounced keyboard discoveries (Shift+D diagnostics, Shift+B or typing "bvilder" blueprint mode)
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
      audioRef.current.update(weights);
      audioRef.current.triggerSubtleChime(440);
    }
  }, [soundEnabled, weights]);

  const handleJumpToChapter = useCallback((chapterIndex: number) => {
    const chapter = NARRATIVE_CHAPTERS[chapterIndex];
    const el = sectionRef.current;
    if (!chapter || !el) return;

    const sectionTop = el.getBoundingClientRect().top + window.scrollY;
    const scrollable = Math.max(el.offsetHeight - window.innerHeight, 1);
    const targetY = sectionTop + chapter.targetProgress * scrollable;

    window.scrollTo({
      top: targetY,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
    setProgress(chapter.targetProgress);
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

  const selectedModule =
    STUDIO_ARCHITECTURE_MODULES[focusedLayer ?? 1] ?? STUDIO_ARCHITECTURE_MODULES[1];

  return (
    <section
      ref={sectionRef}
      aria-label="BVILDER LABS Interactive Experience: From Thought to Reality"
      className="relative min-h-[290vh] border-b border-[var(--color-rule)] bg-[#07080a] md:min-h-[340vh]"
    >
      {/* Sticky full-viewport laboratory canvas & narrative HUD */}
      <div className="sticky top-16 flex h-[calc(100svh-4rem)] min-h-[580px] flex-col justify-between overflow-hidden bg-[#07080a]">
        {/* Deep obsidian radial vignette */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: blueprintMode
              ? "radial-gradient(circle at 55% 48%, rgba(86, 152, 184, 0.14) 0%, rgba(7, 8, 10, 0.96) 72%)"
              : "radial-gradient(circle at 55% 48%, rgba(212, 163, 106, 0.085) 0%, rgba(7, 8, 10, 0.96) 72%)",
          }}
        />

        {/* Real-time Three.js WebGL Layer (progressively enhanced after idle paint) */}
        {webglReady ? (
          <LazyLaboratoryCanvas
            progress={progress}
            activeChapterIndex={weights.activeChapterIndex}
            focusedLayer={focusedLayer}
            blueprintMode={blueprintMode}
            isVisible={isVisible}
            onTelemetry={setTelemetry}
            onCoreTap={handleCoreTap}
          />
        ) : (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <div className="h-3 w-3 rounded-full bg-[var(--color-ivory)] shadow-[0_0_48px_12px_rgba(212,163,106,0.35)]" />
          </div>
        )}

        {/* Restrained film-grain texture */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{ backgroundImage: FILM_GRAIN_DATA_URI }}
        />

        {/* Subtle architectural blueprint crosshair overlay when unlocked */}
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

        {/* TOP HUD BAR — Persistent Skip-to-Projects & Sound Toggle */}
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
              href="#studio-work"
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border border-[var(--color-rule-strong)] bg-[color:rgba(11,12,14,0.82)] px-3.5 py-1.5 font-mono text-[10px] tracking-[0.14em] text-[var(--color-ivory)] uppercase backdrop-blur-sm transition-colors hover:border-[var(--color-brass)] hover:text-[var(--color-brass)] sm:text-[11px]"
            >
              <span>Skip to Projects</span>
              <ArrowDown className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* CENTER / MAIN EDITORIAL NARRATIVE OVERLAY */}
        <div className="pointer-events-none relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-end px-6 pb-6 md:justify-center md:pb-0">
          <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
            <div className="pointer-events-auto max-w-2xl lg:col-span-7">
              <p className="font-mono text-[11px] tracking-[0.22em] text-[var(--color-brass)] uppercase">
                BVILDER LABS · From Thought to Reality
              </p>

              <h1 className="font-editorial mt-3 text-4xl leading-[1.04] font-normal tracking-tight text-[var(--color-ivory)] sm:text-5xl md:text-6xl">
                {activeChapter.headline}
              </h1>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--color-ivory-muted)] sm:text-base">
                {activeChapter.subline}
              </p>

              {/* Contextual Chapter Actions */}
              {activeChapter.id === "genesis" ? (
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href="/projects"
                    className="inline-flex items-center gap-2 bg-[var(--color-ivory)] px-5 py-2.5 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90"
                  >
                    <span>Explore Portfolio</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleJumpToChapter(1)}
                    className="inline-flex items-center gap-2 border border-[var(--color-rule-strong)] bg-[color:rgba(11,12,14,0.7)] px-4 py-2.5 font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory)] uppercase backdrop-blur-sm transition-colors hover:border-[var(--color-brass)]"
                  >
                    <span>Enter Laboratory</span>
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              {activeChapter.id === "beyond" ? (
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <Link
                    href="/projects"
                    className="inline-flex items-center gap-2 bg-[var(--color-ivory)] px-5 py-2.5 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90"
                  >
                    <span>Explore Projects</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <Link
                    href="/contact"
                    className="inline-flex items-center gap-2 border border-[var(--color-rule-strong)] bg-[color:rgba(11,12,14,0.75)] px-5 py-2.5 text-xs font-medium tracking-[0.14em] text-[var(--color-ivory)] uppercase backdrop-blur-sm transition-colors hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
                  >
                    <span>Contact the Lab</span>
                  </Link>
                </div>
              ) : null}
            </div>

            {/* CHAPTER-SPECIFIC INTERACTIVE PANELS */}
            <div className="pointer-events-auto lg:col-span-5">
              {activeChapter.id === "engineering" ? (
                <div className="border border-[var(--color-rule-strong)] bg-[color:rgba(11,12,14,0.84)] p-4 backdrop-blur-md sm:p-5">
                  <div className="flex items-center justify-between gap-2 border-b border-[var(--color-rule)] pb-3">
                    <span className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-brass)] uppercase">
                      Interactive Stack Inspector
                    </span>
                    <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)]">
                      Drag scene to rotate
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-1.5" role="tablist" aria-label="Architecture layers">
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
                    <Compass className="h-3.5 w-3.5 text-[var(--color-brass)]" aria-hidden="true" />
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

        {/* BOTTOM CHAPTER SCRUBBER RAIL */}
        <div className="relative z-10 mx-auto w-full max-w-6xl px-6 pb-5">
          <div className="flex flex-col gap-3 border-t border-[var(--color-rule)] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <nav
              aria-label="Narrative chapters"
              className="flex flex-wrap items-center gap-1.5 sm:gap-2"
            >
              {NARRATIVE_CHAPTERS.map((chapter, idx) => {
                const active = idx === weights.activeChapterIndex;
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
                  className="h-full transition-[width] duration-150"
                  style={{
                    width: `${Math.round(progress * 100)}%`,
                    backgroundColor: blueprintMode ? "#8AD0EC" : "#D4A36A",
                  }}
                />
              </div>
              <span className="tabular-nums-clean">{Math.round(progress * 100)}%</span>
            </div>
          </div>
        </div>

        {/* OPTIONAL UNANNOUNCED TECHNICAL DIAGNOSTIC HUD (Shift+D or triple-click chapter code) */}
        {diagnosticMode ? (
          <aside
            aria-label="Technical diagnostic telemetry"
            className="absolute right-6 bottom-20 z-20 w-64 border border-[color:rgba(138,208,236,0.4)] bg-[color:rgba(7,8,10,0.92)] p-3.5 font-mono text-[10px] text-[#DCEEF5] backdrop-blur-md"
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
                <dt className="text-[var(--color-ivory-subtle)]">FPS / TARGET</dt>
                <dd>
                  {telemetry?.fps ?? "—"} / {telemetry?.targetFps ?? "—"}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--color-ivory-subtle)]">QUALITY</dt>
                <dd className="uppercase">{telemetry?.qualityTier ?? "static"}</dd>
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
                <dt className="text-[var(--color-ivory-subtle)]">PROGRESS</dt>
                <dd>{progress.toFixed(3)}</dd>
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

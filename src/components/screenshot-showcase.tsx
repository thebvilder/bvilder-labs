"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Maximize2, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { Project } from "@/lib/content-schema";

type Screenshot = Project["screenshots"][number];

export function ScreenshotShowcase({ screenshots }: { screenshots: Screenshot[] }) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const active = screenshots[activeIndex] ?? screenshots[0];

  useEffect(() => {
    if (!lightboxOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setLightboxOpen(false);
      } else if (event.key === "ArrowRight") {
        setActiveIndex((prev) => (prev + 1) % screenshots.length);
      } else if (event.key === "ArrowLeft") {
        setActiveIndex((prev) => (prev - 1 + screenshots.length) % screenshots.length);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [lightboxOpen, screenshots.length]);

  if (!active) return null;

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Product screenshot stages"
        className="grid gap-2 sm:grid-cols-3"
      >
        {screenshots.map((shot, idx) => {
          const selected = idx === activeIndex;
          return (
            <button
              key={shot.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveIndex(idx)}
              className={`border px-4 py-3 text-left transition-colors ${
                selected
                  ? "border-[var(--color-brass)] bg-[var(--color-surface-elevated)] text-[var(--color-ivory)]"
                  : "border-[var(--color-rule)] bg-[var(--color-surface)] text-[var(--color-ivory-muted)] hover:border-[var(--color-rule-strong)] hover:text-[var(--color-ivory)]"
              }`}
            >
              <span className="block font-mono text-[11px] tracking-[0.14em] uppercase">
                {shot.stageLabel}
              </span>
              <span className="mt-1 block text-xs text-[var(--color-ivory-subtle)]">
                {shot.dataMode === "simulated-demo"
                  ? "Public simulated demo"
                  : "Verified capture"}
              </span>
            </button>
          );
        })}
      </div>

      <figure className="border border-[var(--color-rule)] bg-[var(--color-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-rule)] px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory)] uppercase">
              {active.stageLabel}
            </span>
            <span className="border border-[color:rgba(217,155,82,0.35)] px-2 py-0.5 font-mono text-[10px] tracking-[0.14em] text-[var(--color-amber)] uppercase">
              Genuine Repo Capture · Simulated Demo
            </span>
          </div>

          <button
            type="button"
            onClick={() => setLightboxOpen(true)}
            className="inline-flex items-center gap-1.5 border border-[var(--color-rule-strong)] px-3 py-1 font-mono text-[11px] tracking-[0.12em] text-[var(--color-ivory-muted)] uppercase transition-colors hover:border-[var(--color-brass)] hover:text-[var(--color-ivory)]"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Inspect Full Dashboard</span>
          </button>
        </div>

        <div className="relative h-[540px] w-full overflow-y-auto bg-[var(--color-canvas)]">
          <Image
            src={active.src}
            alt={active.alt}
            width={active.width}
            height={active.height}
            priority={activeIndex === 0}
            sizes="(max-width: 1200px) 100vw, 1100px"
            className="h-auto w-full"
          />
        </div>

        <figcaption className="flex flex-col gap-2 border-t border-[var(--color-rule)] px-4 py-3.5 text-xs leading-relaxed text-[var(--color-ivory-muted)] sm:flex-row sm:items-center sm:justify-between">
          <span>{active.caption}</span>
          <span className="shrink-0 font-mono text-[11px] text-[var(--color-ivory-subtle)]">
            Scroll preview or open full view
          </span>
        </figcaption>
      </figure>

      {lightboxOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Full dashboard capture: ${active.stageLabel}`}
              className="fixed inset-0 z-[100] flex flex-col bg-[#0b0c0e]"
            >
              <div className="flex items-center justify-between border-b border-[var(--color-rule)] bg-[var(--color-surface)] px-6 py-4">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs tracking-[0.16em] text-[var(--color-ivory)] uppercase">
                    {active.stageLabel}
                  </span>
                  <span className="font-mono text-xs text-[var(--color-ivory-subtle)]">
                    {activeIndex + 1} / {screenshots.length}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Previous screenshot"
                    onClick={() =>
                      setActiveIndex(
                        (prev) => (prev - 1 + screenshots.length) % screenshots.length
                      )
                    }
                    className="inline-flex h-9 w-9 items-center justify-center border border-[var(--color-rule)] text-[var(--color-ivory)] hover:border-[var(--color-brass)]"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next screenshot"
                    onClick={() =>
                      setActiveIndex((prev) => (prev + 1) % screenshots.length)
                    }
                    className="inline-flex h-9 w-9 items-center justify-center border border-[var(--color-rule)] text-[var(--color-ivory)] hover:border-[var(--color-brass)]"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Close full dashboard view"
                    onClick={() => setLightboxOpen(false)}
                    className="inline-flex h-9 w-9 items-center justify-center border border-[var(--color-rule-strong)] text-[var(--color-ivory)] hover:border-[var(--color-brass)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-8">
                <div className="mx-auto max-w-4xl border border-[var(--color-rule)] bg-[var(--color-canvas)]">
                  <Image
                    src={active.src}
                    alt={active.alt}
                    width={active.width}
                    height={active.height}
                    sizes="(max-width: 1024px) 100vw, 900px"
                    className="h-auto w-full"
                  />
                </div>
              </div>

              <div className="border-t border-[var(--color-rule)] bg-[var(--color-surface)] px-6 py-3 text-center text-xs text-[var(--color-ivory-muted)]">
                {active.caption}
              </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

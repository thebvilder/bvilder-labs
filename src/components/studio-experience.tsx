"use client";

import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";

export function StudioHero() {
  return (
    <section
      aria-label="BVILDER LABS introduction"
      className="relative flex min-h-[calc(100svh-4rem)] flex-col justify-between overflow-hidden border-b border-[var(--color-rule)] bg-[var(--color-canvas)]"
    >
      {/* Ultra-quiet architectural horizon lines along bottom edge — ZERO center light, 0ms instant paint */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1200 260"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute right-0 bottom-0 left-0 h-44 w-full opacity-40 sm:h-56"
      >
        <line x1="0" y1="259" x2="1200" y2="259" stroke="#F4F1EA" strokeOpacity="0.08" />
        <line x1="0" y1="196" x2="1200" y2="196" stroke="#F4F1EA" strokeOpacity="0.045" />
        <line x1="0" y1="124" x2="1200" y2="124" stroke="#D4A36A" strokeOpacity="0.06" />
        <line x1="240" y1="90" x2="240" y2="260" stroke="#F4F1EA" strokeOpacity="0.04" />
        <line x1="960" y1="90" x2="960" y2="260" stroke="#F4F1EA" strokeOpacity="0.04" />
      </svg>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-6 py-20 sm:py-28">
        <div className="max-w-3xl">
          <p className="hero-rise-1 inline-flex items-center gap-2.5 font-mono text-[11px] tracking-[0.22em] text-[var(--color-brass)] uppercase">
            <span className="studio-diamond" aria-hidden="true" />
            <span>BVILDER LABS · AI-Native Venture Studio</span>
          </p>

          <h1 className="hero-rise-2 font-editorial mt-7 text-[2.6rem] leading-[1.04] font-normal tracking-[-0.02em] text-[var(--color-ivory)] sm:text-6xl md:text-[4.5rem]">
            We design and ship software built to hold under pressure.
          </h1>

          <p className="hero-rise-3 mt-7 max-w-xl text-base leading-[1.7] text-[var(--color-ivory-muted)] sm:text-lg">
            BVILDER LABS is an independent technology company and venture studio. We
            engineer financial and compliance systems, operational security tools, applied
            AI software, and technical product films.
          </p>

          <div className="hero-rise-4 mt-10 flex flex-wrap items-center gap-4">
            <a
              href="#selected-work"
              className="studio-tactile inline-flex min-h-[48px] items-center gap-2.5 bg-[var(--color-ivory)] px-6 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase hover:opacity-90"
            >
              <span>Selected Work</span>
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            </a>

            <Link
              href="/services"
              className="studio-tactile inline-flex min-h-[48px] items-center gap-2 border border-[var(--color-rule-strong)] px-5 py-3 font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory)] uppercase hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
            >
              <span>Capabilities &amp; Services</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      {/* Quiet editorial footer bar inside hero */}
      <div className="relative z-10 mx-auto w-full max-w-5xl px-6 pb-8">
        <div className="horizon-line h-px w-full bg-[var(--color-rule)]" />
        <div className="mt-4 flex items-center justify-between font-mono text-[10px] tracking-[0.18em] text-[var(--color-ivory-subtle)] uppercase">
          <span>Finance &amp; Compliance · Security · Applied AI · Product Film</span>
          <a
            href="#selected-work"
            className="studio-tactile hidden items-center gap-1.5 hover:text-[var(--color-ivory)] sm:inline-flex"
          >
            <span>Scroll</span>
            <ArrowDown className="h-3 w-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

export function StudioWorkIndex() {
  const rows = [
    {
      index: "01",
      title: "The Glass Between",
      meta: "Editorial Product Film & Fintech Storytelling",
      href: "/projects/the-glass-between",
    },
    {
      index: "02",
      title: "Capabilities & Services",
      meta: "Financial & Compliance Systems · Security · Applied AI · Product Film",
      href: "/services",
    },
    {
      index: "03",
      title: "Technical Research & Build Journal",
      meta: "Deterministic Guardrails · Architecture Notes & Studio Log",
      href: "/research",
    },
  ] as const;

  return (
    <div className="mt-20 border-t border-[var(--color-rule)]">
      {rows.map((row) => (
        <Link key={row.index} href={row.href} className="studio-tactile block">
          <div className="group flex min-h-[76px] items-center justify-between gap-6 border-b border-[var(--color-rule)] py-6 transition-colors duration-200 hover:border-[var(--color-rule-strong)]">
            <div className="flex items-baseline gap-5 sm:gap-8">
              <span className="font-mono text-[11px] text-[var(--color-ivory-subtle)] tabular-nums-clean transition-colors duration-200 group-hover:text-[var(--color-brass)]">
                {row.index}
              </span>
              <div>
                <h3 className="font-editorial text-xl font-normal text-[var(--color-ivory)] transition-colors duration-200 group-hover:text-[var(--color-brass)] sm:text-2xl">
                  {row.title}
                </h3>
                <p className="mt-1 text-xs text-[var(--color-ivory-muted)] sm:text-sm">
                  {row.meta}
                </p>
              </div>
            </div>

            <ArrowRight
              className="h-4 w-4 shrink-0 text-[var(--color-ivory-subtle)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 group-hover:text-[var(--color-brass)]"
              aria-hidden="true"
            />
          </div>
        </Link>
      ))}
    </div>
  );
}

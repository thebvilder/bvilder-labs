"use client";

import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { SITE_CONFIG } from "@/lib/site";

interface Discipline {
  index: string;
  id: string;
  shortLabel: string;
  eyebrow: string;
  headline: string;
  body: string;
  metricLabel: string;
  metricValue: string;
  boundary: string;
  href: string;
  cta: string;
  external?: boolean;
}

const DISCIPLINES: readonly Discipline[] = [
  {
    index: "01",
    id: "finance",
    shortLabel: "Financial Systems",
    eyebrow: "Fintech & Risk Engineering",
    headline: "Deterministic tools that protect capital without taking custody.",
    body: "We engineer read-only treasury protection, obligation modeling, and compliance intelligence systems where critical math runs in unit-tested code — never guessed by a language model.",
    metricLabel: "Verified Live Build",
    metricValue: "Treasury Guard · 93/93 automated tests passing",
    boundary: "Read-only architecture · Zero fund custody",
    href: "/projects/treasury-guard",
    cta: "Inspect Treasury Guard",
  },
  {
    index: "02",
    id: "security",
    shortLabel: "Airlock Security",
    eyebrow: "Email Fraud & Workflow Defense",
    headline: "Stop forged vendor bank changes before a single payment moves.",
    body: "Through our Airlock practice, we audit corporate payment-change workflows and mail-auth posture for $500 flat — identifying bypass paths and mailbox persistence risks without touching live credentials.",
    metricLabel: "Fixed-Scope Diagnostic",
    metricValue: "$500 Email Fraud Readiness Review · Built by BVILDER LABS",
    boundary: "Zero live mailbox access · Fictional sample included",
    href: "/security-review",
    cta: "View $500 Security Review",
  },
  {
    index: "03",
    id: "films",
    shortLabel: "Product Films",
    eyebrow: "Motion Direction & Technical Storytelling",
    headline: "Editorial product films that prove real systems at feed scale.",
    body: "We pair real recorded interfaces with deterministic Remotion motion design, clean narration, and strict visual hierarchy so complex technical products feel unmistakable in two minutes.",
    metricLabel: "Studio Standard",
    metricValue: "1080p 48 kHz Remotion cuts · 100-point release rubric",
    boundary: "Real footage only · Zero fabricated metrics",
    href: "/projects/the-glass-between",
    cta: "Explore Creative Work",
  },
] as const;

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
            BVILDER LABS is an independent technology studio. We build deterministic
            financial systems, autonomous email-security defenses, and editorial product
            films — moving high-stakes ideas from first prototype to live revenue.
          </p>

          <div className="hero-rise-4 mt-10 flex flex-wrap items-center gap-4">
            <a
              href="#selected-work"
              className="studio-tactile inline-flex min-h-[48px] items-center gap-2.5 bg-[var(--color-ivory)] px-6 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase hover:opacity-90"
            >
              <span>See Selected Work</span>
              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            </a>

            <Link
              href="/security-review"
              className="studio-tactile inline-flex min-h-[48px] items-center gap-2 border border-[var(--color-rule-strong)] px-5 py-3 font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory)] uppercase hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
            >
              <span>Email Fraud Review · $500</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>

      {/* Quiet editorial footer bar inside hero */}
      <div className="relative z-10 mx-auto w-full max-w-5xl px-6 pb-8">
        <div className="horizon-line h-px w-full bg-[var(--color-rule)]" />
        <div className="mt-4 flex items-center justify-between font-mono text-[10px] tracking-[0.18em] text-[var(--color-ivory-subtle)] uppercase">
          <span>Fintech · Security · Applied AI · Product Film</span>
          <a
            href="#what-we-build"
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

export function StudioPracticeSwitcher() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = DISCIPLINES[activeIndex] ?? DISCIPLINES[0];

  return (
    <section
      id="what-we-build"
      aria-labelledby="practice-heading"
      className="scroll-mt-16 border-b border-[var(--color-rule)] bg-[var(--color-canvas)]"
    >
      <div className="mx-auto max-w-5xl px-6 py-24 md:py-36">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
            01 / What We Build
          </p>
          <h2
            id="practice-heading"
            className="font-editorial mt-3 text-3xl leading-[1.1] font-normal tracking-tight text-[var(--color-ivory)] sm:text-5xl"
          >
            Three practices. One engineering standard.
          </h2>
        </div>

        {/* Fluid 120fps sliding-indicator segmented control */}
        <div className="mt-12">
          <div
            role="tablist"
            aria-label="BVILDER LABS core practices"
            className="relative grid grid-cols-3 border-b border-[var(--color-rule)]"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 h-[1.5px] w-1/3 bg-[var(--color-brass)] transition-transform duration-250 ease-[cubic-bezier(0.16,1,0.3,1)]"
              style={{ transform: `translate3d(${activeIndex * 100}%, 0, 0)` }}
            />
            {DISCIPLINES.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveIndex(idx)}
                  className={`studio-tactile flex min-h-[52px] flex-col items-start justify-center gap-0.5 py-3 pr-3 text-left sm:flex-row sm:items-center sm:gap-2.5 ${
                    active
                      ? "text-[var(--color-ivory)]"
                      : "text-[var(--color-ivory-subtle)] hover:text-[var(--color-ivory-muted)]"
                  }`}
                >
                  <span className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-brass)] tabular-nums-clean">
                    {item.index}
                  </span>
                  <span className="text-xs font-medium sm:text-sm">
                    {item.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Spacious, uncrowded focal panel */}
          <div
            key={current.id}
            role="tabpanel"
            aria-label={current.shortLabel}
            className="studio-stage-enter mt-12 grid gap-12 lg:grid-cols-12 lg:items-start"
          >
            <div className="lg:col-span-7">
              <p className="font-mono text-[11px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
                {current.eyebrow}
              </p>
              <h3 className="font-editorial mt-3 text-2xl leading-[1.15] font-normal text-[var(--color-ivory)] sm:text-4xl">
                {current.headline}
              </h3>
              <p className="mt-5 max-w-xl text-base leading-[1.75] text-[var(--color-ivory-muted)]">
                {current.body}
              </p>

              <div className="mt-8">
                {current.external ? (
                  <a
                    href={current.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="studio-tactile inline-flex min-h-[44px] items-center gap-2 font-mono text-xs tracking-[0.14em] text-[var(--color-ivory)] uppercase hover:text-[var(--color-brass)]"
                  >
                    <span>{current.cta}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : (
                  <Link
                    href={current.href}
                    className="studio-tactile inline-flex min-h-[44px] items-center gap-2 font-mono text-xs tracking-[0.14em] text-[var(--color-ivory)] uppercase hover:text-[var(--color-brass)]"
                  >
                    <span>{current.cta}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>

            <div className="border-t border-[var(--color-rule)] pt-6 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
              <dl className="space-y-6 font-mono text-xs">
                <div>
                  <dt className="text-[10px] tracking-[0.18em] text-[var(--color-ivory-subtle)] uppercase">
                    {current.metricLabel}
                  </dt>
                  <dd className="mt-2 text-sm leading-relaxed text-[var(--color-ivory)]">
                    {current.metricValue}
                  </dd>
                </div>
                <div className="border-t border-[var(--color-rule)] pt-5">
                  <dt className="text-[10px] tracking-[0.18em] text-[var(--color-ivory-subtle)] uppercase">
                    Operating Boundary
                  </dt>
                  <dd className="mt-2 leading-relaxed text-[var(--color-sage)]">
                    {current.boundary}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function StudioWorkIndex() {
  const rows = [
    {
      index: "01",
      title: "Email Fraud Readiness Review ($500)",
      meta: "Airlock Security Practice · Built by BVILDER LABS",
      href: "/security-review",
      external: false,
    },
    {
      index: "02",
      title: "The Glass Between",
      meta: "Editorial Product Film & Fintech Storytelling",
      href: "/projects/the-glass-between",
      external: false,
    },
    {
      index: "03",
      title: "Live Enterprise Synthetic Demo Suite",
      meta: "Financial Compliance · Airlock · Industrial Calibration",
      href: SITE_CONFIG.demos.syntheticSuite,
      external: true,
    },
    {
      index: "04",
      title: "Technical Research & Build Journal",
      meta: "Deterministic Guardrails · Studio Chronology",
      href: "/research",
      external: false,
    },
  ] as const;

  return (
    <div className="mt-20 border-t border-[var(--color-rule)]">
      {rows.map((row) => {
        const inner = (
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

            {row.external ? (
              <ArrowUpRight
                className="h-4 w-4 shrink-0 text-[var(--color-ivory-subtle)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--color-brass)]"
                aria-hidden="true"
              />
            ) : (
              <ArrowRight
                className="h-4 w-4 shrink-0 text-[var(--color-ivory-subtle)] transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1 group-hover:text-[var(--color-brass)]"
                aria-hidden="true"
              />
            )}
          </div>
        );

        return row.external ? (
          <a
            key={row.index}
            href={row.href}
            target="_blank"
            rel="noopener noreferrer"
            className="studio-tactile block"
          >
            {inner}
          </a>
        ) : (
          <Link key={row.index} href={row.href} className="studio-tactile block">
            {inner}
          </Link>
        );
      })}
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site";

export const metadata: Metadata = {
  title: "About",
  description:
    "Mission, operating principles, and focus areas of BVILDER LABS — independent research and product development.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-16 md:py-24">
      <header className="max-w-3xl border-b border-[var(--color-rule)] pb-12">
        <p className="font-mono text-xs tracking-[0.2em] text-[var(--color-brass)] uppercase">
          About the Studio
        </p>
        <h1 className="font-editorial mt-4 text-4xl font-normal tracking-tight text-[var(--color-ivory)] sm:text-6xl">
          {SITE_CONFIG.positioning}
        </h1>
        <p className="mt-6 text-base leading-relaxed text-[var(--color-ivory-muted)] sm:text-lg">
          BVILDER LABS is an independent technology studio created to research, architect,
          and ship durable products across AI, software, financial technology, applied
          research, and creative technology.
        </p>
      </header>

      <section className="grid gap-12 border-b border-[var(--color-rule)] py-16 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
            01 / Mission
          </p>
          <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)]">
            Built to work.
          </h2>
        </div>
        <div className="space-y-5 text-base leading-relaxed text-[var(--color-ivory-muted)] lg:col-span-8">
          <p>
            Modern software is crowded with shallow prototypes dressed up as finished
            platforms. BVILDER LABS takes the opposite discipline: start with a real
            operational problem, isolate what must be deterministic, test boundaries in
            public, and document both capabilities and limitations without embellishment.
          </p>
          <p>
            The studio operates independently so engineering choices remain driven by
            correctness, security, and usefulness rather than short-term hype cycles.
            Every system is built to remain inspectable, reproducible, and maintainable as
            it matures from early preview to production infrastructure.
          </p>
        </div>
      </section>

      <section className="border-b border-[var(--color-rule)] py-16">
        <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
          02 / Operating Principles
        </p>
        <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)] sm:text-4xl">
          Standards across every build.
        </h2>

        <div className="mt-10 grid gap-px border border-[var(--color-rule)] bg-[var(--color-rule)] md:grid-cols-2">
          {SITE_CONFIG.principles.map((principle) => (
            <div key={principle.index} className="bg-[var(--color-surface)] p-8">
              <span className="font-mono text-xs text-[var(--color-brass)]">
                {principle.index}
              </span>
              <h3 className="font-editorial mt-3 text-2xl font-normal text-[var(--color-ivory)]">
                {principle.title}
              </h3>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                {principle.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-b border-[var(--color-rule)] py-16">
        <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
          03 / Areas of Focus
        </p>
        <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)] sm:text-4xl">
          Where we invest engineering depth.
        </h2>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {SITE_CONFIG.focusAreas.map((area) => (
            <div
              key={area.title}
              className="border border-[var(--color-rule)] bg-[var(--color-canvas)] p-7"
            >
              <h3 className="text-lg font-medium text-[var(--color-ivory)]">
                {area.title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                {area.summary}
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="pt-16">
        <div className="grid gap-8 border border-[var(--color-rule)] bg-[var(--color-surface)] p-8 md:grid-cols-12 md:items-center">
          <div className="md:col-span-8">
            <h2 className="font-editorial text-2xl font-normal text-[var(--color-ivory)] sm:text-3xl">
              Follow the work in public or get in touch directly.
            </h2>
            <p className="mt-2 text-sm text-[var(--color-ivory-muted)]">
              Inspect public source code on GitHub, follow updates on X, watch product
              demos on YouTube, or send a direct inquiry.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 md:col-span-4 md:justify-end">
            <Link
              href="/contact"
              className="inline-flex items-center gap-2 bg-[var(--color-ivory)] px-5 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90"
            >
              <span>Contact Studio</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <a
              href={SITE_CONFIG.social.github}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[var(--color-rule-strong)] px-4 py-3 text-xs text-[var(--color-ivory)] hover:border-[var(--color-brass)]"
            >
              <span>GitHub</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}

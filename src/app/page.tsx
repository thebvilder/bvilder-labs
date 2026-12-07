import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Reveal } from "@/components/motion";
import {
  StudioHero,
  StudioPracticeSwitcher,
  StudioWorkIndex,
} from "@/components/studio-experience";
import { getAllProjects } from "@/lib/content";
import { SITE_CONFIG } from "@/lib/site";

export const dynamic = "force-static";

export default async function HomePage() {
  const projects = await getAllProjects();
  const featuredProject =
    projects.find((p) => p.slug === "treasury-guard") ?? projects[0];

  return (
    <div>
      {/* ACT 01 — INSTANT 0MS CALM OPENING EXPERIENCE (ZERO WEBGL LAG, ZERO CENTER LIGHT) */}
      <StudioHero />

      {/* ACT 02 — THREE PRACTICES WITH 120FPS SLIDING INDICATOR */}
      <StudioPracticeSwitcher />

      {/* ACT 03 — CURATED WORK GALLERY */}
      {featuredProject ? (
        <section
          id="selected-work"
          aria-labelledby="selected-work-heading"
          className="scroll-mt-16 border-b border-[var(--color-rule)] bg-[var(--color-surface)]"
        >
          <div className="mx-auto max-w-5xl px-6 py-24 md:py-36">
            <Reveal>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
                    02 / Selected Work
                  </p>
                  <h2
                    id="selected-work-heading"
                    className="font-editorial mt-3 text-3xl font-normal tracking-tight text-[var(--color-ivory)] sm:text-5xl"
                  >
                    {featuredProject.name}
                  </h2>
                </div>
                <span className="font-mono text-[11px] tracking-[0.14em] text-[var(--color-sage)] uppercase">
                  Live Production · 93/93 Tests
                </span>
              </div>

              {featuredProject.screenshots[0] ? (
                <Link
                  href={`/projects/${featuredProject.slug}`}
                  className="studio-frame group mt-10 block overflow-hidden border border-[var(--color-rule)] bg-[var(--color-canvas)] transition-colors duration-200 hover:border-[var(--color-rule-strong)]"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden">
                    <Image
                      src={featuredProject.screenshots[0].src}
                      alt={featuredProject.screenshots[0].alt}
                      fill
                      priority
                      sizes="(max-width: 1024px) 100vw, 1024px"
                      className="object-cover object-top transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.015]"
                    />
                  </div>
                </Link>
              ) : null}

              <div className="mt-10 grid gap-8 lg:grid-cols-12 lg:items-end">
                <div className="lg:col-span-7">
                  <p className="text-base leading-[1.75] text-[var(--color-ivory-muted)] sm:text-lg">
                    {featuredProject.summary}
                  </p>
                  <p className="mt-3 font-mono text-[11px] text-[var(--color-ivory-subtle)]">
                    Read-only decision support · Does not custody or transfer funds.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-4 lg:col-span-5 lg:justify-end">
                  <Link
                    href={`/projects/${featuredProject.slug}`}
                    className="studio-tactile inline-flex min-h-[46px] items-center gap-2 bg-[var(--color-ivory)] px-5 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase hover:opacity-90"
                  >
                    <span>Case Study</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>

                  {featuredProject.links.liveApp ? (
                    <a
                      href={featuredProject.links.liveApp}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="studio-tactile inline-flex min-h-[46px] items-center gap-1.5 border border-[var(--color-rule-strong)] px-5 py-3 font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory)] uppercase hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
                    >
                      <span>Live App</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              </div>

              {/* Clean editorial index of additional active studio work */}
              <StudioWorkIndex />
            </Reveal>
          </div>
        </section>
      ) : null}

      {/* ACT 04 — FOUR QUIET OPERATING PRINCIPLES */}
      <section className="border-b border-[var(--color-rule)] bg-[var(--color-canvas)]">
        <div className="mx-auto max-w-5xl px-6 py-24 md:py-36">
          <Reveal>
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
                03 / How We Operate
              </p>
              <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)] sm:text-5xl">
                Rigorous engineering, honest boundaries.
              </h2>
            </div>

            <div className="mt-14 grid gap-10 border-t border-[var(--color-rule)] pt-12 sm:grid-cols-2 lg:grid-cols-4">
              {SITE_CONFIG.principles.map((principle) => (
                <div key={principle.index}>
                  <span className="font-mono text-[11px] text-[var(--color-brass)]">
                    {principle.index}
                  </span>
                  <h3 className="font-editorial mt-3 text-2xl font-normal text-[var(--color-ivory)]">
                    {principle.title}
                  </h3>
                  <p className="mt-3 text-sm leading-[1.7] text-[var(--color-ivory-muted)]">
                    {principle.body}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* ACT 05 — HIGH-CONTRAST WARM IVORY CLOSING BAND */}
      <section className="bg-[var(--color-ivory)] text-[var(--color-canvas)]">
        <div className="mx-auto max-w-5xl px-6 py-24 md:py-28">
          <div className="grid gap-10 md:grid-cols-12 md:items-end">
            <div className="md:col-span-7">
              <p className="font-mono text-[11px] tracking-[0.2em] text-[#5C564D] uppercase">
                04 / Work With BVILDER LABS
              </p>
              <h2 className="font-editorial mt-3 text-3xl font-normal tracking-tight text-[#0B0C0E] sm:text-5xl">
                The future is built, not predicted.
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#38342E] sm:text-base">
                Book a fixed-scope Email Fraud Readiness Review, inspect a live
                demonstration, or talk with us about building your next system.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 md:col-span-5 md:justify-end">
              <Link
                href="/security-review"
                className="studio-tactile inline-flex min-h-[48px] items-center gap-2 border border-[#0B0C0E]/30 px-5 py-3 text-xs font-medium tracking-[0.14em] text-[#0B0C0E] uppercase hover:border-[#0B0C0E]"
              >
                <span>$500 Security Review</span>
              </Link>
              <Link
                href="/contact"
                className="studio-tactile inline-flex min-h-[48px] items-center gap-2 bg-[#0B0C0E] px-6 py-3 text-xs font-medium tracking-[0.14em] text-[#F4F1EA] uppercase hover:opacity-90"
              >
                <span>Start a Conversation</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

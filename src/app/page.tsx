import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ShieldCheck } from "lucide-react";
import { Reveal } from "@/components/motion";
import { StatusBadge } from "@/components/status-badge";
import {
  getAllExperiments,
  getAllJournalEntries,
  getAllProjects,
  getAllResearch,
} from "@/lib/content";
import { SITE_CONFIG } from "@/lib/site";

export default async function HomePage() {
  const [projects, research, experiments, journal] = await Promise.all([
    getAllProjects(),
    getAllResearch(),
    getAllExperiments(),
    getAllJournalEntries(),
  ]);

  const featuredProject = projects[0];
  const latestResearch = research.slice(0, 3);
  const latestExperiments = experiments.slice(0, 3);
  const recentJournal = journal.slice(0, 3);

  return (
    <div>
      {/* HERO */}
      <section className="border-b border-[var(--color-rule)]">
        <div className="mx-auto max-w-6xl px-6 pt-20 pb-24 md:pt-28 md:pb-32">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8">
              <p className="font-mono text-xs tracking-[0.2em] text-[var(--color-brass)] uppercase">
                {SITE_CONFIG.positioning}
              </p>
              <h1 className="font-editorial mt-6 text-5xl leading-[1.04] font-normal tracking-tight text-[var(--color-ivory)] sm:text-6xl md:text-7xl">
                Software, AI, and financial tools{" "}
                <span className="italic text-[var(--color-ivory-muted)]">
                  built to work.
                </span>
              </h1>
              <p className="mt-7 max-w-2xl text-base leading-relaxed text-[var(--color-ivory-muted)] sm:text-lg">
                BVILDER LABS is an independent technology studio researching, designing,
                and shipping focused products across artificial intelligence, financial
                technology, software engineering, and creative technology.
              </p>

              <div className="mt-10 flex flex-wrap items-center gap-4">
                {featuredProject ? (
                  <Link
                    href={`/projects/${featuredProject.slug}`}
                    className="inline-flex items-center gap-2 bg-[var(--color-ivory)] px-6 py-3.5 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90"
                  >
                    <span>Explore {featuredProject.name}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : null}
                <Link
                  href="/research"
                  className="inline-flex items-center gap-2 border border-[var(--color-rule-strong)] px-6 py-3.5 text-xs font-medium tracking-[0.14em] text-[var(--color-ivory)] uppercase transition-colors hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
                >
                  <span>Read Research</span>
                </Link>
              </div>
            </div>

            <div className="border-t border-[var(--color-rule)] pt-6 lg:col-span-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
              <p className="font-mono text-[11px] tracking-[0.18em] text-[var(--color-ivory-subtle)] uppercase">
                Studio Index
              </p>
              <dl className="mt-5 space-y-4 text-sm">
                <div className="flex items-baseline justify-between border-b border-[var(--color-rule)] pb-3">
                  <dt className="text-[var(--color-ivory-muted)]">Shipped Preview</dt>
                  <dd className="font-mono text-xs text-[var(--color-ivory)]">
                    Treasury Guard
                  </dd>
                </div>
                <div className="flex items-baseline justify-between border-b border-[var(--color-rule)] pb-3">
                  <dt className="text-[var(--color-ivory-muted)]">Published Notes</dt>
                  <dd className="font-mono text-xs text-[var(--color-ivory)] tabular-nums-clean">
                    {research.length} Research · {experiments.length} Experiments
                  </dd>
                </div>
                <div className="flex items-baseline justify-between">
                  <dt className="text-[var(--color-ivory-muted)]">Operating Mode</dt>
                  <dd className="font-mono text-xs text-[var(--color-sage)]">
                    Independent Studio
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </section>

      {/* FEATURED SHIPPED PRODUCT */}
      {featuredProject ? (
        <section
          aria-labelledby="featured-product-heading"
          className="border-b border-[var(--color-rule)] bg-[var(--color-surface)]"
        >
          <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
            <Reveal>
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
                    01 / Featured Shipped Product
                  </p>
                  <h2
                    id="featured-product-heading"
                    className="font-editorial mt-3 text-3xl font-normal tracking-tight text-[var(--color-ivory)] sm:text-5xl"
                  >
                    {featuredProject.name}
                  </h2>
                </div>
                <StatusBadge
                  status={featuredProject.status}
                  label={featuredProject.statusDetail}
                />
              </div>

              <div className="mt-10 grid gap-10 lg:grid-cols-12">
                <div className="lg:col-span-5">
                  <p className="font-mono text-xs tracking-[0.14em] text-[var(--color-ivory-muted)] uppercase">
                    {featuredProject.tagline}
                  </p>
                  <p className="mt-4 text-base leading-relaxed text-[var(--color-ivory-muted)]">
                    {featuredProject.summary}
                  </p>

                  {featuredProject.competition ? (
                    <div className="mt-6 border border-[var(--color-rule)] bg-[var(--color-canvas)] p-4">
                      <p className="font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory-subtle)] uppercase">
                        Competition Record
                      </p>
                      <p className="mt-1.5 text-sm text-[var(--color-ivory)]">
                        {featuredProject.competition.name} ·{" "}
                        {featuredProject.competition.track} Track
                      </p>
                      <p className="mt-1 font-mono text-xs text-[var(--color-ivory-subtle)]">
                        Submitted December 3, 2026
                      </p>
                    </div>
                  ) : null}

                  <div className="mt-6 flex items-start gap-3 border-l-2 border-[var(--color-brass)] pl-4 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                    <ShieldCheck
                      className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brass)]"
                      aria-hidden="true"
                    />
                    <p>
                      Read-only decision support: does not lock funds, execute
                      transactions, or provide guaranteed financial protection. Public
                      web interface runs explicitly labeled fictional scenarios; live
                      Solana scanning is separately authenticated.
                    </p>
                  </div>

                  <div className="mt-8 flex flex-wrap gap-2">
                    {featuredProject.technologies.map((tech) => (
                      <span
                        key={tech.name}
                        className="border border-[var(--color-rule)] bg-[var(--color-canvas)] px-2.5 py-1 font-mono text-[11px] text-[var(--color-ivory-muted)]"
                      >
                        {tech.name}
                      </span>
                    ))}
                  </div>

                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <Link
                      href={`/projects/${featuredProject.slug}`}
                      className="inline-flex items-center gap-2 bg-[var(--color-ivory)] px-5 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90"
                    >
                      <span>Full Case Study</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>

                    {featuredProject.links.liveApp ? (
                      <a
                        href={featuredProject.links.liveApp}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 border border-[var(--color-rule-strong)] px-4 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-ivory)] uppercase transition-colors hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
                      >
                        <span>Live App</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}

                    {featuredProject.links.github ? (
                      <a
                        href={featuredProject.links.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-[var(--color-ivory-muted)] transition-colors hover:text-[var(--color-ivory)]"
                      >
                        <span>GitHub</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                </div>

                <div className="lg:col-span-7">
                  {featuredProject.screenshots[0] ? (
                    <Link
                      href={`/projects/${featuredProject.slug}#screenshots`}
                      className="group block border border-[var(--color-rule)] bg-[var(--color-canvas)] transition-colors hover:border-[var(--color-rule-strong)]"
                    >
                      <div className="flex items-center justify-between border-b border-[var(--color-rule)] px-4 py-2.5 font-mono text-[10px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
                        <span>Treasury Guard · Deployed Preview</span>
                        <span className="text-[var(--color-amber)]">
                          Genuine Repo Capture · Demo Mode
                        </span>
                      </div>
                      <div className="relative aspect-[16/11] w-full overflow-hidden">
                        <Image
                          src={featuredProject.screenshots[0].src}
                          alt={featuredProject.screenshots[0].alt}
                          fill
                          priority
                          sizes="(max-width: 1024px) 100vw, 60vw"
                          className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.015]"
                        />
                      </div>
                      <div className="flex items-center justify-between border-t border-[var(--color-rule)] px-4 py-3 text-xs text-[var(--color-ivory-muted)]">
                        <span>
                          Inspect all 3 verified scenario stages, architecture, and test
                          evidence
                        </span>
                        <ArrowRight
                          className="h-3.5 w-3.5 shrink-0 text-[var(--color-brass)] transition-transform group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </div>
                    </Link>
                  ) : null}
                </div>
              </div>
            </Reveal>
          </div>
        </section>
      ) : null}

      {/* LATEST RESEARCH & EXPERIMENTS */}
      <section className="border-b border-[var(--color-rule)]">
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
          <Reveal>
            <div className="grid gap-16 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="flex items-end justify-between border-b border-[var(--color-rule)] pb-5">
                  <div>
                    <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
                      02 / Research
                    </p>
                    <h2 className="font-editorial mt-2 text-3xl font-normal text-[var(--color-ivory)]">
                      Technical Investigations
                    </h2>
                  </div>
                  <Link
                    href="/research"
                    className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--color-ivory-muted)] transition-colors hover:text-[var(--color-ivory)]"
                  >
                    <span>All Research</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                <div className="divide-y divide-[var(--color-rule)]">
                  {latestResearch.map((article) => (
                    <article key={article.slug} className="py-6">
                      <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[var(--color-ivory-subtle)]">
                        <span className="text-[var(--color-brass)] uppercase">
                          {article.type}
                        </span>
                        <span>·</span>
                        <time dateTime={article.publishedAt}>{article.publishedAt}</time>
                        <span>·</span>
                        <span>{article.readingTimeMinutes} min read</span>
                      </div>
                      <h3 className="font-editorial mt-2.5 text-2xl font-normal text-[var(--color-ivory)]">
                        <Link
                          href={`/research/${article.slug}`}
                          className="transition-colors hover:text-[var(--color-brass)]"
                        >
                          {article.title}
                        </Link>
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                        {article.subtitle}
                      </p>
                    </article>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="flex items-end justify-between border-b border-[var(--color-rule)] pb-5">
                  <div>
                    <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
                      03 / Experiments
                    </p>
                    <h2 className="font-editorial mt-2 text-3xl font-normal text-[var(--color-ivory)]">
                      Working Prototypes
                    </h2>
                  </div>
                  <Link
                    href="/experiments"
                    className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--color-ivory-muted)] transition-colors hover:text-[var(--color-ivory)]"
                  >
                    <span>View All</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                <div className="mt-6 space-y-4">
                  {latestExperiments.map((exp) => (
                    <article
                      key={exp.slug}
                      className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge status={exp.status} />
                        <span className="font-mono text-[11px] text-[var(--color-ivory-subtle)]">
                          {exp.category}
                        </span>
                      </div>
                      <h3 className="mt-3.5 text-base font-medium text-[var(--color-ivory)]">
                        {exp.title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                        {exp.summary}
                      </p>
                    </article>
                  ))}
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      {/* STUDIO PHILOSOPHY */}
      <section className="border-b border-[var(--color-rule)] bg-[var(--color-surface)]">
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
          <Reveal>
            <div className="max-w-2xl">
              <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
                04 / Studio Philosophy
              </p>
              <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)] sm:text-5xl">
                Rigorous engineering, honest boundaries.
              </h2>
            </div>

            <div className="mt-12 grid gap-px border border-[var(--color-rule)] bg-[var(--color-rule)] sm:grid-cols-2 lg:grid-cols-4">
              {SITE_CONFIG.principles.map((principle) => (
                <div
                  key={principle.index}
                  className="bg-[var(--color-canvas)] p-7"
                >
                  <span className="font-mono text-xs text-[var(--color-brass)]">
                    {principle.index}
                  </span>
                  <h3 className="font-editorial mt-4 text-2xl font-normal text-[var(--color-ivory)]">
                    {principle.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                    {principle.body}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* RECENT BUILD JOURNAL */}
      <section className="border-b border-[var(--color-rule)]">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <Reveal>
            <div className="flex flex-col justify-between gap-4 border-b border-[var(--color-rule)] pb-6 sm:flex-row sm:items-end">
              <div>
                <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
                  05 / Build Journal
                </p>
                <h2 className="font-editorial mt-2 text-3xl font-normal text-[var(--color-ivory)]">
                  Recent Verified Milestones
                </h2>
              </div>
              <Link
                href="/journal"
                className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--color-ivory-muted)] transition-colors hover:text-[var(--color-ivory)]"
              >
                <span>Full Chronology</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="divide-y divide-[var(--color-rule)]">
              {recentJournal.map((entry) => (
                <div
                  key={entry.id}
                  className="grid gap-4 py-6 md:grid-cols-12 md:items-baseline"
                >
                  <div className="font-mono text-xs text-[var(--color-ivory-subtle)] md:col-span-3">
                    <time dateTime={entry.date}>{entry.date}</time>
                    <span className="ml-3 text-[var(--color-brass)]">{entry.type}</span>
                  </div>
                  <div className="md:col-span-9">
                    <h3 className="text-base font-medium text-[var(--color-ivory)]">
                      {entry.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                      {entry.summary}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* COLLABORATION CTA — HIGH-CONTRAST WARM IVORY BAND */}
      <section className="bg-[var(--color-ivory)] text-[var(--color-canvas)]">
        <div className="mx-auto max-w-6xl px-6 py-20 md:py-24">
          <div className="grid gap-8 md:grid-cols-12 md:items-end">
            <div className="md:col-span-8">
              <p className="font-mono text-[11px] tracking-[0.2em] text-[#5C564D] uppercase">
                06 / Collaboration
              </p>
              <h2 className="font-editorial mt-3 text-3xl font-normal tracking-tight text-[#0B0C0E] sm:text-5xl">
                Exploring a product, technical pilot, or research collaboration?
              </h2>
              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#38342E] sm:text-base">
                Reach out directly for product feedback, Solana treasury pilot
                conversations, or independent software and applied AI collaborations.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 md:col-span-4 md:justify-end">
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 bg-[#0B0C0E] px-6 py-3.5 text-xs font-medium tracking-[0.14em] text-[#F4F1EA] uppercase transition-opacity hover:opacity-90"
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

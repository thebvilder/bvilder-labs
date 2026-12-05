import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { getAllExperiments } from "@/lib/content";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Experiments",
  description:
    "Prototype applications, technical spikes, and proof-of-concept demonstrations from BVILDER LABS with honest development status.",
  alternates: { canonical: "/experiments" },
};

export default async function ExperimentsPage() {
  const experiments = await getAllExperiments();

  return (
    <div className="mx-auto max-w-6xl px-6 py-16 md:py-24">
      <header className="max-w-3xl border-b border-[var(--color-rule)] pb-10">
        <p className="font-mono text-xs tracking-[0.2em] text-[var(--color-brass)] uppercase">
          Prototypes &amp; Proofs of Concept
        </p>
        <h1 className="font-editorial mt-4 text-4xl font-normal tracking-tight text-[var(--color-ivory)] sm:text-6xl">
          Experiments
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[var(--color-ivory-muted)]">
          Focused technical demonstrations and architectural patterns tested in the open.
          Every experiment states clearly what works today and what remains out of scope.
        </p>
      </header>

      <div className="mt-12 grid gap-8 lg:grid-cols-2">
        {experiments.map((exp) => (
          <article
            key={exp.slug}
            className="flex flex-col justify-between border border-[var(--color-rule)] bg-[var(--color-surface)] p-7"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <StatusBadge status={exp.status} />
                <span className="font-mono text-xs text-[var(--color-ivory-subtle)]">
                  {exp.category} · {exp.date}
                </span>
              </div>

              <h2 className="font-editorial mt-5 text-2xl font-normal text-[var(--color-ivory)] sm:text-3xl">
                {exp.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                {exp.summary}
              </p>

              <div className="mt-6 border-t border-[var(--color-rule)] pt-5">
                <h3 className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-brass)] uppercase">
                  Hypothesis
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                  {exp.hypothesis}
                </p>
              </div>

              <div className="mt-5">
                <h3 className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-sage)] uppercase">
                  Verified Behavior
                </h3>
                <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                  {exp.whatWorks.map((item) => (
                    <li key={item}>— {item}</li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 border-l-2 border-[var(--color-amber)] bg-[var(--color-canvas)] p-3.5">
                <p className="font-mono text-[10px] tracking-[0.14em] text-[var(--color-amber)] uppercase">
                  Honest Status Boundary
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                  {exp.honestStatusNote}
                </p>
              </div>
            </div>

            <div className="mt-6 border-t border-[var(--color-rule)] pt-5">
              <div className="flex flex-wrap gap-2">
                {exp.technologies.map((tech) => (
                  <span
                    key={tech}
                    className="border border-[var(--color-rule)] px-2 py-0.5 font-mono text-[11px] text-[var(--color-ivory-subtle)]"
                  >
                    {tech}
                  </span>
                ))}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-4 text-xs">
                {exp.demoUrl ? (
                  <a
                    href={exp.demoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[var(--color-ivory)] hover:text-[var(--color-brass)]"
                  >
                    <span>Try Live Demo</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}
                {exp.repoUrl ? (
                  <a
                    href={exp.repoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-mono text-[var(--color-ivory-muted)] hover:text-[var(--color-ivory)]"
                  >
                    <span>Source</span>
                    <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                ) : null}
                {exp.relatedProjectSlug ? (
                  <Link
                    href={`/projects/${exp.relatedProjectSlug}`}
                    className="font-mono text-[var(--color-brass)] hover:underline"
                  >
                    Case Study →
                  </Link>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

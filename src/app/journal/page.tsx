import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { getAllJournalEntries } from "@/lib/content";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Build Journal",
  description:
    "Chronological engineering record of completed milestones, product launches, hackathon submissions, and updates at BVILDER LABS.",
  alternates: { canonical: "/journal" },
};

export default async function JournalPage() {
  const entries = await getAllJournalEntries();

  return (
    <div className="mx-auto max-w-5xl px-6 py-16 md:py-24">
      <header className="max-w-3xl border-b border-[var(--color-rule)] pb-10">
        <p className="font-mono text-xs tracking-[0.2em] text-[var(--color-brass)] uppercase">
          Public Build Log
        </p>
        <h1 className="font-editorial mt-4 text-4xl font-normal tracking-tight text-[var(--color-ivory)] sm:text-6xl">
          Build Journal
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[var(--color-ivory-muted)]">
          A chronological ledger of shipped milestones, hackathon submissions, and
          verified infrastructure updates.
        </p>
      </header>

      <ol className="mt-12 space-y-10 border-l border-[var(--color-rule-strong)] pl-7">
        {entries.map((entry) => (
          <li key={entry.id} className="relative">
            <span
              aria-hidden="true"
              className="absolute top-2 -left-[33px] h-2.5 w-2.5 rounded-full border border-[var(--color-brass)] bg-[var(--color-canvas)]"
            />
            <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                <time dateTime={entry.date} className="text-[var(--color-ivory)]">
                  {entry.date}
                </time>
                <span className="border border-[color:rgba(212,163,106,0.3)] px-2.5 py-0.5 text-[11px] text-[var(--color-brass)] uppercase">
                  {entry.type}
                </span>
              </div>

              <h2 className="font-editorial mt-4 text-2xl font-normal text-[var(--color-ivory)] sm:text-3xl">
                {entry.title}
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                {entry.summary}
              </p>

              <ul className="mt-5 space-y-2 border-t border-[var(--color-rule)] pt-5 text-sm text-[var(--color-ivory-muted)]">
                {entry.highlights.map((highlight) => (
                  <li key={highlight} className="flex items-start gap-2.5">
                    <span
                      className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--color-brass)]"
                      aria-hidden="true"
                    />
                    <span>{highlight}</span>
                  </li>
                ))}
              </ul>

              {entry.links.length > 0 ? (
                <div className="mt-6 flex flex-wrap gap-4 border-t border-[var(--color-rule)] pt-5 text-xs">
                  {entry.links.map((link) => {
                    const external = link.url.startsWith("http");
                    if (external) {
                      return (
                        <a
                          key={link.url}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-[var(--color-ivory)] hover:text-[var(--color-brass)]"
                        >
                          <span>{link.label}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      );
                    }
                    return (
                      <Link
                        key={link.url}
                        href={link.url}
                        className="font-mono text-[var(--color-brass)] hover:underline"
                      >
                        {link.label} →
                      </Link>
                    );
                  })}
                </div>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

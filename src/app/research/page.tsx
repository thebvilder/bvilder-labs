import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getAllResearch } from "@/lib/content";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Research",
  description:
    "Research articles, technical investigations, market intelligence, and product discoveries from BVILDER LABS.",
  alternates: { canonical: "/research" },
};

export default async function ResearchPage() {
  const articles = await getAllResearch();

  return (
    <div className="mx-auto max-w-6xl px-6 py-16 md:py-24">
      <header className="max-w-3xl border-b border-[var(--color-rule)] pb-10">
        <p className="font-mono text-xs tracking-[0.2em] text-[var(--color-brass)] uppercase">
          Applied Research
        </p>
        <h1 className="font-editorial mt-4 text-4xl font-normal tracking-tight text-[var(--color-ivory)] sm:text-6xl">
          Research
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[var(--color-ivory-muted)]">
          Technical investigations, architectural notes, and product discoveries grounded in
          working code and primary documentation.
        </p>
      </header>

      <div className="mt-10 divide-y divide-[var(--color-rule)] border-b border-[var(--color-rule)]">
        {articles.map((article) => (
          <article key={article.slug} className="grid gap-6 py-10 md:grid-cols-12">
            <div className="space-y-2 font-mono text-xs text-[var(--color-ivory-subtle)] md:col-span-3">
              <p className="text-[var(--color-brass)] uppercase">{article.type}</p>
              <p>
                <time dateTime={article.publishedAt}>{article.publishedAt}</time>
              </p>
              <p>
                {article.category} · {article.readingTimeMinutes} min read
              </p>
            </div>

            <div className="md:col-span-9">
              <h2 className="font-editorial text-3xl font-normal text-[var(--color-ivory)]">
                <Link
                  href={`/research/${article.slug}`}
                  className="transition-colors hover:text-[var(--color-brass)]"
                >
                  {article.title}
                </Link>
              </h2>
              <p className="mt-2 text-base text-[var(--color-ivory-muted)]">
                {article.subtitle}
              </p>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[var(--color-ivory-subtle)]">
                {article.abstract}
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-6">
                <Link
                  href={`/research/${article.slug}`}
                  className="inline-flex items-center gap-2 font-mono text-xs tracking-[0.12em] text-[var(--color-ivory)] uppercase transition-colors hover:text-[var(--color-brass)]"
                >
                  <span>Read Investigation</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <span className="font-mono text-[11px] text-[var(--color-ivory-subtle)]">
                  {article.references.length} cited references
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

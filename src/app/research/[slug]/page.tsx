import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { getAllResearch, getResearchBySlug } from "@/lib/content";
import { getSiteUrl, SITE_CONFIG } from "@/lib/site";

export const dynamic = "force-static";

export async function generateStaticParams() {
  const articles = await getAllResearch();
  return articles.map((article) => ({ slug: article.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getResearchBySlug(slug);
  if (!article) return { title: "Research Not Found" };

  return {
    title: article.title,
    description: article.subtitle,
    alternates: { canonical: `/research/${article.slug}` },
    openGraph: {
      type: "article",
      title: article.title,
      description: article.subtitle,
      publishedTime: article.publishedAt,
      url: `/research/${article.slug}`,
    },
  };
}

export default async function ResearchArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getResearchBySlug(slug);
  if (!article) notFound();

  const siteUrl = getSiteUrl();
  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "TechArticle",
    headline: article.title,
    description: article.subtitle,
    datePublished: article.publishedAt,
    url: `${siteUrl}/research/${article.slug}`,
    publisher: {
      "@type": "Organization",
      name: SITE_CONFIG.name,
      url: siteUrl,
    },
  };

  return (
    <article className="mx-auto max-w-4xl px-6 py-14 md:py-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd) }}
      />

      <Link
        href="/research"
        className="inline-flex items-center gap-2 font-mono text-xs text-[var(--color-ivory-muted)] transition-colors hover:text-[var(--color-ivory)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to Research</span>
      </Link>

      <header className="mt-8 border-b border-[var(--color-rule)] pb-10">
        <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-[var(--color-ivory-subtle)]">
          <span className="text-[var(--color-brass)] uppercase">{article.type}</span>
          <span>·</span>
          <span>{article.category}</span>
          <span>·</span>
          <time dateTime={article.publishedAt}>{article.publishedAt}</time>
          <span>·</span>
          <span>{article.readingTimeMinutes} min read</span>
        </div>

        <h1 className="font-editorial mt-5 text-4xl leading-tight font-normal tracking-tight text-[var(--color-ivory)] sm:text-5xl">
          {article.title}
        </h1>
        <p className="mt-4 text-lg leading-relaxed text-[var(--color-ivory-muted)]">
          {article.subtitle}
        </p>

        <div className="mt-8 border-l-2 border-[var(--color-brass)] bg-[var(--color-surface)] p-5">
          <p className="font-mono text-[10px] tracking-[0.18em] text-[var(--color-brass)] uppercase">
            Abstract
          </p>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
            {article.abstract}
          </p>
        </div>
      </header>

      <div className="mt-12 space-y-12">
        {article.sections.map((section) => (
          <section key={section.heading}>
            <h2 className="font-editorial text-2xl font-normal text-[var(--color-ivory)] sm:text-3xl">
              {section.heading}
            </h2>
            <div className="mt-4 space-y-4 text-base leading-relaxed text-[var(--color-ivory-muted)]">
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph.slice(0, 40)}>{paragraph}</p>
              ))}
            </div>
          </section>
        ))}
      </div>

      <section className="mt-16 border-t border-[var(--color-rule)] pt-10">
        <h2 className="font-mono text-xs tracking-[0.18em] text-[var(--color-brass)] uppercase">
          References &amp; Primary Sources
        </h2>
        <ul className="mt-5 space-y-4">
          {article.references.map((ref) => (
            <li
              key={ref.url}
              className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-4"
            >
              <a
                href={ref.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--color-ivory)] hover:text-[var(--color-brass)]"
              >
                <span>{ref.label}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <p className="mt-1 text-xs text-[var(--color-ivory-muted)]">{ref.note}</p>
            </li>
          ))}
        </ul>

        {article.relatedProjectSlug ? (
          <div className="mt-8 border border-[var(--color-rule)] bg-[var(--color-surface-elevated)] p-6">
            <p className="font-mono text-[11px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
              Related Shipped System
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
              <p className="text-sm text-[var(--color-ivory)]">
                Explore the full architectural case study behind this investigation.
              </p>
              <Link
                href={`/projects/${article.relatedProjectSlug}`}
                className="inline-flex items-center gap-1.5 font-mono text-xs tracking-[0.12em] text-[var(--color-brass)] uppercase hover:underline"
              >
                <span>View Case Study →</span>
              </Link>
            </div>
          </div>
        ) : null}
      </section>
    </article>
  );
}

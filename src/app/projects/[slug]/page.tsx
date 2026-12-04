import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  ExternalLink,
  ShieldAlert,
} from "lucide-react";
import { InteractiveArchitecture } from "@/components/interactive-architecture";
import { ScreenshotShowcase } from "@/components/screenshot-showcase";
import { StatusBadge } from "@/components/status-badge";
import { getAllProjects, getProjectBySlug } from "@/lib/content";
import { getSiteUrl, SITE_CONFIG } from "@/lib/site";

export async function generateStaticParams() {
  const projects = await getAllProjects();
  return projects.map((project) => ({ slug: project.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) {
    return { title: "Project Not Found" };
  }

  return {
    title: `${project.name} — ${project.tagline}`,
    description: project.summary,
    alternates: { canonical: `/projects/${project.slug}` },
    openGraph: {
      title: `${project.name} | ${SITE_CONFIG.name}`,
      description: project.summary,
      url: `/projects/${project.slug}`,
      images: project.screenshots[0]
        ? [
            {
              url: project.screenshots[0].src,
              width: project.screenshots[0].width,
              height: project.screenshots[0].height,
              alt: project.screenshots[0].alt,
            },
          ]
        : undefined,
    },
  };
}

export default async function ProjectCaseStudyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) {
    notFound();
  }

  const siteUrl = getSiteUrl();
  const softwareJsonLd = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: project.name,
    description: project.summary,
    url: project.links.liveApp ?? `${siteUrl}/projects/${project.slug}`,
    datePublished: project.releaseDate,
    creator: {
      "@type": "Organization",
      name: SITE_CONFIG.name,
      url: siteUrl,
    },
  };

  return (
    <article className="mx-auto max-w-6xl px-6 py-14 md:py-20">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(softwareJsonLd) }}
      />

      <Link
        href="/projects"
        className="inline-flex items-center gap-2 font-mono text-xs text-[var(--color-ivory-muted)] transition-colors hover:text-[var(--color-ivory)]"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Back to Projects</span>
      </Link>

      {/* CASE STUDY HEADER */}
      <header className="mt-8 border-b border-[var(--color-rule)] pb-12">
        <div className="flex flex-wrap items-center gap-3">
          <StatusBadge status={project.status} label={project.statusDetail} />
          {project.classification ? (
            <span className="border border-[color:rgba(212,163,106,0.3)] px-2.5 py-1 font-mono text-[11px] text-[var(--color-brass)] uppercase">
              {project.classification}
            </span>
          ) : null}
          {project.categories.map((cat) => (
            <span
              key={cat}
              className="border border-[var(--color-rule)] px-2.5 py-1 font-mono text-[11px] text-[var(--color-ivory-muted)]"
            >
              {cat}
            </span>
          ))}
        </div>

        <h1 className="font-editorial mt-6 text-4xl font-normal tracking-tight text-[var(--color-ivory)] sm:text-6xl">
          {project.name}
        </h1>
        <p className="mt-3 font-mono text-sm tracking-[0.12em] text-[var(--color-brass)] uppercase">
          {project.tagline}
        </p>
        <p className="mt-5 max-w-3xl text-base leading-relaxed text-[var(--color-ivory-muted)] sm:text-lg">
          {project.summary}
        </p>

        {/* METADATA STRIP */}
        <dl className="mt-8 grid gap-px border border-[var(--color-rule)] bg-[var(--color-rule)] sm:grid-cols-2 lg:grid-cols-4">
          <div className="bg-[var(--color-surface)] p-4">
            <dt className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
              Milestone Date
            </dt>
            <dd className="mt-1.5 font-mono text-sm text-[var(--color-ivory)] tabular-nums-clean">
              {project.releaseDate}
            </dd>
          </div>
          {project.competition ? (
            <>
              <div className="bg-[var(--color-surface)] p-4">
                <dt className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
                  Program / Competition
                </dt>
                <dd className="mt-1.5 text-sm text-[var(--color-ivory)]">
                  {project.competition.name}
                </dd>
                {project.competition.organizer ? (
                  <dd className="mt-0.5 text-xs text-[var(--color-ivory-subtle)]">
                    {project.competition.organizer}
                  </dd>
                ) : null}
              </div>
              <div className="bg-[var(--color-surface)] p-4">
                <dt className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
                  Track
                </dt>
                <dd className="mt-1.5 text-sm text-[var(--color-ivory)]">
                  {project.competition.track}
                </dd>
              </div>
            </>
          ) : null}
          <div className="bg-[var(--color-surface)] p-4">
            <dt className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
              Status Record
            </dt>
            <dd className="mt-1.5 text-sm text-[var(--color-ivory)]">
              {project.competition?.resultStatus ?? project.statusDetail}
            </dd>
          </div>
        </dl>

        {/* ACTION LINKS */}
        <div className="mt-8 flex flex-wrap items-center gap-3">
          {project.links.liveApp ? (
            <a
              href={project.links.liveApp}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 bg-[var(--color-ivory)] px-5 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90"
            >
              <span>Launch Live Application</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
          {project.links.github ? (
            <a
              href={project.links.github}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 border border-[var(--color-rule-strong)] px-5 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-ivory)] uppercase transition-colors hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
            >
              <span>GitHub Repository</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
          {project.links.verificationDoc ? (
            <a
              href={project.links.verificationDoc}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 border border-[var(--color-rule)] px-4 py-3 text-xs text-[var(--color-ivory-muted)] transition-colors hover:border-[var(--color-rule-strong)] hover:text-[var(--color-ivory)]"
            >
              <span>VERIFICATION.md</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
          {project.links.announcement ? (
            <a
              href={project.links.announcement}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 border border-[var(--color-rule)] px-4 py-3 text-xs text-[var(--color-ivory-muted)] transition-colors hover:border-[var(--color-rule-strong)] hover:text-[var(--color-ivory)]"
            >
              <span>Launch Post on X</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      </header>

      {/* BOUNDARY / PRODUCTION NOTICE */}
      <section
        aria-label="Scope and verification boundary notice"
        className="mt-10 border border-[color:rgba(217,155,82,0.35)] bg-[color:rgba(217,155,82,0.06)] p-6"
      >
        <div className="flex items-start gap-3.5">
          <AlertTriangle
            className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-amber)]"
            aria-hidden="true"
          />
          <div>
            <h2 className="font-mono text-xs tracking-[0.16em] text-[var(--color-amber)] uppercase">
              Verified Scope &amp; Status Boundary
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-ivory)]">
              {project.simulationBoundaryNotice}
            </p>
          </div>
        </div>
      </section>

      {/* VERIFIED OUTCOMES & METRICS STRIP */}
      {project.outcomesAndMetrics && project.outcomesAndMetrics.length > 0 ? (
        <section className="mt-10 grid gap-px border border-[var(--color-rule)] bg-[var(--color-rule)] sm:grid-cols-2 lg:grid-cols-4">
          {project.outcomesAndMetrics.map((metric) => (
            <div key={metric.label} className="bg-[var(--color-surface)] p-5">
              <p className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
                {metric.label}
              </p>
              <p className="font-editorial mt-2 text-3xl text-[var(--color-ivory)] tabular-nums-clean">
                {metric.value}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                {metric.note}
              </p>
            </div>
          ))}
        </section>
      ) : null}

      {/* PROBLEM, TARGET USERS & SOLUTION */}
      <section className="mt-16 grid gap-12 border-b border-[var(--color-rule)] pb-16 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
            01 / Problem &amp; Target Audience
          </p>
          <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)]">
            Defining the operational friction clearly.
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
            {project.problem}
          </p>

          <h3 className="mt-8 font-mono text-[11px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
            Target Users (Not Existing Paying Customers)
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm text-[var(--color-ivory-muted)]">
            {project.targetUsers.map((user) => (
              <li key={user} className="flex items-start gap-2.5">
                <span
                  className="mt-2 h-1 w-1 shrink-0 rounded-full bg-[var(--color-brass)]"
                  aria-hidden="true"
                />
                <span>{user}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7">
          <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
            02 / Solution
          </p>
          <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)]">
            How the system addresses the problem.
          </h2>
          <ol className="mt-6 space-y-4">
            {project.solution.map((step, index) => (
              <li
                key={step}
                className="flex gap-4 border border-[var(--color-rule)] bg-[var(--color-surface)] p-5"
              >
                <span className="font-mono text-xs text-[var(--color-brass)]">
                  0{index + 1}
                </span>
                <p className="text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                  {step}
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* PRODUCT SCREENSHOTS OR HONEST IN-PRODUCTION MEDIA GATE */}
      <section id="screenshots" className="mt-16 border-b border-[var(--color-rule)] pb-16">
        <div className="mb-8 max-w-2xl">
          <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
            03 / Visual Evidence &amp; Product Captures
          </p>
          <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)]">
            {project.screenshots.length > 0
              ? "Genuine deployed captures from the repository."
              : "Production visuals pending completion review."}
          </h2>
        </div>

        {project.screenshots.length > 0 ? (
          <ScreenshotShowcase screenshots={project.screenshots} />
        ) : (
          <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-8 text-sm text-[var(--color-ivory-muted)]">
            <p className="font-mono text-xs tracking-[0.14em] text-[var(--color-amber)] uppercase">
              No Fabricated Mockups
            </p>
            <p className="mt-2 max-w-2xl leading-relaxed">
              BVILDER LABS only publishes verified captures from completed builds or
              reviewed production renders. Visual frames and the finished film for{" "}
              <strong className="text-[var(--color-ivory)]">{project.name}</strong> will
              be published here once active production and verification conclude.
            </p>
          </div>
        )}
      </section>

      {/* DEMO VIDEO */}
      {project.links.youtubeEmbedId ? (
        <section id="demo-video" className="mt-16 border-b border-[var(--color-rule)] pb-16">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
                04 / Product Demo Video
              </p>
              <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)]">
                Walkthrough &amp; Demonstration
              </h2>
            </div>
            {project.links.demoVideo ? (
              <a
                href={project.links.demoVideo}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--color-ivory-muted)] hover:text-[var(--color-brass)]"
              >
                <span>Open on YouTube</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>

          <div className="mt-8 overflow-hidden border border-[var(--color-rule)] bg-[var(--color-surface)]">
            <div className="aspect-video w-full">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${project.links.youtubeEmbedId}`}
                title={`${project.name} Product Demo Video`}
                loading="lazy"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full border-0"
              />
            </div>
          </div>
        </section>
      ) : null}

      {/* INTERACTIVE SYSTEM ARCHITECTURE & STACK */}
      <section className="mt-16 border-b border-[var(--color-rule)] pb-16">
        <div className="mb-8 max-w-3xl">
          <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
            05 / Interactive System Architecture &amp; Stack
          </p>
          <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)]">
            Inspect modules, data flows, and trust boundaries.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
            {project.architecture.overview}
          </p>
        </div>

        <InteractiveArchitecture layers={project.architecture.layers} />

        <div className="mt-10">
          <h3 className="font-mono text-xs tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
            Technologies &amp; Capabilities
          </h3>
          <div className="mt-4 grid gap-px border border-[var(--color-rule)] bg-[var(--color-rule)] sm:grid-cols-2 lg:grid-cols-3">
            {project.technologies.map((tech) => (
              <div key={tech.name} className="bg-[var(--color-canvas)] p-5">
                <p className="font-mono text-xs font-medium text-[var(--color-ivory)]">
                  {tech.name}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                  {tech.role}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* ENGINEERING DECISIONS & CHALLENGES */}
        {(project.engineeringDecisions?.length || project.challengesAndLessons?.length) ? (
          <div className="mt-12 grid gap-8 lg:grid-cols-12">
            {project.engineeringDecisions && project.engineeringDecisions.length > 0 ? (
              <div className="lg:col-span-7">
                <h3 className="font-mono text-xs tracking-[0.16em] text-[var(--color-brass)] uppercase">
                  Key Engineering &amp; Product Decisions
                </h3>
                <div className="mt-4 space-y-3">
                  {project.engineeringDecisions.map((item) => (
                    <div
                      key={item.decision}
                      className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-5"
                    >
                      <p className="text-sm font-medium text-[var(--color-ivory)]">
                        {item.decision}
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                        {item.rationale}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="space-y-6 lg:col-span-5">
              {project.challengesAndLessons && project.challengesAndLessons.length > 0 ? (
                <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-5">
                  <h3 className="font-mono text-xs tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
                    Challenges &amp; Lessons Learned
                  </h3>
                  <ul className="mt-4 space-y-3 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                    {project.challengesAndLessons.map((lesson) => (
                      <li key={lesson}>— {lesson}</li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {project.distributionStrategy ? (
                <div className="border border-[var(--color-rule)] bg-[var(--color-canvas)] p-5">
                  <div className="flex items-center gap-2 text-[var(--color-brass)]">
                    <Compass className="h-4 w-4" aria-hidden="true" />
                    <h3 className="font-mono text-xs tracking-[0.16em] uppercase">
                      Distribution &amp; Validation Strategy
                    </h3>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                    {project.distributionStrategy}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>

      {/* TECHNICAL VERIFICATION */}
      <section className="mt-16 border-b border-[var(--color-rule)] pb-16">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
              06 / Technical Verification
            </p>
            <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)]">
              Documented engineering evidence.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
              {project.verification.summary}
            </p>
          </div>

          {project.links.verificationDoc ? (
            <a
              href={project.links.verificationDoc}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 border border-[var(--color-rule-strong)] px-4 py-2 font-mono text-xs text-[var(--color-ivory)] hover:border-[var(--color-brass)]"
            >
              <span>Inspect docs/VERIFICATION.md</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </div>

        {/* Mobile stacked verification view (zero horizontal clipping on narrow screens) */}
        <div className="mt-8 space-y-3 md:hidden">
          {project.verification.items.map((item) => (
            <div
              key={item.boundary}
              className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-[var(--color-ivory)]">
                  {item.boundary}
                </p>
                <StatusBadge status={item.status} />
              </div>
              <p className="mt-3 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                {item.evidence}
              </p>
              {item.evidenceUrl ? (
                <a
                  href={item.evidenceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2.5 inline-flex items-center gap-1 font-mono text-[11px] text-[var(--color-brass)] hover:underline"
                >
                  <span>View source record</span>
                  <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                </a>
              ) : null}
            </div>
          ))}
        </div>

        {/* Desktop verification table */}
        <div className="mt-8 hidden overflow-x-auto border border-[var(--color-rule)] md:block">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--color-rule)] bg-[var(--color-surface)] font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory-subtle)] uppercase">
                <th className="px-5 py-3.5 font-normal">Boundary</th>
                <th className="px-5 py-3.5 font-normal">Status</th>
                <th className="px-5 py-3.5 font-normal">Observed Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-rule)] bg-[var(--color-canvas)]">
              {project.verification.items.map((item) => (
                <tr key={item.boundary}>
                  <td className="px-5 py-4 align-top font-medium text-[var(--color-ivory)]">
                    {item.boundary}
                  </td>
                  <td className="px-5 py-4 align-top">
                    <StatusBadge status={item.status} />
                  </td>
                  <td className="px-5 py-4 align-top text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                    <p>{item.evidence}</p>
                    {item.evidenceUrl ? (
                      <a
                        href={item.evidenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 font-mono text-[11px] text-[var(--color-brass)] hover:underline"
                      >
                        <span>View source record</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* DEVELOPMENT TIMELINE */}
      <section className="mt-16 border-b border-[var(--color-rule)] pb-16">
        <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
          07 / Development Timeline
        </p>
        <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)]">
          Verified build chronology.
        </h2>

        <ol className="mt-8 space-y-6 border-l border-[var(--color-rule-strong)] pl-6">
          {project.timeline.map((step) => (
            <li key={`${step.date}-${step.milestone}`} className="relative">
              <span
                aria-hidden="true"
                className="absolute top-1.5 -left-[29px] h-2.5 w-2.5 rounded-full border border-[var(--color-brass)] bg-[var(--color-canvas)]"
              />
              <time
                dateTime={step.date}
                className="font-mono text-xs text-[var(--color-brass)]"
              >
                {step.date}
              </time>
              <h3 className="mt-1 text-base font-medium text-[var(--color-ivory)]">
                {step.milestone}
              </h3>
              <p className="mt-1.5 max-w-3xl text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                {step.details}
              </p>
            </li>
          ))}
        </ol>
      </section>

      {/* LIMITATIONS, NON-CLAIMS & FUTURE PLANS */}
      <section className="mt-16 grid gap-8 lg:grid-cols-2">
        <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-6 sm:p-8">
          <div className="flex items-center gap-2.5 text-[var(--color-amber)]">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            <p className="font-mono text-[11px] tracking-[0.18em] uppercase">
              08 / Current Limitations &amp; Explicit Non-Claims
            </p>
          </div>
          <h2 className="font-editorial mt-3 text-2xl font-normal text-[var(--color-ivory)]">
            What {project.name} does not claim today.
          </h2>

          <ul className="mt-5 space-y-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
            {project.nonClaims.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <span
                  className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-rust)]"
                  aria-hidden="true"
                />
                <span className="text-[var(--color-ivory)]">{item}</span>
              </li>
            ))}
          </ul>

          <h3 className="mt-7 border-t border-[var(--color-rule)] pt-5 font-mono text-[11px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
            Technical Scope Boundaries
          </h3>
          <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
            {project.limitations.map((item) => (
              <li key={item}>— {item}</li>
            ))}
          </ul>
        </div>

        <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-6 sm:p-8">
          <div className="flex items-center gap-2.5 text-[var(--color-sage)]">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <p className="font-mono text-[11px] tracking-[0.18em] uppercase">
              09 / Future Development Roadmap
            </p>
          </div>
          <h2 className="font-editorial mt-3 text-2xl font-normal text-[var(--color-ivory)]">
            Next verification milestones.
          </h2>

          <ol className="mt-5 space-y-3.5 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
            {project.futurePlans.map((plan, idx) => (
              <li key={plan} className="flex items-start gap-3">
                <span className="font-mono text-xs text-[var(--color-brass)]">
                  0{idx + 1}
                </span>
                <span>{plan}</span>
              </li>
            ))}
          </ol>

          <div className="mt-8 border-t border-[var(--color-rule)] pt-6">
            <p className="text-xs text-[var(--color-ivory-muted)]">
              Interested in collaborating, reviewing the work, or discussing a pilot?
            </p>
            <Link
              href="/contact"
              className="mt-4 inline-flex items-center gap-2 bg-[var(--color-ivory)] px-5 py-2.5 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90"
            >
              <span>Contact BVILDER LABS</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </article>
  );
}

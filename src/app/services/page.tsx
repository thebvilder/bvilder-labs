import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Services — BVILDER LABS",
  description:
    "Institutional engineering and advisory capabilities across financial and compliance systems, operational security, AI software, and technical product films.",
  alternates: { canonical: "/services" },
};

const CAPABILITIES = [
  {
    index: "01",
    practice: "Financial & Compliance Systems",
    title: "Risk Intelligence, Treasury & Regulatory Workflows",
    summary:
      "We design and build deterministic financial infrastructure, read-only treasury monitoring, and structured KYB/AML compliance workflows engineered for regulated institutions and high-velocity finance teams.",
    scope: [
      "KYB, AML & automated compliance review workflows",
      "Read-only treasury risk and obligation protection systems",
      "Deterministic audit trails and human-in-the-loop approval gates",
      "Strict non-custodial architecture with verifiable test evidence",
    ],
  },
  {
    index: "02",
    practice: "Operational Security & Trust",
    title: "Payment-Workflow Controls & Defensive Architecture",
    summary:
      "We help finance, operations, and leadership teams harden high-risk communication and payment-change workflows against business email compromise, impersonation, and unauthorized record mutations.",
    scope: [
      "Domain authentication and mail-trust posture assessments",
      "Vendor and payment-change bypass workflow audits",
      "Fail-closed authentication, role separation & policy boundaries",
      "Private executive readiness briefings and hardening roadmaps",
    ],
  },
  {
    index: "03",
    practice: "Applied AI & Production Software",
    title: "Deterministic Cores, Bounded AI & Edge Systems",
    summary:
      "We take critical software systems from initial concept to resilient production — separating verifiable deterministic logic from bounded AI layers on fast, low-overhead edge infrastructure.",
    scope: [
      "High-craft web platforms engineered for instant load and mobile fluidity",
      "Bounded AI agents with strict policy guardrails and graceful fallbacks",
      "Isolated PostgreSQL architectures, edge APIs & automated CI gates",
      "Rapid venture prototypes built to transition cleanly into production",
    ],
  },
  {
    index: "04",
    practice: "Creative Studio & Product Film",
    title: "Technical Storytelling & Editorial Launch Films",
    summary:
      "We produce disciplined, high-craft technical product films and visual identities that explain complex software clearly — combining real product evidence with bespoke motion direction.",
    scope: [
      "Editorial 1080p product launch films built on deterministic timelines",
      "Visual identity systems and architectural web direction",
      "Claim-to-evidence storyboards rooted in live product behavior",
      "Broadcast-ready audio mastering, pacing review & social cuts",
    ],
  },
] as const;

export default function ServicesPage() {
  return (
    <div className="studio-stage-enter mx-auto max-w-5xl px-6 py-20 md:py-28">
      <header className="max-w-3xl border-b border-[var(--color-rule)] pb-14">
        <p className="inline-flex items-center gap-2.5 font-mono text-[11px] tracking-[0.22em] text-[var(--color-brass)] uppercase">
          <span className="studio-diamond" aria-hidden="true" />
          <span>BVILDER LABS · Capabilities</span>
        </p>
        <h1 className="font-editorial mt-5 text-4xl leading-[1.06] font-normal tracking-tight text-[var(--color-ivory)] sm:text-6xl">
          What we build and how organizations work with us.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-[1.7] text-[var(--color-ivory-muted)] sm:text-lg">
          BVILDER LABS partners with companies, founders, and institutions to design,
          audit, and ship critical technology systems. Every engagement begins with a
          private consultation to align on objectives, technical scope, and boundaries.
        </p>
      </header>

      <section aria-label="Company capabilities" className="divide-y divide-[var(--color-rule)]">
        {CAPABILITIES.map((item) => (
          <article key={item.index} className="py-14 md:py-16">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tracking-[0.16em] uppercase">
                  <span className="text-[var(--color-brass)]">{item.index}</span>
                  <span className="text-[var(--color-ivory-subtle)]">·</span>
                  <span className="text-[var(--color-ivory-subtle)]">
                    {item.practice}
                  </span>
                </div>

                <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)] sm:text-4xl">
                  {item.title}
                </h2>

                <p className="mt-4 text-base leading-[1.75] text-[var(--color-ivory-muted)]">
                  {item.summary}
                </p>

                <div className="mt-8">
                  <Link
                    href="/contact"
                    className="studio-tactile inline-flex min-h-[46px] items-center gap-2 border border-[var(--color-rule-strong)] px-5 py-3 font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory)] uppercase hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
                  >
                    <span>Request a Consultation</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>

              <div className="border-t border-[var(--color-rule)] pt-6 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
                <p className="font-mono text-[10px] tracking-[0.18em] text-[var(--color-ivory-subtle)] uppercase">
                  Focus Areas
                </p>
                <ul className="mt-4 space-y-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                  {item.scope.map((line) => (
                    <li key={line} className="flex items-start gap-2.5">
                      <span
                        className="mt-2 inline-block h-1 w-1 shrink-0 rounded-full bg-[var(--color-brass)]"
                        aria-hidden="true"
                      />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </article>
        ))}
      </section>

      <section className="mt-6 border-t border-[var(--color-rule)] pt-14">
        <div className="studio-frame grid gap-8 border border-[var(--color-rule-strong)] bg-[var(--color-surface)] p-7 sm:p-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-8">
            <p className="font-mono text-[11px] tracking-[0.18em] text-[var(--color-brass)] uppercase">
              Private Consultations
            </p>
            <h2 className="font-editorial mt-3 text-2xl font-normal text-[var(--color-ivory)] sm:text-3xl">
              Begin with a direct conversation.
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
              All consultations, demonstrations, and commercial proposals are conducted
              privately. Reach out with a brief overview of what your organization is
              working on, and our team will respond directly.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
            <Link
              href="/contact"
              className="studio-tactile inline-flex min-h-[48px] items-center gap-2 bg-[var(--color-ivory)] px-6 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase hover:opacity-90"
            >
              <span>Request a Consultation</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

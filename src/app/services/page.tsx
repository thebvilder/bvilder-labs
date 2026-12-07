import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ShieldCheck } from "lucide-react";
import { SITE_CONFIG } from "@/lib/site";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Services — Built by BVILDER LABS",
  description:
    "Fixed-scope security readiness reviews, deterministic engineering sprints, financial risk prototypes, and 1080p editorial product films by BVILDER LABS.",
  alternates: { canonical: "/services" },
};

const SERVICES = [
  {
    index: "01",
    category: "Airlock Security Practice",
    title: "Email Fraud Readiness Review",
    price: "$500 flat fee",
    accent: true,
    summary:
      "A fixed-scope diagnostic for finance and operations teams assessing vendor bank-change hijack risk, SPF/DKIM/DMARC gaps, and mailbox-rule bypass paths — with zero live credential sharing.",
    deliverables: [
      "Public domain mail-auth posture audit (SPF, DKIM, DMARC)",
      "Redacted supplier-change workflow bypass map",
      "Mailbox rule & delegate persistence checklist",
      "Executive scorecard & 7-day hardening plan",
    ],
    boundary: "Built by BVILDER LABS · Zero live mailbox access · Includes fictional sample report",
    href: "/security-review",
    cta: "Inspect Full $500 Review",
    external: false,
  },
  {
    index: "02",
    category: "Venture Engineering",
    title: "Production Web & Autonomous Systems Sprint",
    price: "Fixed-scope sprint",
    accent: false,
    summary:
      "Rapid design and delivery of edge-fast Next.js platforms, deterministic risk cores, bounded AI workflows, and isolated Cloudflare Workers + Neon PostgreSQL APIs.",
    deliverables: [
      "Deterministic core logic separated cleanly from bounded AI",
      "0 ms static edge delivery with strict CSP & HSTS headers",
      "Automated test suite & verifiable deployment rollback",
      "Complete handover documentation & clean source ownership",
    ],
    boundary: "Zero bloated dependencies · Reproducible CI & bundle budgets enforced",
    href: "/contact",
    cta: "Scope an Engineering Sprint",
    external: false,
  },
  {
    index: "03",
    category: "Creative Studio",
    title: "Technical Product Films & Motion Direction",
    price: "Fixed-scope cut",
    accent: false,
    summary:
      "Editorial 1080p launch films built in Remotion that prove real running software at feed scale — engineered for product launches, enterprise demos, and ecosystem grants.",
    deliverables: [
      "Claim-to-evidence map & 3 style frames before full animation",
      "Deterministic Remotion timeline with custom editorial motion",
      "1080p H.264 + 48 kHz mastered audio & synced captions",
      "Scored against our 100-point BVILDER LABS release rubric",
    ],
    boundary: "Real system recordings only · Zero fabricated metrics or results",
    href: "/contact",
    cta: "Commission a Product Film",
    external: false,
  },
  {
    index: "04",
    category: "Financial & Ecosystem Systems",
    title: "Treasury Risk, Compliance & Solana B2B Prototypes",
    price: "Scoped pilot",
    accent: false,
    summary:
      "Read-only treasury monitoring, KYB/AML compliance workflows, and legitimate B2B Solana / Web3 infrastructure, launch websites, and read-only analytics prototypes.",
    deliverables: [
      "Read-only wallet, obligation, or compliance risk modeling",
      "Interactive synthetic demonstration before live integration",
      "Explicit custody boundaries & fail-closed API controls",
      "B2B infrastructure & creative builds only (zero speculative trading)",
    ],
    boundary: "Read-only architecture · Never custodies or moves client funds",
    href: SITE_CONFIG.demos.syntheticSuite,
    cta: "Inspect Live Synthetic Demo",
    external: true,
  },
] as const;

export default function ServicesPage() {
  return (
    <div className="studio-stage-enter mx-auto max-w-5xl px-6 py-20 md:py-28">
      {/* HEADER */}
      <header className="max-w-3xl border-b border-[var(--color-rule)] pb-14">
        <p className="inline-flex items-center gap-2.5 font-mono text-[11px] tracking-[0.22em] text-[var(--color-brass)] uppercase">
          <span className="studio-diamond" aria-hidden="true" />
          <span>BVILDER LABS · Services</span>
        </p>
        <h1 className="font-editorial mt-5 text-4xl leading-[1.06] font-normal tracking-tight text-[var(--color-ivory)] sm:text-6xl">
          Fixed-scope work built with the same rigor as our own products.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-[1.7] text-[var(--color-ivory-muted)] sm:text-lg">
          Every engagement ships with written deliverables, verifiable proof, and explicit
          boundaries before work begins — no bloated retainers, no vague pitch decks.
        </p>
      </header>

      {/* SERVICES CATALOG */}
      <section aria-label="Studio services" className="divide-y divide-[var(--color-rule)]">
        {SERVICES.map((service) => (
          <article key={service.index} className="py-14 md:py-16">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tracking-[0.16em] uppercase">
                  <span className="text-[var(--color-brass)]">{service.index}</span>
                  <span className="text-[var(--color-ivory-subtle)]">·</span>
                  <span className="text-[var(--color-ivory-subtle)]">
                    {service.category}
                  </span>
                </div>

                <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)] sm:text-4xl">
                  {service.title}
                </h2>

                <p className="mt-4 text-base leading-[1.75] text-[var(--color-ivory-muted)]">
                  {service.summary}
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  {service.external ? (
                    <a
                      href={service.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="studio-tactile inline-flex min-h-[46px] items-center gap-2 border border-[var(--color-rule-strong)] px-5 py-3 font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory)] uppercase hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
                    >
                      <span>{service.cta}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  ) : (
                    <Link
                      href={service.href}
                      className={`studio-tactile inline-flex min-h-[46px] items-center gap-2 px-5 py-3 text-xs font-medium tracking-[0.14em] uppercase ${
                        service.accent
                          ? "bg-[var(--color-ivory)] text-[var(--color-canvas)] hover:opacity-90"
                          : "border border-[var(--color-rule-strong)] text-[var(--color-ivory)] hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
                      }`}
                    >
                      <span>{service.cta}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  )}

                  <span className="font-mono text-xs text-[var(--color-brass)]">
                    {service.price}
                  </span>
                </div>
              </div>

              <div className="border-t border-[var(--color-rule)] pt-6 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
                <p className="font-mono text-[10px] tracking-[0.18em] text-[var(--color-ivory-subtle)] uppercase">
                  Included Deliverables
                </p>
                <ul className="mt-4 space-y-2.5 text-sm text-[var(--color-ivory-muted)]">
                  {service.deliverables.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <span
                        className="mt-2 inline-block h-1 w-1 shrink-0 rounded-full bg-[var(--color-brass)]"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <p className="mt-6 border-t border-[var(--color-rule)] pt-4 font-mono text-[11px] leading-relaxed text-[var(--color-sage)]">
                  {service.boundary}
                </p>
              </div>
            </div>
          </article>
        ))}
      </section>

      {/* CLOSING ENGAGEMENT BAND */}
      <section className="mt-6 border-t border-[var(--color-rule)] pt-14">
        <div className="studio-frame grid gap-8 border border-[var(--color-rule-strong)] bg-[var(--color-surface)] p-7 sm:p-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-8">
            <div className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.18em] text-[var(--color-brass)] uppercase">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Direct Studio Intake</span>
            </div>
            <h2 className="font-editorial mt-3 text-2xl font-normal text-[var(--color-ivory)] sm:text-3xl">
              Not sure which engagement fits?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
              Send a short note describing the problem you need solved. We respond with a
              clear scope, timeline, and honest boundaries before anything starts.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 lg:col-span-4 lg:justify-end">
            <Link
              href="/contact"
              className="studio-tactile inline-flex min-h-[48px] items-center gap-2 bg-[var(--color-ivory)] px-6 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase hover:opacity-90"
            >
              <span>Contact Studio</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

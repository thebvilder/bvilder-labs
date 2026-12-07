"use client";

import Link from "next/link";
import { ArrowRight, ArrowUpRight, ShieldAlert, Cpu, Layers, Film } from "lucide-react";
import { useState } from "react";
import { SITE_CONFIG } from "@/lib/site";

interface PipelineStage {
  index: string;
  id: string;
  label: string;
  question: string;
  action: string;
  artifact: string;
  verification: string;
  boundary: string;
}

const STUDIO_PIPELINE: readonly PipelineStage[] = [
  {
    index: "01",
    id: "discover",
    label: "Discover",
    question: "Where is an expensive operational failure hiding?",
    action:
      "We map concrete failure modes across finance, email security, compliance, and software workflows before writing a single line of product code.",
    artifact: "Problem brief + verified buyer profile + failure-mode taxonomy",
    verification: "Must name the exact actor, loss mechanism, and bypass path",
    boundary: "Zero speculative hype · Zero built-in-search-of-a-problem prototypes",
  },
  {
    index: "02",
    id: "validate",
    label: "Validate",
    question: "Will a real operator trust and pay for the fix?",
    action:
      "Commercial research runs alongside engineering: pricing, readiness reviews, and synthetic demonstrations are prepared before full scale-out.",
    artifact: "Fixed-scope offer ($500 review / scoped sprint) + interactive demo",
    verification: "Publicly inspectable synthetic walkthrough with explicit assumptions",
    boundary: "Zero fabricated testimonials · Zero inflated traction claims",
  },
  {
    index: "03",
    id: "build",
    label: "Build",
    question: "What is the smallest deterministic core that solves it?",
    action:
      "Critical math, access controls, and policy holds live in deterministic code. AI operates strictly inside bounded reasoning layers with graceful fallbacks.",
    artifact: "Next.js / Cloudflare Workers / Neon PostgreSQL / Python stdlib cores",
    verification: "Zero-bloat static edge delivery + least-privilege runtime DB roles",
    boundary: "No LLM arithmetic on balances · Fail-closed auth & rate limits",
  },
  {
    index: "04",
    id: "verify",
    label: "Verify",
    question: "What actually passed under adversarial conditions?",
    action:
      "Every shipped system carries automated test suites, concurrency checks, header/CSP audits, and an explicit claim-to-evidence ledger.",
    artifact: "Treasury Guard (93/93 tests) · BVILDER LABS (89/89 tests) · Airlock suite",
    verification: "Automated CI, live route probes, and bundle-budget enforcement",
    boundary: "Simulated fixtures are always separated from live environments",
  },
  {
    index: "05",
    id: "ship",
    label: "Ship",
    question: "Can someone inspect, test, or engage with it today?",
    action:
      "Products deploy with public documentation, real recordings, instant rollback versions, and direct engagement paths for teams ready to adopt them.",
    artifact: "Live URLs, public repositories, 1080p product films, consulting intake",
    verification: "HTTP 200 production checks + verified rollback version recorded",
    boundary: "Public showcase strictly isolated from private operator workspaces",
  },
  {
    index: "06",
    id: "monetize",
    label: "Monetize",
    question: "How does verified work compound into durable revenue?",
    action:
      "We monetize through fixed-scope consulting reviews, engineering sprints, custom autonomous systems, product films, and owned studio software.",
    artifact: "Email Fraud Readiness Review ($500) · Technical Sprints · Owned Products",
    verification: "Clear deliverables, written exclusions, and founder-governed approvals",
    boundary: "No custody of client funds · No unauthorized access to live mailboxes",
  },
] as const;

const STUDIO_OFFERINGS = [
  {
    code: "AIRLOCK SECURITY PRACTICE",
    badge: "$500 Flat Fee",
    badgeTone: "brass",
    title: "Email Fraud Readiness Review",
    summary:
      "Fixed-scope diagnostic for finance and operations teams assessing vendor-change hijack risk, SPF/DKIM/DMARC gaps, and mailbox-rule bypass paths — without sharing live credentials.",
    proof: "Built by BVILDER LABS · Includes fictional sample report & 7-day hardening plan",
    href: "/security-review",
    cta: "Inspect $500 Review",
    external: false,
    icon: ShieldAlert,
  },
  {
    code: "FINANCIAL & COMPLIANCE SYSTEMS",
    badge: "Live Demos",
    badgeTone: "sage",
    title: "Treasury Risk & Compliance Engines",
    summary:
      "Read-only Solana treasury protection (Treasury Guard, 93/93 tests) plus hosted synthetic demonstrations for KYB/AML financial compliance and industrial verification workflows.",
    proof: "Live production app + 3-tab hosted synthetic demonstration suite",
    href: SITE_CONFIG.demos.syntheticSuite,
    cta: "Open Live Demo Suite",
    external: true,
    icon: Cpu,
  },
  {
    code: "VENTURE ENGINEERING SPRINTS",
    badge: "Fixed Scope",
    badgeTone: "ivory",
    title: "Production Web & Autonomous Systems",
    summary:
      "Rapid design and delivery of edge-fast web platforms, bounded AI assistants, deterministic risk cores, and verifiable APIs on Cloudflare Workers, Vercel, and Neon PostgreSQL.",
    proof: "0 ms static edge serving · Strict CSP/HSTS · Automated verification gates",
    href: "/projects",
    cta: "Inspect Shipped Work",
    external: false,
    icon: Layers,
  },
  {
    code: "CREATIVE STUDIO & PRODUCT FILMS",
    badge: "1080p Remotion",
    badgeTone: "ivory",
    title: "Technical Product Films & Motion Craft",
    summary:
      "Editorial launch films, deterministic Remotion choreography, and clear visual narratives that show real running systems at feed scale — built for launches, grants, and enterprise demos.",
    proof: "100-point release rubric · Verified audio loudness & authentic footage",
    href: "/contact",
    cta: "Commission a Cut",
    external: false,
    icon: Film,
  },
] as const;

export function StudioIdentityConsole() {
  const [activeIndex, setActiveIndex] = useState(0);
  const stage = STUDIO_PIPELINE[activeIndex] ?? STUDIO_PIPELINE[0];

  return (
    <section
      id="what-we-do"
      aria-labelledby="studio-identity-heading"
      className="scroll-mt-16 border-b border-[var(--color-rule)] bg-[var(--color-canvas)]"
    >
      <div className="mx-auto max-w-6xl px-6 py-20 md:py-28">
        {/* CLEAR PLAIN-ENGLISH DEFINITION OF BVILDER LABS */}
        <div className="grid gap-10 border-b border-[var(--color-rule)] pb-14 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2.5 font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
              <span className="studio-diamond" aria-hidden="true" />
              <span>00 / What BVILDER LABS Is</span>
            </div>
            <h2
              id="studio-identity-heading"
              className="font-editorial mt-4 text-3xl leading-[1.08] font-normal tracking-tight text-[var(--color-ivory)] sm:text-5xl"
            >
              An AI-native venture studio that builds, verifies, and ships technology to revenue.
            </h2>
          </div>

          <div className="space-y-4 lg:col-span-5">
            <p className="text-sm leading-relaxed text-[var(--color-ivory-muted)] sm:text-base">
              BVILDER LABS is not a single-niche agency or a conceptual research blog. We
              operate across <strong className="font-medium text-[var(--color-ivory)]">cybersecurity, fintech, applied AI, edge software, and product film</strong>{" "}
              — turning expensive operational problems into working software, live
              demonstrations, and fixed-scope engagements faster than a traditional team.
            </p>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] text-[var(--color-ivory-subtle)]">
              <span className="inline-flex items-center gap-2">
                <span className="studio-beacon inline-block h-1.5 w-1.5 rounded-full bg-[var(--color-sage)]" />
                <span className="text-[var(--color-ivory)]">Owned Products</span>
              </span>
              <span>·</span>
              <span className="text-[var(--color-ivory)]">Fixed-Scope Reviews</span>
              <span>·</span>
              <span className="text-[var(--color-ivory)]">Engineering Sprints</span>
            </div>
          </div>
        </div>

        {/* ANTIBODY-INSPIRED SPATIAL CAUSALITY PIPELINE: DISCOVER -> MONETIZE */}
        <div className="mt-14">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[11px] tracking-[0.18em] text-[var(--color-ivory-subtle)] uppercase">
                Operating Mechanism · Select any stage to inspect evidence &amp; boundaries
              </p>
              <h3 className="font-editorial mt-1.5 text-2xl font-normal text-[var(--color-ivory)] sm:text-3xl">
                How every studio build moves from problem to revenue
              </h3>
            </div>
            <span className="font-mono text-[11px] text-[var(--color-brass)] tabular-nums-clean">
              STAGE {stage.index} / 06 · {stage.label.toUpperCase()}
            </span>
          </div>

          {/* SPATIAL CAUSALITY RAIL WITH GLIDING BRASS DIAMOND */}
          <div className="relative mt-8">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-[18px] right-4 left-4 hidden h-px bg-[var(--color-rule)] md:block"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-[18px] left-4 hidden h-px origin-left bg-[var(--color-brass)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] md:block"
              style={{
                width: "calc(100% - 2rem)",
                transform: `scaleX(${activeIndex / (STUDIO_PIPELINE.length - 1)})`,
              }}
            />

            <div
              role="tablist"
              aria-label="BVILDER LABS Ship to Revenue pipeline"
              className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6 md:gap-3"
            >
              {STUDIO_PIPELINE.map((item, idx) => {
                const isActive = idx === activeIndex;
                const isPast = idx < activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveIndex(idx)}
                    onMouseEnter={() => setActiveIndex(idx)}
                    className={`studio-tactile group relative flex flex-col items-start border px-3.5 py-3 text-left ${
                      isActive
                        ? "border-[var(--color-brass)] bg-[var(--color-surface-elevated)]"
                        : "border-[var(--color-rule)] bg-[var(--color-surface)] hover:border-[var(--color-rule-strong)]"
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span
                        className={`font-mono text-[10px] tracking-[0.16em] tabular-nums-clean ${
                          isActive
                            ? "text-[var(--color-brass)]"
                            : isPast
                              ? "text-[var(--color-ivory)]"
                              : "text-[var(--color-ivory-subtle)]"
                        }`}
                      >
                        {item.index}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`inline-block h-2 w-2 rotate-45 border transition-transform duration-200 ${
                          isActive
                            ? "scale-110 border-[var(--color-brass)] bg-[var(--color-brass)]"
                            : isPast
                              ? "border-[var(--color-brass)] bg-transparent"
                              : "border-[var(--color-rule-strong)] bg-[var(--color-canvas)]"
                        }`}
                      />
                    </div>
                    <span
                      className={`mt-2.5 text-sm font-medium ${
                        isActive
                          ? "text-[var(--color-ivory)]"
                          : "text-[var(--color-ivory-muted)] group-hover:text-[var(--color-ivory)]"
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* SYNCHRONIZED EDITORIAL + DARK EVIDENCE TERMINAL */}
          <div
            key={stage.id}
            role="tabpanel"
            aria-label={`${stage.label} stage details`}
            className="studio-stage-enter studio-frame mt-5 grid border border-[var(--color-rule-strong)] bg-[var(--color-surface)] lg:grid-cols-12"
          >
            <div className="border-b border-[var(--color-rule)] p-6 sm:p-8 lg:col-span-7 lg:border-r lg:border-b-0">
              <p className="font-mono text-[11px] tracking-[0.16em] text-[var(--color-brass)] uppercase">
                Stage {stage.index} · {stage.label}
              </p>
              <h4 className="font-editorial mt-2.5 text-2xl font-normal text-[var(--color-ivory)] sm:text-3xl">
                {stage.question}
              </h4>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)] sm:text-base">
                {stage.action}
              </p>
            </div>

            <div className="bg-[#08090b] p-6 font-mono text-xs sm:p-8 lg:col-span-5">
              <div className="flex items-center justify-between border-b border-[var(--color-rule)] pb-3 text-[10px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
                <span>STAGE RECEIPT</span>
                <span className="text-[var(--color-sage)]">VERIFIED GATE</span>
              </div>
              <dl className="mt-4 space-y-3.5">
                <div>
                  <dt className="text-[10px] tracking-[0.14em] text-[var(--color-ivory-subtle)] uppercase">
                    Primary Output
                  </dt>
                  <dd className="mt-1 leading-relaxed text-[var(--color-ivory)]">
                    {stage.artifact}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] tracking-[0.14em] text-[var(--color-ivory-subtle)] uppercase">
                    Verification Proof
                  </dt>
                  <dd className="mt-1 leading-relaxed text-[var(--color-ivory-muted)]">
                    {stage.verification}
                  </dd>
                </div>
                <div className="border-t border-[var(--color-rule)] pt-3">
                  <dt className="text-[10px] tracking-[0.14em] text-[var(--color-brass)] uppercase">
                    Hard Boundary
                  </dt>
                  <dd className="mt-1 leading-relaxed text-[var(--color-sage)]">
                    {stage.boundary}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        {/* FOUR CONCRETE COMMERCIAL CAPABILITIES & SERVICES */}
        <div className="mt-16">
          <div className="flex flex-col justify-between gap-3 border-b border-[var(--color-rule)] pb-5 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[11px] tracking-[0.18em] text-[var(--color-brass)] uppercase">
                What You Can Inspect or Commission Today
              </p>
              <h3 className="font-editorial mt-1.5 text-2xl font-normal text-[var(--color-ivory)] sm:text-3xl">
                Active Studio Practices &amp; Live Capabilities
              </h3>
            </div>
            <Link
              href="/contact"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--color-ivory-muted)] transition-colors hover:text-[var(--color-ivory)]"
            >
              <span>Direct Inquiry</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-7 grid gap-5 md:grid-cols-2">
            {STUDIO_OFFERINGS.map((item) => {
              const Icon = item.icon;
              const badgeClass =
                item.badgeTone === "brass"
                  ? "border-[var(--color-brass)]/50 bg-[var(--color-brass)]/10 text-[var(--color-brass)]"
                  : item.badgeTone === "sage"
                    ? "border-[var(--color-sage)]/50 bg-[var(--color-sage)]/10 text-[var(--color-sage)]"
                    : "border-[var(--color-rule-strong)] bg-[var(--color-canvas)] text-[var(--color-ivory-muted)]";

              return (
                <article
                  key={item.title}
                  className="studio-frame studio-tactile flex flex-col justify-between border border-[var(--color-rule)] bg-[var(--color-surface)] p-6 hover:border-[var(--color-rule-strong)] sm:p-7"
                >
                  <div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="inline-flex items-center gap-2 font-mono text-[10px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
                        <Icon
                          className="h-3.5 w-3.5 text-[var(--color-brass)]"
                          aria-hidden="true"
                        />
                        <span>{item.code}</span>
                      </span>
                      <span
                        className={`border px-2.5 py-0.5 font-mono text-[10px] tracking-[0.12em] uppercase ${badgeClass}`}
                      >
                        {item.badge}
                      </span>
                    </div>

                    <h4 className="font-editorial mt-4 text-2xl font-normal text-[var(--color-ivory)]">
                      {item.title}
                    </h4>
                    <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                      {item.summary}
                    </p>
                  </div>

                  <div className="mt-6 border-t border-[var(--color-rule)] pt-4">
                    <p className="font-mono text-[11px] text-[var(--color-ivory-subtle)]">
                      {item.proof}
                    </p>
                    <div className="mt-4">
                      {item.external ? (
                        <a
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="studio-tactile inline-flex items-center gap-1.5 font-mono text-xs tracking-[0.12em] text-[var(--color-ivory)] uppercase hover:text-[var(--color-brass)]"
                        >
                          <span>{item.cta}</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      ) : (
                        <Link
                          href={item.href}
                          className="studio-tactile inline-flex items-center gap-1.5 font-mono text-xs tracking-[0.12em] text-[var(--color-ivory)] uppercase hover:text-[var(--color-brass)]"
                        >
                          <span>{item.cta}</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Mail,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { AirlockReadinessPreview } from "@/components/airlock-readiness-preview";
import { SITE_CONFIG } from "@/lib/site";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Email Fraud Readiness Review ($500) — Built by BVILDER LABS",
  description:
    "Fixed-scope $500 Email Fraud & Payment-Change Readiness Review built by BVILDER LABS. Inspect deliverables, fictional sample report, scope exclusions, and safe intake instructions.",
  alternates: { canonical: "/security-review" },
};

const DELIVERABLES = [
  {
    index: "01",
    title: "Public Domain & Mail-Auth Posture Audit",
    body: "Non-intrusive review of your public SPF, DKIM selector alignment, DMARC enforcement policy, and lookalike spoofing exposure across your primary corporate domain.",
  },
  {
    index: "02",
    title: "Payment & Vendor-Change Workflow Bypass Map",
    body: "Structured walkthrough (using redacted details only) of your last legitimate supplier-detail change to identify single-channel approvals, bulk import overrides, or alternate API bypasses.",
  },
  {
    index: "03",
    title: "Mailbox Rule & Delegate Risk Checklist",
    body: "Practical operator checklist covering hidden forwarding rules, auto-delete filters, OAuth consent abuse, and executive/finance inbox persistence vectors for Google Workspace or Microsoft 365.",
  },
  {
    index: "04",
    title: "Executive Readiness Scorecard & 7-Day Hardening Plan",
    body: "Plain-English written report ranking highest-impact gaps with prioritized, low-friction fixes your team can deploy immediately without buying expensive security suites.",
  },
] as const;

const EXCLUSIONS = [
  "No live mailbox access, passwords, session tokens, or admin credentials are ever requested or accepted.",
  "Not an intrusive penetration test, red-team phishing simulation, or vulnerability scan against external infrastructure.",
  "Not formal legal advice, regulatory attestation, SOC 2 / ISO 27001 certification, or cyber-insurance underwriting.",
  "Not 24/7 managed SOC monitoring, active incident forensics, or fund recovery for an already-completed wire loss.",
  "No custody of funds, no live payment execution, and no unapproved changes to your DNS or mail provider.",
] as const;

export default function SecurityReviewPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-16 md:py-24">
      {/* HEADER */}
      <header className="border-b border-[var(--color-rule)] pb-12">
        <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] tracking-[0.2em] uppercase">
          <span className="inline-flex items-center gap-2 text-[var(--color-brass)]">
            <span className="studio-diamond" aria-hidden="true" />
            <span>Airlock Security Practice</span>
          </span>
          <span className="text-[var(--color-ivory-subtle)]">·</span>
          <span className="text-[var(--color-ivory-muted)]">Built by BVILDER LABS</span>
        </div>

        <div className="mt-6 grid gap-8 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <h1 className="font-editorial text-4xl leading-[1.05] font-normal tracking-tight text-[var(--color-ivory)] sm:text-6xl">
              Email Fraud Readiness Review
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--color-ivory-muted)] sm:text-lg">
              A fixed-scope diagnostic for finance, operations, and leadership teams who
              want to verify whether a hijacked email thread or forged vendor-bank change
              could slip past their payment workflow — delivered in writing, with zero
              software installation and zero credential sharing.
            </p>
          </div>

          <div className="studio-frame border border-[var(--color-brass)]/50 bg-[var(--color-surface)] p-6 lg:col-span-4">
            <p className="font-mono text-[10px] tracking-[0.18em] text-[var(--color-brass)] uppercase">
              Fixed-Scope Fee
            </p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="font-editorial text-4xl text-[var(--color-ivory)] tabular-nums-clean">
                $500
              </span>
              <span className="font-mono text-xs text-[var(--color-ivory-subtle)]">
                USD · flat fee
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
              Written scorecard, bypass map, and 7-day hardening plan. No recurring
              retainer required.
            </p>
            <a
              href="#safe-intake"
              className="studio-tactile mt-5 inline-flex w-full items-center justify-center gap-2 bg-[var(--color-ivory)] px-5 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase hover:opacity-90"
            >
              <span>Request a Review</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </header>

      {/* INTERACTIVE DEFENSE MODEL & FICTIONAL SAMPLE REPORT */}
      <section className="border-b border-[var(--color-rule)] py-16">
        <AirlockReadinessPreview />
      </section>

      {/* EXACT DELIVERABLES */}
      <section className="border-b border-[var(--color-rule)] py-16">
        <div className="max-w-3xl">
          <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-brass)] uppercase">
            Exact Deliverables
          </p>
          <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)] sm:text-4xl">
            What is included in the $500 review
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
            Every engagement uses non-intrusive public domain inspection paired with a
            redacted walkthrough of your supplier-change and payment-approval path.
          </p>
        </div>

        <div className="mt-10 grid gap-5 md:grid-cols-2">
          {DELIVERABLES.map((item) => (
            <div
              key={item.index}
              className="studio-frame border border-[var(--color-rule)] bg-[var(--color-surface)] p-6 sm:p-7"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-xs text-[var(--color-brass)]">
                  {item.index}
                </span>
                <CheckCircle2
                  className="h-4 w-4 text-[var(--color-sage)]"
                  aria-hidden="true"
                />
              </div>
              <h3 className="font-editorial mt-3 text-2xl font-normal text-[var(--color-ivory)]">
                {item.title}
              </h3>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                {item.body}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* EXPLICIT EXCLUSIONS & HONEST BOUNDARIES */}
      <section className="border-b border-[var(--color-rule)] py-16">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <p className="font-mono text-[11px] tracking-[0.2em] text-[var(--color-ivory-subtle)] uppercase">
              Explicit Exclusions
            </p>
            <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)]">
              Clear boundaries before you engage.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
              BVILDER LABS documents scope honestly up front so there is zero ambiguity
              between a focused readiness review and a live enterprise integration.
            </p>
          </div>

          <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-6 sm:p-8 lg:col-span-7">
            <ul className="space-y-4 text-sm text-[var(--color-ivory-muted)]">
              {EXCLUSIONS.map((item) => (
                <li key={item} className="flex items-start gap-3">
                  <XCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-rust)]"
                    aria-hidden="true"
                  />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* SAFE INTAKE PROTOCOL & CONTACT */}
      <section id="safe-intake" className="scroll-mt-20 pt-16">
        <div className="studio-frame border border-[var(--color-rule-strong)] bg-[var(--color-surface)] p-6 sm:p-10">
          <div className="flex items-start gap-3.5 border border-[var(--color-amber)]/45 bg-[var(--color-amber)]/10 p-4 text-sm text-[var(--color-ivory)]">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-amber)]"
              aria-hidden="true"
            />
            <div>
              <p className="font-mono text-xs font-medium tracking-[0.14em] text-[var(--color-amber)] uppercase">
                Safe First-Contact Rule — Do Not Send Sensitive Evidence
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ivory-muted)] sm:text-sm">
                Do <strong className="text-[var(--color-ivory)]">not</strong> include
                passwords, mailbox exports, bank account numbers, real employee PII, or
                active incident evidence in your first message. Share only your
                organization name, primary domain, mail suite (Google Workspace / Microsoft
                365), and preferred review window.
              </p>
            </div>
          </div>

          <div className="mt-8 grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.18em] text-[var(--color-brass)] uppercase">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Direct Security Intake · Built by BVILDER LABS</span>
              </div>
              <h2 className="font-editorial mt-3 text-3xl font-normal text-[var(--color-ivory)]">
                Start your Email Fraud Readiness Review
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                Email our security desk directly or submit a non-sensitive inquiry through
                the studio contact form. We confirm scope and scheduling before any
                payment or review begins.
              </p>
            </div>

            <div className="space-y-3 lg:col-span-5">
              <a
                href={`mailto:${SITE_CONFIG.email.security}?subject=${encodeURIComponent(
                  "Email Fraud Readiness Review ($500) — Inquiry"
                )}`}
                className="studio-tactile flex w-full items-center justify-between border border-[var(--color-brass)] bg-[var(--color-canvas)] px-5 py-3.5 font-mono text-xs text-[var(--color-ivory)] hover:bg-[var(--color-surface-elevated)]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Mail className="h-4 w-4 text-[var(--color-brass)]" aria-hidden="true" />
                  <span>{SITE_CONFIG.email.security}</span>
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-[var(--color-brass)]" aria-hidden="true" />
              </a>

              <Link
                href="/contact"
                className="studio-tactile flex w-full items-center justify-between bg-[var(--color-ivory)] px-5 py-3.5 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase hover:opacity-90"
              >
                <span>Use Studio Intake Form</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

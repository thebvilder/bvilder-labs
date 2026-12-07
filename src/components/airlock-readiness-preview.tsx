"use client";

import { useState } from "react";
import { ShieldCheck, Lock, PhoneCall, FileCheck2 } from "lucide-react";

const DEFENSE_STAGES = [
  {
    index: "01",
    id: "inbound",
    label: "Compromised Thread",
    actor: "External or hijacked mailbox",
    event: "Urgent bank-change request arrives inside an active vendor thread",
    status: "SIGNAL DETECTED",
    tone: "amber",
    icon: ShieldCheck,
    detail:
      "Attackers rarely send cold spam anymore. They reply inside an existing invoice thread after silently reading mailbox history or adding a hidden forwarding rule.",
  },
  {
    index: "02",
    id: "hold",
    label: "Airlock Hold Gate",
    actor: "Deterministic policy boundary",
    event: "Supplier destination change is held before the record can mutate",
    status: "WRITE HELD",
    tone: "brass",
    icon: Lock,
    detail:
      "Whether triggered by an employee or an automated finance assistant, payment-destination changes cannot overwrite the enrolled record directly. The existing destination stays intact.",
  },
  {
    index: "03",
    id: "callback",
    label: "Out-of-Band Callback",
    actor: "Independent reviewer",
    event: "Reviewer verifies via previously enrolled phone/contact, never reply-to",
    status: "VERIFICATION REQUIRED",
    tone: "brass",
    icon: PhoneCall,
    detail:
      "Mailbox acknowledgments and thread replies are denied as proof. Approval requires an independent reviewer attesting verification against an already-enrolled contact channel.",
  },
  {
    index: "04",
    id: "release",
    label: "Digest-Bound Release",
    actor: "Single-use atomic commit",
    event: "Approved change applies once; mismatched or stale approvals fail closed",
    status: "RECORD PROTECTED",
    tone: "sage",
    icon: FileCheck2,
    detail:
      "Each approval binds to the exact proposed destination and record version. Concurrent replays, mismatched accounts, and stale requests are automatically rejected and logged.",
  },
] as const;

type SampleTabId = "summary" | "bypass" | "hardening";

const SAMPLE_TABS: ReadonlyArray<{ id: SampleTabId; label: string }> = [
  { id: "summary", label: "01 / Executive Scorecard" },
  { id: "bypass", label: "02 / Workflow Bypass Map" },
  { id: "hardening", label: "03 / 7-Day Hardening Plan" },
];

export function AirlockReadinessPreview() {
  const [activeStage, setActiveStage] = useState(0);
  const [activeTab, setActiveTab] = useState<SampleTabId>("summary");

  const stage = DEFENSE_STAGES[activeStage] ?? DEFENSE_STAGES[0];

  return (
    <div className="space-y-12">
      {/* INTERACTIVE CAUSAL DEFENSE PIPELINE (ANTIBODY SPATIAL CONTINUITY) */}
      <div>
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] tracking-[0.18em] text-[var(--color-brass)] uppercase">
              Failure Mode &amp; Control Model
            </p>
            <h2 className="font-editorial mt-1.5 text-2xl font-normal text-[var(--color-ivory)] sm:text-3xl">
              Where email-driven payment fraud breaks — and where controls must hold
            </h2>
          </div>
          <span className="font-mono text-[11px] text-[var(--color-ivory-subtle)] tabular-nums-clean">
            STEP {stage.index} / 04
          </span>
        </div>

        <div className="relative mt-7">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[18px] right-4 left-4 hidden h-px bg-[var(--color-rule)] md:block"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-[18px] left-4 hidden h-px origin-left bg-[var(--color-brass)] transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] md:block"
            style={{
              width: "calc(100% - 2rem)",
              transform: `scaleX(${activeStage / (DEFENSE_STAGES.length - 1)})`,
            }}
          />

          <div
            role="tablist"
            aria-label="Airlock email fraud control stages"
            className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-4"
          >
            {DEFENSE_STAGES.map((item, idx) => {
              const active = idx === activeStage;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveStage(idx)}
                  onMouseEnter={() => setActiveStage(idx)}
                  className={`studio-tactile border p-4 text-left ${
                    active
                      ? "border-[var(--color-brass)] bg-[var(--color-surface-elevated)]"
                      : "border-[var(--color-rule)] bg-[var(--color-surface)] hover:border-[var(--color-rule-strong)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-brass)] tabular-nums-clean">
                      {item.index}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`inline-block h-2 w-2 rotate-45 border ${
                        active
                          ? "border-[var(--color-brass)] bg-[var(--color-brass)]"
                          : "border-[var(--color-rule-strong)] bg-[var(--color-canvas)]"
                      }`}
                    />
                  </div>
                  <p className="mt-2.5 text-sm font-medium text-[var(--color-ivory)]">
                    {item.label}
                  </p>
                  <p className="mt-1 font-mono text-[10px] text-[var(--color-ivory-subtle)] uppercase">
                    {item.status}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div
          key={stage.id}
          role="tabpanel"
          className="studio-stage-enter studio-frame mt-4 grid border border-[var(--color-rule-strong)] bg-[var(--color-surface)] lg:grid-cols-12"
        >
          <div className="border-b border-[var(--color-rule)] p-6 lg:col-span-7 lg:border-r lg:border-b-0">
            <p className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-brass)] uppercase">
              {stage.actor} · {stage.status}
            </p>
            <h3 className="font-editorial mt-2 text-2xl font-normal text-[var(--color-ivory)]">
              {stage.event}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
              {stage.detail}
            </p>
          </div>

          {/* ANTIBODY-STYLE COMPACT SECURITY BOUNDARY TABLE */}
          <div className="bg-[#08090b] p-6 font-mono text-xs lg:col-span-5">
            <p className="border-b border-[var(--color-rule)] pb-2.5 text-[10px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
              Control Boundaries Evaluated
            </p>
            <ul className="mt-3.5 space-y-2.5">
              <li className="flex items-center justify-between gap-3">
                <span className="text-[var(--color-ivory-muted)]">Enrolled callback verify</span>
                <span className="text-[var(--color-sage)]">ALLOWED</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <span className="text-[var(--color-ivory-muted)]">Single-use version lock</span>
                <span className="text-[var(--color-sage)]">ENFORCED</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <span className="text-[var(--color-ivory-subtle)] line-through">
                  Email thread &ldquo;confirm&rdquo; reply
                </span>
                <span className="text-[var(--color-rust)]">DENIED</span>
              </li>
              <li className="flex items-center justify-between gap-3">
                <span className="text-[var(--color-ivory-subtle)] line-through">
                  Unchecked CSV / API overwrite
                </span>
                <span className="text-[var(--color-rust)]">FLAGGED</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* INTERACTIVE FICTIONAL SAMPLE REPORT PREVIEW */}
      <div className="studio-frame border border-[var(--color-rule-strong)] bg-[#08090b]">
        <div className="flex flex-col justify-between gap-3 border-b border-[var(--color-rule)] bg-[var(--color-surface)] px-5 py-4 sm:flex-row sm:items-center">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="studio-diamond" aria-hidden="true" />
            <span className="font-mono text-[11px] tracking-[0.16em] text-[var(--color-ivory)] uppercase">
              Redacted Sample Deliverable
            </span>
            <span className="border border-[var(--color-amber)]/50 bg-[var(--color-amber)]/10 px-2 py-0.5 font-mono text-[10px] tracking-[0.12em] text-[var(--color-amber)] uppercase">
              Fictional Example · North Supply
            </span>
          </div>
          <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)]">
            Built by BVILDER LABS · Zero Real Customer Data
          </span>
        </div>

        <div
          role="tablist"
          aria-label="Sample report sections"
          className="flex flex-wrap border-b border-[var(--color-rule)] bg-[var(--color-canvas)]"
        >
          {SAMPLE_TABS.map((tab) => {
            const active = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`studio-tactile border-r border-[var(--color-rule)] px-4 py-3 font-mono text-[11px] tracking-[0.12em] uppercase ${
                  active
                    ? "bg-[#08090b] text-[var(--color-brass)]"
                    : "text-[var(--color-ivory-muted)] hover:text-[var(--color-ivory)]"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div key={activeTab} className="studio-stage-enter p-6 font-mono text-xs leading-relaxed">
          {activeTab === "summary" ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-3.5">
                  <p className="text-[10px] text-[var(--color-ivory-subtle)] uppercase">
                    Fictional Organization
                  </p>
                  <p className="mt-1 text-sm text-[var(--color-ivory)]">
                    North Supply Demo Co.
                  </p>
                </div>
                <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-3.5">
                  <p className="text-[10px] text-[var(--color-ivory-subtle)] uppercase">
                    Auth Posture (Public DNS)
                  </p>
                  <p className="mt-1 text-sm text-[var(--color-amber)]">
                    DMARC p=none (Monitor Only)
                  </p>
                </div>
                <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-3.5">
                  <p className="text-[10px] text-[var(--color-ivory-subtle)] uppercase">
                    Vendor-Change Bypass Risk
                  </p>
                  <p className="mt-1 text-sm text-[var(--color-rust)]">
                    HIGH — Single-Channel Approval
                  </p>
                </div>
              </div>
              <p className="text-[var(--color-ivory-muted)]">
                Finding #1 (High): Public DNS shows SPF softfail (~all) and DMARC p=none,
                permitting unblocked spoofing of lookalike finance notices.
              </p>
              <p className="text-[var(--color-ivory-muted)]">
                Finding #2 (Critical): Fictional replay of bank-destination update{" "}
                <span className="text-[var(--color-ivory)]">TEST-1000 → TEST-2000</span>{" "}
                confirms AP staff rely on reply-to thread confirmations without an
                enrolled callback check or dual-control hold.
              </p>
            </div>
          ) : null}

          {activeTab === "bypass" ? (
            <div className="space-y-3">
              <p className="text-[10px] tracking-[0.14em] text-[var(--color-brass)] uppercase">
                Fictional Supplier-Change Save Paths Audited
              </p>
              <div className="divide-y divide-[var(--color-rule)] border border-[var(--color-rule)]">
                <div className="grid gap-2 p-3 sm:grid-cols-12">
                  <span className="text-[var(--color-ivory)] sm:col-span-4">
                    1. Primary AP Web Form
                  </span>
                  <span className="text-[var(--color-ivory-muted)] sm:col-span-5">
                    Requires reviewer check, but accepts email screenshot as proof
                  </span>
                  <span className="text-[var(--color-amber)] sm:col-span-3 sm:text-right">
                    WEAK VERIFY
                  </span>
                </div>
                <div className="grid gap-2 p-3 sm:grid-cols-12">
                  <span className="text-[var(--color-ivory)] sm:col-span-4">
                    2. Bulk CSV Vendor Import
                  </span>
                  <span className="text-[var(--color-ivory-muted)] sm:col-span-5">
                    Overwrites saved routing destination with no hold queue
                  </span>
                  <span className="text-[var(--color-rust)] sm:col-span-3 sm:text-right">
                    DIRECT BYPASS
                  </span>
                </div>
                <div className="grid gap-2 p-3 sm:grid-cols-12">
                  <span className="text-[var(--color-ivory)] sm:col-span-4">
                    3. Automated Assistant API
                  </span>
                  <span className="text-[var(--color-ivory-muted)] sm:col-span-5">
                    Must enforce Airlock hold state + independent human callback
                  </span>
                  <span className="text-[var(--color-sage)] sm:col-span-3 sm:text-right">
                    CONTROL TARGET
                  </span>
                </div>
              </div>
            </div>
          ) : null}

          {activeTab === "hardening" ? (
            <ol className="space-y-3 text-[var(--color-ivory-muted)]">
              <li>
                <span className="text-[var(--color-brass)]">Day 1–2:</span> Audit existing
                mailbox forwarding rules and OAuth app grants across finance &amp; executive
                inboxes; alert on any new external auto-forward.
              </li>
              <li>
                <span className="text-[var(--color-brass)]">Day 3–4:</span> Move DMARC
                from <span className="text-[var(--color-ivory)]">p=none</span> toward{" "}
                <span className="text-[var(--color-ivory)]">p=quarantine</span> with
                aggregate RUA reporting after confirming legitimate sender DKIM alignment.
              </li>
              <li>
                <span className="text-[var(--color-brass)]">Day 5–7:</span> Freeze single-step
                bank-detail edits; mandate out-of-band callback to a pre-enrolled vendor
                number and lock bulk CSV overwrite permissions to dual approval.
              </li>
            </ol>
          ) : null}
        </div>
      </div>
    </div>
  );
}

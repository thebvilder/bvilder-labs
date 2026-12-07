import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { ContactForm } from "@/components/contact-form";
import { SITE_CONFIG } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact",
  description:
    "Contact BVILDER LABS for product collaborations, research inquiries, technical pilots, and business discussions.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-16 md:py-24">
      <header className="max-w-3xl border-b border-[var(--color-rule)] pb-10">
        <p className="font-mono text-xs tracking-[0.2em] text-[var(--color-brass)] uppercase">
          Direct Inquiry
        </p>
        <h1 className="font-editorial mt-4 text-4xl font-normal tracking-tight text-[var(--color-ivory)] sm:text-6xl">
          Contact
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[var(--color-ivory-muted)]">
          For product collaborations, Solana treasury pilot interest, technical research
          discussions, or business inquiries.
        </p>
      </header>

      <div className="mt-12 grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ContactForm />
        </div>

        <aside className="space-y-8 lg:col-span-4">
          <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-6">
            <h2 className="font-mono text-[11px] tracking-[0.18em] text-[var(--color-brass)] uppercase">
              Collaboration Scope
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-[var(--color-ivory-muted)]">
              <li>— Airlock $500 Email Fraud Readiness Reviews</li>
              <li>— Consented read-only pilots for Treasury Guard</li>
              <li>— Independent product architecture &amp; applied AI systems</li>
              <li>— Technical product films &amp; creative motion direction</li>
              <li>— Business &amp; ecosystem partnership discussions</li>
            </ul>
          </div>

          <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-6">
            <h2 className="font-mono text-[11px] tracking-[0.18em] text-[var(--color-brass)] uppercase">
              Direct Studio Email
            </h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a
                  href={`mailto:${SITE_CONFIG.email.general}`}
                  className="inline-flex items-center gap-1.5 text-[var(--color-ivory)] transition-colors hover:text-[var(--color-brass)]"
                >
                  <span>{SITE_CONFIG.email.general}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${SITE_CONFIG.email.contact}`}
                  className="inline-flex items-center gap-1.5 text-[var(--color-ivory)] transition-colors hover:text-[var(--color-brass)]"
                >
                  <span>{SITE_CONFIG.email.contact}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${SITE_CONFIG.email.security}`}
                  className="inline-flex items-center gap-1.5 text-[var(--color-brass)] transition-colors hover:text-[var(--color-ivory)]"
                >
                  <span>{SITE_CONFIG.email.security} (Security Reviews)</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </div>

          <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-6">
            <h2 className="font-mono text-[11px] tracking-[0.18em] text-[var(--color-brass)] uppercase">
              Verified Public Channels
            </h2>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a
                  href={SITE_CONFIG.social.x}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[var(--color-ivory)] transition-colors hover:text-[var(--color-brass)]"
                >
                  <span>X / {SITE_CONFIG.social.xHandle}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={SITE_CONFIG.social.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[var(--color-ivory)] transition-colors hover:text-[var(--color-brass)]"
                >
                  <span>GitHub / {SITE_CONFIG.social.githubHandle}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={SITE_CONFIG.social.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[var(--color-ivory)] transition-colors hover:text-[var(--color-brass)]"
                >
                  <span>YouTube / {SITE_CONFIG.social.youtubeHandle}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import { ArrowUpRight } from "lucide-react";
import { ContactForm } from "@/components/contact-form";
import { SITE_CONFIG } from "@/lib/site";

export const metadata: Metadata = {
  title: "Consultations & Contact",
  description:
    "Reach out to BVILDER LABS to request a private consultation, discuss financial or compliance systems, or explore a technical partnership.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-16 md:py-24">
      <header className="max-w-3xl border-b border-[var(--color-rule)] pb-10">
        <p className="font-mono text-xs tracking-[0.2em] text-[var(--color-brass)] uppercase">
          Private Consultations &amp; Direct Inquiry
        </p>
        <h1 className="font-editorial mt-4 text-4xl font-normal tracking-tight text-[var(--color-ivory)] sm:text-6xl">
          Request a Consultation
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[var(--color-ivory-muted)]">
          All consultations, product demonstrations, and commercial engagements begin with
          a direct conversation. Share a brief overview of your goals and our team will
          follow up privately.
        </p>
      </header>

      <div className="mt-12 grid gap-12 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ContactForm />
        </div>

        <aside className="space-y-8 lg:col-span-4">
          <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-6">
            <h2 className="font-mono text-[11px] tracking-[0.18em] text-[var(--color-brass)] uppercase">
              Consultation Areas
            </h2>
            <ul className="mt-4 space-y-3 text-sm text-[var(--color-ivory-muted)]">
              <li>— Financial, treasury &amp; compliance workflow systems</li>
              <li>— Operational security &amp; payment-control advisory</li>
              <li>— Applied AI systems &amp; production software builds</li>
              <li>— Technical product films &amp; creative direction</li>
              <li>— Enterprise &amp; ecosystem partnerships</li>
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

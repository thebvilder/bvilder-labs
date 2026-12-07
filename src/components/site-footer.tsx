import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { BrandMark } from "./brand-mark";
import { SITE_CONFIG } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="border-t border-[var(--color-rule)] bg-[var(--color-surface)]">
      <div className="mx-auto max-w-6xl px-6 py-16">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <div className="flex items-center gap-3 text-[var(--color-ivory)]">
              <BrandMark className="h-5 w-5" />
              <span className="font-mono text-xs font-medium tracking-[0.22em] uppercase">
                {SITE_CONFIG.name}
              </span>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-[var(--color-ivory-muted)]">
              {SITE_CONFIG.positioning} Focused on AI, software, financial technology,
              applied research, and creative technology.
            </p>
            <p className="font-editorial mt-4 text-lg italic text-[var(--color-ivory)]">
              {SITE_CONFIG.statement}
            </p>
          </div>

          <div className="md:col-span-3">
            <h2 className="font-mono text-[11px] tracking-[0.18em] text-[var(--color-ivory-subtle)] uppercase">
              Studio
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                { href: "/projects", label: "Projects" },
                { href: "/services", label: "Services" },
                { href: "/security-review", label: "Security Review ($500)" },
                { href: "/research", label: "Research" },
                { href: "/experiments", label: "Experiments" },
                { href: "/journal", label: "Build Journal" },
                { href: "/about", label: "About" },
                { href: "/contact", label: "Contact" },
              ].map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-[var(--color-ivory-muted)] transition-colors hover:text-[var(--color-ivory)]"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-4">
            <h2 className="font-mono text-[11px] tracking-[0.18em] text-[var(--color-ivory-subtle)] uppercase">
              Public Channels
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <a
                  href={SITE_CONFIG.social.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[var(--color-ivory-muted)] transition-colors hover:text-[var(--color-ivory)]"
                >
                  <span>GitHub ({SITE_CONFIG.social.githubHandle})</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={SITE_CONFIG.social.x}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[var(--color-ivory-muted)] transition-colors hover:text-[var(--color-ivory)]"
                >
                  <span>X ({SITE_CONFIG.social.xHandle})</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </li>
              <li>
                <a
                  href={SITE_CONFIG.social.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-[var(--color-ivory-muted)] transition-colors hover:text-[var(--color-ivory)]"
                >
                  <span>YouTube ({SITE_CONFIG.social.youtubeHandle})</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </li>
            </ul>

            <div className="mt-6 border-t border-[var(--color-rule)] pt-4">
              <Link
                href="/studio"
                prefetch={false}
                className="font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory-subtle)] uppercase transition-colors hover:text-[var(--color-brass)]"
              >
                Owner Editorial Desk →
              </Link>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col gap-3 border-t border-[var(--color-rule)] pt-6 text-xs text-[var(--color-ivory-subtle)] sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 BVILDER LABS. Independent research and product development.</p>
          <p className="font-mono text-[11px]">
            No third-party tracking cookies · Built to work.
          </p>
        </div>
      </div>
    </footer>
  );
}

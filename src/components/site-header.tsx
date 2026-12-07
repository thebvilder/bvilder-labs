"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { BrandMark } from "./brand-mark";

const NAV_ITEMS = [
  { href: "/projects", label: "Projects" },
  { href: "/security-review", label: "Security Review" },
  { href: "/research", label: "Research" },
  { href: "/experiments", label: "Experiments" },
  { href: "/journal", label: "Journal" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--color-rule)] bg-[color:rgba(11,12,14,0.92)] backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-6">
        <Link
          href="/"
          className="group inline-flex items-center gap-3 text-[var(--color-ivory)] transition-colors hover:text-[var(--color-brass)]"
          onClick={() => setMobileOpen(false)}
        >
          <BrandMark className="h-6 w-6 transition-transform duration-200 group-hover:scale-[1.03]" />
          <span className="font-mono text-xs font-medium tracking-[0.22em] uppercase">
            BVILDER LABS
          </span>
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
          {NAV_ITEMS.map((item) => {
            const active =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative py-1 text-sm transition-colors ${
                  active
                    ? "text-[var(--color-ivory)]"
                    : "text-[var(--color-ivory-muted)] hover:text-[var(--color-ivory)]"
                }`}
              >
                {item.label}
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 -bottom-[21px] left-0 h-[1.5px] bg-[var(--color-brass)]"
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center border border-[var(--color-rule)] text-[var(--color-ivory)] transition-colors hover:border-[var(--color-rule-strong)] md:hidden"
          aria-expanded={mobileOpen}
          aria-controls="mobile-navigation"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {mobileOpen ? (
        <nav
          id="mobile-navigation"
          aria-label="Mobile navigation"
          className="border-t border-[var(--color-rule)] bg-[var(--color-surface)] px-6 py-4 md:hidden"
        >
          <ul className="flex flex-col divide-y divide-[var(--color-rule)]">
            {NAV_ITEMS.map((item) => {
              const active =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center justify-between py-3.5 text-sm ${
                      active
                        ? "font-medium text-[var(--color-brass)]"
                        : "text-[var(--color-ivory-muted)] hover:text-[var(--color-ivory)]"
                    }`}
                  >
                    <span>{item.label}</span>
                    {active ? (
                      <span className="font-mono text-[10px] tracking-[0.18em] uppercase">
                        Active
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      ) : null}
    </header>
  );
}

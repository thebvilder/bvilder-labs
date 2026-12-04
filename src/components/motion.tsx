"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Lightweight zero-dependency motion provider (preserves layout API without
 * forcing 117KB of Framer Motion into the critical bundle on every route).
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

/**
 * GPU-composited scroll reveal using a single IntersectionObserver.
 * - Starts visible (opacity 0.98) so SSR/fast-scrolling never hides content.
 * - Honors prefers-reduced-motion automatically via CSS globals.
 */
export function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      queueMicrotask(() => setRevealed(true));
      return;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      queueMicrotask(() => setRevealed(true));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setRevealed(true);
          observer.disconnect();
        }
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: delay ? `${Math.round(delay * 1000)}ms` : undefined,
      }}
      className={`transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
        revealed ? "translate-y-0 opacity-100" : "translate-y-2.5 opacity-[0.98]"
      } ${className}`}
    >
      {children}
    </div>
  );
}

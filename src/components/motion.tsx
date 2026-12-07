"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

export function MotionProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

/**
 * Whisper-quiet GPU-composited reveal (120fps mobile safe):
 * - Single IntersectionObserver, triggered once, zero scroll listeners.
 * - Minimal 8px travel + crisp ease-out curve (cubic-bezier(0.16, 1, 0.3, 1)).
 * - Never hides content during fast mobile flicks (starts at 0.96 opacity).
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
      { threshold: 0.04, rootMargin: "0px 0px -24px 0px" }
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
      className={`transition-[opacity,transform] duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        revealed ? "translate-y-0 opacity-100" : "translate-y-2 opacity-[0.96]"
      } ${className}`}
    >
      {children}
    </div>
  );
}

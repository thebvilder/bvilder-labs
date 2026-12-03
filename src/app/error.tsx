"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-start px-6 py-28">
      <p className="font-mono text-xs tracking-[0.2em] text-[var(--color-rust)] uppercase">
        Runtime Error
      </p>
      <h1 className="font-editorial mt-4 text-4xl font-normal text-[var(--color-ivory)]">
        Something went wrong while rendering this view.
      </h1>
      <p className="mt-4 text-sm text-[var(--color-ivory-muted)]">
        No sensitive details are displayed publicly. You can retry loading this route.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-8 bg-[var(--color-ivory)] px-5 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90"
      >
        Retry View
      </button>
    </div>
  );
}

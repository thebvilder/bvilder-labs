import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-start px-6 py-28">
      <p className="font-mono text-xs tracking-[0.2em] text-[var(--color-brass)] uppercase">
        404 / Not Found
      </p>
      <h1 className="font-editorial mt-4 text-4xl font-normal text-[var(--color-ivory)] sm:text-5xl">
        This page does not exist.
      </h1>
      <p className="mt-4 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
        The route you requested could not be found in the BVILDER LABS archive.
      </p>
      <Link
        href="/"
        className="mt-8 inline-flex items-center bg-[var(--color-ivory)] px-5 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90"
      >
        Return Home
      </Link>
    </div>
  );
}

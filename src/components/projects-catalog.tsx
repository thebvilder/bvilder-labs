"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Search, X } from "lucide-react";
import { useMemo, useState } from "react";
import { PROJECT_CATEGORIES, PROJECT_STATUSES } from "@/lib/constants";
import type { Project } from "@/lib/content-schema";
import { StatusBadge } from "./status-badge";

export function ProjectsCatalog({ projects }: { projects: Project[] }) {
  const [query, setQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("All");
  const [selectedStatus, setSelectedStatus] = useState<string>("All");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter((project) => {
      const matchesCategory =
        selectedCategory === "All" ||
        project.categories.includes(
          selectedCategory as (typeof PROJECT_CATEGORIES)[number]
        );
      const matchesStatus =
        selectedStatus === "All" || project.status === selectedStatus;
      const matchesQuery =
        !q ||
        project.name.toLowerCase().includes(q) ||
        project.tagline.toLowerCase().includes(q) ||
        project.summary.toLowerCase().includes(q) ||
        project.technologies.some((t) => t.name.toLowerCase().includes(q)) ||
        project.categories.some((c) => c.toLowerCase().includes(q));

      return matchesCategory && matchesStatus && matchesQuery;
    });
  }, [projects, query, selectedCategory, selectedStatus]);

  const hasActiveFilter =
    query.trim().length > 0 ||
    selectedCategory !== "All" ||
    selectedStatus !== "All";

  function resetFilters() {
    setQuery("");
    setSelectedCategory("All");
    setSelectedStatus("All");
  }

  return (
    <div className="space-y-10">
      <div className="space-y-6 border border-[var(--color-rule)] bg-[var(--color-surface)] p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <label htmlFor="project-search" className="sr-only">
              Search projects
            </label>
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--color-ivory-subtle)]"
              aria-hidden="true"
            />
            <input
              id="project-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by product, domain, or technology (e.g. Solana, Groq, Fintech)..."
              className="w-full border border-[var(--color-rule)] bg-[var(--color-canvas)] py-2.5 pr-10 pl-10 text-sm text-[var(--color-ivory)] placeholder:text-[var(--color-ivory-subtle)] focus:border-[var(--color-brass)] focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search query"
                className="absolute top-1/2 right-3 -translate-y-1/2 text-[var(--color-ivory-subtle)] hover:text-[var(--color-ivory)]"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-3">
            <span
              aria-live="polite"
              className="font-mono text-xs text-[var(--color-ivory-muted)] tabular-nums-clean"
            >
              {filtered.length} {filtered.length === 1 ? "project" : "projects"}
            </span>
            {hasActiveFilter ? (
              <button
                type="button"
                onClick={resetFilters}
                className="border border-[var(--color-rule-strong)] px-3 py-1.5 font-mono text-[11px] tracking-[0.12em] text-[var(--color-ivory-muted)] uppercase transition-colors hover:border-[var(--color-brass)] hover:text-[var(--color-ivory)]"
              >
                Reset
              </button>
            ) : null}
          </div>
        </div>

        <div className="grid gap-5 border-t border-[var(--color-rule)] pt-5 md:grid-cols-2">
          <div>
            <p className="mb-2.5 font-mono text-[11px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
              Category
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by category">
              {["All", ...PROJECT_CATEGORIES].map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedCategory(cat)}
                    className={`border px-3 py-1.5 text-xs transition-colors ${
                      active
                        ? "border-[var(--color-ivory)] bg-[var(--color-ivory)] font-medium text-[var(--color-canvas)]"
                        : "border-[var(--color-rule)] bg-transparent text-[var(--color-ivory-muted)] hover:border-[var(--color-rule-strong)] hover:text-[var(--color-ivory)]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2.5 font-mono text-[11px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
              Status
            </p>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by status">
              {["All", ...PROJECT_STATUSES].map((status) => {
                const active = selectedStatus === status;
                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedStatus(status)}
                    className={`border px-3 py-1.5 text-xs transition-colors ${
                      active
                        ? "border-[var(--color-brass)] bg-[var(--color-brass)] font-medium text-[var(--color-canvas)]"
                        : "border-[var(--color-rule)] bg-transparent text-[var(--color-ivory-muted)] hover:border-[var(--color-rule-strong)] hover:text-[var(--color-ivory)]"
                    }`}
                  >
                    {status}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-12 text-center">
          <p className="font-editorial text-2xl text-[var(--color-ivory)]">
            No matching projects in this view.
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--color-ivory-muted)]">
            BVILDER LABS only publishes verified shipped systems and active studio builds—no
            placeholder projects. Adjust or clear your filters to view the current catalog.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-6 border border-[var(--color-ivory)] bg-[var(--color-ivory)] px-5 py-2.5 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90"
          >
            Show All Projects
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {filtered.map((project) => {
            const leadShot = project.screenshots[0];
            return (
              <article
                key={project.slug}
                className="grid gap-8 border border-[var(--color-rule)] bg-[var(--color-surface)] p-6 transition-colors hover:border-[var(--color-rule-strong)] md:grid-cols-12 md:p-8"
              >
                <div className="flex flex-col justify-between md:col-span-7">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <StatusBadge status={project.status} label={project.statusDetail} />
                      <span className="font-mono text-xs text-[var(--color-ivory-subtle)] tabular-nums-clean">
                        {project.releaseDate}
                      </span>
                    </div>

                    <h2 className="font-editorial mt-5 text-3xl font-normal tracking-tight text-[var(--color-ivory)] sm:text-4xl">
                      <Link
                        href={`/projects/${project.slug}`}
                        className="transition-colors hover:text-[var(--color-brass)]"
                      >
                        {project.name}
                      </Link>
                    </h2>

                    <p className="mt-2 font-mono text-xs tracking-[0.12em] text-[var(--color-brass)] uppercase">
                      {project.tagline}
                    </p>

                    <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--color-ivory-muted)]">
                      {project.summary}
                    </p>

                    <div className="mt-5 flex flex-wrap gap-2">
                      {project.categories.map((cat) => (
                        <span
                          key={cat}
                          className="border border-[var(--color-rule)] px-2.5 py-1 font-mono text-[11px] text-[var(--color-ivory-muted)]"
                        >
                          {cat}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="mt-8 flex flex-wrap items-center gap-4 border-t border-[var(--color-rule)] pt-6">
                    <Link
                      href={`/projects/${project.slug}`}
                      className="inline-flex items-center gap-2 bg-[var(--color-ivory)] px-4 py-2.5 text-xs font-medium tracking-[0.12em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90"
                    >
                      <span>Read Case Study</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>

                    {project.links.liveApp ? (
                      <a
                        href={project.links.liveApp}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 border border-[var(--color-rule-strong)] px-4 py-2.5 text-xs font-medium tracking-[0.12em] text-[var(--color-ivory)] uppercase transition-colors hover:border-[var(--color-brass)] hover:text-[var(--color-brass)]"
                      >
                        <span>Live Preview</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}

                    {project.links.github ? (
                      <a
                        href={project.links.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs text-[var(--color-ivory-muted)] transition-colors hover:text-[var(--color-ivory)]"
                      >
                        <span>Source Code</span>
                        <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}
                  </div>
                </div>

                <div className="md:col-span-5">
                  {leadShot ? (
                    <Link
                      href={`/projects/${project.slug}`}
                      className="group block overflow-hidden border border-[var(--color-rule)] bg-[var(--color-canvas)]"
                    >
                      <div className="flex items-center justify-between border-b border-[var(--color-rule)] px-3 py-2 font-mono text-[10px] tracking-[0.14em] text-[var(--color-ivory-subtle)] uppercase">
                        <span>{leadShot.stageLabel}</span>
                        <span>Simulated Demo Capture</span>
                      </div>
                      <div className="relative aspect-[4/3] w-full overflow-hidden">
                        <Image
                          src={leadShot.src}
                          alt={leadShot.alt}
                          fill
                          sizes="(max-width: 768px) 100vw, 40vw"
                          className="object-cover object-top transition-transform duration-500 group-hover:scale-[1.02]"
                        />
                      </div>
                    </Link>
                  ) : (
                    <Link
                      href={`/projects/${project.slug}`}
                      className="flex h-full min-h-[220px] flex-col justify-between border border-[var(--color-rule)] bg-[var(--color-canvas)] p-6 transition-colors hover:border-[var(--color-brass)]"
                    >
                      <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.16em] text-[var(--color-amber)] uppercase">
                        <span>{project.classification ?? project.status}</span>
                        <span>Visuals Pending QA</span>
                      </div>
                      <div className="my-6">
                        <p className="font-editorial text-2xl text-[var(--color-ivory)]">
                          {project.name}
                        </p>
                        <p className="mt-2 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                          Active studio production. Verified captures and demonstration
                          media will be published only upon completion.
                        </p>
                      </div>
                      <span className="font-mono text-[11px] text-[var(--color-brass)]">
                        Open Production Dossier →
                      </span>
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

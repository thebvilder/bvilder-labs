import type { Metadata } from "next";
import { ProjectsCatalog } from "@/components/projects-catalog";
import { getAllProjects } from "@/lib/content";

export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Projects",
  description:
    "Searchable, filterable portfolio of BVILDER LABS software, AI, fintech, research, and creative technology systems.",
  alternates: { canonical: "/projects" },
};

export default async function ProjectsPage() {
  const projects = await getAllProjects();

  return (
    <div className="mx-auto max-w-6xl px-6 py-16 md:py-24">
      <header className="max-w-3xl border-b border-[var(--color-rule)] pb-10">
        <p className="font-mono text-xs tracking-[0.2em] text-[var(--color-brass)] uppercase">
          Studio Portfolio
        </p>
        <h1 className="font-editorial mt-4 text-4xl font-normal tracking-tight text-[var(--color-ivory)] sm:text-6xl">
          Projects
        </h1>
        <p className="mt-4 text-base leading-relaxed text-[var(--color-ivory-muted)]">
          Every project listed here represents genuine, inspectable work with documented
          architecture, verification boundaries, and honest current limitations.
        </p>
      </header>

      <div className="mt-10">
        <ProjectsCatalog projects={projects} />
      </div>
    </div>
  );
}

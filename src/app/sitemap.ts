import type { MetadataRoute } from "next";
import { getAllProjects, getAllResearch } from "@/lib/content";
import { getSiteUrl } from "@/lib/site";

export const dynamic = "force-static";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const [projects, research] = await Promise.all([
    getAllProjects(),
    getAllResearch(),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/projects",
    "/services",
    "/security-review",
    "/research",
    "/experiments",
    "/journal",
    "/about",
    "/contact",
  ].map((route) => ({
    url: `${siteUrl}${route}`,
    lastModified: new Date("2026-12-03T00:00:00Z"),
    changeFrequency: route === "" ? "weekly" : "monthly",
    priority: route === "" ? 1.0 : 0.8,
  }));

  const projectRoutes: MetadataRoute.Sitemap = projects.map((project) => ({
    url: `${siteUrl}/projects/${project.slug}`,
    lastModified: new Date(`${project.releaseDate}T00:00:00Z`),
    changeFrequency: "monthly",
    priority: 0.9,
  }));

  const researchRoutes: MetadataRoute.Sitemap = research.map((article) => ({
    url: `${siteUrl}/research/${article.slug}`,
    lastModified: new Date(`${article.publishedAt}T00:00:00Z`),
    changeFrequency: "monthly",
    priority: 0.75,
  }));

  return [...staticRoutes, ...projectRoutes, ...researchRoutes];
}

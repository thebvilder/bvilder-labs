import fs from "fs/promises";
import path from "path";
import {
  experimentSchema,
  journalEntrySchema,
  projectSchema,
  researchArticleSchema,
  type Experiment,
  type JournalEntry,
  type Project,
  type ResearchArticle,
} from "./content-schema";
import { sanitizeSlug } from "./security";

const CONTENT_ROOT = path.join(process.cwd(), "content");

async function readJsonFiles<T>(
  dirName: string,
  parser: { parse: (input: unknown) => T }
): Promise<T[]> {
  const fullDir = path.join(CONTENT_ROOT, dirName);
  let entries: string[];
  try {
    entries = await fs.readdir(fullDir);
  } catch {
    return [];
  }

  const jsonFiles = entries.filter((file) => file.endsWith(".json")).sort();
  const items: T[] = [];

  for (const file of jsonFiles) {
    const raw = await fs.readFile(path.join(fullDir, file), "utf8");
    const parsed = parser.parse(JSON.parse(raw));
    items.push(parsed);
  }

  return items;
}

export async function getAllProjects(options?: { includeDrafts?: boolean }): Promise<Project[]> {
  const all = await readJsonFiles("projects", projectSchema);
  const filtered = options?.includeDrafts
    ? all
    : all.filter((item) => item.publicationStatus === "published");

  return filtered.sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    return b.releaseDate.localeCompare(a.releaseDate);
  });
}

export async function getProjectBySlug(
  slug: string,
  options?: { includeDrafts?: boolean }
): Promise<Project | null> {
  const safe = sanitizeSlug(slug);
  if (!safe) return null;
  const projects = await getAllProjects(options);
  return projects.find((project) => project.slug === safe) ?? null;
}

export async function getAllResearch(options?: {
  includeDrafts?: boolean;
}): Promise<ResearchArticle[]> {
  const all = await readJsonFiles("research", researchArticleSchema);
  const filtered = options?.includeDrafts
    ? all
    : all.filter((item) => item.publicationStatus === "published");

  return filtered.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
}

export async function getResearchBySlug(
  slug: string,
  options?: { includeDrafts?: boolean }
): Promise<ResearchArticle | null> {
  const safe = sanitizeSlug(slug);
  if (!safe) return null;
  const articles = await getAllResearch(options);
  return articles.find((article) => article.slug === safe) ?? null;
}

export async function getAllExperiments(options?: {
  includeDrafts?: boolean;
}): Promise<Experiment[]> {
  const all = await readJsonFiles("experiments", experimentSchema);
  const filtered = options?.includeDrafts
    ? all
    : all.filter((item) => item.publicationStatus === "published");

  return filtered.sort((a, b) => b.date.localeCompare(a.date));
}

export async function getAllJournalEntries(options?: {
  includeDrafts?: boolean;
}): Promise<JournalEntry[]> {
  const filePath = path.join(CONTENT_ROOT, "journal", "entries.json");
  let raw: string;
  try {
    raw = await fs.readFile(filePath, "utf8");
  } catch {
    return [];
  }

  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  const entries = parsed.map((item) => journalEntrySchema.parse(item));
  const filtered = options?.includeDrafts
    ? entries
    : entries.filter((entry) => entry.publicationStatus === "published");

  return filtered.sort((a, b) => b.date.localeCompare(a.date));
}

export type ContentCollection = "projects" | "research" | "experiments" | "journal";

export interface ContentWriteResult {
  savedTo: "local-repository" | "github-repository";
  path: string;
  commitUrl?: string;
}

async function commitToGitHub(
  repoRelativePath: string,
  contentString: string,
  commitMessage: string
): Promise<ContentWriteResult | null> {
  const token = process.env.GITHUB_CONTENT_TOKEN?.trim();
  const repo = process.env.GITHUB_CONTENT_REPO?.trim();
  const branch = process.env.GITHUB_CONTENT_BRANCH?.trim() || "main";

  if (!token || !repo) {
    return null;
  }

  const apiBase = `https://api.github.com/repos/${repo}/contents/${repoRelativePath}`;
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "bvilder-labs-studio-cms",
    "Content-Type": "application/json",
  };

  let existingSha: string | undefined;
  const getResp = await fetch(`${apiBase}?ref=${encodeURIComponent(branch)}`, {
    headers,
    cache: "no-store",
  });
  if (getResp.ok) {
    const existing = (await getResp.json()) as { sha?: string };
    existingSha = existing.sha;
  }

  const putResp = await fetch(apiBase, {
    method: "PUT",
    headers,
    body: JSON.stringify({
      message: commitMessage,
      content: Buffer.from(contentString, "utf8").toString("base64"),
      branch,
      ...(existingSha ? { sha: existingSha } : {}),
    }),
  });

  if (!putResp.ok) {
    throw new Error(`GitHub content commit failed with status ${putResp.status}`);
  }

  const result = (await putResp.json()) as { commit?: { html_url?: string } };
  return {
    savedTo: "github-repository",
    path: repoRelativePath,
    commitUrl: result.commit?.html_url,
  };
}

async function writeAtomicFile(absolutePath: string, data: string): Promise<void> {
  const dir = path.dirname(absolutePath);
  await fs.mkdir(dir, { recursive: true });
  const tempPath = `${absolutePath}.${Date.now()}.tmp`;
  await fs.writeFile(tempPath, data, "utf8");
  await fs.rename(tempPath, absolutePath);
}

export async function saveContentItem(
  collection: ContentCollection,
  rawPayload: unknown,
  actorLogin: string
): Promise<ContentWriteResult> {
  if (collection === "journal") {
    const entry = journalEntrySchema.parse(rawPayload);
    const existing = await getAllJournalEntries({ includeDrafts: true });
    const next = existing.filter((item) => item.id !== entry.id);
    next.push(entry);
    next.sort((a, b) => b.date.localeCompare(a.date));

    const serialized = `${JSON.stringify(next, null, 2)}\n`;
    const relPath = "content/journal/entries.json";

    const githubResult = await commitToGitHub(
      relPath,
      serialized,
      `content(journal): update ${entry.id} via Studio (${actorLogin})`
    );
    if (githubResult) return githubResult;

    await writeAtomicFile(path.join(CONTENT_ROOT, "journal", "entries.json"), serialized);
    return { savedTo: "local-repository", path: relPath };
  }

  let slug: string;
  let validated: unknown;

  if (collection === "projects") {
    const parsed = projectSchema.parse(rawPayload);
    slug = parsed.slug;
    validated = parsed;
  } else if (collection === "research") {
    const parsed = researchArticleSchema.parse(rawPayload);
    slug = parsed.slug;
    validated = parsed;
  } else {
    const parsed = experimentSchema.parse(rawPayload);
    slug = parsed.slug;
    validated = parsed;
  }

  const safe = sanitizeSlug(slug);
  if (!safe) {
    throw new Error("Invalid content slug.");
  }

  const serialized = `${JSON.stringify(validated, null, 2)}\n`;
  const relPath = `content/${collection}/${safe}.json`;

  const githubResult = await commitToGitHub(
    relPath,
    serialized,
    `content(${collection}): update ${safe} via Studio (${actorLogin})`
  );
  if (githubResult) return githubResult;

  await writeAtomicFile(path.join(CONTENT_ROOT, collection, `${safe}.json`), serialized);
  return { savedTo: "local-repository", path: relPath };
}

import fs from "fs/promises";
import path from "path";
import { getGitHubContentWriteConfig } from "./auth";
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

export class ContentWritePolicyError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "ContentWritePolicyError";
    this.statusCode = statusCode;
  }
}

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

export interface StudioCollections {
  projects: Project[];
  research: ResearchArticle[];
  experiments: Experiment[];
  journal: JournalEntry[];
}

export interface ContentWriteResult {
  savedTo: "local-repository" | "github-repository";
  path: string;
  branch?: string;
  commitUrl?: string;
}

function githubApiHeaders(token: string): Record<string, string> {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "bvilder-labs-studio-cms",
    "Content-Type": "application/json",
  };
}

async function readGitHubJsonFile<T>(
  repo: string,
  branch: string,
  token: string,
  repoRelativePath: string
): Promise<T | null> {
  const apiUrl = `https://api.github.com/repos/${repo}/contents/${repoRelativePath}?ref=${encodeURIComponent(branch)}`;
  const res = await fetch(apiUrl, {
    headers: githubApiHeaders(token),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const payload = (await res.json()) as { content?: string; encoding?: string };
  if (!payload.content || payload.encoding !== "base64") return null;
  const decoded = Buffer.from(payload.content.replace(/\n/g, ""), "base64").toString("utf8");
  return JSON.parse(decoded) as T;
}

async function readGitHubJsonDir<T>(
  repo: string,
  branch: string,
  token: string,
  dirName: string,
  parser: { parse: (input: unknown) => T }
): Promise<T[] | null> {
  const apiUrl = `https://api.github.com/repos/${repo}/contents/content/${dirName}?ref=${encodeURIComponent(branch)}`;
  const listRes = await fetch(apiUrl, {
    headers: githubApiHeaders(token),
    cache: "no-store",
  });
  if (!listRes.ok) return null;
  const entries = (await listRes.json()) as Array<{ name: string; path: string; type: string }>;
  if (!Array.isArray(entries)) return null;

  const jsonEntries = entries
    .filter((e) => e.type === "file" && e.name.endsWith(".json"))
    .sort((a, b) => a.name.localeCompare(b.name));

  const files = await Promise.all(
    jsonEntries.map((entry) =>
      readGitHubJsonFile<unknown>(repo, branch, token, entry.path)
    )
  );

  const parsed: T[] = [];
  for (const raw of files) {
    if (raw !== null) {
      parsed.push(parser.parse(raw));
    }
  }
  return parsed;
}

/**
 * Loads all collections for the owner Editorial Desk (/studio).
 * When durable Git-backed persistence is configured on a non-main branch, reads live
 * directly from GitHub so newly created/edited/deleted drafts are immediately visible
 * across serverless deployments.
 */
export async function getStudioCollections(): Promise<StudioCollections> {
  const gitCfg = getGitHubContentWriteConfig();

  if (gitCfg.configured) {
    try {
      const [ghProjects, ghResearch, ghExperiments, ghJournalRaw] = await Promise.all([
        readGitHubJsonDir(gitCfg.repo, gitCfg.branch, gitCfg.token, "projects", projectSchema),
        readGitHubJsonDir(
          gitCfg.repo,
          gitCfg.branch,
          gitCfg.token,
          "research",
          researchArticleSchema
        ),
        readGitHubJsonDir(
          gitCfg.repo,
          gitCfg.branch,
          gitCfg.token,
          "experiments",
          experimentSchema
        ),
        readGitHubJsonFile<unknown[]>(
          gitCfg.repo,
          gitCfg.branch,
          gitCfg.token,
          "content/journal/entries.json"
        ),
      ]);

      if (ghProjects && ghResearch && ghExperiments && Array.isArray(ghJournalRaw)) {
        const journal = ghJournalRaw
          .map((item) => journalEntrySchema.parse(item))
          .sort((a, b) => b.date.localeCompare(a.date));

        return {
          projects: ghProjects.sort((a, b) => {
            if (a.featured !== b.featured) return a.featured ? -1 : 1;
            return b.releaseDate.localeCompare(a.releaseDate);
          }),
          research: ghResearch.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)),
          experiments: ghExperiments.sort((a, b) => b.date.localeCompare(a.date)),
          journal,
        };
      }
    } catch {
      // Fall back cleanly to deployment-bundled content repository if GitHub API is transiently unreachable
    }
  }

  const [projects, research, experiments, journal] = await Promise.all([
    getAllProjects({ includeDrafts: true }),
    getAllResearch({ includeDrafts: true }),
    getAllExperiments({ includeDrafts: true }),
    getAllJournalEntries({ includeDrafts: true }),
  ]);

  return { projects, research, experiments, journal };
}

function assertWriteTargetAllowed() {
  const gitCfg = getGitHubContentWriteConfig();

  if (gitCfg.blockedProtectedBranch) {
    throw new ContentWritePolicyError(
      "Direct Editorial Desk writes to protected branches ('main' or 'master') are prohibited. Configure a dedicated non-main GITHUB_CONTENT_BRANCH and merge via Pull Request.",
      403
    );
  }

  if (gitCfg.isHostedRuntime && !gitCfg.configured) {
    throw new ContentWritePolicyError(
      "Hosted Editorial Desk writes require Git-backed persistence. Configure GITHUB_CONTENT_TOKEN, GITHUB_CONTENT_REPO, and a non-main GITHUB_CONTENT_BRANCH.",
      503
    );
  }

  return gitCfg;
}

async function commitToGitHub(
  repoRelativePath: string,
  contentString: string,
  commitMessage: string
): Promise<ContentWriteResult | null> {
  const gitCfg = assertWriteTargetAllowed();
  if (!gitCfg.configured) {
    return null;
  }

  const apiBase = `https://api.github.com/repos/${gitCfg.repo}/contents/${repoRelativePath}`;
  const headers = githubApiHeaders(gitCfg.token);

  let existingSha: string | undefined;
  const getResp = await fetch(`${apiBase}?ref=${encodeURIComponent(gitCfg.branch)}`, {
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
      branch: gitCfg.branch,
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
    branch: gitCfg.branch,
    commitUrl: result.commit?.html_url,
  };
}

async function deleteFromGitHub(
  repoRelativePath: string,
  commitMessage: string
): Promise<ContentWriteResult | null> {
  const gitCfg = assertWriteTargetAllowed();
  if (!gitCfg.configured) {
    return null;
  }

  const apiBase = `https://api.github.com/repos/${gitCfg.repo}/contents/${repoRelativePath}`;
  const headers = githubApiHeaders(gitCfg.token);

  const getResp = await fetch(`${apiBase}?ref=${encodeURIComponent(gitCfg.branch)}`, {
    headers,
    cache: "no-store",
  });
  if (getResp.status === 404) {
    throw new ContentWritePolicyError("Requested content record does not exist.", 404);
  }
  if (!getResp.ok) {
    throw new Error(`GitHub content lookup failed with status ${getResp.status}`);
  }

  const existing = (await getResp.json()) as { sha?: string };
  if (!existing.sha) {
    throw new Error("Unable to resolve file SHA for GitHub content deletion.");
  }

  const delResp = await fetch(apiBase, {
    method: "DELETE",
    headers,
    body: JSON.stringify({
      message: commitMessage,
      sha: existing.sha,
      branch: gitCfg.branch,
    }),
  });

  if (!delResp.ok) {
    throw new Error(`GitHub content deletion failed with status ${delResp.status}`);
  }

  const result = (await delResp.json()) as { commit?: { html_url?: string } };
  return {
    savedTo: "github-repository",
    path: repoRelativePath,
    branch: gitCfg.branch,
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
    const { journal: existing } = await getStudioCollections();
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
    throw new ContentWritePolicyError("Invalid content slug.", 400);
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

/**
 * Safely deletes a draft record from the configured non-main Git branch or local repository.
 * Published records must be switched to "draft" before deletion to prevent accidental removal.
 */
export async function deleteContentDraft(
  collection: ContentCollection,
  rawId: string,
  actorLogin: string
): Promise<ContentWriteResult> {
  const safe = sanitizeSlug(rawId);
  if (!safe) {
    throw new ContentWritePolicyError("Invalid content identifier.", 400);
  }

  const collections = await getStudioCollections();

  if (collection === "journal") {
    const target = collections.journal.find((entry) => entry.id === safe);
    if (!target) {
      throw new ContentWritePolicyError("Journal entry not found.", 404);
    }
    if (target.publicationStatus !== "draft") {
      throw new ContentWritePolicyError(
        "Only draft records can be deleted from the Editorial Desk. Switch visibility to 'draft' first.",
        409
      );
    }

    const next = collections.journal.filter((entry) => entry.id !== safe);
    const serialized = `${JSON.stringify(next, null, 2)}\n`;
    const relPath = "content/journal/entries.json";

    const githubResult = await commitToGitHub(
      relPath,
      serialized,
      `content(journal): delete draft ${safe} via Studio (${actorLogin})`
    );
    if (githubResult) return githubResult;

    await writeAtomicFile(path.join(CONTENT_ROOT, "journal", "entries.json"), serialized);
    return { savedTo: "local-repository", path: relPath };
  }

  const list = collections[collection];
  const target = list.find((item) => item.slug === safe);
  if (!target) {
    throw new ContentWritePolicyError("Content record not found.", 404);
  }
  if (target.publicationStatus !== "draft") {
    throw new ContentWritePolicyError(
      "Only draft records can be deleted from the Editorial Desk. Switch visibility to 'draft' first.",
      409
    );
  }

  const relPath = `content/${collection}/${safe}.json`;
  const githubResult = await deleteFromGitHub(
    relPath,
    `content(${collection}): delete draft ${safe} via Studio (${actorLogin})`
  );
  if (githubResult) return githubResult;

  await fs.unlink(path.join(CONTENT_ROOT, collection, `${safe}.json`));
  return { savedTo: "local-repository", path: relPath };
}

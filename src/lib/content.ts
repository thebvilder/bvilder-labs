import fs from "fs/promises";
import path from "path";
import { getStudioStorageStatus, isHostedDeploymentRuntime } from "./auth-config";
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
import { BUNDLED_GIT_BASELINE } from "./git-baseline";
import { auditLog, sanitizeSlug } from "./security";
import {
  deleteStudioDraftTransactional,
  fetchStudioContentRows,
  fetchStudioRevisions,
  restoreStudioRevisionTransactional,
  StudioDbError,
  upsertStudioRecordTransactional,
  type StudioDbRow,
  type StudioRevisionAction,
  type StudioRevisionRecord,
} from "./studio-db";

const CONTENT_ROOT = path.join(process.cwd(), "content");

export type ContentCollection = "projects" | "research" | "experiments" | "journal";

export interface StudioRecordMeta {
  version: number; // 0 indicates unseeded immutable Git baseline; >=1 indicates persisted in Neon
  source: "git-seed" | "studio" | "local-repository";
  updatedBy: string;
  updatedAt: string | null;
}

export interface StudioCollectionsWithMeta {
  projects: Project[];
  research: ResearchArticle[];
  experiments: Experiment[];
  journal: JournalEntry[];
  meta: Record<ContentCollection, Record<string, StudioRecordMeta>>;
  storageMode: "neon-postgresql" | "local-repository" | "hosted-read-only";
  fallbackActive: boolean;
}

export interface ContentWriteResult {
  savedTo: "neon-postgresql" | "local-repository";
  collection: ContentCollection;
  itemId: string;
  version: number;
  action: StudioRevisionAction;
  revisionId?: number;
}

export class ContentWritePolicyError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly currentVersion?: number;

  constructor(
    message: string,
    statusCode: number,
    code = "policy_error",
    currentVersion?: number
  ) {
    super(message);
    this.name = "ContentWritePolicyError";
    this.statusCode = statusCode;
    this.code = code;
    this.currentVersion = currentVersion;
  }
}

async function readGitJsonFiles<T>(
  dirName: "projects" | "research" | "experiments",
  parser: { parse: (input: unknown) => T }
): Promise<T[]> {
  if (isHostedDeploymentRuntime()) {
    return BUNDLED_GIT_BASELINE[dirName].map((raw) => parser.parse(raw));
  }

  const fullDir = path.join(CONTENT_ROOT, dirName);
  let entries: string[];
  try {
    entries = await fs.readdir(fullDir);
  } catch {
    return BUNDLED_GIT_BASELINE[dirName].map((raw) => parser.parse(raw));
  }

  const jsonFiles = entries.filter((file) => file.endsWith(".json")).sort();
  if (jsonFiles.length === 0) {
    return BUNDLED_GIT_BASELINE[dirName].map((raw) => parser.parse(raw));
  }

  const items: T[] = [];

  for (const file of jsonFiles) {
    const raw = await fs.readFile(path.join(fullDir, file), "utf8");
    const parsed = parser.parse(JSON.parse(raw));
    items.push(parsed);
  }

  return items;
}

async function readGitJournalEntries(): Promise<JournalEntry[]> {
  if (isHostedDeploymentRuntime()) {
    return BUNDLED_GIT_BASELINE.journal.map((item) => journalEntrySchema.parse(item));
  }

  const filePath = path.join(CONTENT_ROOT, "journal", "entries.json");
  let raw: string;
  try {
    raw = await fs.readFile(filePath, "utf8");
  } catch {
    return BUNDLED_GIT_BASELINE.journal.map((item) => journalEntrySchema.parse(item));
  }

  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((item) => journalEntrySchema.parse(item));
}

function parseCollectionItem(
  collection: ContentCollection,
  rawPayload: unknown
): { itemId: string; publicationStatus: "draft" | "published"; validated: unknown } {
  if (collection === "projects") {
    const parsed = projectSchema.parse(rawPayload);
    return {
      itemId: parsed.slug,
      publicationStatus: parsed.publicationStatus,
      validated: parsed,
    };
  }
  if (collection === "research") {
    const parsed = researchArticleSchema.parse(rawPayload);
    return {
      itemId: parsed.slug,
      publicationStatus: parsed.publicationStatus,
      validated: parsed,
    };
  }
  if (collection === "experiments") {
    const parsed = experimentSchema.parse(rawPayload);
    return {
      itemId: parsed.slug,
      publicationStatus: parsed.publicationStatus,
      validated: parsed,
    };
  }
  const parsed = journalEntrySchema.parse(rawPayload);
  return {
    itemId: parsed.id,
    publicationStatus: parsed.publicationStatus,
    validated: parsed,
  };
}

/**
 * Merges Neon `studio_content` rows over immutable Git baseline JSON.
 * Authoritative rule: if a record exists in Neon (even unpublished to `draft`),
 * the Neon row strictly overrides the Git baseline so unpublished content NEVER
 * leaks into public pages, metadata, or sitemaps.
 */
function mergeCollectionWithNeon<T>(
  gitItems: T[],
  dbRows: StudioDbRow[] | null,
  getId: (item: T) => string,
  parser: { parse: (input: unknown) => T }
): { items: T[]; meta: Record<string, StudioRecordMeta> } {
  const strictAuthoritative = process.env.STRICT_PUBLISHED_CONTENT === "1";
  const merged = new Map<string, T>();
  const meta: Record<string, StudioRecordMeta> = {};

  for (const item of strictAuthoritative ? [] : gitItems) {
    const id = getId(item);
    merged.set(id, item);
    meta[id] = {
      version: 0,
      source: process.env.DATABASE_URL?.trim() ? "git-seed" : "local-repository",
      updatedBy: "git-seed",
      updatedAt: null,
    };
  }

  if (strictAuthoritative && dbRows === null) {
    throw new Error("Authoritative content database required for production export");
  }

  if (dbRows) {
    for (const row of dbRows) {
      try {
        const parsed = parser.parse(row.payload);
        const id = getId(parsed);
        merged.set(id, parsed);
        meta[id] = {
          version: Number(row.version),
          source: row.source,
          updatedBy: row.updated_by,
          updatedAt: String(row.updated_at),
        };
      } catch {
        if (strictAuthoritative) {
          throw new Error("Invalid authoritative content row; refusing static release");
        }
        auditLog("content.invalid_db_row_skipped", {
          collection: row.collection,
          itemId: row.item_id,
        });
      }
    }
  }

  return { items: Array.from(merged.values()), meta };
}

async function fetchNeonRowsWithFallback(
  collection?: ContentCollection
): Promise<{ rows: StudioDbRow[] | null; fallbackActive: boolean }> {
  const strictAuthoritative = process.env.STRICT_PUBLISHED_CONTENT === "1";
  if (!process.env.DATABASE_URL?.trim()) {
    if (strictAuthoritative) {
      throw new Error("Authoritative content database required for production export");
    }
    return { rows: null, fallbackActive: false };
  }

  try {
    const rows = await fetchStudioContentRows(collection);
    if (strictAuthoritative && rows === null) {
      throw new Error("Authoritative content database required for production export");
    }
    return { rows, fallbackActive: false };
  } catch (error) {
    if (strictAuthoritative) {
      throw new Error("Authoritative content read failed; refusing static release");
    }
    auditLog("content.db_fallback", {
      collection: collection ?? "all",
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return { rows: null, fallbackActive: true };
  }
}

export async function getAllProjects(options?: {
  includeDrafts?: boolean;
}): Promise<Project[]> {
  const [gitItems, { rows }] = await Promise.all([
    readGitJsonFiles("projects", projectSchema),
    fetchNeonRowsWithFallback("projects"),
  ]);

  const { items } = mergeCollectionWithNeon(
    gitItems,
    rows,
    (item) => item.slug,
    projectSchema
  );

  const filtered = options?.includeDrafts
    ? items
    : items.filter((item) => item.publicationStatus === "published");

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
  const [gitItems, { rows }] = await Promise.all([
    readGitJsonFiles("research", researchArticleSchema),
    fetchNeonRowsWithFallback("research"),
  ]);

  const { items } = mergeCollectionWithNeon(
    gitItems,
    rows,
    (item) => item.slug,
    researchArticleSchema
  );

  const filtered = options?.includeDrafts
    ? items
    : items.filter((item) => item.publicationStatus === "published");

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
  const [gitItems, { rows }] = await Promise.all([
    readGitJsonFiles("experiments", experimentSchema),
    fetchNeonRowsWithFallback("experiments"),
  ]);

  const { items } = mergeCollectionWithNeon(
    gitItems,
    rows,
    (item) => item.slug,
    experimentSchema
  );

  const filtered = options?.includeDrafts
    ? items
    : items.filter((item) => item.publicationStatus === "published");

  return filtered.sort((a, b) => b.date.localeCompare(a.date));
}

export async function getAllJournalEntries(options?: {
  includeDrafts?: boolean;
}): Promise<JournalEntry[]> {
  const [gitItems, { rows }] = await Promise.all([
    readGitJournalEntries(),
    fetchNeonRowsWithFallback("journal"),
  ]);

  const { items } = mergeCollectionWithNeon(
    gitItems,
    rows,
    (item) => item.id,
    journalEntrySchema
  );

  const filtered = options?.includeDrafts
    ? items
    : items.filter((entry) => entry.publicationStatus === "published");

  return filtered.sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * Loads all collections + optimistic-concurrency version metadata for the
 * authenticated owner Editorial Desk (/studio).
 */
export async function getStudioCollections(): Promise<StudioCollectionsWithMeta> {
  const storage = getStudioStorageStatus();
  const [gitProjects, gitResearch, gitExperiments, gitJournal, dbResult] =
    await Promise.all([
      readGitJsonFiles("projects", projectSchema),
      readGitJsonFiles("research", researchArticleSchema),
      readGitJsonFiles("experiments", experimentSchema),
      readGitJournalEntries(),
      fetchNeonRowsWithFallback(),
    ]);

  const rowsByCollection = (col: ContentCollection): StudioDbRow[] | null =>
    dbResult.rows ? dbResult.rows.filter((r) => r.collection === col) : null;

  const projectsMerged = mergeCollectionWithNeon(
    gitProjects,
    rowsByCollection("projects"),
    (p) => p.slug,
    projectSchema
  );
  const researchMerged = mergeCollectionWithNeon(
    gitResearch,
    rowsByCollection("research"),
    (r) => r.slug,
    researchArticleSchema
  );
  const experimentsMerged = mergeCollectionWithNeon(
    gitExperiments,
    rowsByCollection("experiments"),
    (e) => e.slug,
    experimentSchema
  );
  const journalMerged = mergeCollectionWithNeon(
    gitJournal,
    rowsByCollection("journal"),
    (j) => j.id,
    journalEntrySchema
  );

  return {
    projects: projectsMerged.items.sort((a, b) => {
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      return b.releaseDate.localeCompare(a.releaseDate);
    }),
    research: researchMerged.items.sort((a, b) =>
      b.publishedAt.localeCompare(a.publishedAt)
    ),
    experiments: experimentsMerged.items.sort((a, b) => b.date.localeCompare(a.date)),
    journal: journalMerged.items.sort((a, b) => b.date.localeCompare(a.date)),
    meta: {
      projects: projectsMerged.meta,
      research: researchMerged.meta,
      experiments: experimentsMerged.meta,
      journal: journalMerged.meta,
    },
    storageMode: storage.mode,
    fallbackActive: dbResult.fallbackActive,
  };
}

async function readSingleGitBaseline(
  collection: ContentCollection,
  itemId: string
): Promise<{ publicationStatus: "draft" | "published"; payload: unknown } | null> {
  if (collection === "journal") {
    const entries = await readGitJournalEntries();
    const match = entries.find((e) => e.id === itemId);
    return match
      ? { publicationStatus: match.publicationStatus, payload: match }
      : null;
  }

  if (isHostedDeploymentRuntime()) {
    const rawItems = BUNDLED_GIT_BASELINE[collection];
    for (const raw of rawItems) {
      const parsed = parseCollectionItem(collection, raw);
      if (parsed.itemId === itemId) {
        return {
          publicationStatus: parsed.publicationStatus,
          payload: parsed.validated,
        };
      }
    }
    return null;
  }

  const filePath = path.join(CONTENT_ROOT, collection, `${itemId}.json`);
  try {
    const raw = JSON.parse(await fs.readFile(filePath, "utf8")) as unknown;
    const parsed = parseCollectionItem(collection, raw);
    return {
      publicationStatus: parsed.publicationStatus,
      payload: parsed.validated,
    };
  } catch {
    return null;
  }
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
  actorLogin: string,
  options?: {
    expectedVersion?: number | null;
    summary?: string;
  }
): Promise<ContentWriteResult> {
  const { itemId, publicationStatus, validated } = parseCollectionItem(
    collection,
    rawPayload
  );
  const safe = sanitizeSlug(itemId);
  if (!safe) {
    throw new ContentWritePolicyError("Invalid content identifier.", 400, "invalid_id");
  }

  const storage = getStudioStorageStatus();

  if (storage.mode === "hosted-read-only") {
    throw new ContentWritePolicyError(
      "Hosted Editorial Desk writes require Neon PostgreSQL DATABASE_URL.",
      503,
      "hosted_read_only"
    );
  }

  if (storage.mode === "neon-postgresql") {
    const expectedVersion =
      options?.expectedVersion === undefined ? null : options.expectedVersion;
    const gitSeedPayloadIfUnseeded =
      expectedVersion === 0 ? await readSingleGitBaseline(collection, safe) : null;

    try {
      const result = await upsertStudioRecordTransactional({
        collection,
        itemId: safe,
        publicationStatus,
        payload: validated,
        actorLogin,
        expectedVersion,
        summary: options?.summary,
        gitSeedPayloadIfUnseeded,
      });

      return {
        savedTo: "neon-postgresql",
        collection,
        itemId: safe,
        version: result.version,
        action: result.action,
        revisionId: result.revisionId,
      };
    } catch (error) {
      if (error instanceof StudioDbError) {
        throw new ContentWritePolicyError(
          error.message,
          error.statusCode,
          error.code,
          error.currentVersion
        );
      }
      throw new ContentWritePolicyError(
        "Database unavailable while saving editorial record. Public pages remain safely served from Git baseline.",
        503,
        "db_unavailable"
      );
    }
  }

  // Local development fallback (no DATABASE_URL configured locally)
  if (collection === "journal") {
    const existing = await readGitJournalEntries();
    const next = existing.filter((item) => item.id !== safe);
    next.push(validated as JournalEntry);
    next.sort((a, b) => b.date.localeCompare(a.date));
    await writeAtomicFile(
      path.join(CONTENT_ROOT, "journal", "entries.json"),
      `${JSON.stringify(next, null, 2)}\n`
    );
    return {
      savedTo: "local-repository",
      collection,
      itemId: safe,
      version: (options?.expectedVersion ?? 0) + 1,
      action: "update",
    };
  }

  await writeAtomicFile(
    path.join(CONTENT_ROOT, collection, `${safe}.json`),
    `${JSON.stringify(validated, null, 2)}\n`
  );
  return {
    savedTo: "local-repository",
    collection,
    itemId: safe,
    version: (options?.expectedVersion ?? 0) + 1,
    action: "update",
  };
}

export async function getContentRevisions(
  collection: ContentCollection,
  rawId: string
): Promise<StudioRevisionRecord[]> {
  const safe = sanitizeSlug(rawId);
  if (!safe) {
    throw new ContentWritePolicyError("Invalid content identifier.", 400, "invalid_id");
  }
  if (!process.env.DATABASE_URL?.trim()) {
    return [];
  }
  try {
    return await fetchStudioRevisions(collection, safe, 30);
  } catch {
    throw new ContentWritePolicyError(
      "Unable to retrieve revision history while database is unavailable.",
      503,
      "db_unavailable"
    );
  }
}

export async function restoreContentRevision(
  collection: ContentCollection,
  rawId: string,
  targetVersion: number,
  expectedVersion: number,
  actorLogin: string
): Promise<ContentWriteResult & { restoredFromVersion: number }> {
  const safe = sanitizeSlug(rawId);
  if (!safe) {
    throw new ContentWritePolicyError("Invalid content identifier.", 400, "invalid_id");
  }
  if (!Number.isInteger(targetVersion) || targetVersion < 1) {
    throw new ContentWritePolicyError("Invalid target revision version.", 400, "invalid_version");
  }
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
    throw new ContentWritePolicyError("Invalid expectedVersion.", 400, "invalid_version");
  }

  const storage = getStudioStorageStatus();
  if (storage.mode !== "neon-postgresql") {
    throw new ContentWritePolicyError(
      "Revision restore requires Neon PostgreSQL DATABASE_URL.",
      503,
      "db_not_configured"
    );
  }

  try {
    const result = await restoreStudioRevisionTransactional({
      collection,
      itemId: safe,
      targetVersion,
      expectedVersion,
      actorLogin,
      validatePayload: (payload) => {
        const parsed = parseCollectionItem(collection, payload);
        return {
          publicationStatus: parsed.publicationStatus,
          validated: parsed.validated,
        };
      },
    });

    return {
      savedTo: "neon-postgresql",
      collection,
      itemId: safe,
      version: result.version,
      action: "restore",
      revisionId: result.revisionId,
      restoredFromVersion: result.restoredFromVersion,
    };
  } catch (error) {
    if (error instanceof StudioDbError) {
      throw new ContentWritePolicyError(
        error.message,
        error.statusCode,
        error.code,
        error.currentVersion
      );
    }
    throw new ContentWritePolicyError(
      "Database unavailable while restoring revision.",
      503,
      "db_unavailable"
    );
  }
}

export async function deleteContentDraft(
  collection: ContentCollection,
  rawId: string,
  actorLogin: string,
  expectedVersion?: number
): Promise<ContentWriteResult> {
  const safe = sanitizeSlug(rawId);
  if (!safe) {
    throw new ContentWritePolicyError("Invalid content identifier.", 400, "invalid_id");
  }

  const storage = getStudioStorageStatus();
  if (storage.mode === "hosted-read-only") {
    throw new ContentWritePolicyError(
      "Hosted Editorial Desk draft deletion requires Neon PostgreSQL DATABASE_URL.",
      503,
      "hosted_read_only"
    );
  }

  if (storage.mode === "neon-postgresql") {
    if (!Number.isInteger(expectedVersion) || (expectedVersion ?? 0) < 1) {
      throw new ContentWritePolicyError(
        "Deleting a draft requires a valid expectedVersion for optimistic concurrency protection.",
        400,
        "missing_version"
      );
    }

    try {
      const result = await deleteStudioDraftTransactional({
        collection,
        itemId: safe,
        expectedVersion: expectedVersion!,
        actorLogin,
      });

      return {
        savedTo: "neon-postgresql",
        collection,
        itemId: safe,
        version: result.deletedVersion,
        action: "delete_draft",
        revisionId: result.revisionId,
      };
    } catch (error) {
      if (error instanceof StudioDbError) {
        throw new ContentWritePolicyError(
          error.message,
          error.statusCode,
          error.code,
          error.currentVersion
        );
      }
      throw new ContentWritePolicyError(
        "Database unavailable while deleting draft.",
        503,
        "db_unavailable"
      );
    }
  }

  // Local dev draft-only deletion
  if (collection === "journal") {
    const existing = await readGitJournalEntries();
    const target = existing.find((e) => e.id === safe);
    if (!target) {
      throw new ContentWritePolicyError("Journal entry not found.", 404, "not_found");
    }
    if (target.publicationStatus !== "draft") {
      throw new ContentWritePolicyError(
        "Only draft records can be deleted. Switch visibility to 'draft' first.",
        409,
        "cannot_delete_published"
      );
    }
    const next = existing.filter((e) => e.id !== safe);
    await writeAtomicFile(
      path.join(CONTENT_ROOT, "journal", "entries.json"),
      `${JSON.stringify(next, null, 2)}\n`
    );
    return {
      savedTo: "local-repository",
      collection,
      itemId: safe,
      version: (expectedVersion ?? 0) + 1,
      action: "delete_draft",
    };
  }

  const filePath = path.join(CONTENT_ROOT, collection, `${safe}.json`);
  const baseline = await readSingleGitBaseline(collection, safe);
  if (!baseline) {
    throw new ContentWritePolicyError("Content record not found.", 404, "not_found");
  }
  if (baseline.publicationStatus !== "draft") {
    throw new ContentWritePolicyError(
      "Only draft records can be deleted. Switch visibility to 'draft' first.",
      409,
      "cannot_delete_published"
    );
  }
  await fs.unlink(filePath);
  return {
    savedTo: "local-repository",
    collection,
    itemId: safe,
    version: (expectedVersion ?? 0) + 1,
    action: "delete_draft",
  };
}

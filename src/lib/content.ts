import fs from "fs/promises";
import path from "path";
import { getStudioStorageStatus, isHostedDeploymentRuntime } from "./auth-config";
import {
  experimentSchema,
  journalEntrySchema,
  parseExperimentFast,
  parseJournalEntryFast,
  parseProjectFast,
  parseResearchArticleFast,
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

/**
 * Fast plain-JSON cloner for returning mutable per-call copies of cached
 * immutable `BUNDLED_GIT_BASELINE` records without `structuredClone` overhead.
 */
function clonePlainJson<T>(value: T): T {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    const len = value.length;
    const out = new Array(len);
    for (let i = 0; i < len; i += 1) {
      out[i] = clonePlainJson(value[i]);
    }
    return out as unknown as T;
  }
  const src = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(src)) {
    out[key] = clonePlainJson(src[key]);
  }
  return out as T;
}

function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      deepFreeze(value[i]);
    }
  } else {
    const rec = value as Record<string, unknown>;
    for (const key of Object.keys(rec)) {
      deepFreeze(rec[key]);
    }
  }
  return Object.freeze(value);
}

/**
 * Module-scope lazy cache strictly for compile-time immutable `BUNDLED_GIT_BASELINE`
 * records. NEVER stores any request-scoped or Neon database data across requests.
 */
interface BaselineCollectionCache<T> {
  items: readonly T[];
  byId: ReadonlyMap<string, T>;
}

let cachedBaselineProjects: BaselineCollectionCache<Project> | null = null;
let cachedBaselineResearch: BaselineCollectionCache<ResearchArticle> | null = null;
let cachedBaselineExperiments: BaselineCollectionCache<Experiment> | null = null;
let cachedBaselineJournal: BaselineCollectionCache<JournalEntry> | null = null;

function buildBaselineCache<T>(
  rawItems: readonly unknown[],
  parser: (input: unknown) => T,
  getId: (item: T) => string
): BaselineCollectionCache<T> {
  const items: T[] = [];
  const byId = new Map<string, T>();
  for (let i = 0; i < rawItems.length; i += 1) {
    const parsed = deepFreeze(parser(rawItems[i]));
    items.push(parsed);
    byId.set(getId(parsed), parsed);
  }
  return { items: Object.freeze(items), byId };
}

function compareDescIsoDate(a: string, b: string): number {
  return a < b ? 1 : a > b ? -1 : 0;
}

function getBundledProjectsCache(): BaselineCollectionCache<Project> {
  if (!cachedBaselineProjects) {
    cachedBaselineProjects = buildBaselineCache(
      BUNDLED_GIT_BASELINE.projects,
      parseProjectFast,
      (item) => item.slug
    );
  }
  return cachedBaselineProjects;
}

function getBundledResearchCache(): BaselineCollectionCache<ResearchArticle> {
  if (!cachedBaselineResearch) {
    cachedBaselineResearch = buildBaselineCache(
      BUNDLED_GIT_BASELINE.research,
      parseResearchArticleFast,
      (item) => item.slug
    );
  }
  return cachedBaselineResearch;
}

function getBundledExperimentsCache(): BaselineCollectionCache<Experiment> {
  if (!cachedBaselineExperiments) {
    cachedBaselineExperiments = buildBaselineCache(
      BUNDLED_GIT_BASELINE.experiments,
      parseExperimentFast,
      (item) => item.slug
    );
  }
  return cachedBaselineExperiments;
}

function getBundledJournalCache(): BaselineCollectionCache<JournalEntry> {
  if (!cachedBaselineJournal) {
    cachedBaselineJournal = buildBaselineCache(
      BUNDLED_GIT_BASELINE.journal,
      parseJournalEntryFast,
      (item) => item.id
    );
  }
  return cachedBaselineJournal;
}

async function readGitJsonFiles<T>(
  dirName: "projects" | "research" | "experiments",
  parseFast: (input: unknown) => T
): Promise<{ items: readonly T[]; fromFrozenCache: boolean }> {
  if (isHostedDeploymentRuntime()) {
    const items =
      dirName === "projects"
        ? getBundledProjectsCache().items
        : dirName === "research"
          ? getBundledResearchCache().items
          : getBundledExperimentsCache().items;
    return { items: items as unknown as readonly T[], fromFrozenCache: true };
  }

  const fullDir = path.join(CONTENT_ROOT, dirName);
  let entries: string[];
  try {
    entries = await fs.readdir(fullDir);
  } catch {
    const items =
      dirName === "projects"
        ? getBundledProjectsCache().items
        : dirName === "research"
          ? getBundledResearchCache().items
          : getBundledExperimentsCache().items;
    return { items: items as unknown as readonly T[], fromFrozenCache: true };
  }

  const jsonFiles = entries.filter((file) => file.endsWith(".json")).sort();
  if (jsonFiles.length === 0) {
    const items =
      dirName === "projects"
        ? getBundledProjectsCache().items
        : dirName === "research"
          ? getBundledResearchCache().items
          : getBundledExperimentsCache().items;
    return { items: items as unknown as readonly T[], fromFrozenCache: true };
  }

  const items: T[] = [];

  for (const file of jsonFiles) {
    const raw = await fs.readFile(path.join(fullDir, file), "utf8");
    const parsed = parseFast(JSON.parse(raw));
    items.push(parsed);
  }

  return { items, fromFrozenCache: false };
}

async function readGitJournalEntries(): Promise<{
  items: readonly JournalEntry[];
  fromFrozenCache: boolean;
}> {
  if (isHostedDeploymentRuntime()) {
    return { items: getBundledJournalCache().items, fromFrozenCache: true };
  }

  const filePath = path.join(CONTENT_ROOT, "journal", "entries.json");
  let raw: string;
  try {
    raw = await fs.readFile(filePath, "utf8");
  } catch {
    return { items: getBundledJournalCache().items, fromFrozenCache: true };
  }

  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return { items: [], fromFrozenCache: false };
  return {
    items: parsed.map((item) => parseJournalEntryFast(item)),
    fromFrozenCache: false,
  };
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
  gitSource: { items: readonly T[]; fromFrozenCache: boolean },
  dbRows: StudioDbRow[] | null,
  getId: (item: T) => string,
  parseFast: (input: unknown) => T
): { items: T[]; meta: Record<string, StudioRecordMeta> } {
  const strictAuthoritative = process.env.STRICT_PUBLISHED_CONTENT === "1";
  const merged = new Map<string, T>();
  const frozenIds = gitSource.fromFrozenCache ? new Set<string>() : null;
  const meta: Record<string, StudioRecordMeta> = {};
  const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());

  for (const item of strictAuthoritative ? [] : gitSource.items) {
    const id = getId(item);
    merged.set(id, item);
    if (frozenIds) frozenIds.add(id);
    meta[id] = {
      version: 0,
      source: hasDatabaseUrl ? "git-seed" : "local-repository",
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
        const parsed = parseFast(row.payload);
        const id = getId(parsed);
        merged.set(id, parsed);
        if (frozenIds) frozenIds.delete(id);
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

  // Clone ONLY surviving frozen baseline items (zero wasted clones when Neon overrides them)
  if (!frozenIds || frozenIds.size === 0) {
    return { items: Array.from(merged.values()), meta };
  }

  const items: T[] = [];
  for (const [id, item] of merged.entries()) {
    items.push(frozenIds.has(id) ? clonePlainJson(item) : item);
  }
  return { items, meta };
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

const EMPTY_GIT_SOURCE = { items: [] as never[], fromFrozenCache: false } as const;

export async function getAllProjects(options?: {
  includeDrafts?: boolean;
}): Promise<Project[]> {
  const strictAuthoritative = process.env.STRICT_PUBLISHED_CONTENT === "1";
  const [gitItems, { rows }] = await Promise.all([
    strictAuthoritative
      ? Promise.resolve(EMPTY_GIT_SOURCE)
      : readGitJsonFiles("projects", parseProjectFast),
    fetchNeonRowsWithFallback("projects"),
  ]);

  const { items } = mergeCollectionWithNeon(
    gitItems,
    rows,
    (item) => item.slug,
    parseProjectFast
  );

  const filtered = options?.includeDrafts
    ? items
    : items.filter((item) => item.publicationStatus === "published");

  return filtered.sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    return compareDescIsoDate(a.releaseDate, b.releaseDate);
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
  const strictAuthoritative = process.env.STRICT_PUBLISHED_CONTENT === "1";
  const [gitItems, { rows }] = await Promise.all([
    strictAuthoritative
      ? Promise.resolve(EMPTY_GIT_SOURCE)
      : readGitJsonFiles("research", parseResearchArticleFast),
    fetchNeonRowsWithFallback("research"),
  ]);

  const { items } = mergeCollectionWithNeon(
    gitItems,
    rows,
    (item) => item.slug,
    parseResearchArticleFast
  );

  const filtered = options?.includeDrafts
    ? items
    : items.filter((item) => item.publicationStatus === "published");

  return filtered.sort((a, b) => compareDescIsoDate(a.publishedAt, b.publishedAt));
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
  const strictAuthoritative = process.env.STRICT_PUBLISHED_CONTENT === "1";
  const [gitItems, { rows }] = await Promise.all([
    strictAuthoritative
      ? Promise.resolve(EMPTY_GIT_SOURCE)
      : readGitJsonFiles("experiments", parseExperimentFast),
    fetchNeonRowsWithFallback("experiments"),
  ]);

  const { items } = mergeCollectionWithNeon(
    gitItems,
    rows,
    (item) => item.slug,
    parseExperimentFast
  );

  const filtered = options?.includeDrafts
    ? items
    : items.filter((item) => item.publicationStatus === "published");

  return filtered.sort((a, b) => compareDescIsoDate(a.date, b.date));
}

export async function getAllJournalEntries(options?: {
  includeDrafts?: boolean;
}): Promise<JournalEntry[]> {
  const strictAuthoritative = process.env.STRICT_PUBLISHED_CONTENT === "1";
  const [gitItems, { rows }] = await Promise.all([
    strictAuthoritative ? Promise.resolve(EMPTY_GIT_SOURCE) : readGitJournalEntries(),
    fetchNeonRowsWithFallback("journal"),
  ]);

  const { items } = mergeCollectionWithNeon(
    gitItems,
    rows,
    (item) => item.id,
    parseJournalEntryFast
  );

  const filtered = options?.includeDrafts
    ? items
    : items.filter((entry) => entry.publicationStatus === "published");

  return filtered.sort((a, b) => compareDescIsoDate(a.date, b.date));
}

/**
 * Loads all collections + optimistic-concurrency version metadata for the
 * authenticated owner Editorial Desk (/studio).
 */
export async function getStudioCollections(): Promise<StudioCollectionsWithMeta> {
  const storage = getStudioStorageStatus();
  const strictAuthoritative = process.env.STRICT_PUBLISHED_CONTENT === "1";
  const [gitProjects, gitResearch, gitExperiments, gitJournal, dbResult] =
    await Promise.all([
      strictAuthoritative
        ? Promise.resolve(EMPTY_GIT_SOURCE)
        : readGitJsonFiles("projects", parseProjectFast),
      strictAuthoritative
        ? Promise.resolve(EMPTY_GIT_SOURCE)
        : readGitJsonFiles("research", parseResearchArticleFast),
      strictAuthoritative
        ? Promise.resolve(EMPTY_GIT_SOURCE)
        : readGitJsonFiles("experiments", parseExperimentFast),
      strictAuthoritative ? Promise.resolve(EMPTY_GIT_SOURCE) : readGitJournalEntries(),
      fetchNeonRowsWithFallback(),
    ]);

  let projectRows: StudioDbRow[] | null = null;
  let researchRows: StudioDbRow[] | null = null;
  let experimentRows: StudioDbRow[] | null = null;
  let journalRows: StudioDbRow[] | null = null;

  if (dbResult.rows) {
    projectRows = [];
    researchRows = [];
    experimentRows = [];
    journalRows = [];
    for (let i = 0; i < dbResult.rows.length; i += 1) {
      const row = dbResult.rows[i];
      if (row.collection === "projects") projectRows.push(row);
      else if (row.collection === "research") researchRows.push(row);
      else if (row.collection === "experiments") experimentRows.push(row);
      else if (row.collection === "journal") journalRows.push(row);
    }
  }

  const projectsMerged = mergeCollectionWithNeon(
    gitProjects,
    projectRows,
    (p) => p.slug,
    parseProjectFast
  );
  const researchMerged = mergeCollectionWithNeon(
    gitResearch,
    researchRows,
    (r) => r.slug,
    parseResearchArticleFast
  );
  const experimentsMerged = mergeCollectionWithNeon(
    gitExperiments,
    experimentRows,
    (e) => e.slug,
    parseExperimentFast
  );
  const journalMerged = mergeCollectionWithNeon(
    gitJournal,
    journalRows,
    (j) => j.id,
    parseJournalEntryFast
  );

  return {
    projects: projectsMerged.items.sort((a, b) => {
      if (a.featured !== b.featured) return a.featured ? -1 : 1;
      return compareDescIsoDate(a.releaseDate, b.releaseDate);
    }),
    research: researchMerged.items.sort((a, b) =>
      compareDescIsoDate(a.publishedAt, b.publishedAt)
    ),
    experiments: experimentsMerged.items.sort((a, b) =>
      compareDescIsoDate(a.date, b.date)
    ),
    journal: journalMerged.items.sort((a, b) => compareDescIsoDate(a.date, b.date)),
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
  if (isHostedDeploymentRuntime()) {
    const match =
      collection === "projects"
        ? getBundledProjectsCache().byId.get(itemId)
        : collection === "research"
          ? getBundledResearchCache().byId.get(itemId)
          : collection === "experiments"
            ? getBundledExperimentsCache().byId.get(itemId)
            : getBundledJournalCache().byId.get(itemId);
    return match
      ? {
          publicationStatus: match.publicationStatus,
          payload: clonePlainJson(match),
        }
      : null;
  }

  if (collection === "journal") {
    const { items: entries, fromFrozenCache } = await readGitJournalEntries();
    const match = entries.find((e) => e.id === itemId);
    return match
      ? {
          publicationStatus: match.publicationStatus,
          payload: fromFrozenCache ? clonePlainJson(match) : match,
        }
      : null;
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
    const { items: existing } = await readGitJournalEntries();
    const next = existing.filter((item) => item.id !== safe);
    next.push(validated as JournalEntry);
    next.sort((a, b) => compareDescIsoDate(a.date, b.date));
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
    const { items: existing } = await readGitJournalEntries();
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

import crypto from "crypto";
import { neon } from "@neondatabase/serverless";
import type { ContentCollection } from "./content";

export type StudioRevisionAction =
  | "seed"
  | "create"
  | "update"
  | "publish"
  | "unpublish"
  | "restore"
  | "delete_draft";

export interface StudioDbRow {
  collection: ContentCollection;
  item_id: string;
  publication_status: "draft" | "published";
  version: number;
  payload: unknown;
  content_sha256: string;
  source: "git-seed" | "studio";
  updated_by: string;
  created_at: string;
  updated_at: string;
}

export interface StudioRevisionRecord {
  id: number;
  collection: ContentCollection;
  itemId: string;
  version: number;
  action: StudioRevisionAction;
  publicationStatus: "draft" | "published";
  payload: unknown;
  contentSha256: string;
  actorLogin: string;
  summary: string | null;
  restoredFromVersion: number | null;
  createdAt: string;
}

export class StudioDbError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly currentVersion?: number;

  constructor(
    message: string,
    statusCode: number,
    code: string,
    currentVersion?: number
  ) {
    super(message);
    this.name = "StudioDbError";
    this.statusCode = statusCode;
    this.code = code;
    this.currentVersion = currentVersion;
  }
}

export function computeSerializedSha256(serialized: string): string {
  return crypto.createHash("sha256").update(serialized).digest("hex");
}

export function computeContentSha256(payload: unknown): string {
  return computeSerializedSha256(JSON.stringify(payload));
}

function getSqlClient() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    return null;
  }
  return neon(databaseUrl);
}

/**
 * Fetches persisted records from Neon `studio_content`.
 * Returns null if DATABASE_URL is unset so callers fall back cleanly to Git baseline JSON.
 * Throws if Neon is configured but unreachable (callers decide fallback vs fail-closed).
 */
export async function fetchStudioContentRows(
  collection?: ContentCollection
): Promise<StudioDbRow[] | null> {
  const sql = getSqlClient();
  if (!sql) return null;

  const rows = collection
    ? await sql`
        SELECT
          collection,
          item_id,
          publication_status,
          version,
          payload,
          content_sha256,
          source,
          updated_by,
          created_at,
          updated_at
        FROM studio_content
        WHERE collection = ${collection}
        ORDER BY updated_at DESC
      `
    : await sql`
        SELECT
          collection,
          item_id,
          publication_status,
          version,
          payload,
          content_sha256,
          source,
          updated_by,
          created_at,
          updated_at
        FROM studio_content
        ORDER BY updated_at DESC
      `;

  return rows as StudioDbRow[];
}

export async function fetchStudioRecordMeta(
  collection: ContentCollection,
  itemId: string
): Promise<Pick<StudioDbRow, "version" | "publication_status" | "source"> | null> {
  const sql = getSqlClient();
  if (!sql) return null;

  const rows = (await sql`
    SELECT version, publication_status, source
    FROM studio_content
    WHERE collection = ${collection} AND item_id = ${itemId}
    LIMIT 1
  `) as Array<Pick<StudioDbRow, "version" | "publication_status" | "source">>;

  return rows[0] ?? null;
}

/**
 * Idempotently seeds an existing Git baseline record into `studio_content` (version 1)
 * ONLY when no row exists yet (`ON CONFLICT DO NOTHING`), preventing duplicate seeds
 * or accidental overwriting of Studio edits.
 */
export async function seedBaselineRecordIfMissing(params: {
  collection: ContentCollection;
  itemId: string;
  publicationStatus: "draft" | "published";
  payload: unknown;
}): Promise<boolean> {
  const sql = getSqlClient();
  if (!sql) return false;

  const serialized = JSON.stringify(params.payload);
  const sha256 = computeSerializedSha256(serialized);

  const inserted = (await sql`
    WITH ins AS (
      INSERT INTO studio_content (
        collection,
        item_id,
        publication_status,
        version,
        payload,
        content_sha256,
        source,
        updated_by
      ) VALUES (
        ${params.collection},
        ${params.itemId},
        ${params.publicationStatus},
        1,
        ${serialized}::jsonb,
        ${sha256},
        'git-seed',
        'git-seed'
      )
      ON CONFLICT (collection, item_id) DO NOTHING
      RETURNING collection, item_id, version, publication_status, payload, content_sha256
    )
    INSERT INTO studio_content_revisions (
      collection,
      item_id,
      version,
      action,
      publication_status,
      payload,
      content_sha256,
      actor_login,
      summary
    )
    SELECT
      collection,
      item_id,
      version,
      'seed',
      publication_status,
      payload,
      content_sha256,
      'git-seed',
      'Initial immutable Git baseline seed'
    FROM ins
    RETURNING version
  `) as Array<{ version: number }>;

  return inserted.length > 0;
}

/**
 * Atomically creates or updates a Studio record with optimistic concurrency control
 * (`expectedVersion`) and transactional revision recording in a single SQL CTE.
 */
export async function upsertStudioRecordTransactional(params: {
  collection: ContentCollection;
  itemId: string;
  publicationStatus: "draft" | "published";
  payload: unknown;
  actorLogin: string;
  expectedVersion: number | null;
  summary?: string;
  gitSeedPayloadIfUnseeded?: {
    publicationStatus: "draft" | "published";
    payload: unknown;
  } | null;
}): Promise<{
  version: number;
  action: StudioRevisionAction;
  revisionId: number;
  contentSha256: string;
}> {
  const sql = getSqlClient();
  if (!sql) {
    throw new StudioDbError(
      "Neon PostgreSQL DATABASE_URL is not configured.",
      503,
      "db_not_configured"
    );
  }

  const serialized = JSON.stringify(params.payload);
  const sha256 = computeSerializedSha256(serialized);

  // If editing a Git baseline item not yet seeded in Neon (expectedVersion === 0),
  // seed v1 idempotently first so revision history captures the original Git baseline cleanly.
  let effectiveExpectedVersion = params.expectedVersion;
  if (effectiveExpectedVersion === 0 && params.gitSeedPayloadIfUnseeded) {
    await seedBaselineRecordIfMissing({
      collection: params.collection,
      itemId: params.itemId,
      publicationStatus: params.gitSeedPayloadIfUnseeded.publicationStatus,
      payload: params.gitSeedPayloadIfUnseeded.payload,
    });
    const current = await fetchStudioRecordMeta(params.collection, params.itemId);
    if (current && current.version !== 1) {
      throw new StudioDbError(
        `Concurrent edit conflict: record is already at version ${current.version}. Reload before saving.`,
        409,
        "version_conflict",
        current.version
      );
    }
    effectiveExpectedVersion = 1;
  }

  // Case 1: Creating a brand-new item (`expectedVersion === null`)
  if (effectiveExpectedVersion === null) {
    const existing = await fetchStudioRecordMeta(params.collection, params.itemId);
    if (existing) {
      throw new StudioDbError(
        `Record '${params.itemId}' already exists at version ${existing.version}. Reload and provide expectedVersion to update.`,
        409,
        "already_exists",
        existing.version
      );
    }

    const action: StudioRevisionAction =
      params.publicationStatus === "published" ? "publish" : "create";
    const summary =
      params.summary?.trim() ||
      (action === "publish"
        ? `Created and published ${params.itemId}`
        : `Created draft ${params.itemId}`);

    const created = (await sql`
      WITH ins AS (
        INSERT INTO studio_content (
          collection,
          item_id,
          publication_status,
          version,
          payload,
          content_sha256,
          source,
          updated_by
        ) VALUES (
          ${params.collection},
          ${params.itemId},
          ${params.publicationStatus},
          1,
          ${serialized}::jsonb,
          ${sha256},
          'studio',
          ${params.actorLogin}
        )
        ON CONFLICT (collection, item_id) DO NOTHING
        RETURNING collection, item_id, version, publication_status, payload, content_sha256
      ),
      rev AS (
        INSERT INTO studio_content_revisions (
          collection,
          item_id,
          version,
          action,
          publication_status,
          payload,
          content_sha256,
          actor_login,
          summary
        )
        SELECT
          collection,
          item_id,
          version,
          ${action},
          publication_status,
          payload,
          content_sha256,
          ${params.actorLogin},
          ${summary}
        FROM ins
        RETURNING id, version
      )
      SELECT id, version FROM rev
    `) as Array<{ id: number; version: number }>;

    if (created.length === 0) {
      const latest = await fetchStudioRecordMeta(params.collection, params.itemId);
      throw new StudioDbError(
        `Concurrent create conflict: '${params.itemId}' was created by another request.`,
        409,
        "version_conflict",
        latest?.version
      );
    }

    return {
      version: Number(created[0].version),
      action,
      revisionId: Number(created[0].id),
      contentSha256: sha256,
    };
  }

  // Case 2: Updating an existing item with strict optimistic concurrency check
  const current = await fetchStudioRecordMeta(params.collection, params.itemId);
  if (!current) {
    throw new StudioDbError(
      `Record '${params.itemId}' no longer exists in ${params.collection}.`,
      404,
      "not_found"
    );
  }
  if (current.version !== effectiveExpectedVersion) {
    throw new StudioDbError(
      `Concurrent edit conflict: expected version ${effectiveExpectedVersion}, but server is at version ${current.version}. Reload before saving.`,
      409,
      "version_conflict",
      current.version
    );
  }

  let action: StudioRevisionAction = "update";
  if (current.publication_status === "draft" && params.publicationStatus === "published") {
    action = "publish";
  } else if (
    current.publication_status === "published" &&
    params.publicationStatus === "draft"
  ) {
    action = "unpublish";
  }

  const summary =
    params.summary?.trim() ||
    (action === "publish"
      ? `Published ${params.itemId}`
      : action === "unpublish"
        ? `Unpublished ${params.itemId} to draft`
        : `Updated ${params.itemId}`);

  const updated = (await sql`
    WITH upd AS (
      UPDATE studio_content
      SET
        publication_status = ${params.publicationStatus},
        version = version + 1,
        payload = ${serialized}::jsonb,
        content_sha256 = ${sha256},
        source = 'studio',
        updated_by = ${params.actorLogin},
        updated_at = NOW()
      WHERE collection = ${params.collection}
        AND item_id = ${params.itemId}
        AND version = ${effectiveExpectedVersion}
      RETURNING collection, item_id, version, publication_status, payload, content_sha256
    ),
    rev AS (
      INSERT INTO studio_content_revisions (
        collection,
        item_id,
        version,
        action,
        publication_status,
        payload,
        content_sha256,
        actor_login,
        summary
      )
      SELECT
        collection,
        item_id,
        version,
        ${action},
        publication_status,
        payload,
        content_sha256,
        ${params.actorLogin},
        ${summary}
      FROM upd
      RETURNING id, version
    )
    SELECT id, version FROM rev
  `) as Array<{ id: number; version: number }>;

  if (updated.length === 0) {
    const latest = await fetchStudioRecordMeta(params.collection, params.itemId);
    throw new StudioDbError(
      `Concurrent edit conflict while saving '${params.itemId}'. Reload and retry.`,
      409,
      "version_conflict",
      latest?.version
    );
  }

  return {
    version: Number(updated[0].version),
    action,
    revisionId: Number(updated[0].id),
    contentSha256: sha256,
  };
}

/**
 * Lists immutable revision history snapshots for a single content record.
 */
export async function fetchStudioRevisions(
  collection: ContentCollection,
  itemId: string,
  limit = 25
): Promise<StudioRevisionRecord[]> {
  const sql = getSqlClient();
  if (!sql) return [];

  const boundedLimit = Math.max(1, Math.min(50, Math.floor(limit)));
  const rows = (await sql`
    SELECT
      id,
      collection,
      item_id,
      version,
      action,
      publication_status,
      payload,
      content_sha256,
      actor_login,
      summary,
      restored_from_version,
      created_at
    FROM studio_content_revisions
    WHERE collection = ${collection} AND item_id = ${itemId}
    ORDER BY version DESC, id DESC
    LIMIT ${boundedLimit}
  `) as Array<{
    id: number;
    collection: ContentCollection;
    item_id: string;
    version: number;
    action: StudioRevisionAction;
    publication_status: "draft" | "published";
    payload: unknown;
    content_sha256: string;
    actor_login: string;
    summary: string | null;
    restored_from_version: number | null;
    created_at: string;
  }>;

  return rows.map((row) => ({
    id: Number(row.id),
    collection: row.collection,
    itemId: row.item_id,
    version: Number(row.version),
    action: row.action,
    publicationStatus: row.publication_status,
    payload: row.payload,
    contentSha256: row.content_sha256,
    actorLogin: row.actor_login,
    summary: row.summary,
    restoredFromVersion:
      row.restored_from_version === null ? null : Number(row.restored_from_version),
    createdAt: String(row.created_at),
  }));
}

/**
 * Atomically restores a historical revision snapshot as a new incremented version
 * (`action = 'restore'`, `restored_from_version = targetVersion`) with optimistic concurrency check.
 */
export async function restoreStudioRevisionTransactional(params: {
  collection: ContentCollection;
  itemId: string;
  targetVersion: number;
  expectedVersion: number;
  actorLogin: string;
  validatePayload: (payload: unknown) => {
    publicationStatus: "draft" | "published";
    validated: unknown;
  };
}): Promise<{
  version: number;
  restoredFromVersion: number;
  revisionId: number;
  publicationStatus: "draft" | "published";
}> {
  const sql = getSqlClient();
  if (!sql) {
    throw new StudioDbError(
      "Neon PostgreSQL DATABASE_URL is not configured.",
      503,
      "db_not_configured"
    );
  }

  const targetRows = (await sql`
    SELECT version, payload, publication_status
    FROM studio_content_revisions
    WHERE collection = ${params.collection}
      AND item_id = ${params.itemId}
      AND version = ${params.targetVersion}
    ORDER BY id DESC
    LIMIT 1
  `) as Array<{
    version: number;
    payload: unknown;
    publication_status: "draft" | "published";
  }>;

  const target = targetRows[0];
  if (!target) {
    throw new StudioDbError(
      `Revision v${params.targetVersion} was not found for '${params.itemId}'.`,
      404,
      "revision_not_found"
    );
  }

  const { publicationStatus, validated } = params.validatePayload(target.payload);
  const serialized = JSON.stringify(validated);
  const sha256 = computeSerializedSha256(serialized);
  const summary = `Restored ${params.itemId} from revision v${params.targetVersion}`;

  const restored = (await sql`
    WITH upd AS (
      UPDATE studio_content
      SET
        publication_status = ${publicationStatus},
        version = version + 1,
        payload = ${serialized}::jsonb,
        content_sha256 = ${sha256},
        source = 'studio',
        updated_by = ${params.actorLogin},
        updated_at = NOW()
      WHERE collection = ${params.collection}
        AND item_id = ${params.itemId}
        AND version = ${params.expectedVersion}
      RETURNING collection, item_id, version, publication_status, payload, content_sha256
    ),
    rev AS (
      INSERT INTO studio_content_revisions (
        collection,
        item_id,
        version,
        action,
        publication_status,
        payload,
        content_sha256,
        actor_login,
        summary,
        restored_from_version
      )
      SELECT
        collection,
        item_id,
        version,
        'restore',
        publication_status,
        payload,
        content_sha256,
        ${params.actorLogin},
        ${summary},
        ${params.targetVersion}
      FROM upd
      RETURNING id, version
    )
    SELECT id, version FROM rev
  `) as Array<{ id: number; version: number }>;

  if (restored.length === 0) {
    const latest = await fetchStudioRecordMeta(params.collection, params.itemId);
    if (!latest) {
      throw new StudioDbError(
        `Record '${params.itemId}' does not exist.`,
        404,
        "not_found"
      );
    }
    throw new StudioDbError(
      `Concurrent edit conflict during restore: expected version ${params.expectedVersion}, server is at version ${latest.version}.`,
      409,
      "version_conflict",
      latest.version
    );
  }

  return {
    version: Number(restored[0].version),
    restoredFromVersion: params.targetVersion,
    revisionId: Number(restored[0].id),
    publicationStatus,
  };
}

/**
 * Atomically deletes a draft record and appends a permanent `delete_draft` audit revision.
 * Published records are strictly protected (`publication_status = 'draft'`).
 */
export async function deleteStudioDraftTransactional(params: {
  collection: ContentCollection;
  itemId: string;
  expectedVersion: number;
  actorLogin: string;
}): Promise<{ revisionId: number; deletedVersion: number }> {
  const sql = getSqlClient();
  if (!sql) {
    throw new StudioDbError(
      "Neon PostgreSQL DATABASE_URL is not configured.",
      503,
      "db_not_configured"
    );
  }

  const current = await fetchStudioRecordMeta(params.collection, params.itemId);
  if (!current) {
    throw new StudioDbError(
      `Draft '${params.itemId}' was not found in ${params.collection}.`,
      404,
      "not_found"
    );
  }
  if (current.publication_status !== "draft") {
    throw new StudioDbError(
      "Only draft records can be deleted from the Editorial Desk. Switch visibility to 'draft' first.",
      409,
      "cannot_delete_published",
      current.version
    );
  }
  if (current.version !== params.expectedVersion) {
    throw new StudioDbError(
      `Concurrent edit conflict: expected version ${params.expectedVersion}, server is at version ${current.version}.`,
      409,
      "version_conflict",
      current.version
    );
  }

  const deleted = (await sql`
    WITH del AS (
      DELETE FROM studio_content
      WHERE collection = ${params.collection}
        AND item_id = ${params.itemId}
        AND publication_status = 'draft'
        AND version = ${params.expectedVersion}
      RETURNING collection, item_id, version, publication_status, payload, content_sha256
    ),
    rev AS (
      INSERT INTO studio_content_revisions (
        collection,
        item_id,
        version,
        action,
        publication_status,
        payload,
        content_sha256,
        actor_login,
        summary
      )
      SELECT
        collection,
        item_id,
        version + 1,
        'delete_draft',
        'draft',
        payload,
        content_sha256,
        ${params.actorLogin},
        ${`Deleted draft ${params.itemId} via Studio`}
      FROM del
      RETURNING id, version
    )
    SELECT id, version FROM rev
  `) as Array<{ id: number; version: number }>;

  if (deleted.length === 0) {
    const latest = await fetchStudioRecordMeta(params.collection, params.itemId);
    throw new StudioDbError(
      `Unable to delete draft '${params.itemId}' due to a concurrent update.`,
      409,
      "version_conflict",
      latest?.version
    );
  }

  return {
    revisionId: Number(deleted[0].id),
    deletedVersion: Number(deleted[0].version),
  };
}

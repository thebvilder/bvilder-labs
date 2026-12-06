import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { neon } from "@neondatabase/serverless";
import { VALID_TARGETS } from "./cloudflare-artifact-lib.mjs";

export const DEFAULT_LEASE_TTL_SECONDS = 15 * 60;
export const DEFAULT_PLAN_REL_PATH = path.join(
  ".cloudflare-build",
  "publish-plan.json"
);

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function getExpectedWorkerName(target) {
  if (target === "evaluation") return "bvilder-labs-static-api";
  if (target === "production") return "bvilder-labs";
  throw new Error(`Invalid target '${target}'. Expected one of: ${VALID_TARGETS.join(", ")}.`);
}

export function computeContentSnapshot(rows) {
  const normalized = [...rows]
    .map((r) => ({
      collection: String(r.collection),
      itemId: String(r.item_id ?? r.itemId),
      publicationStatus: String(r.publication_status ?? r.publicationStatus),
      version: Number(r.version),
      contentSha256: String(r.content_sha256 ?? r.contentSha256 ?? ""),
      title: extractDisplayTitle(r.payload),
    }))
    .sort((a, b) =>
      `${a.collection}:${a.itemId}`.localeCompare(`${b.collection}:${b.itemId}`)
    );

  const publishedItems = normalized.filter((r) => r.publicationStatus === "published");
  const draftItems = normalized.filter((r) => r.publicationStatus !== "published");

  const hash = crypto.createHash("sha256");
  for (const item of publishedItems) {
    hash.update(
      `${item.collection}\0${item.itemId}\0${item.version}\0${item.contentSha256}\n`
    );
  }

  return {
    contentSnapshotSha256: hash.digest("hex"),
    publishedCount: publishedItems.length,
    draftCount: draftItems.length,
    publishedItems: publishedItems.map((i) => ({
      collection: i.collection,
      itemId: i.itemId,
      version: i.version,
      title: i.title,
    })),
    draftItems: draftItems.map((i) => ({
      collection: i.collection,
      itemId: i.itemId,
      version: i.version,
      title: i.title,
    })),
  };
}

function extractDisplayTitle(payload) {
  if (!payload || typeof payload !== "object") return "";
  const rec = payload;
  if (typeof rec.name === "string" && rec.name.trim()) return rec.name.trim();
  if (typeof rec.title === "string" && rec.title.trim()) return rec.title.trim();
  return "";
}

function parseNonNegativeInt(raw, label) {
  if (raw === null || raw === undefined || String(raw).trim() === "") return null;
  const text = String(raw).trim();
  if (!/^\d+$/.test(text)) {
    throw new Error(`Invalid ${label} '${text}'; expected a non-negative integer.`);
  }
  const value = Number(text);
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`Invalid ${label} '${text}'; exceeds safe integer bounds.`);
  }
  return value;
}

function normalizeUuid(raw, label, required = false) {
  if (raw === null || raw === undefined || String(raw).trim() === "") {
    if (required) throw new Error(`Missing required ${label}.`);
    return null;
  }
  const val = String(raw).trim();
  if (!UUID_PATTERN.test(val)) {
    throw new Error(`Invalid ${label} '${val}'; expected a 36-char Cloudflare Worker Version UUID.`);
  }
  return val;
}

async function ensureTargetRow(sql, target, workerName) {
  await sql`
    INSERT INTO static_publish_state (target, worker_name)
    VALUES (${target}, ${workerName})
    ON CONFLICT (target) DO NOTHING
  `;
}

async function appendPublishRun(
  sql,
  {
    target,
    action,
    contentRevisionId,
    contentSnapshotSha256 = "",
    manifestSha256 = null,
    workerVersionId = null,
    previousWorkerVersionId = null,
    gitSha = null,
    runnerId = null,
    reason = null,
  }
) {
  await sql`
    INSERT INTO static_publish_runs (
      target,
      action,
      content_revision_id,
      content_snapshot_sha256,
      manifest_sha256,
      worker_version_id,
      previous_worker_version_id,
      git_sha,
      runner_id,
      reason
    )
    VALUES (
      ${target},
      ${action},
      ${contentRevisionId},
      ${contentSnapshotSha256},
      ${manifestSha256},
      ${workerVersionId},
      ${previousWorkerVersionId},
      ${gitSha},
      ${runnerId},
      ${reason}
    )
  `;
}

/**
 * Durable cross-run publish planner:
 * 1. Acquires cross-runner distributed lease in Neon `static_publish_state`.
 * 2. Computes authoritative monotonic revision ID (`MAX(studio_content_revisions.id)`)
 *    and deterministic `published` snapshot digest from Neon `studio_content`.
 * 3. Rejects stale requested or observed revisions fail-closed (`rejected_stale`).
 * 4. Skips cleanly when content revision, snapshot digest, and git SHA match the
 *    currently active live deployment (`skip_idempotent`), unless `force: true`.
 */
export async function planDurablePublish(
  sql,
  {
    target = "evaluation",
    requestedRevision = null,
    gitSha = null,
    runnerId = null,
    reason = null,
    leaseTtlSeconds = DEFAULT_LEASE_TTL_SECONDS,
    force = false,
  } = {}
) {
  const workerName = getExpectedWorkerName(target);
  const reqRev = parseNonNegativeInt(requestedRevision, "requestedRevision");
  const ttlSec = Math.max(30, Math.min(3600, Math.floor(Number(leaseTtlSeconds) || DEFAULT_LEASE_TTL_SECONDS)));
  const leaseOwner = `${runnerId || "local"}-${crypto.randomBytes(8).toString("hex")}`;

  await ensureTargetRow(sql, target, workerName);

  const leaseRows = await sql`
    UPDATE static_publish_state
    SET lease_owner = ${leaseOwner},
        lease_expires_at = NOW() + (${ttlSec} * INTERVAL '1 second'),
        updated_at = NOW()
    WHERE target = ${target}
      AND (lease_owner IS NULL OR lease_expires_at IS NULL OR lease_expires_at < NOW())
    RETURNING
      target,
      worker_name,
      last_content_revision_id,
      last_content_snapshot_sha256,
      last_manifest_sha256,
      active_worker_version_id,
      previous_worker_version_id,
      active_git_sha,
      active_run_id,
      lease_owner,
      lease_expires_at
  `;

  if (!leaseRows || leaseRows.length === 0) {
    const holderRows = await sql`
      SELECT lease_owner, lease_expires_at
      FROM static_publish_state
      WHERE target = ${target}
      LIMIT 1
    `;
    const holder = holderRows?.[0];
    return {
      status: "blocked",
      action: "lease_held",
      target,
      workerName,
      leaseHolder: holder?.lease_owner ?? "unknown",
      leaseExpiresAt: holder?.lease_expires_at ?? null,
      error: `Concurrent cross-runner static publish blocked: target '${target}' lease held by '${holder?.lease_owner ?? "unknown"}' until ${holder?.lease_expires_at ?? "unknown"}.`,
    };
  }

  const state = leaseRows[0];
  const lastRevisionId = Number(state.last_content_revision_id ?? 0);

  const releaseOnEarlyExit = async () => {
    await sql`
      UPDATE static_publish_state
      SET lease_owner = NULL,
          lease_expires_at = NULL,
          updated_at = NOW()
      WHERE target = ${target} AND lease_owner = ${leaseOwner}
    `;
  };

  try {
    const revRows = await sql`
      SELECT COALESCE(MAX(id), 0) AS max_revision_id
      FROM studio_content_revisions
    `;
    const currentRevisionId = Number(revRows?.[0]?.max_revision_id ?? 0);

    const contentRows = await sql`
      SELECT collection, item_id, publication_status, version, content_sha256, payload
      FROM studio_content
      ORDER BY collection ASC, item_id ASC
    `;
    const snapshot = computeContentSnapshot(contentRows || []);

    // Monotonicity guard 1: explicit requestedRevision cannot trail the live durable watermark
    if (reqRev !== null && reqRev < lastRevisionId) {
      await appendPublishRun(sql, {
        target,
        action: "rejected_stale",
        contentRevisionId: reqRev,
        contentSnapshotSha256: snapshot.contentSnapshotSha256,
        gitSha,
        runnerId,
        reason: `Requested revision ${reqRev} is older than durable live revision ${lastRevisionId}.`,
      });
      await releaseOnEarlyExit();
      return {
        status: "rejected",
        action: "rejected_stale",
        target,
        workerName,
        requestedRevisionId: reqRev,
        currentRevisionId,
        lastDeployedRevisionId: lastRevisionId,
        error: `Refusing stale cross-run publish: requested revision ${reqRev} < durable live revision ${lastRevisionId}.`,
      };
    }

    // Monotonicity guard 2: DB revision counter itself cannot regress below durable watermark
    if (currentRevisionId < lastRevisionId) {
      await appendPublishRun(sql, {
        target,
        action: "rejected_stale",
        contentRevisionId: currentRevisionId,
        contentSnapshotSha256: snapshot.contentSnapshotSha256,
        gitSha,
        runnerId,
        reason: `Observed DB revision ${currentRevisionId} regressed below durable live revision ${lastRevisionId}.`,
      });
      await releaseOnEarlyExit();
      return {
        status: "rejected",
        action: "rejected_stale",
        target,
        workerName,
        currentRevisionId,
        lastDeployedRevisionId: lastRevisionId,
        error: `Refusing regressed cross-run publish: DB revision ${currentRevisionId} < durable live revision ${lastRevisionId}.`,
      };
    }

    const effectiveRevisionId = Math.max(currentRevisionId, reqRev ?? 0);
    const sameRevision = effectiveRevisionId === lastRevisionId;
    const sameSnapshot =
      Boolean(state.last_content_snapshot_sha256) &&
      state.last_content_snapshot_sha256 === snapshot.contentSnapshotSha256;
    const sameGitSha = !gitSha || !state.active_git_sha || state.active_git_sha === gitSha;
    const hasActiveVersion = Boolean(state.active_worker_version_id);

    if (!force && sameRevision && sameSnapshot && sameGitSha && hasActiveVersion) {
      await appendPublishRun(sql, {
        target,
        action: "skipped_idempotent",
        contentRevisionId: effectiveRevisionId,
        contentSnapshotSha256: snapshot.contentSnapshotSha256,
        manifestSha256: state.last_manifest_sha256 || null,
        workerVersionId: state.active_worker_version_id,
        previousWorkerVersionId: state.previous_worker_version_id || null,
        gitSha,
        runnerId,
        reason: reason || "No content or git revision delta since last verified deploy.",
      });
      await releaseOnEarlyExit();
      return {
        status: "ok",
        action: "skip_idempotent",
        target,
        workerName,
        currentRevisionId: effectiveRevisionId,
        lastDeployedRevisionId: lastRevisionId,
        contentSnapshotSha256: snapshot.contentSnapshotSha256,
        activeWorkerVersionId: state.active_worker_version_id,
        previousWorkerVersionId: state.previous_worker_version_id || null,
        publishedCount: snapshot.publishedCount,
        draftCount: snapshot.draftCount,
        publishedItems: snapshot.publishedItems,
        draftItems: snapshot.draftItems,
      };
    }

    return {
      status: "ok",
      action: "publish",
      target,
      workerName,
      leaseOwner,
      currentRevisionId: effectiveRevisionId,
      lastDeployedRevisionId: lastRevisionId,
      contentSnapshotSha256: snapshot.contentSnapshotSha256,
      previousActiveVersionId: state.active_worker_version_id || null,
      publishedCount: snapshot.publishedCount,
      draftCount: snapshot.draftCount,
      publishedItems: snapshot.publishedItems,
      draftItems: snapshot.draftItems,
      plannedAt: new Date().toISOString(),
    };
  } catch (err) {
    await releaseOnEarlyExit().catch(() => {});
    throw err;
  }
}

export async function commitDurablePublish(
  sql,
  {
    target = "evaluation",
    leaseOwner,
    revisionId,
    contentSnapshotSha256,
    manifestSha256,
    workerVersionId,
    previousWorkerVersionId = null,
    gitSha = null,
    runnerId = null,
    reason = null,
  }
) {
  const workerName = getExpectedWorkerName(target);
  if (!leaseOwner || !String(leaseOwner).trim()) {
    throw new Error("commitDurablePublish requires --lease-owner.");
  }
  const rev = parseNonNegativeInt(revisionId, "revisionId");
  if (rev === null) throw new Error("commitDurablePublish requires --revision-id.");
  const newVer = normalizeUuid(workerVersionId, "workerVersionId", true);
  const prevVer = normalizeUuid(previousWorkerVersionId, "previousWorkerVersionId", false);

  const updated = await sql`
    UPDATE static_publish_state
    SET last_content_revision_id = ${rev},
        last_content_snapshot_sha256 = ${contentSnapshotSha256 || ""},
        last_manifest_sha256 = ${manifestSha256 || ""},
        previous_worker_version_id = COALESCE(${prevVer}, active_worker_version_id),
        active_worker_version_id = ${newVer},
        active_git_sha = ${gitSha},
        active_run_id = ${runnerId},
        lease_owner = NULL,
        lease_expires_at = NULL,
        updated_at = NOW()
    WHERE target = ${target}
      AND lease_owner = ${leaseOwner}
      AND last_content_revision_id <= ${rev}
    RETURNING
      target,
      last_content_revision_id,
      active_worker_version_id,
      previous_worker_version_id
  `;

  if (!updated || updated.length === 0) {
    throw new Error(
      `Failed to commit durable publish for target '${target}': lease mismatch or newer revision already committed.`
    );
  }

  const row = updated[0];
  await appendPublishRun(sql, {
    target,
    action: "published",
    contentRevisionId: rev,
    contentSnapshotSha256: contentSnapshotSha256 || "",
    manifestSha256: manifestSha256 || null,
    workerVersionId: newVer,
    previousWorkerVersionId: row.previous_worker_version_id || prevVer,
    gitSha,
    runnerId,
    reason: reason || "Verified edge publish committed.",
  });

  return {
    status: "ok",
    action: "committed",
    target,
    workerName,
    contentRevisionId: Number(row.last_content_revision_id),
    activeWorkerVersionId: row.active_worker_version_id,
    previousWorkerVersionId: row.previous_worker_version_id,
  };
}

export async function recordDurableRollback(
  sql,
  {
    target = "evaluation",
    leaseOwner = null,
    restoredVersionId,
    failedVersionId = null,
    revisionId = 0,
    contentSnapshotSha256 = "",
    gitSha = null,
    runnerId = null,
    reason = null,
  }
) {
  const workerName = getExpectedWorkerName(target);
  const restored = normalizeUuid(restoredVersionId, "restoredVersionId", true);
  const failed = normalizeUuid(failedVersionId, "failedVersionId", false);
  const rev = parseNonNegativeInt(revisionId, "revisionId") ?? 0;

  await ensureTargetRow(sql, target, workerName);

  if (leaseOwner) {
    await sql`
      UPDATE static_publish_state
      SET active_worker_version_id = ${restored},
          lease_owner = CASE WHEN lease_owner = ${leaseOwner} THEN NULL ELSE lease_owner END,
          lease_expires_at = CASE WHEN lease_owner = ${leaseOwner} THEN NULL ELSE lease_expires_at END,
          updated_at = NOW()
      WHERE target = ${target}
    `;
  } else {
    await sql`
      UPDATE static_publish_state
      SET active_worker_version_id = ${restored},
          updated_at = NOW()
      WHERE target = ${target}
    `;
  }

  await appendPublishRun(sql, {
    target,
    action: "rolled_back",
    contentRevisionId: rev,
    contentSnapshotSha256: contentSnapshotSha256 || "",
    workerVersionId: restored,
    previousWorkerVersionId: failed,
    gitSha,
    runnerId,
    reason: reason || "Post-deploy verification failed; rolled back to previous verified Worker version.",
  });

  return {
    status: "ok",
    action: "rolled_back",
    target,
    workerName,
    restoredWorkerVersionId: restored,
    failedWorkerVersionId: failed,
  };
}

export async function releaseDurableLease(
  sql,
  {
    target = "evaluation",
    leaseOwner,
    recordFailure = false,
    revisionId = 0,
    contentSnapshotSha256 = "",
    gitSha = null,
    runnerId = null,
    reason = null,
  }
) {
  const workerName = getExpectedWorkerName(target);
  if (!leaseOwner) {
    return { status: "ok", action: "noop_no_lease", target, workerName };
  }

  const released = await sql`
    UPDATE static_publish_state
    SET lease_owner = NULL,
        lease_expires_at = NULL,
        updated_at = NOW()
    WHERE target = ${target} AND lease_owner = ${leaseOwner}
    RETURNING target
  `;

  if (recordFailure && released && released.length > 0) {
    await appendPublishRun(sql, {
      target,
      action: "failed",
      contentRevisionId: parseNonNegativeInt(revisionId, "revisionId") ?? 0,
      contentSnapshotSha256: contentSnapshotSha256 || "",
      gitSha,
      runnerId,
      reason: reason || "Publish run failed before commit; lease released.",
    });
  }

  return {
    status: "ok",
    action: released && released.length > 0 ? "released" : "already_released",
    target,
    workerName,
  };
}

function parseCliArgs(argv) {
  const [cmd, ...rest] = argv;
  const opts = {};
  for (const arg of rest) {
    if (arg === "--force") {
      opts.force = true;
    } else if (arg === "--record-failure") {
      opts.recordFailure = true;
    } else if (arg.startsWith("--") && arg.includes("=")) {
      const idx = arg.indexOf("=");
      const key = arg.slice(2, idx);
      const val = arg.slice(idx + 1);
      opts[key] = val;
    }
  }
  return { cmd, opts };
}

async function runCli() {
  const { cmd, opts } = parseCliArgs(process.argv.slice(2));
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required for durable cross-run publish ledger operations.");
  }

  const sql = neon(databaseUrl);
  const target = (opts.target || process.env.STATIC_EXPORT_TARGET || "evaluation").trim();
  const root = path.resolve(opts.root || process.cwd());
  const planPath = path.resolve(root, opts["plan-out"] || DEFAULT_PLAN_REL_PATH);

  if (cmd === "plan") {
    const res = await planDurablePublish(sql, {
      target,
      requestedRevision: opts["requested-revision"] ?? null,
      gitSha: opts["git-sha"] || process.env.GITHUB_SHA || null,
      runnerId: opts["runner-id"] || process.env.GITHUB_RUN_ID || null,
      reason: opts.reason || null,
      leaseTtlSeconds: opts["lease-ttl-seconds"] ? Number(opts["lease-ttl-seconds"]) : DEFAULT_LEASE_TTL_SECONDS,
      force: Boolean(opts.force),
    });

    if (res.action === "publish" || res.action === "skip_idempotent") {
      fs.mkdirSync(path.dirname(planPath), { recursive: true });
      fs.writeFileSync(planPath, `${JSON.stringify(res, null, 2)}\n`, "utf8");
    }

    console.log(JSON.stringify(res, null, 2));
    if (res.action === "lease_held") process.exit(2);
    if (res.action === "rejected_stale") process.exit(3);
    return;
  }

  if (cmd === "commit") {
    const res = await commitDurablePublish(sql, {
      target,
      leaseOwner: opts["lease-owner"],
      revisionId: opts["revision-id"],
      contentSnapshotSha256: opts["snapshot-sha"] || "",
      manifestSha256: opts["manifest-sha"] || "",
      workerVersionId: opts["worker-version-id"],
      previousWorkerVersionId: opts["previous-worker-version-id"] || null,
      gitSha: opts["git-sha"] || process.env.GITHUB_SHA || null,
      runnerId: opts["runner-id"] || process.env.GITHUB_RUN_ID || null,
      reason: opts.reason || null,
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (cmd === "rollback") {
    const res = await recordDurableRollback(sql, {
      target,
      leaseOwner: opts["lease-owner"] || null,
      restoredVersionId: opts["restored-version-id"],
      failedVersionId: opts["failed-version-id"] || null,
      revisionId: opts["revision-id"] ?? 0,
      contentSnapshotSha256: opts["snapshot-sha"] || "",
      gitSha: opts["git-sha"] || process.env.GITHUB_SHA || null,
      runnerId: opts["runner-id"] || process.env.GITHUB_RUN_ID || null,
      reason: opts.reason || null,
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (cmd === "release") {
    const res = await releaseDurableLease(sql, {
      target,
      leaseOwner: opts["lease-owner"] || null,
      recordFailure: Boolean(opts.recordFailure),
      revisionId: opts["revision-id"] ?? 0,
      contentSnapshotSha256: opts["snapshot-sha"] || "",
      gitSha: opts["git-sha"] || process.env.GITHUB_SHA || null,
      runnerId: opts["runner-id"] || process.env.GITHUB_RUN_ID || null,
      reason: opts.reason || null,
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (cmd === "status") {
    const stateRows = await sql`
      SELECT * FROM static_publish_state WHERE target = ${target} LIMIT 1
    `;
    const runRows = await sql`
      SELECT id, target, action, content_revision_id, worker_version_id, previous_worker_version_id, git_sha, runner_id, reason, created_at
      FROM static_publish_runs
      WHERE target = ${target}
      ORDER BY id DESC
      LIMIT 10
    `;
    console.log(JSON.stringify({ status: "ok", target, state: stateRows?.[0] ?? null, recentRuns: runRows || [] }, null, 2));
    return;
  }

  throw new Error(`Unknown command '${cmd || ""}'. Expected one of: plan, commit, rollback, release, status.`);
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  runCli().catch((err) => {
    console.error(
      JSON.stringify(
        {
          status: "failed",
          error: err instanceof Error ? err.message : String(err),
        },
        null,
        2
      )
    );
    process.exit(1);
  });
}

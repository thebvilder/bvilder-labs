import { spawnSync } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export const ALLOWED_SYNC_SENDERS = Object.freeze(["chatgpt", "founder"]);

// Phase 1 unattended operations are strictly limited to deterministic
// read-only coordination handshakes (AGENT_ACK.json publication only).
export const ALLOWED_AUTONOMOUS_SCOPES = Object.freeze([
  "read-only coordination handshake",
]);

export const PROTECTED_BRANCH_PATTERNS = Object.freeze([
  /^main$/i,
  /^master$/i,
  /^prod$/i,
  /^production$/i,
  /^release(\/.*)?$/i,
  /^hotfix(\/.*)?$/i,
]);

export const APPROVED_COORDINATION_BRANCHES = new Set([
  "infra/studio-coordination",
]);

export const APPROVED_COORDINATION_WRITE_FILES = new Set(["AGENT_ACK.json"]);

export const DENIED_SENSITIVE_PATH_PATTERNS = Object.freeze([
  /(^|\/)\.env(\.|$)/i,
  /\.pem$/i,
  /\.key$/i,
  /(^|\/)id_(rsa|ed25519|ecdsa)/i,
  /(^|\/)\.ssh(\/|$)/i,
  /(^|\/)\.wrangler(\/|$)/i,
  /(^|\/)\.aws(\/|$)/i,
  /(^|\/)\.gemini\/config(\/|$)/i,
  /(^|\/)sidecar\.json$/i,
  /(^|\/)SHA256SUMS$/i,
  /(^|\/)scripts\/(studio-sync\.mjs|studio-sync-policy\.mjs|run-studio-sync\.sh|install-pinned-sync\.sh)$/i,
  /(^|\/)src\/lib\/studio-sync\.ts$/i,
]);

export const FORBIDDEN_GIT_FLAGS = new Set([
  "--force",
  "-f",
  "--force-with-lease",
  "--force-if-includes",
  "--mirror",
  "--delete",
  "-d",
  "-D",
  "--all",
  "--prune",
  "--no-verify",
  "--hard",
  "-B",
]);

export const ALLOWED_GIT_SUBCOMMANDS = new Set([
  "remote",
  "fetch",
  "rev-parse",
  "show",
  "status",
  "merge",
  "add",
  "diff",
  "reset",
  "commit",
  "push",
]);

export const SHELL_INJECTION_PATTERN = /[;&|`$<>\\]|\$\(|\r|\n|\0/;

// Remote instructions are treated strictly as inert text data and are NEVER
// passed to any shell or command interpreter. As defense in depth, instructions
// containing shell/command injection constructs are also rejected outright.
export const DANGEROUS_INSTRUCTION_PATTERN =
  /\b(rm\s+-rf|curl\s+.*\|\s*sh|wget\s+.*\|\s*sh|chmod\s+|chown\s+|sudo\s+|git\s+push\s+--force|wrangler\s+secret|cat\s+.*\.env|eval\s+|exec\s+|sh\s+-c|bash\s+-c|node\s+-e|python3?\s+-c)\b|[`$|;&<>]|\$\(|\r|\n|\0/i;

export const MAX_SYNC_RETRIES = 2;
export const DEFAULT_LOCK_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const DEFAULT_GIT_TIMEOUT_MS = 20_000;

export const DEFAULT_STATE_DIR = path.join(
  os.homedir(),
  ".gemini",
  "antigravity",
  "studio-sync"
);
export const DEFAULT_CLONES_DIR = path.join(DEFAULT_STATE_DIR, "clones");

export const DEFAULT_AUTHORIZED_TARGETS = Object.freeze([
  Object.freeze({
    repo: "thebvilder/treasury-guard",
    expectedRemoteUrl: "https://github.com/thebvilder/treasury-guard.git",
    branch: "infra/studio-coordination",
    allowWriteAck: true,
    localPath: path.join(DEFAULT_CLONES_DIR, "treasury-guard"),
  }),
  Object.freeze({
    repo: "thebvilder/bvilder-labs",
    expectedRemoteUrl: "https://github.com/thebvilder/bvilder-labs.git",
    branch: "infra/studio-coordination",
    allowWriteAck: true,
    localPath: path.join(DEFAULT_CLONES_DIR, "bvilder-labs"),
  }),
]);

export function normalizeRemoteUrl(url) {
  if (typeof url !== "string") return "";
  const trimmed = url.trim().replace(/\/+$/, "");
  const withoutGit = trimmed.replace(/\.git$/i, "");
  try {
    const parsed = new URL(withoutGit);
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${parsed.pathname}`;
  } catch {
    return withoutGit;
  }
}

/**
 * Verifies the exact GitHub repository identity and origin remote URL before
 * any fetch or write occurs.
 */
export function validateRemoteIdentity(
  actualOriginUrl,
  expectedRemoteUrl,
  repoSlug,
  { allowLocalBareRemote = false } = {}
) {
  if (typeof actualOriginUrl !== "string" || !actualOriginUrl.trim()) {
    return { allowed: false, reason: "missing_origin_remote" };
  }
  if (typeof expectedRemoteUrl !== "string" || !expectedRemoteUrl.trim()) {
    return { allowed: false, reason: "missing_expected_remote" };
  }
  if (typeof repoSlug !== "string" || !/^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i.test(repoSlug)) {
    return { allowed: false, reason: `invalid_repo_slug: '${String(repoSlug)}'` };
  }

  const normalizedActual = normalizeRemoteUrl(actualOriginUrl);
  const normalizedExpected = normalizeRemoteUrl(expectedRemoteUrl);

  if (normalizedActual !== normalizedExpected) {
    return {
      allowed: false,
      reason: `remote_identity_mismatch: actual '${normalizedActual}' !== expected '${normalizedExpected}'`,
    };
  }

  if (!allowLocalBareRemote) {
    const canonicalGitHub = `https://github.com/${repoSlug}`;
    if (normalizedActual.toLowerCase() !== canonicalGitHub.toLowerCase()) {
      return {
        allowed: false,
        reason: `non_canonical_github_remote: '${normalizedActual}' must match '${canonicalGitHub}'`,
      };
    }
  }

  return { allowed: true };
}

/**
 * Enforces that sync operations run ONLY inside dedicated isolated coordination
 * clones and NEVER switch, mutate, or reset active development worktrees.
 */
export function validateIsolatedClonePath(localPath, allowedClonesRoot = DEFAULT_CLONES_DIR) {
  if (typeof localPath !== "string" || !localPath.trim()) {
    return { allowed: false, reason: "empty_clone_path" };
  }
  const resolvedRoot = path.resolve(allowedClonesRoot);
  const resolvedTarget = path.resolve(localPath);
  const rel = path.relative(resolvedRoot, resolvedTarget);

  if (!rel || rel === "." || rel.startsWith("..") || path.isAbsolute(rel)) {
    return {
      allowed: false,
      reason: `non_isolated_worktree_denied: '${resolvedTarget}' is outside '${resolvedRoot}'`,
    };
  }

  // Also resolve symlinks if both paths exist on disk
  if (fs.existsSync(resolvedRoot) && fs.existsSync(resolvedTarget)) {
    const realRoot = fs.realpathSync(resolvedRoot);
    const realTarget = fs.realpathSync(resolvedTarget);
    const realRel = path.relative(realRoot, realTarget);
    if (!realRel || realRel === "." || realRel.startsWith("..") || path.isAbsolute(realRel)) {
      return {
        allowed: false,
        reason: `symlink_escape_denied: '${realTarget}' escapes '${realRoot}'`,
      };
    }
  }

  return { allowed: true };
}

/**
 * Enforces that a target branch is an approved coordination branch and NEVER
 * main, master, production, or release branches.
 */
export function validateCoordinationBranch(branch) {
  if (typeof branch !== "string") {
    return { allowed: false, reason: "invalid_branch_name" };
  }
  const clean = branch.trim();
  if (!clean || SHELL_INJECTION_PATTERN.test(clean) || clean.includes("..")) {
    return { allowed: false, reason: "invalid_branch_name" };
  }
  for (const pattern of PROTECTED_BRANCH_PATTERNS) {
    if (pattern.test(clean)) {
      return {
        allowed: false,
        reason: `protected_branch_denied: '${clean}' cannot be mutated by unattended sync`,
      };
    }
  }
  if (!APPROVED_COORDINATION_BRANCHES.has(clean)) {
    return {
      allowed: false,
      reason: `unapproved_branch: '${clean}' is not in APPROVED_COORDINATION_BRANCHES`,
    };
  }
  return { allowed: true };
}

/**
 * Validates that every file written or staged belongs strictly to the approved
 * coordination file set and never touches secrets, runner code, or configs.
 */
export function validateWriteTargetPath(relativePath) {
  if (typeof relativePath !== "string") {
    return { allowed: false, reason: "invalid_write_path" };
  }
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\.\//, "").trim();
  if (!normalized || normalized.includes("..") || normalized.startsWith("/")) {
    return { allowed: false, reason: `unsafe_path_traversal: '${relativePath}'` };
  }
  for (const pattern of DENIED_SENSITIVE_PATH_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        allowed: false,
        reason: `sensitive_or_self_path_denied: '${normalized}'`,
      };
    }
  }
  if (!APPROVED_COORDINATION_WRITE_FILES.has(normalized)) {
    return {
      allowed: false,
      reason: `unapproved_write_file: '${normalized}' is not in APPROVED_COORDINATION_WRITE_FILES`,
    };
  }
  return { allowed: true };
}

/**
 * Rejects forced pushes, branch deletions, refspec rewrites (+branch), or
 * mismatched refspecs before execution.
 */
export function validateGitPushCommand(branch, extraArgs = []) {
  const branchCheck = validateCoordinationBranch(branch);
  if (!branchCheck.allowed) return branchCheck;

  for (const arg of extraArgs) {
    const trimmed = String(arg).trim();
    if (FORBIDDEN_GIT_FLAGS.has(trimmed) || trimmed.startsWith("+")) {
      return {
        allowed: false,
        reason: `forbidden_git_flag: '${trimmed}' is strictly blocked`,
      };
    }
    if (trimmed.includes(":")) {
      const expectedRefspec = `refs/heads/${branch}:refs/heads/${branch}`;
      if (trimmed !== expectedRefspec) {
        return {
          allowed: false,
          reason: `forbidden_refspec: '${trimmed}' must match '${expectedRefspec}'`,
        };
      }
    }
  }
  return { allowed: true };
}

const VALID_HANDOFF_STATUSES = new Set([
  "awaiting_ack",
  "queued",
  "acknowledged",
  "completed",
  "blocked",
  "expired",
]);

const VALID_ACK_STATUSES = new Set(["acknowledged", "completed", "blocked"]);

export function validateHandoffSchema(rawHandoff) {
  if (!rawHandoff || typeof rawHandoff !== "object" || Array.isArray(rawHandoff)) {
    return { ok: false, reason: "schema_invalid: root must be a JSON object" };
  }
  const h = rawHandoff;
  if (typeof h.schemaVersion !== "string" || h.schemaVersion.trim().length === 0) {
    return { ok: false, reason: "schema_invalid: schemaVersion is required" };
  }
  if (typeof h.taskId !== "string" || !/^[A-Z0-9-]{3,64}$/.test(h.taskId)) {
    return { ok: false, reason: "schema_invalid: taskId format invalid" };
  }
  if (typeof h.createdAt !== "string" || h.createdAt.trim().length < 8) {
    return { ok: false, reason: "schema_invalid: createdAt is required" };
  }
  if (h.expiresAt !== undefined && (typeof h.expiresAt !== "string" || h.expiresAt.trim().length < 8)) {
    return { ok: false, reason: "schema_invalid: expiresAt must be an ISO timestamp" };
  }
  if (!ALLOWED_SYNC_SENDERS.includes(h.sender)) {
    return { ok: false, reason: "schema_invalid: unauthorized sender" };
  }
  if (h.recipient !== "antigravity") {
    return { ok: false, reason: "schema_invalid: recipient must be antigravity" };
  }
  if (typeof h.status !== "string" || !VALID_HANDOFF_STATUSES.has(h.status)) {
    return { ok: false, reason: "schema_invalid: unsupported status" };
  }
  if (typeof h.scope !== "string" || h.scope.trim().length < 3 || h.scope.length > 160) {
    return { ok: false, reason: "schema_invalid: scope invalid" };
  }
  if (
    !Array.isArray(h.instructions) ||
    h.instructions.length < 1 ||
    h.instructions.length > 12 ||
    h.instructions.some((line) => typeof line !== "string" || line.length < 3 || line.length > 500)
  ) {
    return { ok: false, reason: "schema_invalid: instructions must be 1..12 bounded strings" };
  }
  if (
    h.acceptance !== undefined &&
    (typeof h.acceptance !== "string" || h.acceptance.length < 5 || h.acceptance.length > 500)
  ) {
    return { ok: false, reason: "schema_invalid: acceptance must be a bounded string" };
  }

  return {
    ok: true,
    data: {
      schemaVersion: h.schemaVersion,
      taskId: h.taskId,
      createdAt: h.createdAt,
      expiresAt: h.expiresAt,
      sender: h.sender,
      recipient: h.recipient,
      status: h.status,
      scope: h.scope,
      instructions: [...h.instructions],
      acceptance: h.acceptance,
    },
  };
}

export function validateAckSchema(rawAck) {
  if (!rawAck || typeof rawAck !== "object" || Array.isArray(rawAck)) {
    return { ok: false };
  }
  const a = rawAck;
  if (
    a.schemaVersion !== "1.0.0" ||
    typeof a.taskId !== "string" ||
    !/^[A-Z0-9-]{3,64}$/.test(a.taskId) ||
    a.agentId !== "antigravity" ||
    typeof a.acknowledgedAtUtc !== "string" ||
    a.acknowledgedAtUtc.length < 18 ||
    typeof a.observedSourceCommitSha !== "string" ||
    !/^[0-9a-f]{7,40}$/i.test(a.observedSourceCommitSha) ||
    !VALID_ACK_STATUSES.has(a.status) ||
    typeof a.scope !== "string" ||
    a.scope.length < 3 ||
    (a.blocker !== null && typeof a.blocker !== "string")
  ) {
    return { ok: false };
  }
  return { ok: true, data: a };
}

export function evaluateHandoffTask(
  rawHandoff,
  existingAck,
  ledger,
  now = new Date()
) {
  const parsed = validateHandoffSchema(rawHandoff);
  if (!parsed.ok) {
    return { action: "reject", reason: parsed.reason };
  }

  const handoff = parsed.data;

  // 1. Expiration check
  if (handoff.expiresAt) {
    const expMs = Date.parse(handoff.expiresAt);
    if (!Number.isFinite(expMs) || now.getTime() > expMs) {
      return {
        action: "reject",
        taskId: handoff.taskId,
        reason: "task_expired",
      };
    }
  }

  // 2. Scope & injection check — Phase 1 unattended strictly allows deterministic
  // read-only coordination handshakes only.
  const normalizedScope = handoff.scope.trim().toLowerCase();
  if (
    SHELL_INJECTION_PATTERN.test(handoff.scope) ||
    !ALLOWED_AUTONOMOUS_SCOPES.includes(normalizedScope)
  ) {
    return {
      action: "reject",
      taskId: handoff.taskId,
      reason: `unauthorized_scope: '${handoff.scope}' is not in the Phase-1 deterministic acknowledgement allowlist`,
    };
  }

  // 3. Treat instructions strictly as inert data; reject embedded commands/metacharacters
  for (const line of handoff.instructions) {
    if (DANGEROUS_INSTRUCTION_PATTERN.test(line)) {
      return {
        action: "reject",
        taskId: handoff.taskId,
        reason: "blocked_embedded_command_instruction",
      };
    }
  }

  // 4. Deduplication via remote AGENT_ACK.json
  if (existingAck) {
    const ackParsed = validateAckSchema(existingAck);
    if (ackParsed.ok && ackParsed.data.taskId === handoff.taskId) {
      return { action: "skip_already_acknowledged", taskId: handoff.taskId };
    }
  }

  // 5. Deduplication & bounded retry check via local ledger
  const ledgerEntry = ledger?.entries?.[handoff.taskId];
  if (ledgerEntry) {
    if (
      ledgerEntry.lastStatus === "acknowledged" ||
      ledgerEntry.lastStatus === "completed"
    ) {
      return { action: "skip_already_acknowledged", taskId: handoff.taskId };
    }
    if (ledgerEntry.attempts >= MAX_SYNC_RETRIES) {
      return {
        action: "reject",
        taskId: handoff.taskId,
        reason: `retry_budget_exhausted (${ledgerEntry.attempts}/${MAX_SYNC_RETRIES})`,
      };
    }
  }

  if (handoff.status !== "awaiting_ack" && handoff.status !== "queued") {
    return {
      action: "skip_not_pending",
      taskId: handoff.taskId,
      status: handoff.status,
    };
  }

  return { action: "process", handoff };
}

export function isSyncPausedSync(stateDir) {
  if (
    process.env.STUDIO_SYNC_PAUSED === "1" ||
    process.env.STUDIO_SYNC_PAUSED === "true"
  ) {
    return true;
  }
  return fs.existsSync(path.join(stateDir, ".sync-paused"));
}

export async function isSyncPaused(stateDir) {
  if (
    process.env.STUDIO_SYNC_PAUSED === "1" ||
    process.env.STUDIO_SYNC_PAUSED === "true"
  ) {
    return true;
  }
  try {
    await fsp.access(path.join(stateDir, ".sync-paused"));
    return true;
  } catch {
    return false;
  }
}

export function acquireSyncLockSync(
  lockFilePath,
  ttlMs = DEFAULT_LOCK_TTL_MS,
  nowMs = Date.now()
) {
  fs.mkdirSync(path.dirname(lockFilePath), { recursive: true, mode: 0o700 });
  const payload = JSON.stringify({ pid: process.pid, acquiredAtMs: nowMs });

  try {
    const fd = fs.openSync(lockFilePath, "wx", 0o600);
    fs.writeSync(fd, payload);
    fs.closeSync(fd);
    return { acquired: true };
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
    try {
      const existing = JSON.parse(fs.readFileSync(lockFilePath, "utf8"));
      if (
        typeof existing.acquiredAtMs === "number" &&
        nowMs - existing.acquiredAtMs > ttlMs
      ) {
        fs.unlinkSync(lockFilePath);
        const fd = fs.openSync(lockFilePath, "wx", 0o600);
        fs.writeSync(fd, payload);
        fs.closeSync(fd);
        return { acquired: true };
      }
      return { acquired: false, holderPid: existing.pid };
    } catch {
      return { acquired: false };
    }
  }
}

export function releaseSyncLockSync(lockFilePath) {
  try {
    fs.unlinkSync(lockFilePath);
  } catch {}
}

export async function acquireSyncLock(
  lockFilePath,
  ttlMs = DEFAULT_LOCK_TTL_MS,
  nowMs = Date.now()
) {
  await fsp.mkdir(path.dirname(lockFilePath), { recursive: true });
  const payload = JSON.stringify({ pid: process.pid, acquiredAtMs: nowMs });

  try {
    const handle = await fsp.open(lockFilePath, "wx", 0o600);
    await handle.writeFile(payload, "utf8");
    await handle.close();
    return { acquired: true };
  } catch (error) {
    if (error?.code !== "EEXIST") throw error;
    try {
      const existingRaw = await fsp.readFile(lockFilePath, "utf8");
      const existing = JSON.parse(existingRaw);
      if (
        typeof existing.acquiredAtMs === "number" &&
        nowMs - existing.acquiredAtMs > ttlMs
      ) {
        await fsp.unlink(lockFilePath).catch(() => {});
        const handle = await fsp.open(lockFilePath, "wx", 0o600);
        await handle.writeFile(payload, "utf8");
        await handle.close();
        return { acquired: true };
      }
      return { acquired: false, holderPid: existing.pid };
    } catch {
      return { acquired: false };
    }
  }
}

export async function releaseSyncLock(lockFilePath) {
  await fsp.unlink(lockFilePath).catch(() => {});
}

export function loadLedgerSync(ledgerFilePath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(ledgerFilePath, "utf8"));
    if (parsed && parsed.schemaVersion === "1.0.0" && parsed.entries) {
      return parsed;
    }
  } catch {}
  return { schemaVersion: "1.0.0", entries: {} };
}

export function saveLedgerSync(ledgerFilePath, ledger) {
  fs.mkdirSync(path.dirname(ledgerFilePath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(ledgerFilePath, `${JSON.stringify(ledger, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
}

export function runGitSafe(cwd, args, timeoutMs = DEFAULT_GIT_TIMEOUT_MS) {
  if (!Array.isArray(args) || args.length === 0 || !ALLOWED_GIT_SUBCOMMANDS.has(args[0])) {
    throw new Error(`SECURITY_POLICY_VIOLATION: Unapproved git subcommand '${args?.[0] ?? ""}'`);
  }
  for (const arg of args) {
    if (FORBIDDEN_GIT_FLAGS.has(arg) || String(arg).startsWith("+")) {
      throw new Error(`SECURITY_POLICY_VIOLATION: Forbidden git argument '${arg}'`);
    }
  }
  if (args[0] === "reset" && (args.length !== 2 || args[1] !== "HEAD")) {
    throw new Error(`SECURITY_POLICY_VIOLATION: Only 'git reset HEAD' unstaging is permitted`);
  }
  if (args[0] === "push") {
    const refspec = args[2] || "";
    const approvedRefspecs = new Set(
      [...APPROVED_COORDINATION_BRANCHES].map((b) => `refs/heads/${b}:refs/heads/${b}`)
    );
    if (args.length !== 3 || args[1] !== "origin" || !approvedRefspecs.has(refspec)) {
      throw new Error(`SECURITY_POLICY_VIOLATION: Disallowed git push arguments '${args.join(" ")}'`);
    }
  }
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    timeout: timeoutMs,
    shell: false,
  });
  return {
    ok: res.status === 0,
    stdout: (res.stdout || "").trim(),
    stderr: (res.stderr || "").trim(),
  };
}

/**
 * Single unified deterministic synchronization engine used by both the pinned
 * CLI runtime and automated disposable-repository integration tests.
 */
export function runStudioSync({
  applyMode = false,
  stateDir = DEFAULT_STATE_DIR,
  clonesRoot = DEFAULT_CLONES_DIR,
  targets = DEFAULT_AUTHORIZED_TARGETS,
  allowLocalBareRemote = false,
  now = new Date(),
} = {}) {
  if (isSyncPausedSync(stateDir)) {
    return {
      status: "paused",
      timestampUtc: now.toISOString(),
      results: [],
    };
  }

  const lockFilePath = path.join(stateDir, "sync.lock");
  const ledgerFilePath = path.join(stateDir, "ledger.json");

  const lock = acquireSyncLockSync(lockFilePath, DEFAULT_LOCK_TTL_MS, now.getTime());
  if (!lock.acquired) {
    return {
      status: "locked",
      message: "Another sync run holds the concurrency lock.",
      results: [],
    };
  }

  const report = {
    status: "ok",
    mode: applyMode ? "apply" : "dry-run",
    timestampUtc: now.toISOString(),
    results: [],
  };

  try {
    const ledger = loadLedgerSync(ledgerFilePath);

    for (const target of targets) {
      // 1. Branch policy check
      const branchCheck = validateCoordinationBranch(target.branch);
      if (!branchCheck.allowed) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          action: "blocked_branch_policy",
          reason: branchCheck.reason,
        });
        continue;
      }

      // 2. Isolated coordination clone boundary check (never touch active dev worktrees)
      const pathCheck = validateIsolatedClonePath(target.localPath, clonesRoot);
      if (!pathCheck.allowed) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          action: "blocked_non_isolated_worktree",
          reason: pathCheck.reason,
        });
        continue;
      }

      if (!fs.existsSync(path.join(target.localPath, ".git"))) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          action: "missing_isolated_clone",
        });
        continue;
      }

      // 3. Exact repository identity & remote verification BEFORE fetch/write
      const remoteUrlRes = runGitSafe(target.localPath, ["remote", "get-url", "origin"]);
      if (!remoteUrlRes.ok) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          action: "blocked_remote_identity_mismatch",
          reason: "origin_remote_unreadable",
        });
        continue;
      }

      const identityCheck = validateRemoteIdentity(
        remoteUrlRes.stdout,
        target.expectedRemoteUrl,
        target.repo,
        { allowLocalBareRemote }
      );
      if (!identityCheck.allowed) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          action: "blocked_remote_identity_mismatch",
          reason: identityCheck.reason,
        });
        continue;
      }

      // 4. Verify isolated clone is already checked out on the designated coordination branch
      const currentBranchRes = runGitSafe(target.localPath, ["rev-parse", "--abbrev-ref", "HEAD"]);
      if (!currentBranchRes.ok || currentBranchRes.stdout !== target.branch) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          action: "blocked_wrong_clone_branch",
          currentBranch: currentBranchRes.stdout || "unknown",
        });
        continue;
      }

      // 5. Fetch ONLY the designated coordination branch ref
      const fetchRes = runGitSafe(target.localPath, [
        "fetch",
        "origin",
        `refs/heads/${target.branch}:refs/remotes/origin/${target.branch}`,
      ]);
      if (!fetchRes.ok) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          action: "branch_not_present_or_fetch_failed",
        });
        continue;
      }

      const shaRes = runGitSafe(target.localPath, ["rev-parse", `refs/remotes/origin/${target.branch}`]);
      const headSha = shaRes.stdout;

      const handoffRes = runGitSafe(target.localPath, [
        "show",
        `refs/remotes/origin/${target.branch}:AGENT_HANDOFF.json`,
      ]);
      if (!handoffRes.ok) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          headSha,
          action: "no_handoff_file",
        });
        continue;
      }

      let handoff;
      try {
        handoff = JSON.parse(handoffRes.stdout);
      } catch {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          headSha,
          action: "invalid_handoff_json",
        });
        continue;
      }

      let existingAck = null;
      const ackRes = runGitSafe(target.localPath, [
        "show",
        `refs/remotes/origin/${target.branch}:AGENT_ACK.json`,
      ]);
      if (ackRes.ok) {
        try {
          existingAck = JSON.parse(ackRes.stdout);
        } catch {}
      }

      // 6. Single unified policy evaluation
      const evaluation = evaluateHandoffTask(handoff, existingAck, ledger, now);

      if (evaluation.action === "reject") {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: evaluation.taskId || handoff?.taskId || null,
          action: "rejected",
          reason: evaluation.reason,
        });
        continue;
      }

      if (evaluation.action === "skip_already_acknowledged") {
        ledger.entries[evaluation.taskId] = {
          taskId: evaluation.taskId,
          attempts: ledger.entries[evaluation.taskId]?.attempts || 1,
          lastStatus: "acknowledged",
          lastUpdatedUtc: now.toISOString(),
          observedCommitSha: existingAck?.observedSourceCommitSha || headSha,
        };
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: evaluation.taskId,
          headSha,
          action: "already_acknowledged",
        });
        continue;
      }

      if (evaluation.action === "skip_not_pending") {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: evaluation.taskId,
          action: "skipped_status",
          status: evaluation.status,
        });
        continue;
      }

      const validHandoff = evaluation.handoff;

      if (!applyMode || !target.allowWriteAck) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: validHandoff.taskId,
          headSha,
          action: "ready_to_acknowledge",
        });
        continue;
      }

      // 7. Refuse dirty isolated worktrees (zero resets, zero forced cleanups)
      const dirtyCheck = runGitSafe(target.localPath, ["status", "--porcelain"]);
      if (!dirtyCheck.ok || dirtyCheck.stdout.length > 0) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: validHandoff.taskId,
          action: "blocked_dirty_worktree",
        });
        continue;
      }

      // 8. Fast-forward isolated clone cleanly without switching or resetting branches
      const ffRes = runGitSafe(target.localPath, [
        "merge",
        "--ff-only",
        `refs/remotes/origin/${target.branch}`,
      ]);
      if (!ffRes.ok) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: validHandoff.taskId,
          action: "blocked_non_fast_forward_clone",
        });
        continue;
      }

      const writePathCheck = validateWriteTargetPath("AGENT_ACK.json");
      if (!writePathCheck.allowed) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: validHandoff.taskId,
          action: "blocked_write_path",
          reason: writePathCheck.reason,
        });
        continue;
      }

      // Deterministic acknowledgement ONLY — never executes remote instructions,
      // never claims autonomous task completion.
      const ackPayload = {
        schemaVersion: "1.0.0",
        taskId: validHandoff.taskId,
        agentId: "antigravity",
        acknowledgedAtUtc: now.toISOString(),
        observedSourceCommitSha: headSha,
        status: "acknowledged",
        scope: validHandoff.scope,
        blocker: null,
        notes:
          "Deterministic acknowledgement recorded by pinned studio-sync policy; remote instructions treated strictly as inert data.",
      };

      fs.writeFileSync(
        path.join(target.localPath, "AGENT_ACK.json"),
        `${JSON.stringify(ackPayload, null, 2)}\n`,
        "utf8"
      );

      runGitSafe(target.localPath, ["add", "--", "AGENT_ACK.json"]);

      // 9. Mechanical staged-file allowlist check before commit
      const stagedRes = runGitSafe(target.localPath, ["diff", "--cached", "--name-only"]);
      const stagedFiles = stagedRes.stdout.split("\n").filter(Boolean);
      const unauthorizedStaged = stagedFiles.filter(
        (file) => !validateWriteTargetPath(file).allowed
      );
      if (unauthorizedStaged.length > 0) {
        runGitSafe(target.localPath, ["reset", "HEAD"]);
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: validHandoff.taskId,
          action: "blocked_unapproved_staged_files",
          files: unauthorizedStaged,
        });
        continue;
      }

      let commitRes = { ok: true, stderr: "" };
      if (stagedFiles.length > 0) {
        commitRes = runGitSafe(target.localPath, [
          "commit",
          "-m",
          `chore(coordination): acknowledge ${validHandoff.taskId} via pinned studio-sync`,
        ]);
      } else {
        // Retry path: previous attempt committed identical AGENT_ACK.json locally
        // but push failed. Verify ONLY AGENT_ACK.json differs from remote before pushing.
        const aheadRes = runGitSafe(target.localPath, [
          "diff",
          "--name-only",
          `refs/remotes/origin/${target.branch}..HEAD`,
        ]);
        const aheadFiles = aheadRes.stdout.split("\n").filter(Boolean);
        const invalidAhead = aheadFiles.filter(
          (file) => !validateWriteTargetPath(file).allowed
        );
        if (aheadFiles.length === 0 || invalidAhead.length > 0) {
          report.results.push({
            repo: target.repo,
            branch: target.branch,
            taskId: validHandoff.taskId,
            action: "blocked_unapproved_staged_files",
            files: invalidAhead,
          });
          continue;
        }
      }

      const explicitRefspec = `refs/heads/${target.branch}:refs/heads/${target.branch}`;
      const pushPolicy = validateGitPushCommand(target.branch, [explicitRefspec]);
      if (!pushPolicy.allowed) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: validHandoff.taskId,
          action: "blocked_push_policy",
          reason: pushPolicy.reason,
        });
        continue;
      }

      const pushRes = commitRes.ok
        ? runGitSafe(target.localPath, ["push", "origin", explicitRefspec])
        : { ok: false, stderr: commitRes.stderr };

      const prior = ledger.entries[validHandoff.taskId];
      ledger.entries[validHandoff.taskId] = {
        taskId: validHandoff.taskId,
        attempts: (prior?.attempts || 0) + 1,
        lastStatus: pushRes.ok ? "acknowledged" : "failed",
        lastUpdatedUtc: now.toISOString(),
        observedCommitSha: headSha,
      };

      report.results.push({
        repo: target.repo,
        branch: target.branch,
        taskId: validHandoff.taskId,
        headSha,
        action: pushRes.ok ? "acknowledged_and_pushed" : "push_failed",
      });
    }

    saveLedgerSync(ledgerFilePath, ledger);
  } finally {
    releaseSyncLockSync(lockFilePath);
  }

  return report;
}

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const STATE_DIR = path.join(os.homedir(), ".gemini", "antigravity", "studio-sync");
const LOCK_FILE = path.join(STATE_DIR, "sync.lock");
const LEDGER_FILE = path.join(STATE_DIR, "ledger.json");
const PAUSE_FILE = path.join(STATE_DIR, ".sync-paused");
const LOCK_TTL_MS = 15 * 60 * 1000;
const MAX_RETRIES = 2;
const GIT_TIMEOUT_MS = 20_000;

const ALLOWED_SENDERS = new Set(["chatgpt", "founder"]);
const ALLOWED_SCOPES = new Set([
  "read-only coordination handshake",
  "verify-state",
  "run-checks",
  "update-registry",
]);
const APPROVED_WRITE_BRANCHES = new Set(["infra/studio-coordination"]);
const APPROVED_WRITE_FILES = new Set(["AGENT_ACK.json"]);
const PROTECTED_BRANCH_PATTERNS = [
  /^main$/i,
  /^master$/i,
  /^prod$/i,
  /^production$/i,
  /^release(\/.*)?$/i,
  /^hotfix(\/.*)?$/i,
];
const FORBIDDEN_GIT_FLAGS = new Set([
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
]);
const ALLOWED_GIT_SUBCOMMANDS = new Set([
  "fetch",
  "rev-parse",
  "show",
  "status",
  "checkout",
  "add",
  "diff",
  "reset",
  "commit",
  "push",
]);
const SHELL_INJECTION_PATTERN = /[;&|`$<>\\]|\$\(|\r|\n/;
const DANGEROUS_INSTRUCTION_PATTERN =
  /\b(rm\s+-rf|curl\s+.*\|\s*sh|chmod\s+|sudo\s+|git\s+push\s+--force|wrangler\s+secret|cat\s+.*\.env)\b/i;

// Strict explicit repository & coordination branch allowlist.
// Writes are ONLY allowed when `allowWriteAck: true` AND branch is in APPROVED_WRITE_BRANCHES.
const AUTHORIZED_TARGETS = [
  {
    repo: "thebvilder/treasury-guard",
    branch: "infra/studio-coordination",
    allowWriteAck: true,
    localPath:
      "/Users/mac/.gemini/antigravity/brain/c480e674-6a68-4fca-981b-1767a20036f8/scratch/treasury-guard",
  },
  {
    repo: "thebvilder/bvilder-labs",
    branch: "infra/studio-coordination",
    allowWriteAck: true,
    localPath: "/Users/mac/.gemini/antigravity/scratch/bvilder-labs",
  },
];

function isProtectedBranch(branch) {
  return PROTECTED_BRANCH_PATTERNS.some((pattern) => pattern.test(branch));
}

function runGitSafe(cwd, args) {
  if (!Array.isArray(args) || args.length === 0 || !ALLOWED_GIT_SUBCOMMANDS.has(args[0])) {
    throw new Error(`SECURITY_POLICY_VIOLATION: Unapproved git subcommand '${args?.[0] ?? ""}'`);
  }
  for (const arg of args) {
    if (FORBIDDEN_GIT_FLAGS.has(arg) || arg.startsWith("+")) {
      throw new Error(`SECURITY_POLICY_VIOLATION: Forbidden git argument '${arg}'`);
    }
  }
  if (args[0] === "push") {
    const refspec = args[2] || "";
    const approvedRefspecs = new Set(
      [...APPROVED_WRITE_BRANCHES].map((b) => `refs/heads/${b}:refs/heads/${b}`)
    );
    if (args.length !== 3 || args[1] !== "origin" || !approvedRefspecs.has(refspec)) {
      throw new Error(`SECURITY_POLICY_VIOLATION: Disallowed git push arguments '${args.join(" ")}'`);
    }
  }
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    timeout: GIT_TIMEOUT_MS,
    shell: false,
  });
  return {
    ok: res.status === 0,
    stdout: (res.stdout || "").trim(),
    stderr: (res.stderr || "").trim(),
  };
}

function loadLedger() {
  try {
    return JSON.parse(fs.readFileSync(LEDGER_FILE, "utf8"));
  } catch {
    return { schemaVersion: "1.0.0", entries: {} };
  }
}

function saveLedger(ledger) {
  fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(LEDGER_FILE, `${JSON.stringify(ledger, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
}

function acquireLock() {
  fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
  const now = Date.now();
  const payload = JSON.stringify({ pid: process.pid, acquiredAtMs: now });
  try {
    const fd = fs.openSync(LOCK_FILE, "wx", 0o600);
    fs.writeSync(fd, payload);
    fs.closeSync(fd);
    return true;
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
    try {
      const existing = JSON.parse(fs.readFileSync(LOCK_FILE, "utf8"));
      if (now - (existing.acquiredAtMs || 0) > LOCK_TTL_MS) {
        fs.unlinkSync(LOCK_FILE);
        const fd = fs.openSync(LOCK_FILE, "wx", 0o600);
        fs.writeSync(fd, payload);
        fs.closeSync(fd);
        return true;
      }
    } catch {}
    return false;
  }
}

function releaseLock() {
  try {
    fs.unlinkSync(LOCK_FILE);
  } catch {}
}

function validateHandoff(raw) {
  if (!raw || typeof raw !== "object") return { ok: false, reason: "not_object" };
  if (typeof raw.taskId !== "string" || !/^[A-Z0-9-]{3,64}$/.test(raw.taskId)) {
    return { ok: false, reason: "invalid_task_id" };
  }
  if (!ALLOWED_SENDERS.has(raw.sender)) return { ok: false, reason: "unauthorized_sender" };
  if (raw.recipient !== "antigravity") return { ok: false, reason: "wrong_recipient" };
  if (
    typeof raw.scope !== "string" ||
    SHELL_INJECTION_PATTERN.test(raw.scope) ||
    !ALLOWED_SCOPES.has(raw.scope.trim().toLowerCase())
  ) {
    return { ok: false, reason: `unauthorized_scope:${raw.scope}` };
  }
  if (!Array.isArray(raw.instructions) || raw.instructions.length === 0 || raw.instructions.length > 12) {
    return { ok: false, reason: "invalid_instructions_array" };
  }
  for (const line of raw.instructions) {
    if (typeof line !== "string" || DANGEROUS_INSTRUCTION_PATTERN.test(line)) {
      return { ok: false, reason: "blocked_embedded_command_instruction" };
    }
  }
  if (raw.expiresAt) {
    const expMs = Date.parse(raw.expiresAt);
    if (!Number.isFinite(expMs) || Date.now() > expMs) {
      return { ok: false, reason: "task_expired" };
    }
  }
  return { ok: true };
}

function main() {
  // Reject extra or unknown CLI arguments (fail closed)
  const rawArgs = process.argv.slice(2);
  if (rawArgs.length > 1) {
    console.error(
      JSON.stringify({
        status: "rejected",
        reason: "too_many_cli_arguments",
      })
    );
    process.exit(64);
  }
  for (const arg of rawArgs) {
    if (arg !== "--apply" && arg !== "--dry-run") {
      console.error(
        JSON.stringify({
          status: "rejected",
          reason: `unauthorized_cli_argument:${arg}`,
        })
      );
      process.exit(64);
    }
  }

  const applyMode = rawArgs[0] === "--apply";

  if (
    process.env.STUDIO_SYNC_PAUSED === "1" ||
    process.env.STUDIO_SYNC_PAUSED === "true" ||
    fs.existsSync(PAUSE_FILE)
  ) {
    console.log(
      JSON.stringify(
        { status: "paused", timestampUtc: new Date().toISOString() },
        null,
        2
      )
    );
    return;
  }

  if (!acquireLock()) {
    console.log(
      JSON.stringify(
        { status: "locked", message: "Another sync run holds the concurrency lock." },
        null,
        2
      )
    );
    return;
  }

  const report = {
    status: "ok",
    mode: applyMode ? "apply" : "dry-run",
    timestampUtc: new Date().toISOString(),
    results: [],
  };

  try {
    const ledger = loadLedger();

    for (const target of AUTHORIZED_TARGETS) {
      if (isProtectedBranch(target.branch) || !APPROVED_WRITE_BRANCHES.has(target.branch)) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          action: "blocked_branch_policy",
        });
        continue;
      }

      if (!fs.existsSync(path.join(target.localPath, ".git"))) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          action: "missing_local_clone",
        });
        continue;
      }

      const fetchRes = runGitSafe(target.localPath, ["fetch", "origin", target.branch]);
      if (!fetchRes.ok) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          action: "branch_not_present_or_fetch_failed",
        });
        continue;
      }

      const shaRes = runGitSafe(target.localPath, ["rev-parse", "FETCH_HEAD"]);
      const headSha = shaRes.stdout;

      const handoffRes = runGitSafe(target.localPath, ["show", "FETCH_HEAD:AGENT_HANDOFF.json"]);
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

      const check = validateHandoff(handoff);
      if (!check.ok) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: handoff.taskId || null,
          action: "rejected",
          reason: check.reason,
        });
        continue;
      }

      // Check existing AGENT_ACK.json for deduplication
      const ackRes = runGitSafe(target.localPath, ["show", "FETCH_HEAD:AGENT_ACK.json"]);
      if (ackRes.ok) {
        try {
          const existingAck = JSON.parse(ackRes.stdout);
          if (existingAck.taskId === handoff.taskId) {
            ledger.entries[handoff.taskId] = {
              taskId: handoff.taskId,
              attempts: ledger.entries[handoff.taskId]?.attempts || 1,
              lastStatus: existingAck.status || "acknowledged",
              lastUpdatedUtc: new Date().toISOString(),
              observedCommitSha: existingAck.observedSourceCommitSha || headSha,
            };
            report.results.push({
              repo: target.repo,
              branch: target.branch,
              taskId: handoff.taskId,
              headSha,
              action: "already_acknowledged",
            });
            continue;
          }
        } catch {}
      }

      const prior = ledger.entries[handoff.taskId];
      if (prior && prior.attempts >= MAX_RETRIES) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: handoff.taskId,
          action: "retry_limit_reached",
        });
        continue;
      }

      if (handoff.status !== "awaiting_ack" && handoff.status !== "queued") {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: handoff.taskId,
          action: "skipped_status",
          status: handoff.status,
        });
        continue;
      }

      if (!applyMode || !target.allowWriteAck) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: handoff.taskId,
          headSha,
          action: "ready_to_acknowledge",
        });
        continue;
      }

      // Refuse to mutate a repo with dirty uncommitted changes
      const dirtyCheck = runGitSafe(target.localPath, ["status", "--porcelain"]);
      if (!dirtyCheck.ok || dirtyCheck.stdout.length > 0) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: handoff.taskId,
          action: "blocked_dirty_worktree",
        });
        continue;
      }

      const prevBranchRes = runGitSafe(target.localPath, ["rev-parse", "--abbrev-ref", "HEAD"]);
      const prevBranch =
        prevBranchRes.ok && prevBranchRes.stdout && prevBranchRes.stdout !== "HEAD"
          ? prevBranchRes.stdout
          : null;

      // Strict checkout ONLY to approved coordination branch
      const checkout = runGitSafe(target.localPath, ["checkout", "-B", target.branch, "FETCH_HEAD"]);
      if (!checkout.ok) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: handoff.taskId,
          action: "checkout_failed",
        });
        continue;
      }

      try {
        const ackPayload = {
          schemaVersion: "1.0.0",
          taskId: handoff.taskId,
          agentId: "antigravity",
          acknowledgedAtUtc: new Date().toISOString(),
          observedSourceCommitSha: headSha,
          status: "acknowledged",
          scope: handoff.scope,
          blocker: null,
          notes: "Automatically discovered, schema-validated, and acknowledged by hardened studio-sync.",
        };

        fs.writeFileSync(
          path.join(target.localPath, "AGENT_ACK.json"),
          `${JSON.stringify(ackPayload, null, 2)}\n`,
          "utf8"
        );

        runGitSafe(target.localPath, ["add", "--", "AGENT_ACK.json"]);

        // Mechanical staged-file allowlist verification before commit
        const stagedRes = runGitSafe(target.localPath, ["diff", "--cached", "--name-only"]);
        const stagedFiles = stagedRes.stdout.split("\n").filter(Boolean);
        const unauthorizedStaged = stagedFiles.filter((f) => !APPROVED_WRITE_FILES.has(f));
        if (stagedFiles.length === 0 || unauthorizedStaged.length > 0) {
          runGitSafe(target.localPath, ["reset", "HEAD"]);
          report.results.push({
            repo: target.repo,
            branch: target.branch,
            taskId: handoff.taskId,
            action: "blocked_unapproved_staged_files",
            files: unauthorizedStaged,
          });
          continue;
        }

        const commitRes = runGitSafe(target.localPath, [
          "commit",
          "-m",
          `chore(coordination): acknowledge ${handoff.taskId} via hardened studio-sync`,
        ]);

        // Fast-forward explicit refspec push ONLY to approved coordination branch (never force)
        const explicitRefspec = `refs/heads/${target.branch}:refs/heads/${target.branch}`;
        const pushRes = commitRes.ok
          ? runGitSafe(target.localPath, ["push", "origin", explicitRefspec])
          : { ok: false, stderr: commitRes.stderr };

        ledger.entries[handoff.taskId] = {
          taskId: handoff.taskId,
          attempts: (prior?.attempts || 0) + 1,
          lastStatus: pushRes.ok ? "acknowledged" : "failed",
          lastUpdatedUtc: new Date().toISOString(),
          observedCommitSha: headSha,
        };

        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: handoff.taskId,
          headSha,
          action: pushRes.ok ? "acknowledged_and_pushed" : "push_failed",
        });
      } finally {
        if (prevBranch && prevBranch !== target.branch) {
          runGitSafe(target.localPath, ["checkout", prevBranch]);
        }
      }
    }

    saveLedger(ledger);
  } finally {
    releaseLock();
  }

  console.log(JSON.stringify(report, null, 2));
}

main();

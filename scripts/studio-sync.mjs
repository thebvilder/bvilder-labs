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

const AUTHORIZED_TARGETS = [
  {
    repo: "thebvilder/treasury-guard",
    branch: "infra/studio-coordination",
    localPath:
      "/Users/mac/.gemini/antigravity/brain/c480e674-6a68-4fca-981b-1767a20036f8/scratch/treasury-guard",
  },
  {
    repo: "thebvilder/bvilder-labs",
    branch: "feature/cinematic-experience",
    localPath: "/Users/mac/.gemini/antigravity/scratch/bvilder-labs",
  },
];

function runGit(cwd, args) {
  const res = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    timeout: GIT_TIMEOUT_MS,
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
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(LEDGER_FILE, `${JSON.stringify(ledger, null, 2)}\n`, "utf8");
}

function acquireLock() {
  fs.mkdirSync(STATE_DIR, { recursive: true });
  const now = Date.now();
  const payload = JSON.stringify({ pid: process.pid, acquiredAtMs: now });
  try {
    const fd = fs.openSync(LOCK_FILE, "wx");
    fs.writeSync(fd, payload);
    fs.closeSync(fd);
    return true;
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
    try {
      const existing = JSON.parse(fs.readFileSync(LOCK_FILE, "utf8"));
      if (now - (existing.acquiredAtMs || 0) > LOCK_TTL_MS) {
        fs.unlinkSync(LOCK_FILE);
        const fd = fs.openSync(LOCK_FILE, "wx");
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
  if (typeof raw.scope !== "string" || !ALLOWED_SCOPES.has(raw.scope.trim().toLowerCase())) {
    return { ok: false, reason: `unauthorized_scope:${raw.scope}` };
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
  const applyMode = process.argv.includes("--apply");

  if (
    process.env.STUDIO_SYNC_PAUSED === "1" ||
    process.env.STUDIO_SYNC_PAUSED === "true" ||
    fs.existsSync(PAUSE_FILE)
  ) {
    console.log(JSON.stringify({ status: "paused", timestampUtc: new Date().toISOString() }, null, 2));
    return;
  }

  if (!acquireLock()) {
    console.log(JSON.stringify({ status: "locked", message: "Another sync run holds the lock." }, null, 2));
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
      if (!fs.existsSync(path.join(target.localPath, ".git"))) {
        report.results.push({ repo: target.repo, branch: target.branch, action: "missing_local_clone" });
        continue;
      }

      const fetchRes = runGit(target.localPath, ["fetch", "origin", target.branch]);
      if (!fetchRes.ok) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          action: "fetch_failed",
          error: fetchRes.stderr.slice(0, 200),
        });
        continue;
      }

      const shaRes = runGit(target.localPath, ["rev-parse", "FETCH_HEAD"]);
      const headSha = shaRes.stdout;

      const handoffRes = runGit(target.localPath, ["show", "FETCH_HEAD:AGENT_HANDOFF.json"]);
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
      const ackRes = runGit(target.localPath, ["show", "FETCH_HEAD:AGENT_ACK.json"]);
      if (ackRes.ok) {
        try {
          const existingAck = JSON.parse(ackRes.stdout);
          if (existingAck.taskId === handoff.taskId) {
            ledger.entries[handoff.taskId] = {
              taskId: handoff.taskId,
              attempts: (ledger.entries[handoff.taskId]?.attempts || 0) + 1,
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

      if (!applyMode) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: handoff.taskId,
          headSha,
          action: "ready_to_acknowledge",
        });
        continue;
      }

      // Apply bounded acknowledgement strictly on the coordination branch
      const checkout = runGit(target.localPath, ["checkout", "-B", target.branch, "FETCH_HEAD"]);
      if (!checkout.ok) {
        report.results.push({
          repo: target.repo,
          branch: target.branch,
          taskId: handoff.taskId,
          action: "checkout_failed",
        });
        continue;
      }

      const ackPayload = {
        schemaVersion: "1.0.0",
        taskId: handoff.taskId,
        agentId: "antigravity",
        acknowledgedAtUtc: new Date().toISOString(),
        observedSourceCommitSha: headSha,
        status: "acknowledged",
        scope: handoff.scope,
        blocker: null,
        notes: "Automatically discovered, schema-validated, and acknowledged by studio-sync.",
      };

      fs.writeFileSync(
        path.join(target.localPath, "AGENT_ACK.json"),
        `${JSON.stringify(ackPayload, null, 2)}\n`,
        "utf8"
      );

      runGit(target.localPath, ["add", "AGENT_ACK.json"]);
      const commitRes = runGit(target.localPath, [
        "commit",
        "-m",
        `chore(coordination): acknowledge ${handoff.taskId} via studio-sync`,
      ]);
      const pushRes = commitRes.ok
        ? runGit(target.localPath, ["push", "origin", target.branch])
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
    }

    saveLedger(ledger);
  } finally {
    releaseLock();
  }

  console.log(JSON.stringify(report, null, 2));
}

main();

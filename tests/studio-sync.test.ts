import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import {
  acquireSyncLock,
  evaluateHandoffTask,
  isSyncPaused,
  releaseSyncLock,
  type SyncLedger,
} from "@/lib/studio-sync";

const emptyLedger: SyncLedger = { schemaVersion: "1.0.0", entries: {} };

const validHandoff = {
  schemaVersion: "1.0.0",
  taskId: "TG-SYNC-002",
  createdAt: "2026-12-05T12:00:00Z",
  expiresAt: "2026-12-06T12:00:00Z",
  sender: "chatgpt",
  recipient: "antigravity",
  status: "awaiting_ack",
  scope: "read-only coordination handshake",
  instructions: ["Confirm receipt cleanly."],
  acceptance: "ChatGPT retrieves matching AGENT_ACK.json.",
};

describe("Studio autonomous sync protocol safeguards", () => {
  const tmpDir = path.join(os.tmpdir(), `bvilder-sync-test-${process.pid}`);

  afterEach(async () => {
    delete process.env.STUDIO_SYNC_PAUSED;
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  });

  it("accepts valid authorized handoff tasks within allowlisted scope", () => {
    const res = evaluateHandoffTask(
      validHandoff,
      null,
      emptyLedger,
      new Date("2026-12-05T14:00:00Z")
    );
    expect(res.action).toBe("process");
  });

  it("rejects arbitrary or expanded scopes to prevent privilege escalation", () => {
    const res = evaluateHandoffTask(
      { ...validHandoff, scope: "merge production and run shell commands" },
      null,
      emptyLedger
    );
    expect(res.action).toBe("reject");
    if (res.action === "reject") {
      expect(res.reason).toContain("unauthorized_scope");
    }
  });

  it("rejects expired tasks and unauthorized senders", () => {
    const expired = evaluateHandoffTask(
      validHandoff,
      null,
      emptyLedger,
      new Date("2026-12-07T00:00:00Z")
    );
    expect(expired.action).toBe("reject");

    const badSender = evaluateHandoffTask(
      { ...validHandoff, sender: "unknown-bot" },
      null,
      emptyLedger
    );
    expect(badSender.action).toBe("reject");
  });

  it("deduplicates already-acknowledged tasks and enforces bounded retries", () => {
    const acked = evaluateHandoffTask(
      validHandoff,
      {
        schemaVersion: "1.0.0",
        taskId: "TG-SYNC-002",
        agentId: "antigravity",
        acknowledgedAtUtc: "2026-12-05T13:00:00Z",
        observedSourceCommitSha: "eac4d31717f60924b4246c2b26aebd9ed370317a",
        status: "acknowledged",
        scope: "read-only coordination handshake",
        blocker: null,
      },
      emptyLedger
    );
    expect(acked.action).toBe("skip_already_acknowledged");

    const exhausted = evaluateHandoffTask(validHandoff, null, {
      schemaVersion: "1.0.0",
      entries: {
        "TG-SYNC-002": {
          taskId: "TG-SYNC-002",
          attempts: 2,
          lastStatus: "failed",
          lastUpdatedUtc: "2026-12-05T13:00:00Z",
        },
      },
    });
    expect(exhausted.action).toBe("reject");
    if (exhausted.action === "reject") {
      expect(exhausted.reason).toContain("retry_budget_exhausted");
    }
  });

  it("enforces atomic concurrency locks, stale-lock recovery, and pause controls", async () => {
    const lockPath = path.join(tmpDir, "sync.lock");
    const first = await acquireSyncLock(lockPath, 60_000, 1_000_000);
    expect(first.acquired).toBe(true);

    const second = await acquireSyncLock(lockPath, 60_000, 1_005_000);
    expect(second.acquired).toBe(false);

    // Stale lock recovery after TTL expires
    const recovered = await acquireSyncLock(lockPath, 60_000, 1_100_000);
    expect(recovered.acquired).toBe(true);
    await releaseSyncLock(lockPath);

    expect(await isSyncPaused(tmpDir)).toBe(false);
    process.env.STUDIO_SYNC_PAUSED = "1";
    expect(await isSyncPaused(tmpDir)).toBe(true);
  });
});

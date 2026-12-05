import fs from "fs/promises";
import path from "path";
import { z } from "zod";

export const ALLOWED_SYNC_SENDERS = ["chatgpt", "founder"] as const;
export const ALLOWED_AUTONOMOUS_SCOPES = [
  "read-only coordination handshake",
  "verify-state",
  "run-checks",
  "update-registry",
] as const;

export const MAX_SYNC_RETRIES = 2;
export const DEFAULT_LOCK_TTL_MS = 15 * 60 * 1000; // 15 minutes

export const agentHandoffSchema = z.object({
  schemaVersion: z.string().min(1),
  taskId: z.string().regex(/^[A-Z0-9-]{3,64}$/, "Invalid unique taskId format"),
  createdAt: z.string().min(8),
  expiresAt: z.string().min(8).optional(),
  sender: z.enum(ALLOWED_SYNC_SENDERS),
  recipient: z.literal("antigravity"),
  status: z.enum([
    "awaiting_ack",
    "queued",
    "acknowledged",
    "completed",
    "blocked",
    "expired",
  ]),
  scope: z.string().min(3).max(160),
  instructions: z.array(z.string().min(3).max(500)).min(1).max(12),
  acceptance: z.string().min(5).max(500).optional(),
});

export type AgentHandoff = z.infer<typeof agentHandoffSchema>;

export const agentAckSchema = z.object({
  schemaVersion: z.literal("1.0.0"),
  taskId: z.string().regex(/^[A-Z0-9-]{3,64}$/),
  agentId: z.literal("antigravity"),
  acknowledgedAtUtc: z.string().min(18),
  observedSourceCommitSha: z.string().regex(/^[0-9a-f]{7,40}$/i),
  status: z.enum(["acknowledged", "completed", "blocked"]),
  scope: z.string().min(3),
  blocker: z.string().nullable(),
  notes: z.string().optional(),
});

export type AgentAck = z.infer<typeof agentAckSchema>;

export interface SyncLedgerEntry {
  taskId: string;
  attempts: number;
  lastStatus: "acknowledged" | "completed" | "blocked" | "failed";
  lastUpdatedUtc: string;
  observedCommitSha?: string;
}

export interface SyncLedger {
  schemaVersion: "1.0.0";
  entries: Record<string, SyncLedgerEntry>;
}

export type HandoffEvaluation =
  | { action: "process"; handoff: AgentHandoff }
  | { action: "skip_already_acknowledged"; taskId: string }
  | { action: "skip_not_pending"; taskId: string; status: string }
  | { action: "reject"; reason: string; taskId?: string };

export function evaluateHandoffTask(
  rawHandoff: unknown,
  existingAck: unknown | null,
  ledger: SyncLedger,
  now = new Date()
): HandoffEvaluation {
  const parsed = agentHandoffSchema.safeParse(rawHandoff);
  if (!parsed.success) {
    return {
      action: "reject",
      reason: `schema_invalid: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`,
    };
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

  // 2. Scope authorization check (prevents arbitrary command execution or privilege expansion)
  const normalizedScope = handoff.scope.trim().toLowerCase();
  if (
    !(ALLOWED_AUTONOMOUS_SCOPES as readonly string[]).includes(normalizedScope)
  ) {
    return {
      action: "reject",
      taskId: handoff.taskId,
      reason: `unauthorized_scope: '${handoff.scope}' is not in the safe autonomous allowlist`,
    };
  }

  // 3. Deduplication via remote AGENT_ACK.json
  if (existingAck) {
    const ackParsed = agentAckSchema.safeParse(existingAck);
    if (ackParsed.success && ackParsed.data.taskId === handoff.taskId) {
      return { action: "skip_already_acknowledged", taskId: handoff.taskId };
    }
  }

  // 4. Deduplication & bounded retry check via local ledger
  const ledgerEntry = ledger.entries[handoff.taskId];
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

export async function isSyncPaused(stateDir: string): Promise<boolean> {
  if (
    process.env.STUDIO_SYNC_PAUSED === "1" ||
    process.env.STUDIO_SYNC_PAUSED === "true"
  ) {
    return true;
  }
  try {
    await fs.access(path.join(stateDir, ".sync-paused"));
    return true;
  } catch {
    return false;
  }
}

export async function acquireSyncLock(
  lockFilePath: string,
  ttlMs = DEFAULT_LOCK_TTL_MS,
  nowMs = Date.now()
): Promise<{ acquired: boolean; holderPid?: number }> {
  await fs.mkdir(path.dirname(lockFilePath), { recursive: true });
  const payload = JSON.stringify({ pid: process.pid, acquiredAtMs: nowMs });

  try {
    const handle = await fs.open(lockFilePath, "wx");
    await handle.writeFile(payload, "utf8");
    await handle.close();
    return { acquired: true };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") {
      throw error;
    }
    // Check if existing lock is stale
    try {
      const existingRaw = await fs.readFile(lockFilePath, "utf8");
      const existing = JSON.parse(existingRaw) as {
        pid?: number;
        acquiredAtMs?: number;
      };
      if (
        typeof existing.acquiredAtMs === "number" &&
        nowMs - existing.acquiredAtMs > ttlMs
      ) {
        await fs.unlink(lockFilePath).catch(() => {});
        const handle = await fs.open(lockFilePath, "wx");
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

export async function releaseSyncLock(lockFilePath: string): Promise<void> {
  await fs.unlink(lockFilePath).catch(() => {});
}

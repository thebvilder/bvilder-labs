export declare const ALLOWED_SYNC_SENDERS: readonly ["chatgpt", "founder"];
export declare const ALLOWED_AUTONOMOUS_SCOPES: readonly ["read-only coordination handshake"];
export declare const PROTECTED_BRANCH_PATTERNS: readonly RegExp[];
export declare const APPROVED_COORDINATION_BRANCHES: Set<string>;
export declare const APPROVED_COORDINATION_WRITE_FILES: Set<string>;
export declare const DENIED_SENSITIVE_PATH_PATTERNS: readonly RegExp[];
export declare const FORBIDDEN_GIT_FLAGS: Set<string>;
export declare const ALLOWED_GIT_SUBCOMMANDS: Set<string>;
export declare const SHELL_INJECTION_PATTERN: RegExp;
export declare const DANGEROUS_INSTRUCTION_PATTERN: RegExp;
export declare const MAX_SYNC_RETRIES: number;
export declare const DEFAULT_LOCK_TTL_MS: number;
export declare const DEFAULT_GIT_TIMEOUT_MS: number;
export declare const DEFAULT_STATE_DIR: string;
export declare const DEFAULT_CLONES_DIR: string;

export interface AuthorizedSyncTarget {
  readonly repo: string;
  readonly expectedRemoteUrl: string;
  readonly branch: string;
  readonly allowWriteAck: boolean;
  readonly localPath: string;
}

export declare const DEFAULT_AUTHORIZED_TARGETS: readonly AuthorizedSyncTarget[];

export interface AgentHandoff {
  schemaVersion: string;
  taskId: string;
  createdAt: string;
  expiresAt?: string;
  sender: "chatgpt" | "founder";
  recipient: "antigravity";
  status: "awaiting_ack" | "queued" | "acknowledged" | "completed" | "blocked" | "expired";
  scope: string;
  instructions: string[];
  acceptance?: string;
}

export interface AgentAck {
  schemaVersion: "1.0.0";
  taskId: string;
  agentId: "antigravity";
  acknowledgedAtUtc: string;
  observedSourceCommitSha: string;
  status: "acknowledged" | "completed" | "blocked";
  scope: string;
  blocker: string | null;
  notes?: string;
}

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

export type PolicyCheckResult =
  | { allowed: true }
  | { allowed: false; reason: string };

export type HandoffEvaluation =
  | { action: "process"; handoff: AgentHandoff }
  | { action: "skip_already_acknowledged"; taskId: string }
  | { action: "skip_not_pending"; taskId: string; status: string }
  | { action: "reject"; reason: string; taskId?: string };

export interface SyncTargetResult {
  repo: string;
  branch: string;
  taskId?: string | null;
  headSha?: string;
  action: string;
  reason?: string;
  status?: string;
  currentBranch?: string;
  files?: string[];
}

export interface SyncReport {
  status: "ok" | "paused" | "locked";
  mode?: "apply" | "dry-run";
  timestampUtc?: string;
  message?: string;
  results: SyncTargetResult[];
}

export declare function normalizeRemoteUrl(url: string): string;
export declare function validateRemoteIdentity(
  actualOriginUrl: string,
  expectedRemoteUrl: string,
  repoSlug: string,
  options?: { allowLocalBareRemote?: boolean }
): PolicyCheckResult;
export declare function validateIsolatedClonePath(
  localPath: string,
  allowedClonesRoot?: string
): PolicyCheckResult;
export declare function validateCoordinationBranch(branch: string): PolicyCheckResult;
export declare function validateWriteTargetPath(relativePath: string): PolicyCheckResult;
export declare function validateGitPushCommand(
  branch: string,
  extraArgs?: string[]
): PolicyCheckResult;
export declare function validateHandoffSchema(
  rawHandoff: unknown
): { ok: true; data: AgentHandoff } | { ok: false; reason: string };
export declare function validateAckSchema(
  rawAck: unknown
): { ok: true; data: AgentAck } | { ok: false };
export declare function evaluateHandoffTask(
  rawHandoff: unknown,
  existingAck: unknown | null,
  ledger: SyncLedger,
  now?: Date
): HandoffEvaluation;
export declare function isSyncPausedSync(stateDir: string): boolean;
export declare function isSyncPaused(stateDir: string): Promise<boolean>;
export declare function acquireSyncLockSync(
  lockFilePath: string,
  ttlMs?: number,
  nowMs?: number
): { acquired: boolean; holderPid?: number };
export declare function releaseSyncLockSync(lockFilePath: string): void;
export declare function acquireSyncLock(
  lockFilePath: string,
  ttlMs?: number,
  nowMs?: number
): Promise<{ acquired: boolean; holderPid?: number }>;
export declare function releaseSyncLock(lockFilePath: string): Promise<void>;
export declare function loadLedgerSync(ledgerFilePath: string): SyncLedger;
export declare function saveLedgerSync(ledgerFilePath: string, ledger: SyncLedger): void;
export declare function runGitSafe(
  cwd: string,
  args: string[],
  timeoutMs?: number
): { ok: boolean; stdout: string; stderr: string };
export declare function runStudioSync(options?: {
  applyMode?: boolean;
  stateDir?: string;
  clonesRoot?: string;
  targets?: readonly AuthorizedSyncTarget[];
  allowLocalBareRemote?: boolean;
  now?: Date;
}): SyncReport;

export const DEFAULT_LEASE_TTL_SECONDS: number;
export const DEFAULT_PLAN_REL_PATH: string;

export interface SnapshotItem {
  collection: string;
  itemId: string;
  version: number;
  title: string;
}

export interface PublishPlanResult {
  status: "ok" | "blocked" | "rejected";
  action: "publish" | "skip_idempotent" | "lease_held" | "rejected_stale";
  target: string;
  workerName: string;
  leaseOwner?: string;
  leaseHolder?: string;
  leaseExpiresAt?: string | null;
  requestedRevisionId?: number;
  currentRevisionId?: number;
  lastDeployedRevisionId?: number;
  contentSnapshotSha256?: string;
  previousActiveVersionId?: string | null;
  activeWorkerVersionId?: string | null;
  previousWorkerVersionId?: string | null;
  publishedCount?: number;
  draftCount?: number;
  publishedItems: SnapshotItem[];
  draftItems: SnapshotItem[];
  plannedAt?: string;
  error?: string;
}

export type SqlClient = (
  strings: TemplateStringsArray,
  ...values: unknown[]
) => Promise<Array<Record<string, unknown>>>;

export function getExpectedWorkerName(target: string): string;
export function computeContentSnapshot(rows: Array<Record<string, unknown>>): {
  contentSnapshotSha256: string;
  publishedCount: number;
  draftCount: number;
  publishedItems: SnapshotItem[];
  draftItems: SnapshotItem[];
};
export function planDurablePublish(
  sql: SqlClient,
  options?: {
    target?: string;
    requestedRevision?: number | string | null;
    gitSha?: string | null;
    runnerId?: string | null;
    reason?: string | null;
    leaseTtlSeconds?: number;
    force?: boolean;
  }
): Promise<PublishPlanResult>;
export function commitDurablePublish(
  sql: SqlClient,
  options: {
    target?: string;
    leaseOwner?: string;
    revisionId: number | string;
    contentSnapshotSha256?: string;
    manifestSha256?: string;
    workerVersionId: string;
    previousWorkerVersionId?: string | null;
    gitSha?: string | null;
    runnerId?: string | null;
    reason?: string | null;
  }
): Promise<{
  status: string;
  action: string;
  target: string;
  workerName: string;
  contentRevisionId: number;
  activeWorkerVersionId: string;
  previousWorkerVersionId: string | null;
}>;
export function recordDurableRollback(
  sql: SqlClient,
  options: {
    target?: string;
    leaseOwner?: string | null;
    restoredVersionId: string;
    failedVersionId?: string | null;
    revisionId?: number | string;
    contentSnapshotSha256?: string;
    gitSha?: string | null;
    runnerId?: string | null;
    reason?: string | null;
  }
): Promise<{
  status: string;
  action: string;
  target: string;
  workerName: string;
  restoredWorkerVersionId: string;
  failedWorkerVersionId: string | null;
}>;
export function releaseDurableLease(
  sql: SqlClient,
  options: {
    target?: string;
    leaseOwner?: string | null;
    recordFailure?: boolean;
    revisionId?: number | string;
    contentSnapshotSha256?: string;
    gitSha?: string | null;
    runnerId?: string | null;
    reason?: string | null;
  }
): Promise<{ status: string; action: string; target: string; workerName: string }>;

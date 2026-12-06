export interface AtomicPublishResult {
  status: "ok";
  action: "publish" | "rollback";
  target: string;
  workerName: string;
  strictPublishedContent: boolean;
  routeCount: number;
  fileCount: number;
  manifestSha256: string;
  totalJsChunks?: number;
  previousBackupAvailable?: boolean;
  contentRevisionWatermark?: string;
  publishSequence?: number;
}

export function acquirePublishLock(params?: {
  root?: string;
  action?: string;
  target?: string;
  lockTtlMs?: number;
}): () => void;

export function atomicStaticPublish(params?: {
  root?: string;
  target?: "evaluation" | "production";
  sourceDir?: string | null;
  sourceProvenancePath?: string | null;
  strictPublishedContent?: boolean | null;
  watermark?: string | number | null;
  lockTtlMs?: number;
}): AtomicPublishResult;

export function rollbackStaticPublish(params?: {
  root?: string;
  expectedTarget?: "evaluation" | "production" | null;
  lockTtlMs?: number;
}): AtomicPublishResult;

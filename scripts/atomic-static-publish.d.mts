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
}

export function atomicStaticPublish(params?: {
  root?: string;
  target?: "evaluation" | "production";
  sourceDir?: string | null;
  strictPublishedContent?: boolean | null;
}): AtomicPublishResult;

export function rollbackStaticPublish(params?: {
  root?: string;
}): AtomicPublishResult;

export interface WranglerConfig {
  name: string;
  workers_dev?: boolean;
  preview_urls?: boolean;
  assets?: {
    directory?: string;
    binding?: string;
    run_worker_first?: boolean | string[];
  };
  vars?: Record<string, string>;
  env?: {
    evaluation?: {
      name: string;
      workers_dev?: boolean;
      preview_urls?: boolean;
      assets?: {
        directory?: string;
        binding?: string;
        run_worker_first?: boolean | string[];
      };
      vars?: Record<string, string>;
    };
  };
}

export const DEFAULT_PROVENANCE_REL_PATH: string;
export const DEFAULT_LOCK_REL_PATH: string;
export const DEFAULT_LOCK_TTL_MS: number;

export interface ParsedWatermark {
  kind: "int" | "iso";
  value?: bigint;
  ms?: number;
  raw: string;
}

export interface ArtifactProvenance {
  schemaVersion: number;
  target: "evaluation" | "production";
  strictPublishedContent: boolean;
  workerName: string;
  gitSha: string;
  builtAt: string;
  routeCount: number;
  fileCount: number;
  manifestSha256: string;
  contentRevisionWatermark?: string;
  publishSequence?: number;
}

export interface VerifyDeployTargetResult {
  ok: boolean;
  errors: string[];
  target?: string;
  workerName?: string;
  provenance?: ArtifactProvenance;
  computed?: {
    fileCount: number;
    routeCount: number;
    manifestSha256: string;
  };
}

export function parseJsonc(raw: string): unknown;
export function loadWranglerConfig(root?: string): WranglerConfig;
export function validateWranglerConfig(config: WranglerConfig): {
  ok: boolean;
  errors: string[];
  workerNames: { production: string; evaluation: string };
};
export function getExpectedWorkerName(
  wranglerConfig: WranglerConfig,
  target: "evaluation" | "production"
): string;
export function computeDirectoryManifest(dirPath: string): {
  fileCount: number;
  routeCount: number;
  manifestSha256: string;
  forbiddenFiles: string[];
};
export function parseWatermark(raw: string | number): ParsedWatermark;
export function compareWatermarks(
  incomingRaw: string | number,
  currentRaw: string | number
): -1 | 0 | 1;
export function createArtifactProvenance(params: {
  root?: string;
  outDir?: string;
  target: "evaluation" | "production";
  strictPublishedContent: boolean;
  wranglerConfig?: WranglerConfig;
  builtAt?: string;
  contentRevisionWatermark?: string | number | null;
}): ArtifactProvenance;
export function writeArtifactProvenance(
  provenance: ArtifactProvenance,
  provenancePath: string
): void;
export function verifyDeployTarget(params: {
  root?: string;
  requestedTarget: string;
  outDir?: string;
  provenancePath?: string;
}): VerifyDeployTargetResult;
export function checkExportCompleteness(outDir: string): {
  ok: boolean;
  errors: string[];
  totalJsChunks: number;
  largestChunks: Array<{ file: string; sizeKb: number; kind: string }>;
};

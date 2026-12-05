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
export function createArtifactProvenance(params: {
  root?: string;
  outDir?: string;
  target: "evaluation" | "production";
  strictPublishedContent: boolean;
  wranglerConfig?: WranglerConfig;
  builtAt?: string;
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

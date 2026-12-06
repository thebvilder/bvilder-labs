import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const VALID_TARGETS = ["evaluation", "production"];
export const PROVENANCE_SCHEMA_VERSION = 1;
export const DEFAULT_PROVENANCE_REL_PATH = path.join(
  ".cloudflare-build",
  "provenance.json"
);
export const DEFAULT_LOCK_REL_PATH = path.join(".cloudflare-build", "publish.lock");
export const DEFAULT_LOCK_TTL_MS = 15 * 60 * 1000;
export const MAX_NON_WEBGL_CHUNK_KB = 260;
export const MAX_LAZY_WEBGL_CHUNK_KB = 580;

const INT_WATERMARK_RE = /^\d+$/;
const ISO_WATERMARK_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})$/;

/**
 * Parses a monotonic content revision watermark (either a non-negative integer
 * sequence or an ISO-8601 UTC/offset timestamp).
 */
export function parseWatermark(raw) {
  if (raw === null || raw === undefined) {
    throw new Error("Watermark value is required.");
  }
  const str = typeof raw === "number" ? String(raw) : String(raw).trim();
  if (!str) {
    throw new Error("Watermark value cannot be empty.");
  }
  if (INT_WATERMARK_RE.test(str)) {
    return {
      kind: "int",
      value: BigInt(str),
      raw: str,
    };
  }
  if (ISO_WATERMARK_RE.test(str)) {
    const ms = Date.parse(str);
    if (!Number.isNaN(ms)) {
      return {
        kind: "iso",
        ms,
        raw: str,
      };
    }
  }
  throw new Error(
    `Invalid watermark '${str}'. Expected a non-negative integer sequence or ISO-8601 timestamp (e.g. 42 or 2026-12-06T12:00:00.000Z).`
  );
}

/**
 * Compares two monotonic watermarks.
 * Returns -1 if incoming < current (stale), 0 if equal (idempotent), 1 if incoming > current.
 * Fails closed if watermark formats are incompatible.
 */
export function compareWatermarks(incomingRaw, currentRaw) {
  const incoming = parseWatermark(incomingRaw);
  const current = parseWatermark(currentRaw);

  if (incoming.kind !== current.kind) {
    throw new Error(
      `Incompatible watermark formats: cannot compare incoming ${incoming.kind} ('${incoming.raw}') against live ${current.kind} ('${current.raw}').`
    );
  }

  if (incoming.kind === "int") {
    if (incoming.value < current.value) return -1;
    if (incoming.value > current.value) return 1;
    return 0;
  }

  if (incoming.ms < current.ms) return -1;
  if (incoming.ms > current.ms) return 1;
  return 0;
}

const FORBIDDEN_EXPORT_BASENAMES = new Set(["provenance.json"]);

/**
 * Parses JSONC (supports // line comments, block comments, and trailing commas)
 * without corrupting URLs or comment-like tokens inside JSON string literals.
 */
export function parseJsonc(raw) {
  let out = "";
  let inString = false;
  let escaped = false;
  let i = 0;

  while (i < raw.length) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === "/" && next === "/") {
      i += 2;
      while (i < raw.length && raw[i] !== "\n") {
        i += 1;
      }
      continue;
    }

    if (ch === "/" && next === "*") {
      i += 2;
      while (i < raw.length && !(raw[i] === "*" && raw[i + 1] === "/")) {
        i += 1;
      }
      i += 2;
      continue;
    }

    out += ch;
    i += 1;
  }

  // Strip trailing commas before } or ] outside strings
  let cleaned = "";
  inString = false;
  escaped = false;
  for (let j = 0; j < out.length; j += 1) {
    const ch = out[j];
    if (inString) {
      cleaned += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
      cleaned += ch;
      continue;
    }
    if (ch === ",") {
      let k = j + 1;
      while (k < out.length && /\s/.test(out[k])) {
        k += 1;
      }
      if (out[k] === "}" || out[k] === "]") {
        continue;
      }
    }
    cleaned += ch;
  }

  return JSON.parse(cleaned);
}

export function loadWranglerConfig(root = process.cwd()) {
  const wranglerPath = path.join(root, "wrangler.jsonc");
  if (!fs.existsSync(wranglerPath)) {
    throw new Error(`Missing wrangler.jsonc at ${wranglerPath}`);
  }
  const raw = fs.readFileSync(wranglerPath, "utf8");
  return parseJsonc(raw);
}

export function validateWranglerConfig(config) {
  const errors = [];
  const prodName = typeof config?.name === "string" ? config.name.trim() : "";
  const evalEnv = config?.env?.evaluation;
  const evalName = typeof evalEnv?.name === "string" ? evalEnv.name.trim() : "";

  if (!prodName) {
    errors.push("wrangler.jsonc top-level production 'name' must be a non-empty string.");
  }
  if (!evalName) {
    errors.push("wrangler.jsonc 'env.evaluation.name' must be a non-empty string.");
  }
  if (prodName && evalName && prodName === evalName) {
    errors.push(
      `wrangler.jsonc worker name collision: production and evaluation both use '${prodName}'.`
    );
  }
  if (config?.workers_dev !== false) {
    errors.push("wrangler.jsonc production config must set 'workers_dev': false.");
  }
  if (config?.preview_urls !== false) {
    errors.push("wrangler.jsonc production config must set 'preview_urls': false.");
  }
  if (evalEnv?.preview_urls !== false) {
    errors.push("wrangler.jsonc evaluation config must set 'preview_urls': false.");
  }
  if (evalEnv?.vars?.EVAL_GATE_ENABLED !== "true") {
    errors.push("wrangler.jsonc evaluation config must set vars.EVAL_GATE_ENABLED = 'true'.");
  }
  if (config?.vars?.EVAL_GATE_ENABLED === "true") {
    errors.push("wrangler.jsonc production config must not enable EVAL_GATE_ENABLED.");
  }
  const runWorkerFirst = config?.assets?.run_worker_first;
  if (!Array.isArray(runWorkerFirst) || !runWorkerFirst.includes("/api/*")) {
    errors.push("wrangler.jsonc production assets.run_worker_first must include '/api/*'.");
  }

  return {
    ok: errors.length === 0,
    errors,
    workerNames: {
      production: prodName,
      evaluation: evalName,
    },
  };
}

export function getExpectedWorkerName(wranglerConfig, target) {
  if (target === "production") {
    return typeof wranglerConfig?.name === "string" ? wranglerConfig.name.trim() : "";
  }
  if (target === "evaluation") {
    return typeof wranglerConfig?.env?.evaluation?.name === "string"
      ? wranglerConfig.env.evaluation.name.trim()
      : "";
  }
  throw new Error(`Invalid target '${target}'. Expected one of: ${VALID_TARGETS.join(", ")}`);
}

/**
 * Deterministically walks `dirPath` and computes a SHA-256 manifest digest over
 * all files (sorted lexicographically by POSIX relative path + file SHA-256).
 */
export function computeDirectoryManifest(dirPath) {
  if (!fs.existsSync(dirPath) || !fs.statSync(dirPath).isDirectory()) {
    throw new Error(`Static export directory does not exist: ${dirPath}`);
  }

  const relFiles = [];
  const forbiddenFiles = [];

  function walk(currentDir, prefix) {
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (entry.name === ".cloudflare-build") {
          forbiddenFiles.push(relPath);
        }
        walk(fullPath, relPath);
      } else if (entry.isFile()) {
        if (FORBIDDEN_EXPORT_BASENAMES.has(entry.name)) {
          forbiddenFiles.push(relPath);
        }
        relFiles.push(relPath);
      }
    }
  }

  walk(dirPath, "");
  relFiles.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const manifestHasher = crypto.createHash("sha256");
  let routeCount = 0;

  for (const relPath of relFiles) {
    if (relPath.endsWith(".html")) {
      routeCount += 1;
    }
    const content = fs.readFileSync(path.join(dirPath, relPath));
    const fileSha256 = crypto.createHash("sha256").update(content).digest("hex");
    manifestHasher.update(`${relPath}\0${fileSha256}\n`);
  }

  return {
    fileCount: relFiles.length,
    routeCount,
    manifestSha256: manifestHasher.digest("hex"),
    forbiddenFiles,
  };
}

export function getGitSha(root = process.cwd()) {
  try {
    return execFileSync("git", ["rev-parse", "HEAD"], {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "unknown";
  }
}

export function createArtifactProvenance({
  root = process.cwd(),
  outDir = path.join(root, "out"),
  target,
  strictPublishedContent,
  wranglerConfig = loadWranglerConfig(root),
  builtAt = new Date().toISOString(),
  contentRevisionWatermark = null,
}) {
  if (!VALID_TARGETS.includes(target)) {
    throw new Error(`Invalid STATIC_EXPORT_TARGET '${target}'`);
  }
  const configCheck = validateWranglerConfig(wranglerConfig);
  if (!configCheck.ok) {
    throw new Error(`Invalid wrangler.jsonc: ${configCheck.errors.join("; ")}`);
  }

  let parsedWatermark = null;
  if (
    contentRevisionWatermark !== null &&
    contentRevisionWatermark !== undefined &&
    String(contentRevisionWatermark).trim() !== ""
  ) {
    parsedWatermark = parseWatermark(contentRevisionWatermark);
  }

  const workerName = getExpectedWorkerName(wranglerConfig, target);
  const manifest = computeDirectoryManifest(outDir);

  if (manifest.forbiddenFiles.length > 0) {
    throw new Error(
      `Internal metadata must not ship inside static export: ${manifest.forbiddenFiles.join(", ")}`
    );
  }
  if (manifest.fileCount === 0) {
    throw new Error(`Static export directory is empty: ${outDir}`);
  }

  const provenance = {
    schemaVersion: PROVENANCE_SCHEMA_VERSION,
    target,
    strictPublishedContent: Boolean(strictPublishedContent),
    workerName,
    gitSha: getGitSha(root),
    builtAt,
    routeCount: manifest.routeCount,
    fileCount: manifest.fileCount,
    manifestSha256: manifest.manifestSha256,
  };

  if (parsedWatermark) {
    provenance.contentRevisionWatermark = parsedWatermark.raw;
    if (
      parsedWatermark.kind === "int" &&
      parsedWatermark.value <= BigInt(Number.MAX_SAFE_INTEGER)
    ) {
      provenance.publishSequence = Number(parsedWatermark.value);
    }
  }

  return provenance;
}

export function writeArtifactProvenance(provenance, provenancePath) {
  fs.mkdirSync(path.dirname(provenancePath), { recursive: true });
  const tempPath = `${provenancePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tempPath, `${JSON.stringify(provenance, null, 2)}\n`, "utf8");
  fs.renameSync(tempPath, provenancePath);
}

export function verifyDeployTarget({
  root = process.cwd(),
  requestedTarget,
  outDir = path.join(root, "out"),
  provenancePath = path.join(root, DEFAULT_PROVENANCE_REL_PATH),
}) {
  const errors = [];

  if (!VALID_TARGETS.includes(requestedTarget)) {
    return {
      ok: false,
      errors: [
        `Invalid or missing --target '${requestedTarget ?? ""}'. Expected one of: ${VALID_TARGETS.join(", ")}.`,
      ],
    };
  }

  let wranglerConfig;
  try {
    wranglerConfig = loadWranglerConfig(root);
  } catch (err) {
    return {
      ok: false,
      errors: [err instanceof Error ? err.message : String(err)],
    };
  }

  const configCheck = validateWranglerConfig(wranglerConfig);
  if (!configCheck.ok) {
    errors.push(...configCheck.errors);
  }

  const expectedWorkerName = getExpectedWorkerName(wranglerConfig, requestedTarget);

  if (!fs.existsSync(provenancePath)) {
    errors.push(
      `Missing artifact provenance file at ${provenancePath}. Run build-static-cloudflare.mjs first.`
    );
    return { ok: false, errors, target: requestedTarget, workerName: expectedWorkerName };
  }

  let provenance;
  try {
    provenance = JSON.parse(fs.readFileSync(provenancePath, "utf8"));
  } catch (err) {
    errors.push(
      `Malformed provenance JSON at ${provenancePath}: ${err instanceof Error ? err.message : String(err)}`
    );
    return { ok: false, errors, target: requestedTarget, workerName: expectedWorkerName };
  }

  if (provenance?.schemaVersion !== PROVENANCE_SCHEMA_VERSION) {
    errors.push(
      `Unsupported provenance schemaVersion '${provenance?.schemaVersion}'. Expected ${PROVENANCE_SCHEMA_VERSION}.`
    );
  }
  if (!VALID_TARGETS.includes(provenance?.target)) {
    errors.push(`Invalid provenance target '${provenance?.target}'.`);
  } else if (provenance.target !== requestedTarget) {
    errors.push(
      `Build/deploy target mismatch: artifact was built for '${provenance.target}' (worker '${provenance.workerName}'), refusing deploy to '${requestedTarget}' (worker '${expectedWorkerName}').`
    );
  }

  if (provenance?.workerName !== expectedWorkerName) {
    errors.push(
      `Worker name mismatch: provenance declares '${provenance?.workerName}', expected '${expectedWorkerName}' for target '${requestedTarget}'.`
    );
  }

  if (requestedTarget === "production" && provenance?.strictPublishedContent !== true) {
    errors.push(
      "Production deployment requires strictPublishedContent === true (authoritative Neon DB build)."
    );
  }

  if (
    typeof provenance?.manifestSha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(provenance.manifestSha256)
  ) {
    errors.push("Provenance manifestSha256 is missing or invalid.");
  }

  if (
    provenance?.contentRevisionWatermark !== undefined &&
    provenance?.contentRevisionWatermark !== null
  ) {
    try {
      parseWatermark(provenance.contentRevisionWatermark);
    } catch (err) {
      errors.push(
        `Invalid provenance contentRevisionWatermark: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  }

  if (!fs.existsSync(outDir) || !fs.statSync(outDir).isDirectory()) {
    errors.push(`Missing static export directory at ${outDir}.`);
    return {
      ok: false,
      errors,
      target: requestedTarget,
      workerName: expectedWorkerName,
      provenance,
    };
  }

  const computed = computeDirectoryManifest(outDir);
  if (computed.forbiddenFiles.length > 0) {
    errors.push(
      `Forbidden internal metadata found in static export directory: ${computed.forbiddenFiles.join(", ")}`
    );
  }
  if (computed.fileCount === 0) {
    errors.push(`Static export directory ${outDir} is empty.`);
  }
  if (computed.manifestSha256 !== provenance?.manifestSha256) {
    errors.push(
      `Artifact integrity mismatch (tampered or stale out/): expected manifestSha256 ${provenance?.manifestSha256}, computed ${computed.manifestSha256}.`
    );
  }
  if (computed.fileCount !== provenance?.fileCount) {
    errors.push(
      `Artifact file count mismatch: provenance recorded ${provenance?.fileCount}, found ${computed.fileCount}.`
    );
  }
  if (computed.routeCount !== provenance?.routeCount) {
    errors.push(
      `Artifact route count mismatch: provenance recorded ${provenance?.routeCount}, found ${computed.routeCount}.`
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    target: requestedTarget,
    workerName: expectedWorkerName,
    provenance,
    computed: {
      fileCount: computed.fileCount,
      routeCount: computed.routeCount,
      manifestSha256: computed.manifestSha256,
    },
  };
}

function hasNonEmptyFile(filePath) {
  return fs.existsSync(filePath) && fs.statSync(filePath).isFile() && fs.statSync(filePath).size > 0;
}

function hasExportedRoute(outDir, routeSlug) {
  if (routeSlug === "") {
    return hasNonEmptyFile(path.join(outDir, "index.html"));
  }
  return (
    hasNonEmptyFile(path.join(outDir, `${routeSlug}.html`)) ||
    hasNonEmptyFile(path.join(outDir, routeSlug, "index.html"))
  );
}

/**
 * Validates required static routes, headers, SEO files, and client JS bundle budgets
 * inside an exported directory (e.g. `.out-staging-<ts>` or `out`).
 */
export function checkExportCompleteness(outDir) {
  const errors = [];

  const requiredFiles = ["index.html", "404.html", "_headers", "robots.txt", "sitemap.xml"];
  for (const rel of requiredFiles) {
    if (!hasNonEmptyFile(path.join(outDir, rel))) {
      errors.push(`Missing or empty required static asset: ${rel}`);
    }
  }

  const requiredRoutes = [
    "projects",
    "research",
    "experiments",
    "journal",
    "about",
    "contact",
    "studio",
  ];
  for (const route of requiredRoutes) {
    if (!hasExportedRoute(outDir, route)) {
      errors.push(`Missing exported route HTML for '/${route}'`);
    }
  }

  // Check client JS bundle budgets inside exported `_next/static/chunks`
  const chunksDir = path.join(outDir, "_next", "static", "chunks");
  const chunkReport = [];
  if (!fs.existsSync(chunksDir) || !fs.statSync(chunksDir).isDirectory()) {
    errors.push("Missing exported client chunks directory (_next/static/chunks).");
  } else {
    const jsFiles = fs.readdirSync(chunksDir).filter((f) => f.endsWith(".js"));
    if (jsFiles.length === 0) {
      errors.push("No client JS chunks found in _next/static/chunks.");
    }
    for (const file of jsFiles) {
      const fullPath = path.join(chunksDir, file);
      const stat = fs.statSync(fullPath);
      const sizeKb = Number((stat.size / 1024).toFixed(1));
      const contents = fs.readFileSync(fullPath, "utf8");
      const isLazyWebGL = contents.includes("WebGLRenderer");
      const hasZodLeak = contents.includes("ZodError") && contents.includes("safeParse");

      chunkReport.push({
        file,
        sizeKb,
        kind: isLazyWebGL ? "lazy-webgl" : "app-chunk",
      });

      if (hasZodLeak) {
        errors.push(`Client bundle leak: ${file} (${sizeKb} KB) bundles Zod into browser JS.`);
      }
      if (isLazyWebGL && sizeKb > MAX_LAZY_WEBGL_CHUNK_KB) {
        errors.push(
          `Lazy WebGL chunk ${file} (${sizeKb} KB) exceeds ${MAX_LAZY_WEBGL_CHUNK_KB} KB budget.`
        );
      } else if (!isLazyWebGL && sizeKb > MAX_NON_WEBGL_CHUNK_KB) {
        errors.push(
          `Client chunk ${file} (${sizeKb} KB) exceeds ${MAX_NON_WEBGL_CHUNK_KB} KB budget.`
        );
      }
    }
  }

  chunkReport.sort((a, b) => b.sizeKb - a.sizeKb);

  return {
    ok: errors.length === 0,
    errors,
    totalJsChunks: chunkReport.length,
    largestChunks: chunkReport.slice(0, 5),
  };
}

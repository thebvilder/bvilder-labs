import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {
  createArtifactProvenance,
  DEFAULT_PROVENANCE_REL_PATH,
  loadWranglerConfig,
  VALID_TARGETS,
  validateWranglerConfig,
  writeArtifactProvenance,
} from "./cloudflare-artifact-lib.mjs";

const target = (process.env.STATIC_EXPORT_TARGET ?? "evaluation").trim();
if (!VALID_TARGETS.includes(target)) {
  console.error(
    `Invalid STATIC_EXPORT_TARGET '${target}'. Expected one of: ${VALID_TARGETS.join(", ")}.`
  );
  process.exit(1);
}
const requestedStrict =
  process.env.STRICT_PUBLISHED_CONTENT === "1" ||
  process.env.STRICT_PUBLISHED_CONTENT?.toLowerCase() === "true";

if (target === "production" && process.env.STRICT_PUBLISHED_CONTENT === "0") {
  console.error(
    "Production export forbids STRICT_PUBLISHED_CONTENT=0; authoritative Neon content is mandatory."
  );
  process.exit(1);
}

const strictPublishedContent = target === "production" || requestedStrict;

if (strictPublishedContent && !process.env.DATABASE_URL?.trim()) {
  if (target === "production") {
    console.error(
      "Production export requires authoritative database (DATABASE_URL must be set when STATIC_EXPORT_TARGET=production)."
    );
  } else {
    console.error(
      `Authoritative strict static export (target='${target}', STRICT_PUBLISHED_CONTENT=1) requires DATABASE_URL.`
    );
  }
  process.exit(1);
}

const root = process.cwd();
const wranglerConfig = loadWranglerConfig(root);
const configCheck = validateWranglerConfig(wranglerConfig);
if (!configCheck.ok) {
  console.error(`Refusing static export due to invalid wrangler.jsonc:\n- ${configCheck.errors.join("\n- ")}`);
  process.exit(1);
}

const apiDir = path.join(root, "src", "app", "api");
const tempApiDir = path.join(root, ".api-routes-staged");
const testsDir = path.join(root, "tests");
const tempTestsDir = path.join(root, ".tests-staged");
const outDir = path.join(root, "out");
const provenancePath = path.resolve(
  root,
  process.env.CLOUDFLARE_PROVENANCE_PATH || DEFAULT_PROVENANCE_REL_PATH
);

// Recover cleanly if a prior interrupted run left staged directories
if (!fs.existsSync(apiDir) && fs.existsSync(tempApiDir)) {
  fs.renameSync(tempApiDir, apiDir);
}
if (!fs.existsSync(testsDir) && fs.existsSync(tempTestsDir)) {
  fs.renameSync(tempTestsDir, testsDir);
}
if (!fs.existsSync(apiDir)) {
  throw new Error("Expected src/app/api directory to exist.");
}

// Detect symlinked node_modules (common in git worktrees) where Turbopack rejects
// module paths resolving outside the project root; fall back cleanly to --webpack.
let useWebpack = process.env.STATIC_EXPORT_USE_WEBPACK === "1";
try {
  const nmStat = fs.lstatSync(path.join(root, "node_modules"));
  if (nmStat.isSymbolicLink()) {
    useWebpack = true;
  }
} catch {
  // Ignore if node_modules stat fails; next build will report appropriately.
}

// Temporarily stage Next.js API route handlers (and tests importing them) aside
// during `output: "export"` because Cloudflare Workers handles `/api/*` via `worker/index.ts`.
fs.renameSync(apiDir, tempApiDir);
if (fs.existsSync(testsDir)) fs.renameSync(testsDir, tempTestsDir);

let exitCode = 0;
try {
  fs.rmSync(path.join(root, ".next"), { recursive: true, force: true });
  fs.rmSync(outDir, { recursive: true, force: true });

  const nextArgs = useWebpack ? ["next", "build", "--webpack"] : ["next", "build"];
  const buildEnv = {
    ...process.env,
    STATIC_EXPORT: "1",
    STATIC_EXPORT_TARGET: target,
    STRICT_PUBLISHED_CONTENT: strictPublishedContent ? "1" : "0",
  };

  let build = spawnSync("npx", nextArgs, {
    cwd: root,
    stdio: "inherit",
    env: buildEnv,
  });

  if ((build.status ?? 1) !== 0 && !useWebpack) {
    console.warn("Primary Next.js build failed; retrying with --webpack fallback...");
    fs.rmSync(path.join(root, ".next"), { recursive: true, force: true });
    fs.rmSync(outDir, { recursive: true, force: true });
    build = spawnSync("npx", ["next", "build", "--webpack"], {
      cwd: root,
      stdio: "inherit",
      env: buildEnv,
    });
  }

  exitCode = build.status ?? 1;
} finally {
  if (fs.existsSync(tempApiDir) && !fs.existsSync(apiDir)) {
    fs.renameSync(tempApiDir, apiDir);
  }
  if (fs.existsSync(tempTestsDir) && !fs.existsSync(testsDir)) {
    fs.renameSync(tempTestsDir, testsDir);
  }
}

if (exitCode !== 0) {
  process.exit(exitCode);
}

const contentRevisionWatermark = process.env.CLOUDFLARE_PUBLISH_WATERMARK?.trim() || null;
const provenance = createArtifactProvenance({
  root,
  outDir,
  target,
  strictPublishedContent,
  wranglerConfig,
  contentRevisionWatermark,
});
writeArtifactProvenance(provenance, provenancePath);

console.log(
  JSON.stringify(
    {
      status: "ok",
      message: "Static export complete in ./out (zero Next.js SSR runtime required).",
      provenancePath: path.relative(root, provenancePath),
      provenance,
    },
    null,
    2
  )
);

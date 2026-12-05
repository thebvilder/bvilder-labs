import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const apiDir = path.join(root, "src", "app", "api");
const tempApiDir = path.join(root, ".api-routes-staged");
const testsDir = path.join(root, "tests");
const tempTestsDir = path.join(root, ".tests-staged");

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

// Temporarily stage Next.js API route handlers (and tests importing them) aside
// during `output: "export"` because Cloudflare Workers handles `/api/*` via `worker/index.ts`.
fs.renameSync(apiDir, tempApiDir);
if (fs.existsSync(testsDir)) fs.renameSync(testsDir, tempTestsDir);

let exitCode = 0;
try {
  fs.rmSync(path.join(root, ".next"), { recursive: true, force: true });
  fs.rmSync(path.join(root, "out"), { recursive: true, force: true });

  const build = spawnSync("npx", ["next", "build"], {
    cwd: root,
    stdio: "inherit",
    env: {
      ...process.env,
      STATIC_EXPORT: "1",
    },
  });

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

console.log("Static export complete in ./out (zero Next.js SSR runtime required).");

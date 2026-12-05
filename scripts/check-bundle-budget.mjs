import fs from "fs/promises";
import path from "path";

const CHUNKS_DIR = path.join(process.cwd(), ".next", "static", "chunks");
const MAX_NON_WEBGL_CHUNK_KB = 260;
const MAX_LAZY_WEBGL_CHUNK_KB = 580;

async function main() {
  let files;
  try {
    files = await fs.readdir(CHUNKS_DIR);
  } catch {
    console.error("Missing .next/static/chunks directory. Run `npm run build` first.");
    process.exit(1);
  }

  const jsFiles = files.filter((f) => f.endsWith(".js"));
  const report = [];
  const violations = [];

  for (const file of jsFiles) {
    const fullPath = path.join(CHUNKS_DIR, file);
    const stat = await fs.stat(fullPath);
    const sizeKb = Number((stat.size / 1024).toFixed(1));
    const contents = await fs.readFile(fullPath, "utf8");
    const isLazyWebGL = contents.includes("WebGLRenderer");
    const hasZodLeak = contents.includes("ZodError") && contents.includes("safeParse");

    report.push({
      file,
      sizeKb,
      kind: isLazyWebGL ? "lazy-webgl" : "app-chunk",
    });

    if (hasZodLeak) {
      violations.push(
        `Client bundle leak: ${file} (${sizeKb} KB) bundles Zod into browser JS.`
      );
    }

    if (isLazyWebGL && sizeKb > MAX_LAZY_WEBGL_CHUNK_KB) {
      violations.push(
        `Lazy WebGL chunk ${file} (${sizeKb} KB) exceeds ${MAX_LAZY_WEBGL_CHUNK_KB} KB budget.`
      );
    } else if (!isLazyWebGL && sizeKb > MAX_NON_WEBGL_CHUNK_KB) {
      violations.push(
        `Client chunk ${file} (${sizeKb} KB) exceeds ${MAX_NON_WEBGL_CHUNK_KB} KB budget.`
      );
    }
  }

  report.sort((a, b) => b.sizeKb - a.sizeKb);
  console.log(
    JSON.stringify(
      {
        status: violations.length === 0 ? "ok" : "failed",
        totalJsChunks: report.length,
        largestChunks: report.slice(0, 6),
        violations,
      },
      null,
      2
    )
  );

  if (violations.length > 0) {
    process.exit(1);
  }
}

main();

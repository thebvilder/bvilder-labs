import path from "node:path";
import {
  DEFAULT_PROVENANCE_REL_PATH,
  verifyDeployTarget,
} from "./cloudflare-artifact-lib.mjs";

function parseArgs(argv) {
  const parsed = {};
  for (const arg of argv) {
    if (arg.startsWith("--target=")) {
      parsed.target = arg.slice("--target=".length).trim();
    } else if (arg.startsWith("--root=")) {
      parsed.root = arg.slice("--root=".length).trim();
    } else if (arg.startsWith("--out-dir=")) {
      parsed.outDir = arg.slice("--out-dir=".length).trim();
    } else if (arg.startsWith("--provenance=")) {
      parsed.provenance = arg.slice("--provenance=".length).trim();
    }
  }
  return parsed;
}

const args = parseArgs(process.argv.slice(2));
const root = args.root ? path.resolve(args.root) : process.cwd();
const outDir = args.outDir ? path.resolve(root, args.outDir) : path.join(root, "out");
const provenancePath = args.provenance
  ? path.resolve(root, args.provenance)
  : path.join(root, DEFAULT_PROVENANCE_REL_PATH);

const result = verifyDeployTarget({
  root,
  requestedTarget: args.target,
  outDir,
  provenancePath,
});

if (!result.ok) {
  console.error(
    JSON.stringify(
      {
        status: "failed",
        target: args.target ?? null,
        errors: result.errors,
      },
      null,
      2
    )
  );
  process.exit(1);
}

console.log(
  JSON.stringify(
    {
      status: "ok",
      target: result.target,
      workerName: result.workerName,
      strictPublishedContent: result.provenance.strictPublishedContent,
      gitSha: result.provenance.gitSha,
      routeCount: result.computed.routeCount,
      fileCount: result.computed.fileCount,
      manifestSha256: result.computed.manifestSha256,
    },
    null,
    2
  )
);

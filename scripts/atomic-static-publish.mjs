import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkExportCompleteness,
  DEFAULT_PROVENANCE_REL_PATH,
  VALID_TARGETS,
  verifyDeployTarget,
} from "./cloudflare-artifact-lib.mjs";

const PREVIOUS_OUT_DIRNAME = ".out-previous";
const PREVIOUS_PROVENANCE_REL_PATH = path.join(
  ".cloudflare-build",
  "provenance.previous.json"
);

function parseArgs(argv) {
  const parsed = {
    rollback: false,
    target: (process.env.STATIC_EXPORT_TARGET ?? "evaluation").trim(),
    targetSpecified: false,
    root: process.cwd(),
    sourceDir: null,
    sourceProvenancePath: null,
    strictPublishedContent: null,
  };
  for (const arg of argv) {
    if (arg === "--rollback") {
      parsed.rollback = true;
    } else if (arg.startsWith("--target=")) {
      parsed.target = arg.slice("--target=".length).trim();
      parsed.targetSpecified = true;
    } else if (arg.startsWith("--root=")) {
      parsed.root = path.resolve(arg.slice("--root=".length).trim());
    } else if (arg.startsWith("--source-dir=")) {
      parsed.sourceDir = arg.slice("--source-dir=".length).trim();
    } else if (arg.startsWith("--source-provenance=")) {
      parsed.sourceProvenancePath = arg.slice("--source-provenance=".length).trim();
    } else if (arg.startsWith("--strict=")) {
      const raw = arg.slice("--strict=".length).trim().toLowerCase();
      parsed.strictPublishedContent = raw === "1" || raw === "true";
    }
  }
  if (parsed.sourceDir) {
    parsed.sourceDir = path.resolve(parsed.sourceDir);
  }
  if (parsed.sourceProvenancePath) {
    parsed.sourceProvenancePath = path.resolve(parsed.root, parsed.sourceProvenancePath);
  }
  return parsed;
}

export function rollbackStaticPublish({
  root = process.cwd(),
  expectedTarget = null,
} = {}) {
  if (
    expectedTarget !== null &&
    expectedTarget !== undefined &&
    !VALID_TARGETS.includes(expectedTarget)
  ) {
    throw new Error(
      `Invalid expectedTarget '${expectedTarget}'. Expected one of: ${VALID_TARGETS.join(", ")}.`
    );
  }

  const outDir = path.join(root, "out");
  const prevOutDir = path.join(root, PREVIOUS_OUT_DIRNAME);
  const provenancePath = path.join(root, DEFAULT_PROVENANCE_REL_PATH);
  const prevProvenancePath = path.join(root, PREVIOUS_PROVENANCE_REL_PATH);

  if (!fs.existsSync(prevOutDir) || !fs.statSync(prevOutDir).isDirectory()) {
    throw new Error(`Rollback unavailable: missing ${prevOutDir}.`);
  }
  if (!fs.existsSync(prevProvenancePath)) {
    throw new Error(`Rollback unavailable: missing ${prevProvenancePath}.`);
  }

  let prevProvenance;
  try {
    prevProvenance = JSON.parse(fs.readFileSync(prevProvenancePath, "utf8"));
  } catch (err) {
    throw new Error(
      `Rollback aborted: malformed ${prevProvenancePath}: ${err instanceof Error ? err.message : String(err)}`
    );
  }

  const targetToVerify = expectedTarget ?? prevProvenance.target;

  // Verify `.out-previous` integrity BEFORE touching live `out/`
  const preCheck = verifyDeployTarget({
    root,
    requestedTarget: targetToVerify,
    outDir: prevOutDir,
    provenancePath: prevProvenancePath,
  });
  if (!preCheck.ok) {
    throw new Error(
      `Rollback aborted because .out-previous failed integrity verification: ${preCheck.errors.join("; ")}`
    );
  }

  const ts = Date.now();
  const displacedOutDir = path.join(root, `.out-rolled-back-${ts}`);
  const hadLiveOut = fs.existsSync(outDir);

  if (hadLiveOut) {
    fs.renameSync(outDir, displacedOutDir);
  }
  try {
    fs.renameSync(prevOutDir, outDir);
    fs.renameSync(prevProvenancePath, provenancePath);
  } catch (err) {
    if (!fs.existsSync(outDir) && hadLiveOut && fs.existsSync(displacedOutDir)) {
      fs.renameSync(displacedOutDir, outDir);
    }
    throw err;
  }

  fs.rmSync(displacedOutDir, { recursive: true, force: true });

  const postCheck = verifyDeployTarget({
    root,
    requestedTarget: targetToVerify,
    outDir,
    provenancePath,
  });
  if (!postCheck.ok) {
    throw new Error(
      `Post-rollback verification failed: ${postCheck.errors.join("; ")}`
    );
  }

  return {
    status: "ok",
    action: "rollback",
    target: postCheck.target,
    workerName: postCheck.workerName,
    strictPublishedContent: postCheck.provenance.strictPublishedContent,
    routeCount: postCheck.computed.routeCount,
    fileCount: postCheck.computed.fileCount,
    manifestSha256: postCheck.computed.manifestSha256,
  };
}

export function atomicStaticPublish({
  root = process.cwd(),
  target = "evaluation",
  sourceDir = null,
  sourceProvenancePath = null,
  strictPublishedContent = null,
} = {}) {
  if (!VALID_TARGETS.includes(target)) {
    throw new Error(
      `Invalid target '${target}'. Expected one of: ${VALID_TARGETS.join(", ")}.`
    );
  }

  const hasSourceDir = sourceDir !== null && sourceDir !== undefined;

  if (target === "production" && hasSourceDir) {
    throw new Error(
      "Production atomic publish forbids --source-dir; production artifacts must be built fresh from the authoritative Neon database with STRICT_PUBLISHED_CONTENT=1."
    );
  }

  if (target === "production" && strictPublishedContent === false) {
    throw new Error(
      "Production atomic publish requires STRICT_PUBLISHED_CONTENT=1."
    );
  }

  if (target === "production" && !process.env.DATABASE_URL?.trim()) {
    throw new Error(
      "Production atomic publish requires DATABASE_URL for authoritative Neon content export."
    );
  }

  if (hasSourceDir && strictPublishedContent === true) {
    throw new Error(
      "Cannot assert strictPublishedContent=true when staging from --source-dir; run a fresh authoritative build instead."
    );
  }

  const ts = `${Date.now()}-${process.pid}`;
  const outDir = path.join(root, "out");
  const prevOutDir = path.join(root, PREVIOUS_OUT_DIRNAME);
  const stagingDir = path.join(root, `.out-staging-${ts}`);
  const provenancePath = path.join(root, DEFAULT_PROVENANCE_REL_PATH);
  const prevProvenancePath = path.join(root, PREVIOUS_PROVENANCE_REL_PATH);
  const stagingProvenancePath = path.join(
    root,
    ".cloudflare-build",
    `provenance.staging-${ts}.json`
  );

  const cleanupStaging = () => {
    fs.rmSync(stagingDir, { recursive: true, force: true });
    fs.rmSync(stagingProvenancePath, { force: true });
  };

  try {
    if (hasSourceDir) {
      if (!sourceDir || !fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) {
        throw new Error(`Missing --source-dir directory: ${sourceDir}`);
      }
      if (typeof sourceProvenancePath === "string" && !sourceProvenancePath.trim()) {
        throw new Error("Invalid empty --source-provenance path.");
      }

      const resolvedSourceProvenancePath =
        sourceProvenancePath === null || sourceProvenancePath === undefined
          ? path.join(root, DEFAULT_PROVENANCE_REL_PATH)
          : path.resolve(root, sourceProvenancePath);

      const sourceVerify = verifyDeployTarget({
        root,
        requestedTarget: "evaluation",
        outDir: sourceDir,
        provenancePath: resolvedSourceProvenancePath,
      });
      if (!sourceVerify.ok) {
        throw new Error(
          `Source artifact provenance verification failed:\n- ${sourceVerify.errors.join("\n- ")}`
        );
      }

      fs.cpSync(sourceDir, stagingDir, { recursive: true });
      fs.mkdirSync(path.dirname(stagingProvenancePath), { recursive: true });
      fs.copyFileSync(resolvedSourceProvenancePath, stagingProvenancePath);
    } else {
      // Preserve live `out/` while Next.js exports into `./out`, then move the
      // newly built artifact into `.out-staging-<ts>` for pre-swap verification.
      const prebuildSnapshot = path.join(root, `.out-prebuild-snapshot-${ts}`);
      const hadExistingOut = fs.existsSync(outDir);
      if (hadExistingOut) {
        fs.cpSync(outDir, prebuildSnapshot, { recursive: true });
      }

      const buildScript = path.join(root, "scripts", "build-static-cloudflare.mjs");
      const buildResult = spawnSync(process.execPath, [buildScript], {
        cwd: root,
        stdio: "inherit",
        env: {
          ...process.env,
          STATIC_EXPORT_TARGET: target,
          CLOUDFLARE_PROVENANCE_PATH: stagingProvenancePath,
        },
      });

      if ((buildResult.status ?? 1) !== 0) {
        fs.rmSync(outDir, { recursive: true, force: true });
        if (hadExistingOut && fs.existsSync(prebuildSnapshot)) {
          fs.renameSync(prebuildSnapshot, outDir);
        }
        throw new Error(`Static build failed with exit code ${buildResult.status ?? 1}.`);
      }

      fs.renameSync(outDir, stagingDir);
      if (hadExistingOut && fs.existsSync(prebuildSnapshot)) {
        fs.renameSync(prebuildSnapshot, outDir);
      }
    }

    // Gate 1: completeness & client JS bundle budget check on staging directory
    const completeness = checkExportCompleteness(stagingDir);
    if (!completeness.ok) {
      throw new Error(
        `Staging completeness/budget check failed:\n- ${completeness.errors.join("\n- ")}`
      );
    }

    // Gate 2: target-lock & provenance integrity check on staging directory
    const stagingVerify = verifyDeployTarget({
      root,
      requestedTarget: target,
      outDir: stagingDir,
      provenancePath: stagingProvenancePath,
    });
    if (!stagingVerify.ok) {
      throw new Error(
        `Staging target-lock verification failed:\n- ${stagingVerify.errors.join("\n- ")}`
      );
    }

    // Gate 3: atomic swap `out` -> `.out-previous` and `.out-staging-<ts>` -> `out`
    const oldPrevTrash = path.join(root, `.out-previous-old-${ts}`);
    if (fs.existsSync(prevOutDir)) {
      fs.renameSync(prevOutDir, oldPrevTrash);
    }

    const hadLiveOut = fs.existsSync(outDir);
    const hadLiveProvenance = fs.existsSync(provenancePath);
    const preservePreviousProvenance = hadLiveOut && hadLiveProvenance;
    if (hadLiveOut) {
      fs.renameSync(outDir, prevOutDir);
    }
    if (preservePreviousProvenance) {
      fs.mkdirSync(path.dirname(prevProvenancePath), { recursive: true });
      fs.renameSync(provenancePath, prevProvenancePath);
    }

    try {
      fs.renameSync(stagingDir, outDir);
      fs.renameSync(stagingProvenancePath, provenancePath);
    } catch (swapError) {
      // Recover previous live artifact if rename failed mid-swap
      if (!fs.existsSync(outDir) && hadLiveOut && fs.existsSync(prevOutDir)) {
        fs.renameSync(prevOutDir, outDir);
      }
      if (
        !fs.existsSync(provenancePath) &&
        preservePreviousProvenance &&
        fs.existsSync(prevProvenancePath)
      ) {
        fs.renameSync(prevProvenancePath, provenancePath);
      }
      throw swapError;
    }

    fs.rmSync(oldPrevTrash, { recursive: true, force: true });

    // Gate 4: post-swap verification on live `out`
    const liveVerify = verifyDeployTarget({
      root,
      requestedTarget: target,
      outDir,
      provenancePath,
    });
    if (!liveVerify.ok) {
      throw new Error(
        `Post-swap verification failed: ${liveVerify.errors.join("; ")}`
      );
    }

    return {
      status: "ok",
      action: "publish",
      target: liveVerify.target,
      workerName: liveVerify.workerName,
      strictPublishedContent: liveVerify.provenance.strictPublishedContent,
      routeCount: liveVerify.computed.routeCount,
      fileCount: liveVerify.computed.fileCount,
      manifestSha256: liveVerify.computed.manifestSha256,
      totalJsChunks: completeness.totalJsChunks,
      previousBackupAvailable: preservePreviousProvenance,
    };
  } catch (error) {
    cleanupStaging();
    throw error;
  }
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const args = parseArgs(process.argv.slice(2));
  try {
    const result = args.rollback
      ? rollbackStaticPublish({
          root: args.root,
          expectedTarget: args.targetSpecified ? args.target : null,
        })
      : atomicStaticPublish({
          root: args.root,
          target: args.target,
          sourceDir: args.sourceDir,
          sourceProvenancePath: args.sourceProvenancePath,
          strictPublishedContent: args.strictPublishedContent,
        });
    console.log(JSON.stringify(result, null, 2));
  } catch (err) {
    console.error(
      JSON.stringify(
        {
          status: "failed",
          action: args.rollback ? "rollback" : "publish",
          error: err instanceof Error ? err.message : String(err),
        },
        null,
        2
      )
    );
    process.exit(1);
  }
}

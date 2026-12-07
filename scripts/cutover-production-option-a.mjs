#!/usr/bin/env node
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

const ROOT = process.cwd();
const ROLE_NAME = "bvilder_app_runtime";
const WRANGLER_BIN =
  process.env.WRANGLER_BIN ||
  (fs.existsSync("/Users/mac/.npm/_npx/32026684e21afda6/node_modules/.bin/wrangler")
    ? "/Users/mac/.npm/_npx/32026684e21afda6/node_modules/.bin/wrangler"
    : "npx");

function runStep(label, cmd, args, { env = process.env, input = undefined, capture = false } = {}) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    env,
    input,
    encoding: "utf8",
    stdio: capture ? ["pipe", "pipe", "pipe"] : ["pipe", "inherit", "inherit"],
  });
  if ((res.status ?? 1) !== 0) {
    const detail = capture ? (res.stderr || res.stdout || "").slice(0, 600) : "";
    throw new Error(`${label} failed with exit code ${res.status ?? 1}.${detail ? `\n${detail}` : ""}`);
  }
  return res;
}

async function expectPermissionDenied(label, fn) {
  try {
    await fn();
    throw new Error(`SECURITY FAILURE: '${label}' unexpectedly succeeded for ${ROLE_NAME}.`);
  } catch (error) {
    const code = error?.code ?? error?.sourceError?.code ?? "";
    const msg = String(error?.message || "");
    if (code === "42501" || /permission denied|must be owner|insufficient privilege/i.test(msg)) {
      return "denied (42501 verified)";
    }
    throw new Error(`Unexpected error probing '${label}': ${msg}`);
  }
}

async function main() {
  const ownerUrlRaw = (process.env.OWNER_DATABASE_URL || "").trim();
  const dryRun = process.argv.includes("--dry-run");
  const skipLiveProbe = process.argv.includes("--skip-live-probe");

  if (!ownerUrlRaw) {
    console.error(
      "ERROR: Set OWNER_DATABASE_URL (Neon production owner connection string) in your terminal environment.\n" +
        "Example:\n" +
        '  OWNER_DATABASE_URL="postgresql://..." node scripts/cutover-production-option-a.mjs'
    );
    process.exit(1);
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(ownerUrlRaw);
  } catch {
    console.error("ERROR: Invalid OWNER_DATABASE_URL format.");
    process.exit(1);
  }

  const ownerSql = neon(ownerUrlRaw);

  // 1. Isolation check — refuse shared DBs
  const existingTables = await ownerSql`
    SELECT table_name FROM information_schema.tables
    WHERE table_schema = 'public' ORDER BY table_name
  `;
  const suspicious = existingTables
    .map((r) => r.table_name)
    .filter((t) => /treasury|obligation|wallet|reserve|account|transaction/i.test(t));
  if (suspicious.length > 0) {
    throw new Error(`Refusing shared database; detected unrelated tables: ${suspicious.join(", ")}`);
  }

  // 2. Apply migrations 001, 002, 003 & seed 14 baseline records idempotently
  console.log("\n[1/6] Running versioned DB migrations & 14-item baseline seed...");
  runStep("db:migrate", process.execPath, [path.join(ROOT, "scripts", "migrate-db.mjs")], {
    env: { ...process.env, DATABASE_URL: ownerUrlRaw },
  });

  // 3. Provision or use existing Neon-managed least-privilege bvilder_app_runtime role
  console.log("\n[2/6] Verifying least-privilege bvilder_app_runtime grants & 42501 denials...");
  const providedRuntimeUrl = (process.env.RUNTIME_DATABASE_URL || "").trim();
  let runtimeUrlStr = providedRuntimeUrl;

  if (!runtimeUrlStr) {
    const runtimePassword = crypto.randomBytes(32).toString("hex");
    await ownerSql.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${ROLE_NAME}') THEN
          CREATE ROLE ${ROLE_NAME}
            WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT
            PASSWORD '${runtimePassword}';
        ELSE
          ALTER ROLE ${ROLE_NAME}
            WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT
            PASSWORD '${runtimePassword}';
        END IF;
      END
      $$;
    `);
    const runtimeUrl = new URL(parsedUrl.toString());
    runtimeUrl.username = ROLE_NAME;
    runtimeUrl.password = runtimePassword;
    runtimeUrlStr = runtimeUrl.toString();
  }

  await ownerSql.query(`
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'neon_superuser') THEN
        EXECUTE 'REVOKE neon_superuser FROM ${ROLE_NAME}';
      END IF;
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END
    $$;
  `);

  const grantStatements = [
    `REVOKE ALL ON SCHEMA public FROM ${ROLE_NAME}`,
    `REVOKE ALL ON ALL TABLES IN SCHEMA public FROM ${ROLE_NAME}`,
    `REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM ${ROLE_NAME}`,
    `GRANT USAGE ON SCHEMA public TO ${ROLE_NAME}`,
    `GRANT INSERT ON TABLE contact_inquiries TO ${ROLE_NAME}`,
    `GRANT USAGE, SELECT ON SEQUENCE contact_inquiries_id_seq TO ${ROLE_NAME}`,
    `GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE studio_content TO ${ROLE_NAME}`,
    `GRANT USAGE, SELECT ON SEQUENCE studio_content_id_seq TO ${ROLE_NAME}`,
    `GRANT SELECT, INSERT ON TABLE studio_content_revisions TO ${ROLE_NAME}`,
    `GRANT USAGE, SELECT ON SEQUENCE studio_content_revisions_id_seq TO ${ROLE_NAME}`,
    `GRANT SELECT ON TABLE schema_migrations TO ${ROLE_NAME}`,
    `GRANT SELECT, INSERT, UPDATE ON TABLE static_publish_state TO ${ROLE_NAME}`,
    `GRANT SELECT, INSERT ON TABLE static_publish_runs TO ${ROLE_NAME}`,
    `GRANT USAGE, SELECT ON SEQUENCE static_publish_runs_id_seq TO ${ROLE_NAME}`,
  ];
  for (const stmt of grantStatements) {
    await ownerSql.query(stmt);
  }

  const runtimeSql = neon(runtimeUrlStr);

  const [identity] = await runtimeSql`SELECT current_user AS role_name, current_database() AS db_name`;
  const [contentCount] = await runtimeSql`SELECT COUNT(*)::int AS count FROM studio_content`;
  const deniedChecks = {
    selectContactInquiries: await expectPermissionDenied(
      "SELECT contact_inquiries",
      () => runtimeSql`SELECT id FROM contact_inquiries LIMIT 1`
    ),
    deleteStudioRevisions: await expectPermissionDenied(
      "DELETE studio_content_revisions",
      () => runtimeSql`DELETE FROM studio_content_revisions WHERE id = -1`
    ),
    deletePublishRuns: await expectPermissionDenied(
      "DELETE static_publish_runs",
      () => runtimeSql`DELETE FROM static_publish_runs WHERE id = -1`
    ),
    createTableDdl: await expectPermissionDenied(
      "CREATE TABLE",
      () => runtimeSql`CREATE TABLE _bvilder_prod_probe (id INT)`
    ),
  };

  // 4. Authoritative strict production static export + target-lock + bundle budget verification
  console.log("\n[3/6] Building authoritative production static export (STRICT_PUBLISHED_CONTENT=1)...");
  const watermark = String(Date.now());
  const prodBuildEnv = {
    ...process.env,
    STATIC_EXPORT_TARGET: "production",
    STRICT_PUBLISHED_CONTENT: "1",
    NEXT_PUBLIC_SITE_URL: "https://bvilderlabs.com",
    DATABASE_URL: runtimeUrlStr,
  };
  runStep(
    "atomic-static-publish (production)",
    process.execPath,
    [
      path.join(ROOT, "scripts", "atomic-static-publish.mjs"),
      "--target=production",
      "--strict=1",
      `--watermark=${watermark}`,
    ],
    { env: prodBuildEnv }
  );
  runStep(
    "verify-deploy-target (production)",
    process.execPath,
    [path.join(ROOT, "scripts", "verify-deploy-target.mjs"), "--target=production"]
  );
  runStep("check:bundles", process.execPath, [path.join(ROOT, "scripts", "check-bundle-budget.mjs")]);

  const provenance = JSON.parse(
    fs.readFileSync(path.join(ROOT, ".cloudflare-build", "provenance.json"), "utf8")
  );

  if (dryRun) {
    console.log(
      JSON.stringify(
        {
          status: "dry_run_ok",
          database: identity?.db_name,
          runtimeRole: identity?.role_name,
          studioContentRows: contentCount?.count,
          deniedChecks,
          provenance,
        },
        null,
        2
      )
    );
    return;
  }

  // 5. Deploy production Worker bvilder-labs (attaches bvilderlabs.com custom domain via wrangler.jsonc routes)
  console.log("\n[4/6] Deploying production Worker bvilder-labs (STUDIO_ADMIN_ENABLED=false)...");
  const wranglerArgsPrefix = WRANGLER_BIN === "npx" ? ["--yes", "wrangler@4"] : [];
  runStep("wrangler deploy (production)", WRANGLER_BIN, [...wranglerArgsPrefix, "deploy"]);

  // 6. Bind least-privilege DATABASE_URL secret directly via stdin (zero secret printing)
  console.log("\n[5/6] Binding least-privilege DATABASE_URL secret to bvilder-labs...");
  runStep(
    "wrangler secret put DATABASE_URL (production)",
    WRANGLER_BIN,
    [...wranglerArgsPrefix, "secret", "put", "DATABASE_URL"],
    { input: `${runtimeUrlStr}\n`, capture: true }
  );

  // 7. Live verification against https://bvilderlabs.com
  let liveVerification = { skipped: true };
  if (!skipLiveProbe) {
    console.log("\n[6/6] Running live verification against https://bvilderlabs.com...");
    await new Promise((r) => setTimeout(r, 4000));
    const origin = "https://bvilderlabs.com";
    const homeRes = await fetch(`${origin}/`, { redirect: "manual" });
    const healthRes = await fetch(`${origin}/api/health`, { redirect: "manual" });
    const healthJson = await healthRes.json().catch(() => ({}));
    const studioRes = await fetch(`${origin}/studio`, { redirect: "manual" });
    const studioApiRes = await fetch(`${origin}/api/studio/content`, { redirect: "manual" });
    const authRes = await fetch(`${origin}/api/auth/session`, { redirect: "manual" });
    const contactRes = await fetch(`${origin}/api/contact`, {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "BVILDER Production Verification",
        email: "verify@bvilderlabs.com",
        organization: "BVILDER LABS",
        inquiryType: "Product Collaboration",
        message: "Automated Option A production cutover contact persistence verification.",
        website: "",
        formRenderedAt: Date.now() - 5000,
      }),
    });
    const contactJson = await contactRes.json().catch(() => ({}));
    liveVerification = {
      origin,
      homeStatus: homeRes.status,
      homeNoindexHeader: homeRes.headers.get("x-robots-tag"),
      homeCspPresent: Boolean(homeRes.headers.get("content-security-policy")),
      homeHstsPresent: Boolean(homeRes.headers.get("strict-transport-security")),
      healthStatus: healthRes.status,
      healthPersistenceMode: healthJson.persistenceMode,
      studioDisabledStatus: studioRes.status,
      studioApiDisabledStatus: studioApiRes.status,
      authApiDisabledStatus: authRes.status,
      contactStatus: contactRes.status,
      contactMode: contactJson.mode,
      contactRef: contactJson.referenceId,
    };
  }

  console.log(
    JSON.stringify(
      {
        status: "ok",
        option: "A (Static + Working Neon Contact DB + /studio Disabled in Production)",
        database: identity?.db_name,
        runtimeRole: identity?.role_name,
        studioContentRows: contentCount?.count,
        deniedChecks,
        provenance: {
          target: provenance.target,
          strictPublishedContent: provenance.strictPublishedContent,
          workerName: provenance.workerName,
          gitSha: provenance.gitSha,
          manifestSha256: provenance.manifestSha256,
        },
        liveVerification,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("OPTION A CUTOVER FAILED:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});

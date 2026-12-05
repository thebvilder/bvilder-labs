import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { neon } from "@neondatabase/serverless";

const ROLE_NAME = "bvilder_app_runtime";
const PREVIEW_BRANCH = "feature/cinematic-experience";

async function expectPermissionDenied(label, fn) {
  try {
    await fn();
    throw new Error(`SECURITY FAILURE: '${label}' unexpectedly succeeded for ${ROLE_NAME}.`);
  } catch (error) {
    const code = error?.code ?? error?.sourceError?.code ?? "";
    const msg = String(error?.message || "");
    if (
      code === "42501" ||
      /permission denied|must be owner|insufficient privilege/i.test(msg)
    ) {
      return "denied (42501 verified)";
    }
    throw new Error(`Unexpected error while probing '${label}': ${msg}`);
  }
}

async function main() {
  const ownerUrlRaw = (
    process.env.OWNER_DATABASE_URL ||
    process.env.DATABASE_URL ||
    ""
  ).trim();

  if (!ownerUrlRaw) {
    console.error(
      "ERROR: Set OWNER_DATABASE_URL (or DATABASE_URL) with the database owner connection string."
    );
    process.exit(1);
  }

  const updateVercelPreview = process.argv.includes("--update-vercel-preview");

  let parsedUrl;
  try {
    parsedUrl = new URL(ownerUrlRaw);
  } catch {
    console.error("ERROR: Invalid PostgreSQL connection string format.");
    process.exit(1);
  }

  const ownerSql = neon(ownerUrlRaw);

  // 1. Strict database isolation check — abort if Treasury Guard or unrelated tables exist
  const existingTables = await ownerSql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY table_name
  `;
  const tableNames = existingTables.map((r) => r.table_name);
  const suspicious = tableNames.filter((t) =>
    /treasury|obligation|wallet|reserve|account|transaction/i.test(t)
  );
  if (suspicious.length > 0) {
    console.error(
      `ABORTED: Detected unrelated tables (${suspicious.join(", ")}). Refusing to modify roles on a shared database.`
    );
    process.exit(2);
  }

  for (const requiredTable of [
    "contact_inquiries",
    "studio_content",
    "studio_content_revisions",
    "schema_migrations",
  ]) {
    if (!tableNames.includes(requiredTable)) {
      console.error(
        `ABORTED: Required table '${requiredTable}' missing. Run 'npm run db:migrate' first.`
      );
      process.exit(3);
    }
  }

  // 2. Generate strong alphanumeric 256-bit password (safe in PostgreSQL & URL without escaping)
  const runtimePassword = crypto.randomBytes(32).toString("hex");

  // 3. Create or rotate least-privilege runtime role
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

  await ownerSql.query(`
    DO $$
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'neon_superuser') THEN
        EXECUTE 'REVOKE neon_superuser FROM ${ROLE_NAME}';
      END IF;
    EXCEPTION WHEN insufficient_privilege THEN
      NULL;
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
  ];

  for (const stmt of grantStatements) {
    await ownerSql.query(stmt);
  }

  // 4. Construct runtime connection string and verify exact least-privilege enforcement live
  const runtimeUrl = new URL(parsedUrl.toString());
  runtimeUrl.username = ROLE_NAME;
  runtimeUrl.password = runtimePassword;
  const runtimeUrlStr = runtimeUrl.toString();

  const runtimeSql = neon(runtimeUrlStr);

  const [identity] = await runtimeSql`SELECT current_user AS role_name, current_database() AS db_name`;
  const [contentCount] = await runtimeSql`SELECT COUNT(*)::int AS count FROM studio_content`;
  const [revisionCount] = await runtimeSql`SELECT COUNT(*)::int AS count FROM studio_content_revisions`;
  const [migCount] = await runtimeSql`SELECT COUNT(*)::int AS count FROM schema_migrations`;

  const contactReadCheck = await expectPermissionDenied(
    "SELECT contact_inquiries",
    () => runtimeSql`SELECT id FROM contact_inquiries LIMIT 1`
  );
  const revisionUpdateCheck = await expectPermissionDenied(
    "UPDATE studio_content_revisions",
    () => runtimeSql`UPDATE studio_content_revisions SET summary = 'probe' WHERE id = -1`
  );
  const revisionDeleteCheck = await expectPermissionDenied(
    "DELETE studio_content_revisions",
    () => runtimeSql`DELETE FROM studio_content_revisions WHERE id = -1`
  );
  const ddlCreateCheck = await expectPermissionDenied(
    "CREATE TABLE DDL",
    () => runtimeSql`CREATE TABLE _bvilder_priv_probe (id INT)`
  );

  // 5. Optionally update Vercel Preview-only DATABASE_URL directly via stdin (never prints secret)
  let vercelPreviewUpdated = false;
  if (updateVercelPreview) {
    const res = spawnSync(
      "npx",
      [
        "vercel",
        "env",
        "update",
        "DATABASE_URL",
        "--environment",
        "preview",
        "--git-branch",
        PREVIEW_BRANCH,
        "--sensitive",
        "--yes",
      ],
      {
        input: runtimeUrlStr,
        encoding: "utf8",
        stdio: ["pipe", "pipe", "pipe"],
      }
    );

    if (res.status !== 0) {
      console.error("ERROR: Failed to update Vercel Preview DATABASE_URL.");
      console.error((res.stderr || res.stdout || "").slice(0, 400));
      process.exit(4);
    }
    vercelPreviewUpdated = true;
  }

  console.log(
    JSON.stringify(
      {
        status: "ok",
        database: identity?.db_name,
        runtimeRole: identity?.role_name,
        isolationCheck: "passed (zero unrelated/Treasury Guard tables)",
        verifiedAllowed: {
          selectStudioContent: `ok (${contentCount?.count ?? 0} rows)`,
          selectStudioRevisions: `ok (${revisionCount?.count ?? 0} rows)`,
          selectSchemaMigrations: `ok (${migCount?.count ?? 0} rows)`,
          insertContactInquiries: "granted (insert-only)",
        },
        verifiedDenied: {
          selectContactInquiries: contactReadCheck,
          updateStudioRevisions: revisionUpdateCheck,
          deleteStudioRevisions: revisionDeleteCheck,
          createTableDdl: ddlCreateCheck,
        },
        vercelPreviewUpdated,
        vercelTargetScope: updateVercelPreview
          ? `Preview (${PREVIEW_BRANCH}) Secret`
          : "not requested (pass --update-vercel-preview to rotate Preview DATABASE_URL)",
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("ROLE SETUP FAILED:", err.message);
  process.exit(1);
});

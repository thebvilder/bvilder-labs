import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, "db", "migrations");
const CONTENT_DIR = path.join(ROOT, "content");

const SYNTHETIC_CONTACT_IDS = ["INQ-MX96AM9R", "INQ-MX96AR5T"];

function splitSqlStatements(rawSql) {
  return rawSql
    .split(";")
    .map((stmt) => stmt.trim())
    .filter(
      (stmt) =>
        stmt.length > 0 &&
        !stmt
          .split("\n")
          .every((line) => line.trim() === "" || line.trim().startsWith("--"))
    );
}

function loadGitSeedRecords() {
  const records = [];

  for (const collection of ["projects", "research", "experiments"]) {
    const dir = path.join(CONTENT_DIR, collection);
    if (!fs.existsSync(dir)) continue;
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
      const payload = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      records.push({
        collection,
        itemId: payload.slug,
        publicationStatus: payload.publicationStatus || "published",
        payload,
      });
    }
  }

  const journalPath = path.join(CONTENT_DIR, "journal", "entries.json");
  if (fs.existsSync(journalPath)) {
    const entries = JSON.parse(fs.readFileSync(journalPath, "utf8"));
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        records.push({
          collection: "journal",
          itemId: entry.id,
          publicationStatus: entry.publicationStatus || "published",
          payload: entry,
        });
      }
    }
  }

  return records;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error("ERROR: DATABASE_URL environment variable is required.");
    process.exit(1);
  }

  const cleanupSynthetic = process.argv.includes("--cleanup-synthetic-inquiries");
  const sql = neon(databaseUrl);

  // 1. Strict database isolation check — abort if Treasury Guard or unrelated app tables exist
  const meta = await sql`
    SELECT current_database() AS db_name, current_user AS db_user, version() AS pg_version
  `;
  const existingTables = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY table_name
  `;
  const suspicious = existingTables
    .map((r) => r.table_name)
    .filter((t) => /treasury|obligation|wallet|reserve|account|transaction/i.test(t));

  if (suspicious.length > 0) {
    console.error(
      `ABORTED: Detected unrelated tables (${suspicious.join(", ")}). Refusing to run migrations against a shared database.`
    );
    process.exit(2);
  }

  // 2. Apply versioned migrations idempotently
  const migrationFiles = fs
    .readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const appliedNow = [];
  for (const file of migrationFiles) {
    const version = file.replace(/\.sql$/, "");
    const rawSql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), "utf8");
    const statements = splitSqlStatements(rawSql);

    // Ensure migrations ledger exists before checking version
    let alreadyApplied = false;
    try {
      const rows = await sql`SELECT version FROM schema_migrations WHERE version = ${version}`;
      alreadyApplied = rows.length > 0;
    } catch {
      alreadyApplied = false;
    }

    if (!alreadyApplied) {
      for (const stmt of statements) {
        await sql.query(stmt);
      }
      await sql`
        INSERT INTO schema_migrations (version, description)
        VALUES (${version}, ${file})
        ON CONFLICT (version) DO NOTHING
      `;
      appliedNow.push(version);
    }
  }

  // 3. Idempotent Git seed (ON CONFLICT DO NOTHING — never duplicates or overwrites Studio edits)
  const seedRecords = loadGitSeedRecords();
  let newlySeeded = 0;
  let skippedExisting = 0;

  for (const rec of seedRecords) {
    const serialized = JSON.stringify(rec.payload);
    const sha256 = crypto.createHash("sha256").update(serialized).digest("hex");

    const inserted = await sql`
      WITH ins AS (
        INSERT INTO studio_content (
          collection, item_id, publication_status, version, payload,
          content_sha256, source, updated_by
        ) VALUES (
          ${rec.collection}, ${rec.itemId}, ${rec.publicationStatus}, 1,
          ${serialized}::jsonb, ${sha256}, 'git-seed', 'git-seed'
        )
        ON CONFLICT (collection, item_id) DO NOTHING
        RETURNING collection, item_id, version, publication_status, payload, content_sha256
      )
      INSERT INTO studio_content_revisions (
        collection, item_id, version, action, publication_status,
        payload, content_sha256, actor_login, summary
      )
      SELECT
        collection, item_id, version, 'seed', publication_status,
        payload, content_sha256, 'git-seed', 'Initial immutable Git baseline seed'
      FROM ins
      RETURNING item_id
    `;

    if (inserted.length > 0) newlySeeded++;
    else skippedExisting++;
  }

  // 4. Optional targeted cleanup of the 2 previously identified synthetic contact verification rows
  let syntheticCleanup = null;
  if (cleanupSynthetic) {
    const deleted = await sql`
      DELETE FROM contact_inquiries
      WHERE reference_id = ANY(${SYNTHETIC_CONTACT_IDS})
      RETURNING reference_id
    `;
    const [remaining] = await sql`SELECT COUNT(*)::int AS count FROM contact_inquiries`;
    syntheticCleanup = {
      deletedReferenceIds: deleted.map((r) => r.reference_id),
      remainingContactInquiries: remaining?.count ?? 0,
    };
  }

  const finalTables = await sql`
    SELECT table_name
    FROM information_schema.tables
    WHERE table_schema = 'public'
    ORDER BY table_name
  `;
  const [contentCount] = await sql`SELECT COUNT(*)::int AS count FROM studio_content`;
  const [revisionCount] = await sql`SELECT COUNT(*)::int AS count FROM studio_content_revisions`;
  const [contactCount] = await sql`SELECT COUNT(*)::int AS count FROM contact_inquiries`;

  console.log(
    JSON.stringify(
      {
        status: "ok",
        database: meta[0]?.db_name,
        pgVersion: String(meta[0]?.pg_version || "").split(" ").slice(0, 2).join(" "),
        isolationCheck: "passed (zero unrelated/Treasury Guard tables)",
        appliedMigrations: appliedNow,
        tables: finalTables.map((r) => r.table_name),
        seeding: {
          gitBaselineCount: seedRecords.length,
          newlySeeded,
          skippedExisting,
        },
        counts: {
          studioContent: contentCount?.count ?? 0,
          studioRevisions: revisionCount?.count ?? 0,
          contactInquiries: contactCount?.count ?? 0,
        },
        ...(syntheticCleanup ? { syntheticCleanup } : {}),
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error("MIGRATION FAILED:", err.message);
  process.exit(1);
});

-- BVILDER LABS — Least-Privilege Database Role Template (Neon PostgreSQL)
-- Apply once as the database owner/migration role to separate runtime application access
-- from DDL migration privileges and enforce append-only guarantees on revision logs.
--
-- Recommended automated execution (generates random password, verifies denied privileges,
-- and optionally updates Vercel Preview DATABASE_URL via stdin without printing secrets):
--   OWNER_DATABASE_URL="..." npm run db:setup-role -- --update-vercel-preview
--
-- If applying manually in Neon SQL Editor, replace '<STRONG_RANDOM_PASSWORD>' first.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bvilder_app_runtime') THEN
    CREATE ROLE bvilder_app_runtime
      WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT
      PASSWORD '<STRONG_RANDOM_PASSWORD>';
  ELSE
    ALTER ROLE bvilder_app_runtime
      WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT
      PASSWORD '<STRONG_RANDOM_PASSWORD>';
  END IF;
END
$$;

-- Strip any broad default or Neon UI-inherited privileges first
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'neon_superuser') THEN
    EXECUTE 'REVOKE neon_superuser FROM bvilder_app_runtime';
  END IF;
EXCEPTION WHEN insufficient_privilege THEN
  NULL;
END
$$;

REVOKE ALL ON SCHEMA public FROM bvilder_app_runtime;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM bvilder_app_runtime;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM bvilder_app_runtime;

GRANT USAGE ON SCHEMA public TO bvilder_app_runtime;

-- 1. Contact inquiries: insert-only from public contact API (NO SELECT, UPDATE, or DELETE)
GRANT INSERT ON TABLE contact_inquiries TO bvilder_app_runtime;
GRANT USAGE, SELECT ON SEQUENCE contact_inquiries_id_seq TO bvilder_app_runtime;

-- 2. Studio content: read/write/draft-delete for owner-authenticated Studio APIs
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE studio_content TO bvilder_app_runtime;
GRANT USAGE, SELECT ON SEQUENCE studio_content_id_seq TO bvilder_app_runtime;

-- 3. Studio revisions: strictly append-only (SELECT + INSERT ONLY — NO UPDATE, NO DELETE)
GRANT SELECT, INSERT ON TABLE studio_content_revisions TO bvilder_app_runtime;
GRANT USAGE, SELECT ON SEQUENCE studio_content_revisions_id_seq TO bvilder_app_runtime;

-- 4. Schema migrations ledger: read-only visibility
GRANT SELECT ON TABLE schema_migrations TO bvilder_app_runtime;

-- 5. Durable cross-run static publish ledger (if migration 003 applied):
--    static_publish_state: SELECT, INSERT, UPDATE only (NO DELETE)
--    static_publish_runs: strictly append-only (SELECT + INSERT ONLY — NO UPDATE, NO DELETE)
DO $$
BEGIN
  IF to_regclass('public.static_publish_state') IS NOT NULL THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE static_publish_state TO bvilder_app_runtime;
  END IF;
  IF to_regclass('public.static_publish_runs') IS NOT NULL THEN
    GRANT SELECT, INSERT ON TABLE static_publish_runs TO bvilder_app_runtime;
    GRANT USAGE, SELECT ON SEQUENCE static_publish_runs_id_seq TO bvilder_app_runtime;
  END IF;
END
$$;

-- BVILDER LABS — Least-Privilege Database Role Template (Neon PostgreSQL)
-- Apply once as the database owner/migration role to separate runtime application access
-- from DDL migration privileges and enforce append-only guarantees on revision logs.
--
-- Replace '<STRONG_RANDOM_PASSWORD>' before running manually in Neon SQL Editor.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'bvilder_app_runtime') THEN
    CREATE ROLE bvilder_app_runtime LOGIN PASSWORD '<STRONG_RANDOM_PASSWORD>';
  END IF;
END
$$;

REVOKE ALL ON SCHEMA public FROM bvilder_app_runtime;
GRANT USAGE ON SCHEMA public TO bvilder_app_runtime;

-- 1. Contact inquiries: insert-only from public contact API (plus sequence usage)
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

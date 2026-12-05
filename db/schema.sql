-- BVILDER LABS — Consolidated Neon PostgreSQL Schema (Idempotent)
-- Canonical versioned migrations live under db/migrations/*.sql (run via `npm run db:migrate`).
-- Public static pages gracefully fall back to immutable Git content/*.json if DATABASE_URL is unset or unreachable.

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  description TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS contact_inquiries (
  id BIGSERIAL PRIMARY KEY,
  reference_id TEXT NOT NULL UNIQUE,
  sender_name TEXT NOT NULL,
  sender_email TEXT NOT NULL,
  organization TEXT,
  inquiry_type TEXT NOT NULL,
  message TEXT NOT NULL,
  client_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contact_inquiries_created_at
  ON contact_inquiries (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_contact_inquiries_status
  ON contact_inquiries (status);

CREATE TABLE IF NOT EXISTS studio_content (
  id BIGSERIAL PRIMARY KEY,
  collection TEXT NOT NULL CHECK (collection IN ('projects', 'research', 'experiments', 'journal')),
  item_id TEXT NOT NULL,
  publication_status TEXT NOT NULL CHECK (publication_status IN ('draft', 'published')),
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  payload JSONB NOT NULL,
  content_sha256 TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'studio' CHECK (source IN ('git-seed', 'studio')),
  updated_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (collection, item_id)
);

CREATE INDEX IF NOT EXISTS idx_studio_content_public_lookup
  ON studio_content (collection, publication_status, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_studio_content_item_lookup
  ON studio_content (collection, item_id);

CREATE TABLE IF NOT EXISTS studio_content_revisions (
  id BIGSERIAL PRIMARY KEY,
  collection TEXT NOT NULL CHECK (collection IN ('projects', 'research', 'experiments', 'journal')),
  item_id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version >= 1),
  action TEXT NOT NULL CHECK (
    action IN ('seed', 'create', 'update', 'publish', 'unpublish', 'restore', 'delete_draft')
  ),
  publication_status TEXT NOT NULL CHECK (publication_status IN ('draft', 'published')),
  payload JSONB NOT NULL,
  content_sha256 TEXT NOT NULL,
  actor_login TEXT NOT NULL,
  summary TEXT,
  restored_from_version INTEGER CHECK (restored_from_version IS NULL OR restored_from_version >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_studio_revisions_item_history
  ON studio_content_revisions (collection, item_id, version DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_studio_revisions_recent_audit
  ON studio_content_revisions (created_at DESC);

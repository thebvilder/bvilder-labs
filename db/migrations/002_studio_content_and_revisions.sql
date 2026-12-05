-- Migration 002: Durable Neon-Backed Editorial Studio Content & Append-Only Revision History
-- Isolates editorial writes completely from application source code (zero GitHub write tokens).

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

-- Append-only immutable revision and audit history table.
-- Every seed, create, update, publish, unpublish, restore, and delete_draft records a snapshot.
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

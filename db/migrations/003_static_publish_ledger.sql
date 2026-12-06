-- Migration 003: Durable Cross-Run Static Publish Ledger & Distributed Lease
-- Enforces monotonic revision watermarks, idempotent duplicate skipping, cross-runner
-- concurrency locking, and verified previous-version rollback across ephemeral CI runners.

CREATE TABLE IF NOT EXISTS static_publish_state (
  target TEXT PRIMARY KEY CHECK (target IN ('evaluation', 'production')),
  worker_name TEXT NOT NULL,
  last_content_revision_id BIGINT NOT NULL DEFAULT 0 CHECK (last_content_revision_id >= 0),
  last_content_snapshot_sha256 TEXT NOT NULL DEFAULT '',
  last_manifest_sha256 TEXT NOT NULL DEFAULT '',
  active_worker_version_id TEXT,
  previous_worker_version_id TEXT,
  active_git_sha TEXT,
  active_run_id TEXT,
  lease_owner TEXT,
  lease_expires_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Append-only cross-run static publish audit log (bvilder_app_runtime gets SELECT + INSERT only).
CREATE TABLE IF NOT EXISTS static_publish_runs (
  id BIGSERIAL PRIMARY KEY,
  target TEXT NOT NULL CHECK (target IN ('evaluation', 'production')),
  action TEXT NOT NULL CHECK (
    action IN ('published', 'skipped_idempotent', 'rejected_stale', 'failed', 'rolled_back')
  ),
  content_revision_id BIGINT NOT NULL CHECK (content_revision_id >= 0),
  content_snapshot_sha256 TEXT NOT NULL DEFAULT '',
  manifest_sha256 TEXT,
  worker_version_id TEXT,
  previous_worker_version_id TEXT,
  git_sha TEXT,
  runner_id TEXT,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_static_publish_runs_target_created
  ON static_publish_runs (target, created_at DESC, id DESC);

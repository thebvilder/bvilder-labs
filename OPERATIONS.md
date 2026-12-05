# Operations Runbook — BVILDER LABS

## 1. Health & Error Monitoring

- **Health Check Endpoint:** `GET /api/health` returns `HTTP 200` with `{ status: "ok", service: "bvilder-labs", persistenceMode, studioStorage }`. Point an uptime monitor (e.g., Better Stack Free or UptimeRobot) at `/api/health` at 5-minute intervals.
- **Runtime Logs:** Structured JSON audit events (`contact.accepted`, `contact.rate_limited`, `studio.auth_success`, `studio.auth_token_exchange_failed`, `studio.content_updated`, `studio.content_restored`, `studio.content_deleted`, `content.db_fallback`) are emitted to stdout and captured by Vercel Runtime Logs with zero PII or secret leakage.
- **Database Outage Behavior:** If Neon PostgreSQL becomes temporarily unavailable, public pages automatically degrade to immutable Git-bundled `content/**/*.json` (logged as `content.db_fallback`) while Studio writes fail closed (`HTTP 503`) to prevent data loss.

## 2. Backup, Migrations & Recovery Strategy

| Asset | Primary Storage | Backup & Recovery |
|---|---|---|
| **Source Code & Immutable Baseline (`content/**/*.json`, `public/images/`)** | GitHub (`main` branch) + local clone | Full Git version history; restore any version via `git checkout` or `git revert`. |
| **Editorial Content & Audit Revisions (`studio_content`, `studio_content_revisions`)** | Independent Neon PostgreSQL (`bvilder-labs-studio`) | Instant in-app revision restoration via `/studio` (`POST /api/studio/revisions`), Neon Point-in-Time Restore (PITR), and logical exports (`pg_dump`). |
| **Contact Inquiries (`contact_inquiries`)** | Independent Neon PostgreSQL (`bvilder-labs-studio`) | Neon PITR + periodic logical export (`pg_dump --table=contact_inquiries`). |
| **Environment Secrets** | Vercel Encrypted Environment Variables | Keep an offline encrypted copy in the founder's password manager (never in Git). |

### Running Idempotent Migrations (`npm run db:migrate`)
- Versioned SQL migrations live under `db/migrations/*.sql` and are tracked in `schema_migrations`.
- `DATABASE_URL="..." npm run db:migrate` verifies zero unrelated/Treasury Guard tables exist, applies any pending migrations, and seeds missing Git baseline items via `ON CONFLICT (collection, item_id) DO NOTHING` (never overwriting existing editorial edits).
- Least-privilege runtime role setup template lives in `db/roles.sql` (`bvilder_app_runtime` with append-only `SELECT, INSERT` on `studio_content_revisions`).

## 3. Dependency & Security Maintenance

- **Weekly:** Review automated Dependabot PRs and the Monday `Security Audit` GitHub Action (`npm audit --omit=dev --audit-level=high`).
- **Monthly:** Verify `next`, `react`, `three`, `tailwindcss`, and `zod` minor/patch releases in a Preview branch before promoting to `main`.
- **Quarterly:** Rotate `STUDIO_SESSION_SECRET` (invalidates all active cookies) and audit Production/Preview GitHub OAuth App settings (`BVILDER LABS Studio`). Zero GitHub write PATs exist to rotate.

## 4. Estimated Operational Costs (December 2026)

| Component | Recommended Tier | Estimated Cost |
|---|---|---|
| **Domain (`bvilderlabs.com`)** | Cloudflare Registrar (at-cost) or Porkbun | **~\$11.17 – \$11.81 / year** (requires founder approval) |
| **Web Hosting & Preview Deployments** | Vercel Hobby (non-commercial staging only) · Vercel Pro or Cloudflare Pages/Workers Free for commercial launch | **\$0 / month** (staging / Cloudflare Free) · **\$20 / seat / month** (Vercel Pro) |
| **Source Control & CI/CD** | GitHub Free | **\$0 / month** |
| **Editorial CMS & Contact DB (`bvilder-labs-studio`)** | Neon PostgreSQL Free Tier (`studio_content`, `studio_content_revisions`, `contact_inquiries`) | **\$0 / month** |

## 5. DNS Record Ledger (Populate After Domain Purchase)

Document verified DNS entries here once the founder approves and purchases the domain:

| Type | Host | Target | Proxy / TTL | Purpose |
|---|---|---|---|---|
| `A` | `@` | _Pending domain approval_ | DNS Only / Auto | Production apex hosting |
| `CNAME` | `www` | `cname.vercel-dns.com` | DNS Only / Auto | Canonical redirect to apex |
| `TXT` | `@` | _Optional when email configured_ | Auto | SPF email authentication |
| `TXT` | `_dmarc` | _Optional when email configured_ | Auto | DMARC policy |

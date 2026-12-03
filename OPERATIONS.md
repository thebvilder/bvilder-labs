# Operations Runbook — BVILDER LABS

## 1. Health & Error Monitoring

- **Health Check Endpoint:** `GET /api/health` returns HTTP `200` with `{ status: "ok", service: "bvilder-labs", persistenceMode }`. Point a free uptime monitor (e.g., Better Stack Free or UptimeRobot) at `/api/health` with 5-minute intervals.
- **Runtime Logs:** Structured JSON audit events (`contact.accepted`, `contact.rate_limited`, `studio.auth_success`, `studio.content_updated`) are emitted to stdout and captured by Vercel Runtime Logs with zero PII or secret leakage.
- **Optional Error Tracking:** If application complexity grows, attach Sentry (free developer tier) via Next.js instrumentation without sending user emails or request cookies.

## 2. Backup & Recovery Strategy

| Asset | Primary Storage | Backup & Recovery |
|---|---|---|
| **Source Code & Content (`content/**/*.json`, `public/images/`)** | GitHub (`main` branch) + local clone | Full Git version history; restore any version via `git checkout` or `git revert`. |
| **Contact Inquiries (`contact_inquiries` table, optional)** | Neon PostgreSQL | Neon automatic Point-in-Time Restore (PITR) + periodic logical export (`pg_dump --table=contact_inquiries`). |
| **Environment Secrets** | Vercel Encrypted Environment Variables | Maintain an offline encrypted copy in the founder's password manager (never in Git). |

## 3. Dependency & Security Maintenance

- **Weekly:** Review automated Dependabot PRs and the Monday `Security Audit` GitHub Action (`npm audit --omit=dev --audit-level=high`).
- **Monthly:** Verify `next`, `react`, `tailwindcss`, and `zod` minor/patch releases in a Preview branch before promoting to `main`.
- **Quarterly:** Rotate `STUDIO_SESSION_SECRET` and `GITHUB_CONTENT_TOKEN` (if enabled), and audit GitHub OAuth App settings.

## 4. Estimated Operational Costs (December 2026)

| Component | Recommended Tier | Estimated Cost |
|---|---|---|
| **Domain (`bvilderlabs.com`)** | Cloudflare Registrar (at-cost) or Porkbun | **~$11.17 – $11.81 / year** (requires founder approval) |
| **Web Hosting & Preview Deployments** | Vercel Hobby (non-commercial / early studio) or Pro when commercialized | **$0 / month** (Hobby) · $20 / month (Pro if needed later) |
| **Source Control & CI/CD** | GitHub Free | **$0 / month** |
| **Content Management** | Git-backed JSON + Owner `/studio` OAuth | **$0 / month** |
| **Optional Contact DB** | Neon PostgreSQL Free Tier (only if `DATABASE_URL` is enabled) | **$0 / month** |
| **Total Baseline Operating Cost** | — | **~$11.17 – $11.81 / year (~$0.95/mo)** |

## 5. DNS Record Ledger (Populate After Domain Purchase)

Document verified DNS entries here once the founder approves and purchases the domain:

| Type | Host | Target | Proxy / TTL | Purpose |
|---|---|---|---|---|
| `A` | `@` | _Pending domain approval_ | DNS Only / Auto | Production apex hosting |
| `CNAME` | `www` | `cname.vercel-dns.com` | DNS Only / Auto | Canonical redirect to apex |
| `TXT` | `@` | _Optional when email configured_ | Auto | SPF email authentication |
| `TXT` | `_dmarc` | _Optional when email configured_ | Auto | DMARC policy |

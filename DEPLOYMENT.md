# Deployment & Environments — BVILDER LABS

## 1. Environment Topology

| Environment | Git Source | URL Pattern | Database & OAuth Isolation |
|---|---|---|---|
| **Local Development** | Feature branch (`feature/*`, `fix/*`) | `http://localhost:3000` | Local `content/*.json` or local dev Neon branch |
| **Staging / Preview** | Pull Requests & `feature/cinematic-experience` | `https://bvilder-labs-git-feature-cinematic-experience-bvilder-labs.vercel.app` | Dedicated Preview Neon DB + `BVILDER LABS Studio (Preview)` OAuth App + Vercel SSO Protection |
| **Production** | Protected `main` branch | `https://bvilderlabs.com` *(after domain approval)* | Dedicated Production Neon branch (`bvilder-labs-studio`) + `BVILDER LABS Studio (Production)` OAuth App |

## 2. Initial Repository, Database & Hosting Setup

### A. Independent Neon PostgreSQL Setup (`bvilder-labs-studio`)
1. Provision a dedicated Neon PostgreSQL project (`bvilder-labs-studio`, US East `aws-us-east-1` matching Vercel `iad1`)—strictly isolated from Treasury Guard and VELO.
2. Run versioned migrations and idempotent Git baseline seeding once per environment using the owner/migration connection string:
   ```bash
   DATABASE_URL="postgresql://..." npm run db:migrate
   ```
3. Optional least-privilege hardening: create the `bvilder_app_runtime` role from `db/roles.sql` (granting `INSERT`-only on `contact_inquiries`, CRUD on `studio_content`, and append-only `SELECT/INSERT` on `studio_content_revisions`) and configure that restricted connection string as Vercel's runtime `DATABASE_URL`.

### B. Vercel Project Environment Variables (Configure Separately for Preview & Production)
Zero GitHub source-code write tokens (`GITHUB_CONTENT_TOKEN`) are required or supported:
- `NEXT_PUBLIC_SITE_URL` — Exact origin (`https://bvilderlabs.com` in Production; Preview alias URL in Preview)
- `DATABASE_URL` (`Secret`) — Dedicated Neon PostgreSQL connection string for `bvilder-labs-studio`
- `GITHUB_CLIENT_ID` (`Secret`) — Dedicated GitHub OAuth App Client ID (20 chars)
- `GITHUB_CLIENT_SECRET` (`Secret`) — Dedicated GitHub OAuth App Client Secret (40 chars)
- `OWNER_GITHUB_LOGIN` (`Secret`) — `thebvilder`
- `STUDIO_SESSION_SECRET` (`Secret`) — Independent 256-bit random hex string per environment (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)

### C. Verification Before Merging to Production
1. Verify `npm run check`, `npm run build`, and `npm run check:bundles` pass in CI.
2. Verify `/api/health` reports `"persistenceMode": "neon-postgresql"` and `"studioStorage": "neon-postgresql"`.
3. Verify `/studio` owner sign-in (`@thebvilder`), draft create/edit/revision-restore/draft-delete across deployments, and logout session invalidation.
4. Verify public pages (`/`, `/projects`, `/projects/treasury-guard`, `/projects/the-glass-between`, `/projects/velo`, `/sitemap.xml`) exclude all `draft` records and preserve security headers + Lighthouse budgets.

## 3. Domain, DNS & HTTPS Setup (Post-Approval Only)

> **Important:** Do not purchase any domain until the founder completes the approval checklist in [DOMAIN_APPROVAL.md](./DOMAIN_APPROVAL.md).

Once `bvilderlabs.com` is approved and purchased:
1. Add `bvilderlabs.com` (primary) and `www.bvilderlabs.com` (`308` permanent redirect to `https://bvilderlabs.com`) in Vercel → Project Settings → Domains.
2. At your DNS provider (Cloudflare DNS or Porkbun DNS), configure **only** the records Vercel specifies (`A` `@` → Vercel apex IP, `CNAME` `www` → `cname.vercel-dns.com`; keep Cloudflare DNS proxy **DNS Only / grey cloud** during TLS issuance).
3. Update Production `NEXT_PUBLIC_SITE_URL=https://bvilderlabs.com` and the Production GitHub OAuth App callback URL (`https://bvilderlabs.com/api/auth/callback`), then redeploy Production.
4. Verify Let's Encrypt TLS certificate issuance, HSTS header, canonical `www` → apex redirect, and live Lighthouse scores.

## 4. Rollback Procedure

### Instant Hosting Rollback (< 10 Seconds, Zero Git Mutation)
1. Vercel CLI: `npx vercel promote https://bvilder-labs-6kk5bz36g-bvilder-labs.vercel.app --scope bvilder-labs`
2. Or Vercel Dashboard → Project → Deployments → select last known-good Production deployment → **Promote to Production**.

### Editorial Content Rollback (Zero Deployment Required)
- Open `/studio` → select affected record → click **Revisions** → inspect field diff → click **Restore vN** (atomically restores historical snapshot as a new incremented revision and invalidates targeted public routes).

### Git Revert Rollback
```bash
git checkout main
git pull origin main
git revert -m 1 <merge-commit-sha>
git push origin main
```
CI validates the revert commit and deploys a clean Production rollback automatically.

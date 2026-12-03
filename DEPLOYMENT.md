# Deployment & Environments — BVILDER LABS

## 1. Environment Topology

| Environment | Git Source | URL Pattern | Purpose |
|---|---|---|---|
| **Local Development** | Feature branch (`feat/*`, `fix/*`) | `http://localhost:3000` | Local build, unit/API tests, editorial previews |
| **Staging / Preview** | Pull Requests & non-main branches | `https://bvilder-labs-*.vercel.app` | Automated Vercel Preview deployments per PR for visual & QA review |
| **Production** | Protected `main` branch | `https://bvilderlabs.com` (after domain approval) | Public studio website |

## 2. Initial Repository & Hosting Setup

### A. GitHub Repository Setup
1. Create a repository under `github.com/thebvilder/bvilder-labs`.
2. Push `main`:
   ```bash
   git remote add origin https://github.com/thebvilder/bvilder-labs.git
   git push -u origin main
   ```
3. Configure Branch Protection on `main` (Settings → Rules / Branches):
   - Require pull request before merging (or enforce CI status checks).
   - Require status check: `Typecheck, Lint, Content Validation, Tests & Build`.
   - Disable force pushes and branch deletion on `main`.

### B. Vercel Project Setup
1. Import `thebvilder/bvilder-labs` in Vercel (Framework Preset: **Next.js**, Node.js version: **22.x**).
2. Configure Environment Variables separately for **Preview** and **Production**:
   - `NEXT_PUBLIC_SITE_URL` (`https://bvilderlabs.com` in Production)
   - `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `OWNER_GITHUB_LOGIN=thebvilder`, `STUDIO_SESSION_SECRET` (only when enabling `/studio` OAuth)
   - `GITHUB_CONTENT_TOKEN`, `GITHUB_CONTENT_REPO=thebvilder/bvilder-labs`, `GITHUB_CONTENT_BRANCH=main` (optional, for serverless `/studio` commits)
   - `DATABASE_URL` (optional Neon PostgreSQL connection string for `/api/contact` persistence; apply `db/schema.sql` once)
3. Deploy Preview first from a feature branch or PR, verify `/api/health`, `/`, `/projects/treasury-guard`, `/contact`, and security headers, then merge to `main` for Production.

## 3. Domain, DNS & HTTPS Setup (Post-Approval Only)

> **Important:** Do not purchase any domain until the founder completes the approval checklist in [DOMAIN_APPROVAL.md](./DOMAIN_APPROVAL.md).

Once `bvilderlabs.com` is approved and purchased:
1. Add `bvilderlabs.com` (primary) and `www.bvilderlabs.com` (308 permanent redirect to `https://bvilderlabs.com`) in Vercel → Project Settings → Domains.
2. At your DNS provider (Cloudflare DNS or Porkbun DNS), configure **only** the records Vercel specifies (typically):
   - `A` record `@` → Vercel apex IP (e.g., `76.76.21.21` or project-assigned Anycast IP)
   - `CNAME` record `www` → `cname.vercel-dns.com` (if using Cloudflare DNS proxy, set **DNS Only / grey cloud** during certificate issuance or configure Full Strict TLS)
   - Do **not** alter unrelated existing DNS records.
3. Verify automatic Let's Encrypt HTTPS certificate issuance, HSTS header, and canonical `www` → apex redirect (`curl -I https://www.bvilderlabs.com`).
4. If business email is established later (e.g. Cloudflare Email Routing, Fastmail, or Google Workspace), configure SPF (`v=spf1 ... ~all`), DKIM selectors from your email provider, and DMARC (`v=DMARC1; p=quarantine; rua=mailto:...`), then record all DNS entries in `OPERATIONS.md`.

## 4. Rollback Procedure

### Instant Hosting Rollback (Vercel)
1. Open Vercel Dashboard → Project → Deployments.
2. Select the last known-good Production deployment and click **Promote to Production** (instant atomic rollback, <10 seconds).

### Git Revert Rollback
```bash
git checkout main
git pull origin main
git revert <bad-commit-sha>
git push origin main
```
CI will validate the revert commit and trigger a clean Production deployment.

# BVILDER LABS — Cloudflare Static + API Worker Release Hardening

This document defines the release-hardening controls, artifact provenance guarantees, atomic publication and rollback mechanics, and remaining live gates for deploying BVILDER LABS on Cloudflare Workers Free (`\$0/mo`, `0 ms` static route CPU, `< 10 ms` API Worker CPU).

---

## 1. Environment Separation & Fail-Closed Configuration (`wrangler.jsonc`)

Production and evaluation Workers are strictly isolated in `wrangler.jsonc`:

| Setting | Production (default env) | Evaluation (`--env evaluation`) |
| --- | --- | --- |
| Worker Name | `bvilder-labs` | `bvilder-labs-static-api` |
| `workers_dev` | `false` (custom domain only) | `true` (gated preview URL) |
| `preview_urls` | `false` | `false` |
| `EVAL_GATE_ENABLED` | `"false"` | `"true"` (`401` + `X-Robots-Tag: noindex, nofollow`) |
| `assets.run_worker_first` | `["/api/*"]` (`0 ms` static CPU) | `true` (gates every route) |
| `STRICT_PUBLISHED_CONTENT` | `"1"` (authoritative Neon DB required) | `"0"` (Git baseline + Neon merge) |

**Invariant:** `src/lib/content.ts` refuses to fall back to bundled/local Git baseline items when `STRICT_PUBLISHED_CONTENT=1`. Missing `DATABASE_URL`, Neon read errors, or any schema-invalid DB row immediately abort the static export build.

---

## 2. Artifact Provenance & Target-Lock Verification

`scripts/build-static-cloudflare.mjs` emits deterministic provenance metadata **outside** `./out` at `.cloudflare-build/provenance.json` (gitignored so zero internal metadata ever ships in static assets):

```json
{
  "schemaVersion": 1,
  "target": "production",
  "strictPublishedContent": true,
  "workerName": "bvilder-labs",
  "gitSha": "<commit-sha>",
  "builtAt": "<iso-8601>",
  "routeCount": 16,
  "fileCount": 145,
  "manifestSha256": "<sha256-over-sorted-files-and-file-digests>"
}
```

Before any deployment, `scripts/verify-deploy-target.mjs --target=<evaluation|production>` fails closed if:
- `provenance.target !== requestedTarget` (prevents deploying an `evaluation` artifact to `production` or vice versa)
- `provenance.workerName` does not match the expected worker name in `wrangler.jsonc`
- `production` deployment lacks `strictPublishedContent === true`
- `wrangler.jsonc` fails security invariants (`workers_dev !== false`, `preview_urls !== false`, worker name collision, or missing `/api/*` routing)
- Recomputed `manifestSha256`, `fileCount`, or `routeCount` over `./out` diverges from provenance (tampered or stale `./out`)
- Internal metadata (`provenance.json` or `.cloudflare-build/`) exists inside `./out`

---

## 3. Atomic Publication, Cloudflare Versions Deployment & Instant Rollback

### 3.1 Local Atomic Artifact Staging & Rollback

```bash
# Atomic build + completeness/budget/provenance verification + atomic swap into ./out
STATIC_EXPORT_TARGET=production DATABASE_URL="$PROD_DATABASE_URL" \
  node scripts/atomic-static-publish.mjs --target=production

# Instant local artifact rollback to .out-previous + provenance.previous.json
# (optionally lock the rollback target with --target=production or --target=evaluation)
node scripts/atomic-static-publish.mjs --rollback --target=production
```

`scripts/atomic-static-publish.mjs`:
1. Enforces fail-closed publication invariants before staging: `--target=production` forbids `--source-dir` and requires a fresh authoritative Neon build (`DATABASE_URL` set and `STRICT_PUBLISHED_CONTENT=1`); `--source-dir` is permitted for `--target=evaluation` only, forbids asserting `strictPublishedContent=true`, and requires an existing verified evaluation provenance file (`--source-provenance=...`, defaulting to `.cloudflare-build/provenance.json`) validated via `verifyDeployTarget` prior to copying (never forging provenance).
2. Stages the candidate build in `.out-staging-<timestamp>` while keeping existing `./out` intact on failure.
3. Verifies required routes (`index.html`, `404.html`, `_headers`, `robots.txt`, `sitemap.xml`, `/projects`, `/research`, `/experiments`, `/journal`, `/about`, `/contact`, `/studio`), client JS bundle budgets (`<= 260 KB` app chunks, `<= 580 KB` lazy WebGL, zero Zod browser leak), and target-lock provenance.
4. Atomically rotates `./out` -> `.out-previous` and `.out-staging-<timestamp>` -> `./out`.
5. `--rollback` (with optional `--target=<evaluation|production>` target lock) verifies `.out-previous` integrity against `.cloudflare-build/provenance.previous.json` before atomically restoring it to `./out`.

### 3.2 Cloudflare Versions Atomic Edge Cutover & Rollback

Never use direct unverified deploys for production. Follow the two-phase Cloudflare Versions lifecycle:

```bash
# 1. Verify target lock + provenance integrity
node scripts/verify-deploy-target.mjs --target=production

# 2. Upload immutable Cloudflare Worker + static asset version (0% traffic)
npx wrangler versions upload --message "release: $(git rev-parse --short HEAD)"

# 3. Run smoke verification on candidate version metadata & health checks
# (Confirm version ID, asset manifest, and Neon runtime bindings)

# 4. Atomic 100% traffic deployment to the verified version
npx wrangler versions deploy <VERSION_ID>@100% --yes

# 5. Instant edge rollback (if post-deploy health/telemetry degrades)
npx wrangler rollback --yes
```

For evaluation deploys, always pass `--target=evaluation` and `--env evaluation`:

```bash
node scripts/verify-deploy-target.mjs --target=evaluation
npx wrangler versions upload --env evaluation --message "eval: $(git rev-parse --short HEAD)"
npx wrangler versions deploy <VERSION_ID>@100% --env evaluation --yes
```

---

## 4. Post-Publish GitHub Actions Static Rebuild Contract

Because public routes are statically exported (`0 ms` Worker CPU), editorial changes published, unpublished, or restored in `/studio` require triggering a deterministic static rebuild:

- **Trigger:** Authenticated Studio write endpoints (after successful Neon transaction for `publish`, `unpublish`, or `restore`) dispatch a signed `repository_dispatch` (`event_type: "studio-content-published"`) or manual `workflow_dispatch`.
- **Concurrency:** `concurrency: { group: "cloudflare-production-static-rebuild", cancel-in-progress: false }` so overlapping editorial saves queue cleanly instead of canceling an in-flight publish.
- **Required Pipeline Steps (Fail-Closed):**
  1. Checkout locked commit on `main` (never unreviewed PR branches for production).
  2. Install dependencies with `npm ci`.
  3. Run `STATIC_EXPORT_TARGET=production node scripts/atomic-static-publish.mjs --target=production` with read-only Neon `DATABASE_URL` secret (authoritative `STRICT_PUBLISHED_CONTENT=1`).
  4. Run `node scripts/verify-deploy-target.mjs --target=production` and `npm run check:bundles`.
  5. Upload immutable version via `npx wrangler versions upload` and promote via `npx wrangler versions deploy <VERSION_ID>@100% --yes`.
  6. Post-deploy smoke verification against `/api/health` and public static routes; run `npx wrangler rollback --yes` automatically if smoke checks fail.
- **Zero Secrets in Output:** Never log `DATABASE_URL`, `CLOUDFLARE_API_TOKEN`, `GITHUB_CLIENT_SECRET`, or `STUDIO_SESSION_SECRET`, and never write provenance inside `./out`.

---

## 5. Remaining Live Gates Before Production Cutover (`bvilderlabs.com`)

1. **Isolated Neon Branch Migration & Parity Verification:** Apply `db/migrations/001_contact_inquiries.sql`, `db/migrations/002_studio_content_and_revisions.sql`, and `db/roles.sql` (`bvilder_app_runtime` least-privilege role) on an isolated Neon staging branch, seed all 14 baseline records (`3` projects, `3` research, `3` experiments, `5` journal), and verify a live `STATIC_EXPORT_TARGET=production` build against that branch.
2. **Live Staging OAuth, Studio CRUD & Contact Telemetry:** Bind isolated Neon `bvilder_app_runtime` credentials + GitHub OAuth secrets (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `STUDIO_SESSION_SECRET`) to the gated `evaluation` Worker (`bvilder-labs-static-api`), verify live `POST /api/contact` (`201` persisted in `contact_inquiries`), owner-only GitHub OAuth (`@thebvilder`), and authenticated `/studio` CRUD + revision restore with live `wrangler tail` confirming edge CPU stays `< 10 ms`.
3. **Explicit Founder Cutover Approval:** Do not modify `bvilderlabs.com` production DNS, merge PR #1, or deploy to production `bvilder-labs` until all live gates pass and explicit founder sign-off is granted.

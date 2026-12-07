# BVILDER LABS — Final Website Release Package

> **Release Status:** **Release Candidate Ready for Founder Cutover Approval**  
> **Production Cutover Status:** **NOT EXECUTED** (`bvilder-labs` production Worker does not exist; `bvilderlabs.com` DNS untouched; `main` and PR #1 untouched; total spend `\$0.00/mo`)

---

## 1. Candidate Metadata & Verification Summary

| Field | Value |
| --- | --- |
| **Candidate Branch** | `infra/cloudflare-static-api` |
| **Deployed Candidate Code SHA** | `045f8f2ed0a4da803eda7a3a7b47cfba972e72f8` *(live evaluation Worker Version `0ac687bc-d1e2-43e2-8afb-413c2afeeb9c`; includes durable cross-run publish ledger `003_static_publish_ledger.sql`, isolated `cloudflare-evaluation` GitHub Environment, interactive `/__eval_unlock` browser gate, and `@thebvilderlabs` / `6OdWlZjrTeI` link refresh)* |
| **Architecture** | Next.js 16 Static Export (`./out`, `0 ms` Worker CPU on public routes) + Lightweight Pure-Fetch Cloudflare Worker API (`worker/index.ts`, `213.92 KiB` gzipped / `1,131.22 KiB` raw, `58 ms` startup) + Neon PostgreSQL |
| **Evaluation Worker URL** | `https://bvilder-labs-static-api.bvilder-labs.workers.dev` (`EVAL_GATE_ENABLED=true`, fail-closed `401` + `X-Robots-Tag: noindex, nofollow`, interactive `POST /__eval_unlock` + `POST /__eval_lock` cookie gate verified live) |
| **Production Worker (`bvilder-labs`)** | Not created (`code: 10007`; `workers_dev: false`, `preview_urls: false`, `run_worker_first: ["/api/*"]`, `STRICT_PUBLISHED_CONTENT=1`) |
| **Local CI Gates** | `typecheck` (0 errors), `validate:content` (14/14 valid), `lint` (0 warnings), `vitest` (`88/88` passing across 10 test suites), `next build --webpack` (23/23 static export routes), `check:bundles` (0 violations, 0 Zod browser leak) |
| **GitHub Environment Isolation** | Created isolated environment `cloudflare-evaluation` locked strictly to branch `infra/cloudflare-static-api` (policy `69756419`); verified **`0`** unrestricted repository-wide secrets |
| **Post-Deploy Live Verification** | Version `0ac687bc-d1e2-43e2-8afb-413c2afeeb9c` (`manifestSha256: 9a8bee00...b6ce1de`, watermark `102`) \| Live rollback `3e2e535a` <-> `0ac687bc` verified \| All 8 public routes `200` + semantic HTML/a11y landmarks (`lang`, `viewport`, `main`, `h1`, `nav`, `header`) + `@thebvilderlabs` / `6OdWlZjrTeI` verified live \| Prior edge CPU (`ff887b28`, `21` samples): median `4 ms`, P95 `9 ms`, `0/7 > 10 ms` on `GET /api/studio/content` \| **Open live contact check:** `POST /api/contact` on `bvilder-labs-static-api` returned `503` (`contact.storage_error`, `NeonDbError`) on Dec 7 (and Vercel baseline `bvilder-labs.vercel.app` reports `content-repository-only`) — must bind/verify Neon `DATABASE_URL` (`201`) OR obtain founder approval for reduced-scope marketing launch with Cloudflare Email Routing |
| **Recurring Infrastructure Cost** | **`\$0.00 / month`** (Cloudflare Workers Free + Neon Free + Cloudflare Email Routing Free + GitHub Actions Free) |

---

## 2. Authenticated Owner Dashboard Performance Optimization (Section 3A)

### 2.1 Root Cause & Implemented Optimizations

In prior live edge profiling (`258b8c54`), all visitor-facing static routes, `/api/health`, GitHub OAuth routes, and `POST /api/contact` (`201` Neon insert) ran in **`0–3 ms` CPU**, while authenticated owner-only `GET /api/studio/content` reached **`10–20 ms` CPU** (and one `PUT` unpublish reached `11 ms`) because `getStudioCollections()` executed **28 full Zod v4 schema parses per request** (re-parsing all 14 immutable `BUNDLED_GIT_BASELINE` records plus all 14 Neon rows).

Implemented optimizations in `src/lib/content-schema.ts`, `src/lib/content.ts`, and `src/lib/studio-db.ts` (preserving 100% of validation, authorization, freshness, and fail-closed guarantees):

1. **Lazy Module-Scope Cache for Immutable Git Baseline (`BUNDLED_GIT_BASELINE`):**
   - Parsed and deep-frozen **once per isolate** on first access; callers receive isolated copies only for surviving baseline items not overridden by Neon (zero wasted allocations when all 14 records exist in Neon).
   - **Zero cross-request Neon caching:** Every request reads fresh rows directly from Neon PostgreSQL and validates every row fresh.
2. **Schema-Equivalent Fast Read Validators (`parseProjectFast`, `parseResearchArticleFast`, `parseExperimentFast`, `parseJournalEntryFast`):**
   - Enforces 100% of Zod constraints (regexes, URL/protocol checks, relative `/images/` path-traversal guards, enums, numeric bounds, array minimums, and defaults `featured: false` / `links: []`) without Zod v4 combinator allocation overhead on read hot paths.
   - Preserves `STRICT_PUBLISHED_CONTENT=1` throwing `"Invalid authoritative content row; refusing static release"` on malformed DB rows and non-strict mode safely skipping invalid DB rows with audit logging.
   - All write paths (`PUT /api/studio/content`, `POST /api/studio/revisions`, `POST /api/contact`) continue executing **full strict Zod `.parse()` / `.safeParse()`** on only the single incoming item so structured HTTP `400` `ZodError` issues remain unchanged.
3. **Single-Item Write & Sort Hot-Path Cleanups:**
   - `readSingleGitBaseline()` performs an `O(1)` Map lookup against the cached baseline (0 Zod parses on `expectedVersion === 0` writes).
   - Replaced ICU `String.prototype.localeCompare()` on strict `YYYY-MM-DD` dates with ASCII lexicographical comparison.
   - Grouped Neon rows in a single pass inside `getStudioCollections()` and eliminated double `JSON.stringify()` hashing in `studio-db.ts`.

### 2.2 Performance Telemetry (Local Pre-Edge Proxy & Live Cloudflare Edge)

#### Local Node.js V8 CPU Proxy (`node scripts/bench-worker-cpu.mjs`, 100 warm iterations/route)

| Route | Metric | Before (`6b11769`) | After (Section 3A) | Delta |
| --- | --- | --- | --- | --- |
| `GET /api/studio/content` (auth owner) | Cold CPU | `111.771 ms` | `12.792 ms` | **`-88.6%`** |
| `GET /api/studio/content` (auth owner) | Warm Median CPU | `2.441 ms` | `1.185 ms` | **`-51.5%`** |
| `GET /api/studio/content` (auth owner) | Warm P95 CPU | `9.562 ms` | `4.303 ms` | **`-55.0%`** |
| `GET /api/studio/content` (auth owner) | Warm Max CPU | `21.953 ms` | `7.086 ms` | **`-67.7%`** |
| `GET /api/studio/content` (auth owner) | Warm Mean CPU | `3.514 ms` | `1.530 ms` | **`-56.5%`** |
| `GET /` (eval gate `200` + ASSETS) | Warm Median CPU | `0.388 ms` | `0.197 ms` | Within sub-ms budget |
| `POST /api/contact` (Zod + fail-closed `503`) | Warm Median CPU | `0.790 ms` | `0.650 ms` | Within sub-ms budget |

> Micro-benchmark of 14 simulated Neon rows via `parse*Fast`: **`0.492 ms` total** across all 14 records (`3` projects, `3` research, `3` experiments, `5` journal).

#### Live Cloudflare Edge Telemetry (`wrangler tail --env evaluation`, isolated `cloudflare-eval-iso` Neon branch)

Captured across `27` live probes (`0` failed probes, `21` matched `wrangler tail --env evaluation --format json` events, `0` Worker exceptions or HTTP 1102 limit errors) against Version `ff887b28-60a8-46e6-a3e1-f22c0ec291a2`. All-routes aggregate: `min 0 ms`, **median `4 ms`**, **P95 `9 ms`**, `max 12 ms`, `> 10 ms: 1/21`. Authenticated `/api/studio/*` aggregate (`16` samples): `min 2 ms`, **median `4 ms`**, `P95 12 ms`, `max 12 ms`, `> 10 ms: 1/16`. *(Bounded evaluation sample; not a universal guarantee across arbitrary future payloads.)*

| Route / Operation | Pre-Optimization (`258b8c54`) | Post-Optimization (`ff887b28`) | Free-Tier `10 ms` Status |
| --- | --- | --- | --- |
| Public static routes (`/`, `/projects`, `/studio`) | `0 ms` (`0 ms` prod via `run_worker_first: ["/api/*"]`) | `0 ms` (`0 ms` prod via `run_worker_first: ["/api/*"]`) | PASS (`0/5 > 10 ms`) |
| `GET /api/health` | `0 ms` | `0 ms` | PASS |
| `GET /api/auth/session` / `github` / `callback` / `logout` | `0 ms` | `0 ms` | PASS |
| `POST /api/contact` (`201` Neon insert) | `3 ms` | `3 ms` *(verified on `258b8c54`; handler unchanged)* | PASS |
| `GET /api/studio/content` (auth owner, 14 Neon rows) | `10–20 ms` | **`3–9 ms`** (`[9, 5, 5, 5, 3, 4, 6] ms`, incl. cold #1; median `5 ms`) | **PASS (`0/7 > 10 ms`)** |
| `PUT /api/studio/content` (create / update / `409` / publish / unpublish) | `2–11 ms` | Warm **`2–7 ms`** (`[4, 7, 2, 5, 3, 3] ms`); cold #1 Zod compile `12 ms` (`outcome: "ok"`) | **PASS warm (`0/6 > 10 ms`)**; `1/7` cold burst (`12 ms`, `outcome: "ok"`) |
| `DELETE /api/studio/content` (draft-only delete) | `3 ms` | `3 ms` (`wall: 183 ms`) | PASS |
| `GET /api/studio/revisions` | `2 ms` | `2 ms` | PASS |

---

## 3. Owner GitHub OAuth Verification Evidence

### 3.1 Live Server-Side Checks Verified on `bvilder-labs-static-api` (`258b8c54`)

| Check | Endpoint | Live Verified Result |
| --- | --- | --- |
| OAuth config readiness | `GET /api/auth/session` (unauth) | `200`, `authenticated: false`, `oauthConfigured: true`, `ownerLogin: "thebvilder"`, `storageMode: "neon-postgresql"` |
| OAuth initiation + CSRF state cookie | `GET /api/auth/github` | `302` to `https://github.com/login/oauth/authorize` (`scope=read:user`, `allow_signup=false`, exact `redirect_uri=.../api/auth/callback`) + sets `bvilder_oauth_state` (`HttpOnly; Secure; SameSite=Lax; Max-Age=600`) |
| CSRF state mismatch rejection | `GET /api/auth/callback?code=...&state=forged` | `302` to `/studio?error=invalid_state` + immediately clears `bvilder_oauth_state` (`Max-Age=0`), zero session issued |
| Owner HMAC session validation | `GET /api/auth/session` (valid owner cookie) | `200`, `authenticated: true`, `login: "thebvilder"` |
| Non-owner allowlist denial | Unit + Worker E2E (`tests/cloudflare-release-hardening.test.ts`, `tests/oauth-and-db.test.ts`) | `302` to `/studio?error=unauthorized`, zero session cookie issued |
| Session revocation / logout | `POST /api/auth/logout` (same-origin) | `200`, `{ "ok": true }` + clears `bvilder_studio_session` (`Max-Age=0; HttpOnly; Secure; SameSite=Lax`) |

### 3.2 Interactive Browser Consent Verification Status

- **Status:** **Pending single founder interactive browser click** (`https://github.com` is a host-protected auth origin blocked from automated browser control; `EVAL_GATE_ENABLED=true` is intentionally preserved and never weakened).
- **Isolated Preview Flow Ready:** All five isolated preview secrets (`DATABASE_URL`, `EVAL_ACCESS_TOKEN`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `STUDIO_SESSION_SECRET`) are deployed exclusively on `bvilder-labs-static-api`, and live server-side redirect (`scope=read:user`, exact preview callback `https://bvilder-labs-static-api.bvilder-labs.workers.dev/api/auth/callback`), CSRF `bvilder_oauth_state` validation, `access_denied` handling, non-owner rejection, `@thebvilder` HMAC session persistence, and `POST /api/auth/logout` cookie clearing are verified.
- **Founder Action Required:** Authenticate through the evaluation gate (`EVAL_ACCESS_TOKEN`) in a founder browser, open `https://bvilder-labs-static-api.bvilder-labs.workers.dev/studio`, click **Sign in with GitHub** (`@thebvilder`), approve the `read:user` consent prompt, confirm redirect back to `/studio` with Editorial Desk controls active, and click **Logout**. Repeat once on `https://bvilderlabs.com/studio` after approved production cutover.

---

## 4. Automated Post-Publish Static Regeneration & Rollback Architecture (Section 3C)

### 4.1 Concurrency, Staleness & Idempotency Guards (`scripts/atomic-static-publish.mjs`)

- **Atomic OS Lockfile (`.cloudflare-build/publish.lock`):** Acquired via `fs.openSync(lockPath, "wx")` with `15 min` default stale-TTL recovery and token-verified `finally` cleanup. Concurrent local/CI publishes and rollbacks fail closed without corrupting `out/`.
- **Monotonic Watermark Staleness Guard (`--watermark=<int|iso-8601>`):** Records `contentRevisionWatermark` (and `publishSequence` for integer sequences) in `.cloudflare-build/provenance.json`. Any incoming build with an older or incompatible watermark is **rejected fail-closed** before mutating `out/`.
- **Deterministic Idempotency:** Duplicate publication events for identical content produce byte-for-byte identical `manifestSha256` digests.
- **Fail-Closed Staging & Atomic Swap/Rollback:** Builds stage into `.out-staging-<ts>`, pass route completeness (`index.html`, `404.html`, `_headers`, `robots.txt`, `sitemap.xml`, all 7 top-level routes), client bundle budgets (`<= 260 KB` app, `<= 580 KB` lazy WebGL, zero Zod browser leak), and target-lock provenance before atomically rotating `out/` -> `.out-previous` and `.out-staging-<ts>` -> `out/`. Failed builds preserve last known-good `out/`.

### 4.2 Evaluation Automated Republish Workflow (`.github/workflows/cloudflare-eval-republish.yml`)

- **Triggers:** `workflow_dispatch` (manual with optional `watermark` and `reason`) and `repository_dispatch` (`types: [studio_content_published]`).
- **Least Privilege:** `permissions: { contents: read }` (zero write scopes).
- **Serialized Concurrency:** `concurrency: { group: cloudflare-eval-republish, cancel-in-progress: false }` queues overlapping saves so stale runs never overwrite newer content.
- **Target Lock:** Strictly locked to `--target=evaluation` and `--env evaluation` (`bvilder-labs-static-api`); zero production deploy commands or production secrets.
- **Two-Phase Cloudflare Versions Deploy + Auto-Rollback:**
  1. Captures active evaluation Worker version ID via `wrangler deployments list --env evaluation --json`.
  2. Builds and stages via `node scripts/atomic-static-publish.mjs --target=evaluation`.
  3. Runs `node scripts/verify-deploy-target.mjs --target=evaluation` and `npm run check:bundles`.
  4. Uploads immutable candidate via `wrangler versions upload --env evaluation` (0% traffic), then promotes via `wrangler versions deploy <version>@100 --env evaluation --yes`.
  5. Verifies fail-closed `HTTP 401` + `X-Robots-Tag: noindex, nofollow` + `X-Frame-Options: DENY` + `Cache-Control: no-store`.
  6. On verification failure, automatically rolls back to the previous evaluation version and re-verifies fail-closed `401` + `noindex, nofollow`.

### 4.3 Required GitHub Actions Repository Secrets

| Secret Name | Scope | Purpose |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | Evaluation republish workflow | Scoped Cloudflare Workers Scripts Edit token (never logged) |
| `CLOUDFLARE_ACCOUNT_ID` | Evaluation republish workflow | Target Cloudflare account identifier |
| `EVAL_NEON_DATABASE_URL` | Evaluation republish workflow | Least-privilege `bvilder_app_runtime` connection string for isolated Neon evaluation branch |

*(For future approved production automation, create a separate `main`-locked production workflow using dedicated production environment protection rules and `PROD_NEON_DATABASE_URL`.)*

---

## 5. Zero-Cost Usage Limitations & Operational Bounds (`\$0/mo`)

| Layer | Free-Tier Quota / Bound | Operational Impact & Mitigation |
| --- | --- | --- |
| **Cloudflare Workers Free** | `100,000` Worker requests/day; `10 ms` CPU time per invocation | Public pages use `run_worker_first: ["/api/*"]` so static HTML/CSS/JS/images consume **`0 ms` CPU** and do not burn API CPU quota. Only `/api/*` invokes the Worker. |
| **Neon PostgreSQL Free** | `0.5 GB` storage; `100 CU-hr/mo` compute; scale-to-zero suspend after inactivity | Cold DB wake adds `~400–900 ms` wall time on first `/api/contact` or `/api/studio/*` request (wall time does not count against Cloudflare `10 ms` CPU limit). Public pages never query Neon at request time. |
| **Static Rebuild Propagation** | GitHub Actions free minutes (`2,000 min/mo` private / unlimited public); `~1–3 min` build + version promote | Editorial publishes/unpublishes in `/studio` persist immediately in Neon; public static HTML refreshes asynchronously after the rebuild workflow completes (`~1–3 min`). |
| **Cloudflare Email Routing Free** | Inbound forwarding only (`\$0/mo`, up to 200 rules) | Supports inbound `hello@bvilderlabs.com` and `contact@bvilderlabs.com` -> `thebvilderlabs@gmail.com`; native outbound `@bvilderlabs.com` sending is deferred until needed. |

---

## 6. Exact Production Cutover Checklist (**NOT EXECUTED — REQUIRES FOUNDER APPROVAL**)

> **STOP:** Do **not** execute any step below without explicit written founder approval.

- [ ] **1. Founder Sign-Off:** Founder approves cutover of `bvilderlabs.com`, creation of production Worker `bvilder-labs`, and merge of `infra/cloudflare-static-api` into `main` (resolving/updating PR #1).
- [ ] **2. Provision Production Neon Database & Runtime Role:** Apply `db/migrations/001_contact_inquiries.sql`, `db/migrations/002_studio_content_and_revisions.sql`, and `db/roles.sql` (`bvilder_app_runtime`) on the production Neon branch; seed all 14 baseline records (`3` projects, `3` research, `3` experiments, `5` journal) and verify 14/14 parity.
- [ ] **3. Configure Production GitHub OAuth App:** Register production callback URL `https://bvilderlabs.com/api/auth/callback` (owner allowlist `OWNER_GITHUB_LOGIN=thebvilder`).
- [ ] **4. Bind Production Worker Secrets (`bvilder-labs`, default env):** Bind `DATABASE_URL` (`bvilder_app_runtime`), `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and freshly generated 64-hex `STUDIO_SESSION_SECRET` via `wrangler secret put` (never committed to Git).
- [ ] **5. Authoritative Production Static Build & Target-Lock Verification:**
  ```bash
  STATIC_EXPORT_TARGET=production DATABASE_URL="$PROD_DATABASE_URL" \
    node scripts/atomic-static-publish.mjs --target=production --watermark="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  node scripts/verify-deploy-target.mjs --target=production
  npm run check:bundles
  ```
- [ ] **6. Two-Phase Cloudflare Versions Production Upload & Deploy:**
  ```bash
  npx wrangler versions upload --message "prod-release: $(git rev-parse --short HEAD)"
  npx wrangler versions deploy "<VERSION_ID>@100" --yes
  ```
- [ ] **7. Attach Custom Domain `bvilderlabs.com` (and `www.bvilderlabs.com` redirect) & Verify Live:**
  - Verify HTTPS TLS certificate active, `/` returns `200` with strict `CSP`/`HSTS`/`X-Frame-Options: DENY` and **no** `X-Robots-Tag: noindex`, `GET /api/health` returns `neon-postgresql`, `POST /api/contact` persists `201`, and founder completes one live interactive GitHub OAuth sign-in on `/studio`.
- [ ] **8. Decommission or Keep Gated Evaluation Worker:** Keep `bvilder-labs-static-api` strictly gated (`EVAL_GATE_ENABLED=true`, `401` + `noindex, nofollow`) for pre-production staging.

---

## 7. Safe `bvilderlabs.com` DNS Transition & Rollback Plan

- **Current State:** `bvilderlabs.com` is registered on Cloudflare Registrar (IANA 1910) with authoritative nameservers `nena.ns.cloudflare.com` and `rodney.ns.cloudflare.com`; **zero live DNS records have been mutated**.
- **Safe Cutover Mechanism:**
  1. Attach `bvilderlabs.com` via **Cloudflare Workers Custom Domains** on Worker `bvilder-labs` (Cloudflare automatically issues edge TLS certificates and routes apex traffic directly without manual IP management).
  2. Configure `www.bvilderlabs.com` as a Cloudflare Redirect Rule (`301` permanent redirect to `https://bvilderlabs.com$1`) so canonical URLs, SEO sitemaps, and GitHub OAuth callback origins remain unified on `https://bvilderlabs.com`.
  3. Verify `curl -sI https://bvilderlabs.com/` (`200`, `HSTS`, `CSP`, zero `noindex`), `/robots.txt`, `/sitemap.xml`, `/opengraph-image`, and `/api/health`.
- **Instant Rollback Plan (`< 30 seconds`):**
  - **Code / Asset Regression:** Run `npx wrangler rollback --yes` (or `npx wrangler versions deploy "<PREVIOUS_VERSION_ID>@100" --yes`) for instant atomic edge rollback, and `node scripts/atomic-static-publish.mjs --rollback --target=production` locally if re-staging.
  - **Full Domain Detach (Emergency):** Remove the `bvilderlabs.com` Custom Domain binding from Worker `bvilder-labs` in the Cloudflare Dashboard (zero impact on Neon PostgreSQL data or Email Routing `MX`/`TXT` records).

---

## 8. Gmail-Compatible Cloudflare Email Routing Readiness Checklist

> **Prepared Reference:** Verified prep commit **`71f340e`** (branch `infra/cloudflare-email-routing-prep`: `docs/CLOUDFLARE_EMAIL_ROUTING_PREP.md`, `infra/cloudflare-email-routing.plan.json`, `tests/email-routing-plan.test.ts`).  
> **Live DNS Changes Applied:** **None** (`dnsChangesApplied: false`). **Recurring Cost:** **`\$0.00/mo`**.

- [ ] **1. Founder Approval:** Confirm enabling Cloudflare Email Routing Free (`\$0/mo`) on zone `bvilderlabs.com` forwarding exclusively to **`thebvilderlabs@gmail.com`**.
- [ ] **2. Verify Gmail Destination Address:** Add `thebvilderlabs@gmail.com` under **Email -> Email Routing -> Destination addresses** and click the verification link in Gmail until status shows **`Verified`**.
- [ ] **3. Enable Email Routing (Auto `MX` + `SPF`):** Enable Email Routing and review Cloudflare's auto-generated DNS-only records:
  - `MX @` -> `route1.mx.cloudflare.net`, `route2.mx.cloudflare.net`, `route3.mx.cloudflare.net` (Cloudflare-assigned priorities)
  - `TXT @` -> `v=spf1 include:_spf.mx.cloudflare.net ~all` (sole SPF record per RFC 7208)
  - Confirm zero impact on website `A`/`AAAA`/`CNAME`/Worker custom domain records.
- [ ] **4. Configure Exact Custom Rules & Lock Catch-All:**
  - `hello@bvilderlabs.com` -> **Send to an email** -> `thebvilderlabs@gmail.com` (**Active**)
  - `contact@bvilderlabs.com` -> **Send to an email** -> `thebvilderlabs@gmail.com` (**Active**)
  - Catch-all (`*@bvilderlabs.com`) -> **Drop** (prevents spam ingestion and backscatter).
- [ ] **5. Publish Staged DMARC Record:**
  - Stage 1 (initial): `TXT _dmarc.bvilderlabs.com` = `v=DMARC1; p=quarantine; adkim=r; aspf=r; pct=100`
  - Stage 2 (after 7–14 days clean delivery, since inbound-only): tighten to `p=reject`.
- [ ] **6. Live Delivery Verification:** Send external test emails to both `hello@bvilderlabs.com` and `contact@bvilderlabs.com`, confirm receipt in `thebvilderlabs@gmail.com`, and send to an unconfigured alias (e.g., `nonexistent@bvilderlabs.com`) to confirm silent drop.

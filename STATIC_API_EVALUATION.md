# BVILDER LABS — Zero-Cost Static + Pure Worker API Live Evaluation

**Branch:** `infra/cloudflare-static-api`  
**Evaluation URL:** `https://bvilder-labs-static-api.bvilder-labs.workers.dev` (fail-closed `401` + `X-Robots-Tag: noindex, nofollow`)  
**Active Evaluation Version ID:** `ff887b28-60a8-46e6-a3e1-f22c0ec291a2` (Section 3A/3C optimized build at `fbbf00f`; prior authenticated baseline `258b8c54-4f81-41b1-8204-962efbfe3835`; initial baseline `85b85755-745e-4779-ab38-142be1d764ac`; rollback verification candidate `14b8ec44-2741-4c4d-91cb-009f74ade716`)  
**Production Worker (`bvilder-labs`):** Not created (`wrangler deployments list --name bvilder-labs` -> `code: 10007`)  
**Cost:** `\$0/mo` (Cloudflare Workers Free — commercial use permitted)  
**Verdict:** **GO (Zero-Cost Cloudflare Workers Free Viable — Section 3A owner dashboard optimization closed live: `GET /api/studio/content` `3–9 ms`, `0/7 > 10 ms`)**

---

## 1. Live Comparison Against Full-SSR Adapters

| Metric | OpenNext (`4fc1209`) | `vinext@1.4.7` (`e3a5d81`) | **Static + Pure API Worker (`ff887b28` / `258b8c54`)** |
| --- | --- | --- | --- |
| Gzipped Worker Size | `2,156.57 KiB` | `1,559.55 KiB` | **`212.17 KiB` (`1,124.74 KiB` raw; -90.2% vs OpenNext)** |
| Worker Startup Time | `210 ms` | `44 ms` | **`46 ms`** |
| Live Edge CPU Median (`wrangler tail`) | `189 ms` | `34 ms` | **`0 ms` public/auth** \| **`4 ms` authenticated Studio suite** |
| Live Edge CPU Max (`wrangler tail`) | `458 ms` | `715 ms` (OG WASM) | **`3 ms` public/contact API** \| **`9 ms` `GET /api/studio/content` (`0/7 > 10 ms`)** \| **`12 ms` cold first-write `PUT` (`outcome: ok`)** |
| Public Route Invocations Exceeding `10 ms` Free Limit | `15/17` | `22/25` | **`0/11`** (public static, health, OAuth, and Neon `POST /api/contact`) |
| Production Static Route Worker CPU | `17–458 ms` | `14–74 ms` | **`0 ms`** (`run_worker_first: ["/api/*"]`) |
| Workers Free (`\$0/mo`) Verdict | NO-GO | NO-GO | **GO** |

---

## 1A. Post-Optimization Authenticated Studio Edge Benchmark (`ff887b28`, Commit `fbbf00f`)

After caching immutable deep-frozen `BUNDLED_GIT_BASELINE` at module scope and introducing schema-equivalent fast read validators (`parseProjectFast`, etc., preserving strict Zod `.parse()` on all writes and `STRICT_PUBLISHED_CONTENT=1` fail-closed DB guarantees), live `wrangler tail --env evaluation --format json` telemetry against `bvilder-labs-static-api` Version `ff887b28-60a8-46e6-a3e1-f22c0ec291a2` (`27` probes sent, `0` failed probes, `21` captured tail events, `0` exceptions or HTTP 1102 errors) measured:

- **All Routes (`21` samples):** `min 0 ms`, **median `4 ms`**, **P95 `9 ms`**, `max 12 ms`, `> 10 ms: 1/21`.
- **Authenticated `/api/studio/*` (`16` samples):** `min 2 ms`, **median `4 ms`**, `P95 12 ms`, `max 12 ms`, `> 10 ms: 1/16`.
- **`GET /api/studio/content` (`7` samples, incl. cold #1):** **`[9, 5, 5, 5, 3, 4, 6] ms` -> `0/7 > 10 ms`** (reduced from `10–20 ms` on `258b8c54`).
- **Warm Studio Writes & Revisions:** `PUT` `[4, 7, 2, 5 (409), 3, 3] ms`, `DELETE` `3 ms`, `GET /api/studio/revisions` `2 ms` -> **`0/8 > 10 ms`**. Only the very first cold-isolate Zod write compilation (`PUT` #1) reached `12 ms` (`outcome: "ok"`, `wall: 414 ms`).
- **Monotonic Watermark & Lockfile Publish Gate Verified Live:** `node scripts/atomic-static-publish.mjs --target=evaluation --watermark=100` produced `manifestSha256: 30f9d4271ca2b3b5a26b0e2d8bdcc2889cc3965247358b8499549bc4ce0d964e`; subsequent `--watermark=99` was rejected fail-closed (`exit 1`).

See [`docs/BVILDER_LABS_RELEASE_PACKAGE.md`](docs/BVILDER_LABS_RELEASE_PACKAGE.md) for the consolidated release package, automated `.github/workflows/cloudflare-eval-republish.yml` architecture, DNS cutover/rollback checklist, and Cloudflare Email Routing readiness checklist.

---

## 2. Live `wrangler tail` Edge Telemetry — Authenticated Neon + GitHub OAuth + Studio CRUD (`258b8c54`)

Captured live against `https://bvilder-labs-static-api.bvilder-labs.workers.dev` (Cloudflare `LHR` edge, `EVAL_GATE_ENABLED=true`, isolated `cloudflare-eval-iso` Neon branch, live GitHub OAuth credentials bound, ephemeral `EVAL_ACCESS_TOKEN` and `STUDIO_SESSION_SECRET` rotated solely for the test run and immediately shredded).

- **Tail Capture Summary:** `18/19` profiled requests matched 1-to-1 by `cf-ray` in `wrangler tail --env evaluation --format json` (`0` Worker exceptions; all `18/18` matched invocations reported `outcome: "ok"`).
- **Aggregate Edge CPU Time:** `min = 0 ms`, `median = 0 ms`, `max = 20 ms`, **`2/18` invocations `> 10 ms`** (owner-only Studio endpoints under live Neon + Zod validation; all `11/11` public/static/auth/contact routes were `0–3 ms`).
- **Aggregate Wall Time:** `min = 0 ms`, `median = 8 ms`, `max = 883 ms` (`POST /api/contact` Neon cold insert).

| # | Route / Scenario | Method | HTTP Status | Outcome | Edge CPU | Wall Time | Verified Live Behavior |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `/` (unauthenticated) | GET | `401` | `ok` | `0 ms` | `0 ms` | Fail-closed eval gate preserved (`X-Robots-Tag: noindex, nofollow`, `Cache-Control: no-store`) |
| 2a | `/` (authenticated static) | GET | `200` | `ok` | `0 ms` | `9 ms` | Static HTML + strict `CSP` + `X-Robots-Tag: noindex, nofollow` |
| 2b | `/projects` (authenticated static) | GET | `200` | `ok` | `0 ms` | `7 ms` | Static HTML served from `ASSETS` binding |
| 2c | `/studio` (authenticated static) | GET | `200` | `ok` | `0 ms` | `6 ms` | Static Editorial Desk shell served from `ASSETS` binding |
| 3 | `/api/health` | GET | `200` | `ok` | `0 ms` | `0 ms` | `persistenceMode: "neon-postgresql"`, `studioStorage: "neon-postgresql"` |
| 4a | `/api/auth/session` (unauth) | GET | `200` | `ok` | `0 ms` | `0 ms` | `authenticated: false`, `oauthConfigured: true`, `ownerLogin: "thebvilder"`, `storageMode: "neon-postgresql"` |
| 4b | `/api/auth/session` (owner HMAC) | GET | `200` | `ok` | `0 ms` | `0 ms` | `authenticated: true`, `login: "thebvilder"`, `oauthConfigured: true` |
| 5 | `/api/auth/github` | GET | `302` | `ok` | `0 ms` | `1 ms` | Redirects to `https://github.com/login/oauth/authorize` (`scope=read:user`, `allow_signup=false`, `redirect_uri=.../api/auth/callback`) + sets `bvilder_oauth_state` (`HttpOnly; Secure; SameSite=Lax; Max-Age=600`) |
| 6a | `/api/auth/callback` (CSRF mismatch) | GET | `302` | `ok` | `0 ms` | `0 ms` | Redirects to `/studio?error=invalid_state` + clears `bvilder_oauth_state` (`Max-Age=0`) |
| 6b | `/api/auth/logout` | POST | `200` | `ok` | `0 ms` | `0 ms` | `ok: true` + clears `bvilder_studio_session` (`Max-Age=0; HttpOnly; Secure; SameSite=Lax`) |
| 7 | `/api/contact` | POST | `201` | `ok` | `3 ms` | `883 ms` | Persisted to isolated `cloudflare-eval-iso` Neon DB (`mode: "neon-postgresql"`, ref `INQ-MXBODM1O`) |
| 8a | `/api/studio/content` (baseline read) | GET | `200` | `ok` | `10 ms` | `443 ms` | `storageMode: "neon-postgresql"`, `fallbackActive: false`, `14` items (`3` projects, `3` research, `3` experiments, `5` journal) |
| 8b | `/api/studio/content` (create draft) | PUT | `200` | `ok` | `3 ms` | `189 ms` | Created ephemeral journal draft (`version: 1`, `action: "create"`, `savedTo: "neon-postgresql"`) |
| 8c | `/api/studio/content` (conflict check) | PUT | `409` | `ok` | `2 ms` | `105 ms` | Optimistic concurrency rejected stale `expectedVersion: 99` (`code: "version_conflict"`, `currentVersion: 1`) |
| 8d | `/api/studio/content` (publish v2) | PUT | `200` | *(tail omitted)* | *n/a* | *n/a* | HTTP `200` confirmed (`version: 2`, `action: "publish"`, `savedTo: "neon-postgresql"`); 1 of 19 events not emitted in tail stream within wait window |
| 8e | `/api/studio/content` (unpublish v3) | PUT | `200` | `ok` | `11 ms` | `571 ms` | HTTP `200` (`version: 3`, `action: "unpublish"`, `savedTo: "neon-postgresql"`) |
| 8f | `/api/studio/revisions` | GET | `200` | `ok` | `2 ms` | `284 ms` | Returned all `3` transactional revisions (`3:unpublish`, `2:publish`, `1:create`) |
| 8g | `/api/studio/content` (delete draft) | DELETE | `200` | `ok` | `3 ms` | `193 ms` | Draft-only delete succeeded (`version: 4`, `action: "delete_draft"`, `savedTo: "neon-postgresql"`) |
| 8h | `/api/studio/content` (post-delete) | GET | `200` | `ok` | `20 ms` | `522 ms` | Clean baseline restored (`14` items: `3` projects, `3` research, `3` experiments, `5` journal) |

> **Honest Free-Tier CPU Observation (`> 10 ms` on owner-only Studio reads):** All visitor-facing static routes, health checks, GitHub OAuth endpoints, and `POST /api/contact` (`201` Neon insert) executed in **`0–3 ms` CPU** (well within the `10 ms` Workers Free limit). However, authenticated owner-only `GET /api/studio/content` consistently measured **`10–20 ms` CPU** (and `14 ms` across two samples in an immediately preceding pass) and one `PUT` unpublish spiked to **`11 ms` CPU**. Both completed cleanly with `outcome: "ok"` under Cloudflare's burst tolerance, because `getStudioCollections()` currently runs **28 full Zod schema parses per request** (re-parsing all 14 `BUNDLED_GIT_BASELINE` items plus re-parsing all 14 Neon rows). Caching the immutable `BUNDLED_GIT_BASELINE` parse in module scope is a straightforward P1 optimization to pull `GET /api/studio/content` safely below `10 ms` CPU before high-frequency Studio usage.

### Baseline Unconfigured Edge Telemetry (`85b85755`, retained for comparison)

- Static routes (`/` `0–1 ms`, `/projects` `2 ms`, `/projects/treasury-guard` `1 ms`, `/studio` `0 ms`, `/opengraph-image` `0 ms`), `/api/health` (`0–1 ms`), `/api/auth/session` (`0–1 ms`), `/api/studio/content` unauth `401` (`1 ms`), and `/api/contact` no-DB fail-closed `503` (`6 ms`): `0/12` invocations `> 10 ms`.

---

## 3. Publish/Rebuild & Rollback Verification (Evaluation Target Only)

### 3.1 Local Atomic Static Publish, Target-Lock Guards & Rollback

1. **Pre-publish evaluation artifact baseline:** `manifestSha256 = 8fed38b30ac09e52ab1d44f6afad5b19857d50af778f2bdc6efd820194a46ccd` (`routeCount: 16`, `fileCount: 145`, `target: "evaluation"`, `workerName: "bvilder-labs-static-api"`).
2. **Fresh atomic evaluation rebuild & swap (`node scripts/atomic-static-publish.mjs --target=evaluation`):**
   - Built `23/23` Next.js static export routes cleanly, passed staging completeness/bundle-budget (`totalJsChunks: 12`) and target-lock gates, swapped previous `out/` into `.out-previous` (`previousBackupAvailable: true`), and published new `out/` with `manifestSha256 = 102bc7cf0c7e510f43731c4a711a7f6fc31a7ea4e34c43292fe03446ce094aa0` (`routeCount: 16`, `fileCount: 145`).
3. **Target-lock positive & negative guards:**
   - `node scripts/verify-deploy-target.mjs --target=evaluation` -> **PASS** (`exit 0`, matches `102bc7cf...`).
   - `node scripts/verify-deploy-target.mjs --target=production` -> **FAIL CLOSED** (`exit 1`: target mismatch, worker name mismatch, `strictPublishedContent !== true`).
   - `node scripts/atomic-static-publish.mjs --target=production --source-dir=out` -> **FAIL CLOSED** (`exit 1`: `"Production atomic publish forbids --source-dir; production artifacts must be built fresh from the authoritative Neon database with STRICT_PUBLISHED_CONTENT=1."`).
4. **Local atomic rollback (`node scripts/atomic-static-publish.mjs --rollback --target=evaluation`):**
   - Verified `.out-previous` integrity before swapping, restored `out/` and `.cloudflare-build/provenance.json` to `manifestSha256 = 8fed38b30ac09e52ab1d44f6afad5b19857d50af778f2bdc6efd820194a46ccd` (`exit 0`), and re-verified with `node scripts/verify-deploy-target.mjs --target=evaluation` (`exit 0`).

### 3.2 Cloudflare Workers Versions Atomic Upload, Deploy & Rollback (`--env evaluation`)

| Step | Command (`--env evaluation`, `bvilder-labs-static-api`) | Version ID | Live Unauth `GET /` Verification |
| --- | --- | --- | --- |
| Baseline active | `wrangler deployments list --env evaluation` | `258b8c54-4f81-41b1-8204-962efbfe3835` (`100%`) | `401` + `X-Robots-Tag: noindex, nofollow` |
| Atomic upload | `wrangler versions upload --env evaluation --message "eval-atomic-rollback-verification"` | `14b8ec44-2741-4c4d-91cb-009f74ade716` (`207.63 KiB` gzip, `50 ms` startup, `EVAL_GATE_ENABLED="true"`) | Uploaded without traffic shift |
| Atomic deploy | `wrangler versions deploy 14b8ec44-2741-4c4d-91cb-009f74ade716@100 --env evaluation --yes` | `14b8ec44-2741-4c4d-91cb-009f74ade716` (`100%`, `1.17 s`) | `HTTP/2 401`, `cache-control: no-store`, `x-frame-options: DENY`, `x-robots-tag: noindex, nofollow` |
| Atomic rollback | `wrangler versions deploy 258b8c54-4f81-41b1-8204-962efbfe3835@100 --env evaluation --yes` | `258b8c54-4f81-41b1-8204-962efbfe3835` (`100%`, `0.98 s`) | `HTTP/2 401`, `cache-control: no-store`, `x-frame-options: DENY`, `x-robots-tag: noindex, nofollow` |
| Prod isolation check | `wrangler deployments list --name bvilder-labs` | None (`code: 10007`) | Production Worker still does not exist |

---

## 4. Verified Security & Architecture Properties

- **23/23 live route checks passed:** Unauthenticated `/` returns `401` + `X-Robots-Tag: noindex, nofollow`; all 18 public static routes + static OG PNGs (`Content-Type: image/png`) + `robots.txt` + `sitemap.xml` + `/studio` shell return `200` with strict `CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `COOP`, and `CORP`.
- **Test Suite & Static Checks:** `85/85` Vitest passing across 10 test suites, `0` TS errors, `0` ESLint warnings, `0` bundle-budget violations; full client-side Three.js/WebGL adaptive rendering preserved unchanged in exported static chunks.
- **Neon Persistence & OAuth Parity:** `worker/index.ts` verified live end-to-end against isolated `cloudflare-eval-iso` Neon PostgreSQL and live GitHub OAuth credentials (`oauthConfigured: true`, CSRF state cookie + mismatch rejection, owner HMAC session `thebvilder`, `POST /api/auth/logout` cookie clearing, `POST /api/contact` `201` persistence, and full Studio transactional CRUD: create v1 -> `409` conflict -> publish v2 -> unpublish v3 -> 3 revisions -> draft-only delete -> 14-item baseline restored).
- **P0 Release Hardening Verified (`docs/CLOUDFLARE_RELEASE_HARDENING.md`):**
  - Separated production Worker (`bvilder-labs`, `workers_dev: false`, `preview_urls: false`, not yet created) from evaluation Worker (`bvilder-labs-static-api`, `workers_dev: true`, `preview_urls: false`, `EVAL_GATE_ENABLED: "true"`).
  - Enforced authoritative Neon DB mode (`STRICT_PUBLISHED_CONTENT=1`) for production static exports and forbade `--source-dir` bypasses in `atomic-static-publish.mjs`.
  - Verified local out-of-band provenance + lockfile + monotonic watermark + atomic swap/rollback AND live Cloudflare Workers Versions upload/deploy/rollback on `--env evaluation`.
- **Remaining Pre-Cutover Items (`bvilderlabs.com`):**
  1. Founder completes the single interactive browser GitHub OAuth consent click on `https://bvilder-labs-static-api.bvilder-labs.workers.dev/studio` (preserving `EVAL_GATE_ENABLED=true`; `github.com` is host-blocked in automated browsers).
  2. Configure GitHub Actions repository secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `EVAL_NEON_DATABASE_URL`) to enable remote triggers of `.github/workflows/cloudflare-eval-republish.yml`.
  3. Await explicit founder approval before creating production Worker `bvilder-labs`, merging `infra/cloudflare-static-api` to `main`, or touching `bvilderlabs.com` DNS.

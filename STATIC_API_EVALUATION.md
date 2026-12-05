# BVILDER LABS — Zero-Cost Static + Pure Worker API Live Evaluation

**Branch:** `infra/cloudflare-static-api`  
**Evaluation URL:** `https://bvilder-labs-static-api.bvilder-labs.workers.dev` (fail-closed `401` + `X-Robots-Tag: noindex, nofollow`)  
**Deployed Version ID:** `85b85755-745e-4779-ab38-142be1d764ac`  
**Cost:** `\$0/mo` (Cloudflare Workers Free — commercial use permitted)  
**Verdict:** **GO (Zero-Cost Cloudflare Workers Free Viable)**

---

## 1. Live Comparison Against Full-SSR Adapters

| Metric | OpenNext (`4fc1209`) | `vinext@1.4.7` (`e3a5d81`) | **Static + Pure API Worker (`85b85755`)** |
| --- | --- | --- | --- |
| Gzipped Worker Size | `2,156.57 KiB` | `1,559.55 KiB` | **`207.35 KiB` (-90.4% vs OpenNext)** |
| Worker Startup Time | `210 ms` | `44 ms` | **`47 ms`** |
| Live Edge CPU Median (`wrangler tail`) | `189 ms` | `34 ms` | **`1 ms`** |
| Live Edge CPU Max (`wrangler tail`) | `458 ms` | `715 ms` (OG WASM) | **`6 ms`** (`POST /api/contact` Zod + fail-closed `503`) |
| Invocations Exceeding `10 ms` Free Limit | `15/17` | `22/25` | **`0/12`** |
| Production Static Route Worker CPU | `17–458 ms` | `14–74 ms` | **`0 ms`** (`run_worker_first: ["/api/*"]`) |
| Workers Free (`\$0/mo`) Verdict | NO-GO | NO-GO | **GO** |

---

## 2. Live `wrangler tail` Edge Telemetry (`85b85755`)

| Path | Method | HTTP Status | Outcome | CPU Time | Wall Time |
| --- | --- | --- | --- | --- | --- |
| `/` | GET | `200` | `ok` | `0 ms` (warm `1 ms` w/ eval gate) | `15–21 ms` |
| `/projects` | GET | `200` | `ok` | `2 ms` | `20 ms` |
| `/projects/treasury-guard` | GET | `200` | `ok` | `1 ms` | `18 ms` |
| `/studio` | GET | `200` | `ok` | `0 ms` | `7 ms` |
| `/opengraph-image` | GET | `200` (`image/png`) | `ok` | `0 ms` | `14 ms` |
| `/api/health` | GET | `200` | `ok` | `0–1 ms` | `0–1 ms` |
| `/api/auth/session` | GET | `200` | `ok` | `0–1 ms` | `1 ms` |
| `/api/studio/content` (unauth) | GET | `401` | `ok` | `1 ms` | `2 ms` |
| `/api/contact` (no DB) | POST | `503` (fail-closed) | `ok` | `6 ms` | `6 ms` |

---

## 3. Verified Security & Architecture Properties

- **23/23 live route checks passed:** Unauthenticated `/` returns `401` + `X-Robots-Tag: noindex, nofollow`; all 18 public static routes + static OG PNGs (`Content-Type: image/png`) + `robots.txt` + `sitemap.xml` + `/studio` shell return `200` with strict `CSP`, `HSTS`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `COOP`, and `CORP`.
- **RC3 Cinematic Engine & Tests:** `58/58` Vitest passing, `0` TS errors, `0` ESLint warnings; full client-side Three.js/WebGL adaptive rendering preserved unchanged in exported static chunks.
- **Neon Persistence & OAuth Parity:** `worker/index.ts` reuses the exact Neon transactional CTEs, optimistic concurrency (`409`), draft-only delete, revision restore, GitHub OAuth allowlist (`thebvilder`), HMAC-SHA256 `HttpOnly` sessions, and fail-closed `503` contact persistence without loading Next.js or React SSR in the Worker.
- **P0 Release Hardening Implemented (`docs/CLOUDFLARE_RELEASE_HARDENING.md`):**
  - Separated production Worker (`bvilder-labs`, `workers_dev: false`, `preview_urls: false`) from evaluation Worker (`bvilder-labs-static-api`, `workers_dev: true`, `preview_urls: false`, `EVAL_GATE_ENABLED: "true"`).
  - Enforced authoritative Neon DB mode (`STRICT_PUBLISHED_CONTENT=1`) for production static exports — missing `DATABASE_URL`, DB read failures, and malformed DB rows fail closed with zero silent Git fallback.
  - Added out-of-band artifact provenance (`.cloudflare-build/provenance.json`), fail-closed pre-deploy target lock (`scripts/verify-deploy-target.mjs`), and atomic staging/swap/rollback (`scripts/atomic-static-publish.mjs`) plus Cloudflare Versions (`wrangler versions upload` -> `wrangler versions deploy` -> `wrangler rollback`) runbook.
- **Next Gate Before Production Cutover (`bvilderlabs.com`):** Complete isolated Neon branch migration + 14-row baseline parity check, bind isolated `bvilder_app_runtime` credentials + GitHub OAuth secrets to gated `evaluation` Worker to verify live `POST /api/contact` (`201`) and authenticated `/studio` CRUD edge CPU `< 10 ms`, enable post-publish GitHub Actions static rebuild workflow, and await explicit founder cutover approval.

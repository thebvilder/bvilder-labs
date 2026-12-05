# Cloudflare Workers Production Evaluation — BVILDER LABS (`bvilderlabs.com`)

**Branch:** `infra/cloudflare-evaluation` (branched from verified `feature/cinematic-experience` `79b90d7`)  
**Evaluation Date:** December 5, 2026  
**Protected Cloudflare Evaluation URL:** `https://bvilder-labs-eval.bvilder-labs.workers.dev` *(Version `89b6297e-7a81-42b0-9b7b-5284a002baf3`; fail-closed `401` + `X-Robots-Tag: noindex, nofollow` enforced on all routes & static assets via `cloudflare/eval-worker.mjs`)*  
**Domain:** `bvilderlabs.com` (Cloudflare Registrar, IANA `1910`; NS `nena.ns.cloudflare.com`, `rodney.ns.cloudflare.com`; clean DNS zone, untouched)  
**Staging Preserved:** Vercel (`bvilder-labs/bvilder-labs` · `*.vercel.app` behind Vercel SSO + `noindex`)

---

## 1. Live Cloudflare Workers Free Edge Verification (`TASK-004` Completed)

### Access Protection, Security & Route Matrix
- **Unauthenticated Gate Verified:** `GET /`, `GET /favicon.ico` (static asset via `run_worker_first: true`), and `GET /api/health` all return **`HTTP/2 401`** + `WWW-Authenticate: Basic realm="BVILDER LABS Cloudflare Evaluation"` + **`X-Robots-Tag: noindex, nofollow`**. Fails closed (`HTTP 503`) if `EVAL_ACCESS_TOKEN` is unset.
- **Origin Isolation Verified:** `env.evaluation` overrides `NEXT_PUBLIC_SITE_URL` to `https://bvilder-labs-eval.bvilder-labs.workers.dev`; `/sitemap.xml` emits exact evaluation origin URLs (zero production origin leakage).
- **All 18 Routes Verified Live (`HTTP/2 200`):** `/`, `/projects`, `/projects/treasury-guard`, `/projects/the-glass-between`, `/projects/velo`, `/research`, all 3 `/research/*` articles, `/experiments`, `/journal`, `/about`, `/contact`, `/sitemap.xml`, `/robots.txt`, `/studio`, `/opengraph-image`, and `/projects/treasury-guard/opengraph-image`.
- **Cloudflare `IMAGES` Binding Verified:** `/_next/image` resized `01-healthy.jpg` (`171 KB` → **`69,088 B`**, `-60%`) live at the edge (`HTTP 200`, `7 ms` CPU).
- **Fail-Closed Controls & Headers Verified Live:**
  - `GET /api/health`: `persistenceMode: "content-repository-only"`, `studioStorage: "hosted-read-only"`.
  - `POST /api/contact` (no DB): **`HTTP 503`** (`8 ms` CPU — zero silent log-only drops).
  - `GET /api/studio/content` (unauth): **`HTTP 401`**; cross-origin `PUT /api/studio/content`: **`HTTP 403`**.
  - All 8 security headers (`CSP`, `HSTS preload`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, `CORP`) + `X-Robots-Tag: noindex, nofollow` verified live.

### Real Cloudflare Edge CPU Telemetry (`wrangler tail --env evaluation --format json`)
- **Total Captured Invocations:** `19` (`17` first-hit matrix + `2` warm repeat checks) — **`100%` `outcome: "ok"`, `0` exceptions, `0` `Error 1102` during single-user test**.
- **Critical Free-Tier Finding (`10 ms` Guaranteed CPU Limit Exceeded on Cold/Uncached SSR):**

| Route | Status | Edge `cpuTimeMs` | Edge `wallTimeMs` | Notes |
|---|---:|---:|---:|---|
| `/api/studio/content` (warm 2nd hit) | `401` | **`5 ms`** | `6 ms` | Under `10 ms` Free limit |
| `/_next/image` (`IMAGES` binding) | `200` | **`7 ms`** | `504 ms` | Under `10 ms` Free limit |
| `POST /api/contact` (fail-closed) | `503` | **`8 ms`** | `8 ms` | Under `10 ms` Free limit |
| `/studio` (unauth SSR) | `200` | **`17 ms`** | `19 ms` | Over `10 ms` Free guarantee |
| `/robots.txt` | `200` | `31 ms` | `32 ms` | Over `10 ms` (uncached cold hit) |
| `/api/studio/content` (cold hit) | `401` | `43–152 ms` | `46–171 ms` | Cold route chunk import |
| `/contact` | `200` | `58 ms` | `61 ms` | Uncached SSR render |
| `/sitemap.xml` | `200` | `118–125 ms` | `126–132 ms` | Uncached render |
| `/research/*`, `/experiments`, `/journal`, `/about` | `200` | **`205–369 ms`** | `218–388 ms` | Uncached SSR without R2 incremental cache |
| `/opengraph-image`, `/projects/treasury-guard/opengraph-image` | `200` | **`367–458 ms`** | `378–467 ms` | Re-rendered without incremental cache |

### Engineering Diagnosis & Commercial Plan Recommendation
1. **Why Free Tier (`10 ms` CPU) Is Not Safe for Production Under OpenNext Without Mitigation:**
   - Although single-user probes passed (`outcome: "ok"`) via Cloudflare's unguaranteed Free burst allowance, **15 of 17 first-hit invocations exceeded `10 ms` CPU** (median `189 ms`, max `458 ms`). Under sustained public traffic, Cloudflare Free will enforce `Error 1102` on uncached SSR/ISR misses and `/studio`.
2. **Why Incremental Cache (R2 Free) Is Required for Production ISR & `revalidatePath()`:**
   - Without an OpenNext incremental cache binding (`r2IncrementalCache` + tag cache), ISR pages (`revalidate = 300`) re-render dynamically on every request instead of serving cached HTML/OG responses, and targeted `revalidatePath()` invalidation after `/studio` publishing requires durable tag/incremental cache storage.
3. **Three Decision Options for Founder & ChatGPT Review:**
   - **Option A — Recommended (`\$5 / month`): Cloudflare Workers Paid + R2 Free (`\$0/mo` within 10 GB / 10M reads)**
     - Raises CPU ceiling 3,000× to **30,000 ms**, 10 MiB Worker size, 10M req/mo, commercial use permitted, 100% Next.js `16.5.0` parity with Vercel Staging, **75% cheaper than Vercel Pro (`\$20/seat/mo`)**.
   - **Option B — Zero-Cost Experimental (`\$0 / month`): Prototype `vinext@1.4.7` (`96%` compatible on `vinext check`)**
     - Potentially lowers SSR CPU via Vite/Rolldown runtime, but diverges compiler toolchain from Vercel Staging and has partial `images` / App Router `reactStrictMode` support.
   - **Option C — Zero Migration (`\$20 / seat / month`): Upgrade Existing Vercel Project to Vercel Pro**.

---

## 2. OpenNext vs `vinext` Empirical Assessment

| Criterion | `@opennextjs/cloudflare@1.20.20` (Deployed on `bvilder-labs-eval`) | `vinext@1.4.7` (Audited via `npx vinext check`) |
|---|---|---|
| **Compatibility** | **100% live edge pass** (`18/18` routes `HTTP 200`, `29/29` static/SSG) | **`96%` compatible** (`21` supported, `2` partial, `0` issues) |
| **Bundle Footprint** | **`2,156.57 KiB` (`2.11 MiB`) gzip** (`< 3.00 MiB` Free limit) | Smaller expected bundle & cold-start CPU |
| **Vercel Staging Parity** | Exact `next build` output (zero dual-compiler drift) | Separate Vite 8 + `@vitejs/plugin-rsc` build pipeline |
| **Lighthouse (Local `workerd`)** | Desktop **`96/100/100/100`**, Mobile **`94/100/100/100`** (`CLS 0`) | Not built yet |

---

## 3. Target Production Configuration (`bvilderlabs.com`, Pending Approval)

- **DNS & Canonical Redirect:**
  - Attach `bvilderlabs.com` via **Workers Custom Domain** (proxied, auto-managed Edge TLS).
  - Add proxied `AAAA www 100::` + Cloudflare Single Redirect Rule (`http.host eq "www.bvilderlabs.com"` → `301` → `concat("https://bvilderlabs.com", http.request.uri.path)`, preserve query string).
  - Defer email DNS records (`MX`, `SPF`, `DKIM`, `DMARC`) until the BVILDER LABS email architecture is confirmed (do not publish restrictive `-all` or `p=reject` records prematurely).
- **HTTPS & DNSSEC:** SSL/TLS **Full (Strict)**, Always Use HTTPS **On**, Automatic HTTPS Rewrites **On**, Minimum TLS **1.2** (TLS 1.3 enabled), HSTS `max-age=63072000; includeSubDomains; preload`, **1-click DNSSEC** in Cloudflare Registrar.
- **Isolated Production Credentials (Zero Credential Reuse With Vercel Preview or Treasury Guard):**
  - Separate Neon `production` branch inside `bvilder-labs-studio` (`npm run db:migrate` + `npm run db:setup-role` → `bvilder_app_runtime`).
  - Separate GitHub OAuth App **`BVILDER LABS Studio (Production)`** (`https://bvilderlabs.com/api/auth/callback`).
  - Fresh 256-bit `STUDIO_SESSION_SECRET`; zero `GITHUB_CONTENT_TOKEN`.
  - Loaded exclusively via `wrangler secret put` (`DATABASE_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `STUDIO_SESSION_SECRET`, `OWNER_GITHUB_LOGIN`).
- **Outstanding Verification Requiring Isolated Eval/Prod DB Credentials + R2 Cache:**
  - Durable Neon editorial write/restore/delete + `revalidatePath()` cache invalidation on Cloudflare Workers has **not** yet been exercised on `bvilder-labs-eval` because staging and production credentials were kept strictly isolated (Preview `DATABASE_URL` and OAuth secrets were intentionally not copied to `bvilder-labs-eval`).
- **Rollback:** Instant edge rollback via `npx wrangler rollback` (< 10s); Vercel Staging remains independent on `*.vercel.app`.

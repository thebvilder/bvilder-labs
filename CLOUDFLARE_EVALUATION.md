# Cloudflare Workers Production Evaluation — BVILDER LABS (`bvilderlabs.com`)

**Branch:** `infra/cloudflare-evaluation` (branched from verified `feature/cinematic-experience` `79b90d7`)  
**Evaluation Date:** December 5, 2026  
**Domain:** `bvilderlabs.com` (Registered via Cloudflare Registrar, IANA `1910`; NS `nena.ns.cloudflare.com`, `rodney.ns.cloudflare.com`; clean DNS zone)  
**Staging Preserved:** Vercel (`bvilder-labs/bvilder-labs` · `*.vercel.app` behind Vercel SSO + `noindex`)

---

## 1. OpenNext vs `vinext` Empirical Assessment

| Criterion | `@opennextjs/cloudflare@1.20.20` (Configured on this branch) | `vinext@1.4.7` (Evaluated via `npx vinext check`) |
|---|---|---|
| **Compatibility Check** | **100% build & runtime pass** on Next.js `16.5.0` (`29/29` static/SSG routes, `16/16` routes `HTTP 200` in `workerd`) | **`96%` compatible** (`21` supported, `2` partial, `0` issues; `9/9` Next imports supported) |
| **Partial / Gaps** | None functionally; watch `10 ms` Free CPU cap on dynamic SSR misses | `images` resizing requires custom optimizer wiring; App Router `reactStrictMode` partial; requires `"type": "module"` + Vite 8 + RSC plugin toolchain |
| **Staging Parity** | Uses exact standard `next build` (100% parity with Vercel Staging) | Separate Vite/Rolldown build pipeline (higher dual-host drift risk) |
| **Measured Bundle Size** | **`2,155.73 KiB` (`2.105 MiB`) gzip** (`916 KiB` under `3.00 MiB` Free limit) | Expected smaller Worker bundle & lower cold-start CPU |
| **Recommendation** | **Primary evaluation path** — test live on `*.workers.dev` Free first | **Plan B (`\$0/mo`)** if OpenNext dynamic `/studio` exceeds `10 ms` Free CPU on live edge |

---

## 2. Measured `workerd` Benchmarks (Local Cloudflare Edge Runtime)

- **Upload Footprint (`wrangler deploy --dry-run`):** `8,838.25 KiB` raw / **`2,155.73 KiB` (`2.105 MiB`) gzip** (`<= 3,072 KiB` Free limit).
- **Bindings Verified:** `env.IMAGES` (5,000 free unique transforms/mo), `env.ASSETS` (56 static assets), `env.CLOUDFLARE_WORKERS="1"`, `env.NEXT_PUBLIC_SITE_URL="https://bvilderlabs.com"`, `observability.enabled=true`.
- **Route Verification (`workerd`):** All 16 routes `HTTP 200` with full security headers (`CSP`, `HSTS preload`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, `CORP`), bundled Git fallback serving all 3 projects without DB, `studioStorage: "hosted-read-only"`, `POST /api/contact` failing closed **`HTTP 503`** without `DATABASE_URL`, unauthenticated `/api/studio/content` **`401`**, cross-origin `PUT` **`403`**.
- **Lighthouse on Local `workerd` (`/`):**
  - **Desktop:** **`96 / 100 / 100 / 100`** (`FCP/LCP 0.7s`, `TBT 140ms`, `CLS 0`)
  - **Mobile:** **`94 / 100 / 100 / 100`** (`FCP/LCP 1.1s`, `TBT 290ms`, `CLS 0`)
- **Warm Local `workerd` Wall Times & Process RSS:**
  - Warm timings: `/robots.txt` `35ms`, `/sitemap.xml` `31ms`, `/api/health` `35ms`, `/studio` `55ms`, `/experiments` `116ms`, `/projects` `131ms`, `/projects/velo` `153ms`, `/projects/treasury-guard` `170ms`, `/` `193ms` (cold start spans `949–1,051ms`).
  - Local `workerd` process RSS (macOS dev runtime + inspector): `242,208 KiB` (`~236.5 MiB`).
  - **Honest Risk Assessment:** Local macOS wall times and dev RSS cannot substitute for Cloudflare edge V8 isolate telemetry (`10 ms` Free CPU / `128 MiB` isolate limit). Live edge testing on a private `*.workers.dev` preview via `npx wrangler tail` is **mandatory** before connecting `bvilderlabs.com`.

---

## 3. Target Production Configuration (`bvilderlabs.com`, Pending Approval)

- **DNS & Canonical Redirect:**
  - Attach `bvilderlabs.com` via **Workers Custom Domain** (proxied, auto-managed TLS).
  - Add proxied `AAAA www 100::` + Cloudflare Single Redirect Rule (`http.host eq "www.bvilderlabs.com"` → `301` → `concat("https://bvilderlabs.com", http.request.uri.path)`, preserve query string).
  - Add placeholder anti-spoofing TXT records (`@` `v=spf1 -all`, `_dmarc` `v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s;`).
- **HTTPS & DNSSEC:** SSL/TLS **Full (Strict)**, Always Use HTTPS **On**, Automatic HTTPS Rewrites **On**, Minimum TLS **1.2** (TLS 1.3 enabled), HSTS `max-age=63072000; includeSubDomains; preload`, **1-click DNSSEC** enabled in Cloudflare Registrar.
- **Isolated Production Credentials (Zero Shared Secrets With Preview or Treasury Guard):**
  - Separate Neon `production` branch inside `bvilder-labs-studio` (`npm run db:migrate` + `npm run db:setup-role` → `bvilder_app_runtime`).
  - Separate GitHub OAuth App **`BVILDER LABS Studio (Production)`** (`https://bvilderlabs.com/api/auth/callback`).
  - Fresh 256-bit `STUDIO_SESSION_SECRET`; zero `GITHUB_CONTENT_TOKEN`.
  - Loaded exclusively via `wrangler secret put` (`DATABASE_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `STUDIO_SESSION_SECRET`, `OWNER_GITHUB_LOGIN`).
- **Cost Comparison (Commercial Use Permitted):**
  - **Cloudflare Workers Free:** `\$0 / mo` *(subject to live edge `10 ms` CPU verification)*
  - **Cloudflare Workers Paid:** `\$5 / mo` *(30,000 ms CPU, 10 MiB script, 10M req/mo — 75% less than Vercel Pro)*
  - **Vercel Pro:** `\$20 / seat / mo`
- **Rollback:** Instant edge rollback via `npx wrangler rollback` (< 10s); Vercel Staging remains independent on `*.vercel.app`.

---

## 4. Next Founder Action (Zero Cost, No Production DNS Change)

Run locally to authenticate Wrangler, then confirm so Antigravity can deploy the protected `*.workers.dev` evaluation preview and capture live Cloudflare edge CPU/memory telemetry:

```bash
export PATH="/Users/mac/.gemini/antigravity/scratch/.tools/node/bin:$PATH"
cd /Users/mac/.gemini/antigravity/scratch/bvilder-labs
npx wrangler login
```

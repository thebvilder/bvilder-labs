# `vinext` Cloudflare Workers Free Evaluation — BVILDER LABS (`NO-GO` for Free Tier)

**Branch:** `infra/cloudflare-vinext-eval` (isolated from `infra/cloudflare-evaluation`, `feature/cinematic-experience`, and `main`)  
**Evaluation Date:** December 5, 2026  
**Deployed Protected Evaluation Worker:** `https://bvilder-labs-vinext-eval.bvilder-labs.workers.dev` *(Version `0e6385c8-3616-4717-a52d-120004b2708b`; fail-closed `401` + `X-Robots-Tag: noindex, nofollow` gate active on all routes & static assets; zero custom domain; zero metered KV/R2 resources)*

---

## 1. Verdict: **NO-GO for Cloudflare Workers Free (`\$0/mo`)**

Although `vinext@1.4.7` (`vite@8.4.1`) compiled cleanly and dramatically reduced Worker size (`-28%`), startup time (`4.8×`), and median CPU (`5.5×`) relative to OpenNext, **22 of 25 live Cloudflare edge invocations still exceeded Cloudflare Workers Free's guaranteed `10 ms` CPU ceiling**—including warm repeat hits on `/` (`74 ms`), `/projects` (`34 ms`), `/projects/treasury-guard` (`34 ms`), `/studio` (`23–25 ms`), `POST /api/contact` (`15 ms`), and `GET /api/studio/content` (`14 ms`).

Stopping the `vinext` experiment within the 60-minute time-box per Master Execution Protocol V2.1 Section 3.

**Recommended Production Hosting Architecture:**
- **Cloudflare Workers Paid (`\$5 / month` — 30,000 ms CPU limit, 10 MiB script, 10M req/mo, commercial use permitted)** + **OpenNext (`@opennextjs/cloudflare@1.20.20`)** + **Cloudflare R2 Incremental Cache** *(75% less than Vercel Pro's `\$20/seat/mo`, 100% Next.js `16.5.0` compiler parity with Vercel Staging, zero `vite@8`/`vitest@5`/ESM dual-toolchain divergence).*
- **No paid plan or R2 bucket has been activated** — awaiting explicit founder authorization.

---

## 2. Side-by-Side Live Cloudflare Edge Comparison

| Metric | OpenNext (`bvilder-labs-eval`) | `vinext@1.4.7` (`bvilder-labs-vinext-eval`) | Workers Free Guarantee |
|---|---:|---:|---|
| **Compressed Upload Size** | `2,156.57 KiB` (`2.11 MiB`) | `1,559.55 KiB` (`1.52 MiB`) | `<= 3,072 KiB` (`3.00 MiB`) |
| **Worker Startup Time** | `210 ms` | `44 ms` | — |
| **Route Pass Rate** | `18/18` `HTTP 200` | `18/18` `HTTP 200` | — |
| **Cloudflare `IMAGES` Binding** | `171 KB → 69 KB` (`7 ms` CPU) | `171 KB → 69 KB` (`9 ms` CPU) | 5,000 free unique/mo |
| **Fail-Closed Gate (`/` & `/favicon.ico`)** | `HTTP 401` + `noindex` | `HTTP 401` + `noindex` | — |
| **Fail-Closed Contact (no DB)** | `HTTP 503` (`8 ms` CPU) | `HTTP 503` (`15 ms` CPU) | `<= 10 ms` |
| **Studio Auth / Cross-Origin CSRF** | `401` (`5 ms` warm) / `403` | `401` (`14 ms`) / `403` (`15 ms`) | `<= 10 ms` |
| **Warm `/` SSR CPU** | `> 100 ms` | `74 ms` | `<= 10 ms` |
| **Warm `/projects/treasury-guard` CPU** | `> 100 ms` | `34 ms` | `<= 10 ms` |
| **Warm `/studio` SSR CPU** | `17 ms` | `23–25 ms` | `<= 10 ms` |
| **OpenGraph PNG Routes** | `367–458 ms` | `399–715 ms` | `<= 10 ms` |
| **Median Edge CPU** | `189 ms` | `34 ms` | `<= 10 ms` |
| **Invocations > `10 ms` CPU** | `15 / 17` (`88%`) | `22 / 25` (`88%`) | Must stay `<= 10 ms` |
| **Dependencies & Lockfile Risk** | Dev-only (`@opennextjs/cloudflare` + `wrangler`) | Requires `"type": "module"`, `vite@8`, `vitest@5`, `@vitejs/plugin-rsc`, `vinext` in `dependencies` | — |

---

## 3. Observed Integration Notes
- `vinext@1.4.7` required upgrading `vitest@^3.1.3` → `vitest@^5.1.2` due to Vite 8 peer constraints and switching `package.json` to `"type": "module"`.
- All 8 security headers (`CSP`, `HSTS preload`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, `CORP`), bundled Git baseline fallback (`studioStorage: "hosted-read-only"`), and `@vinext/cloudflare` `IMAGES` resizing worked cleanly.
- However, React 19 RSC + Next.js App Router rendering still requires `23–74 ms` warm CPU on Cloudflare edge (`399–715 ms` on OG PNGs), confirming **Cloudflare Workers Free (`10 ms` CPU)** is unsuitable for production on either adapter.

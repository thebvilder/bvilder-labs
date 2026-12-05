# BVILDER LABS — Zero-Cost Production Hosting Architecture Specification

**Status:** Architecture Specification Only (No paid hosting activated; no production DNS or `main` modified)  
**Target Domain:** `bvilderlabs.com` (registered at Cloudflare Registrar; currently disconnected pending founder cutover approval)  
**Target Cost:** `\$0/mo` (commercial use permitted on Cloudflare Workers Free + Neon Free)  
**Staging Environment:** Existing private SSO-protected Vercel Preview (`*.vercel.app`) preserved unchanged.

---

## 1. Why a Split Architecture Is Required for `\$0/mo`

Live `wrangler tail` edge profiling on Cloudflare Workers Free (`10 ms` guaranteed CPU limit per invocation) proved that full Next.js SSR exceeds Free-tier CPU ceilings regardless of adapter:

| Evaluated Full-SSR Option | Gzipped Worker | Cold Startup | Live Edge CPU (`wrangler tail`) | Workers Free (`10 ms`) Verdict |
| --- | --- | --- | --- | --- |
| OpenNext (`@opennextjs/cloudflare`) | `2,156.57 KiB` | `210 ms` | Median `189 ms` (`15/17` > `10 ms`, max `458 ms`) | **NO-GO** |
| `vinext@1.4.7` (Vite 8) | `1,559.55 KiB` | `44 ms` | Median `34 ms` (`22/25` > `10 ms`, warm `/` `74 ms`, OG `399–715 ms`) | **NO-GO** |

**Root Cause:** Loading React 19 RSC streaming + Next.js server routing + WASM OG rendering inside a Worker burns `23–715 ms` CPU even when serving static studio pages.

**Architectural Solution:** Separate **static public delivery (`0 ms` Worker CPU)** from a **lightweight pure-Fetch authenticated API Worker (`1–6 ms` CPU, zero React/Next.js server runtime)**.

---

## 2. Target Zero-Cost Topology (`\$0/mo`)

```text
Visitor / Browser (https://bvilderlabs.com)
        │
        ▼
Cloudflare Edge (DNSSEC + Universal SSL + Apex-to-Apex / www 301 Redirect)
        │
        ├── Public Pages & Assets (/* excluding /api/*)
        │     → Cloudflare Workers Static Assets ($0/mo, unlimited static requests, 0 ms Worker CPU)
        │     → Pre-built static HTML/CSS/JS (Next.js `output: "export"`)
        │     → Full RC3 Three.js / WebGL 3D cinematic client bundle (100% client-side)
        │     → Pre-rendered static OG images, sitemap.xml, robots.txt
        │     → Empty `/studio` Editorial Desk SPA shell (contains zero private data)
        │     → Edge security headers (`_headers`: CSP, HSTS, X-Frame-Options: DENY, Referrer-Policy)
        │
        └── Dynamic Endpoints (/api/* ONLY via `run_worker_first: ["/api/*"]`)
              → Lightweight Pure Web-Fetch Worker (< 120 KiB gzip, < 5 ms startup, 1–6 ms CPU)
              → Zero Next.js server runtime, zero React SSR, zero WASM OG rendering
              → Native Web Crypto (`crypto.subtle`) HMAC-SHA256 HttpOnly owner sessions
              → `@neondatabase/serverless` HTTP driver (`neon()`) -> Neon PostgreSQL (`bvilder_app_runtime`)
              → Optional signed publish rebuild webhook -> GitHub Actions static export & deploy
```

---

## 3. Component Breakdown

### 3.1 Static Public Delivery (`0 ms` Worker CPU)
- **Build Mode:** Next.js static export (`output: "export"`) into `out/`, deployed via Cloudflare Workers Static Assets (`wrangler.jsonc` with `assets: { directory: "./out", binding: "ASSETS", html_handling: "auto-trailing-slash", not_found_handling: "404-page", run_worker_first: ["/api/*"] }`).
- **Public Routes Exported:** `/`, `/projects`, `/projects/[slug]`, `/research`, `/research/[slug]`, `/experiments`, `/journal`, `/journal/[slug]`, `/about`, `/contact`, `/robots.txt`, `/sitemap.xml`, and build-time static OG PNGs (`/og/*.png`) — completely eliminating runtime `400–715 ms` WASM OG CPU spikes.
- **Data Source at Build Time:** Build script queries Neon PostgreSQL (`bvilder_app_runtime`) strictly for `WHERE status = 'published'`, falling back deterministically to the immutable Git JSON baseline (`content/*.json`) if Neon is unreachable.
- **Unpublished Content Isolation:** Drafts and archived/unpublished records are excluded from SQL queries, static HTML, `sitemap.xml`, and generated OG images.
- **RC3 Cinematic Engine Preservation:** The entire Three.js/WebGL adaptive rendering pipeline, shaders, lazy chunk boundary (`553 KB` lazy chunk, `0` Zod client leaks), 60fps desktop / 30fps mobile budgets, and `prefers-reduced-motion` fallbacks run 100% client-side in the browser and remain bit-for-bit intact.

### 3.2 Lightweight Authenticated Backend (`/api/*` Pure Worker, `1–6 ms` CPU)
A dedicated standalone Worker entrypoint (`worker/api.ts`, built directly with Wrangler/esbuild without Next.js SSR) handles ONLY `/api/*`:

| Endpoint | Method | Auth / Security Controls | Neon SQL Operation (`bvilder_app_runtime`) | Expected Edge CPU |
| --- | --- | --- | --- | --- |
| `/api/contact` | `POST` | Same-origin CSRF, honeypot + dwell check, per-IP rate limit (`cf-connecting-ip`), lightweight schema validation | Parameterized `INSERT INTO contact_inquiries`; **fail-closed `HTTP 503`** if DB missing/unreachable | `2–5 ms` |
| `/api/studio/auth/login` | `GET` | Random CSRF `state` cookie (`HttpOnly; Secure; SameSite=Lax`) | None | `< 1 ms` |
| `/api/studio/auth/callback` | `GET` | State verification, GitHub OAuth token exchange, strict owner allowlist (`thebvilder`), Web Crypto HMAC-SHA256 signed `HttpOnly` session cookie | None | `1–3 ms` |
| `/api/studio/auth/logout` | `POST` | Same-origin CSRF, clears session cookie | None | `< 1 ms` |
| `/api/studio/auth/session` | `GET` | Verifies HMAC-SHA256 session signature & expiry | None | `< 1 ms` |
| `/api/studio/content` | `GET` | Owner-only verified session (`401` otherwise), `Cache-Control: no-store` | `SELECT` live drafts, published items, and revision history | `2–5 ms` |
| `/api/studio/content` | `POST` | Owner-only session + same-origin CSRF + strict schema validation | Atomic CTE write + revision insert + optimistic concurrency (`expectedVersion`, `409`) | `3–6 ms` |
| `/api/studio/content/restore` | `POST` | Owner-only session + same-origin CSRF | Atomic revision restore CTE + new revision audit row | `3–6 ms` |
| `/api/studio/content` | `DELETE` | Owner-only session + same-origin CSRF | Draft-only delete (`status = 'draft'` guard) + audit revision | `2–5 ms` |
| `/api/studio/publish-hook` (optional) | `POST` | Owner-only session + same-origin CSRF | Triggers signed static rebuild dispatch after publish/unpublish | `1–2 ms` |

**Why it fits inside `10 ms` CPU:**
- **Zero React / Next.js runtime** loaded on Worker boot (`< 120 KiB` gzip vs `2,156 KiB` OpenNext).
- **Web Crypto (`crypto.subtle`)** and native `fetch` execute in C++/V8 builtins with sub-millisecond JS CPU time.
- **Neon HTTP Driver (`@neondatabase/serverless`)** awaits network I/O (wall-clock wait does **not** count against Cloudflare Worker CPU time!).
- **Lightweight validation:** Uses compact runtime validators (no heavy schema compilation per cold start) while keeping full Zod validation in CI/build tests.

### 3.3 Editorial Desk (`/studio`) Live Experience & Post-Publish Refresh
1. `/studio` is exported as a static client shell containing **zero embedded editorial data** and `X-Robots-Tag: noindex, nofollow`.
2. On mount, `/studio` calls `GET /api/studio/auth/session` and `GET /api/studio/content` with credentials; unauthenticated visitors see only the GitHub OAuth sign-in screen.
3. All draft creation, structured form editing, Advanced JSON editing, saving, revision diffs, restoration, and draft-only deletion hit `/api/studio/content*` directly against Neon PostgreSQL with **instant persistence** (zero static build delay).
4. When the owner publishes/unpublishes a record, a signed GitHub Actions workflow rebuilds and deploys static assets (~30–60s) so public HTML, metadata, `sitemap.xml`, and static OG images stay synchronized with Neon without running Next.js SSR at the edge.

---

## 4. Security & Engineering Standards Preservation

| Standard / Control | Status in Zero-Cost Architecture |
| --- | --- |
| Least-privilege Neon role (`bvilder_app_runtime`) | **Preserved** — Production uses isolated Neon branch + dedicated `bvilder_app_runtime` credentials |
| No `GITHUB_CONTENT_TOKEN` / hosted source writes | **Preserved** — Editorial persistence remains 100% Neon PostgreSQL; optional rebuild dispatch triggers CI build only (zero source commits) |
| Fail-closed hosted contact persistence (`HTTP 503`) | **Preserved** — Worker never falls back to silent `201` |
| Owner-only GitHub OAuth + CSRF + `HttpOnly` cookie | **Preserved** — Implemented via Web Crypto HMAC-SHA256 in the pure Worker |
| Unpublished content isolation | **Preserved** — Static export queries `WHERE status = 'published'`; `/studio` API enforces owner session |
| Security headers (`CSP`, `HSTS`, `X-Frame-Options`) | **Preserved** — Enforced via Cloudflare `_headers` on static assets + Worker response wrapper on `/api/*` |
| RC3 3D performance & bundle budgets | **Preserved** — Identical client bundles, `0` Zod client leaks, lazy Three.js chunk |

---

## 5. Architecture Comparison & Trade-Offs

| Dimension | Option 1: Static Public + Pure API Worker (This Spec) | Option 2: Workers Paid + OpenNext + R2 Cache | Option 3: Vercel Pro |
| --- | --- | --- | --- |
| **Monthly Cost** | **`\$0/mo`** (Cloudflare Free + Neon Free) | `\$5/mo` + minimal R2 usage | `\$20/seat/mo` |
| **Commercial Use Allowed** | Yes | Yes | Yes |
| **Public Page Edge CPU** | **`0 ms`** (unlimited static asset delivery) | `5–189 ms` (covered by `30,000 ms` Paid cap) | Serverless SSR |
| **API Edge CPU** | **`1–6 ms`** (within `10 ms` Free cap) | `5–8 ms` (covered by `30,000 ms` Paid cap) | Serverless |
| **Post-Publish Public Freshness** | ~30–60s static rebuild (Editorial Desk itself is instant) | Instant via R2 `revalidateTag` | Instant via Vercel ISR |
| **Free-Tier Quotas** | Static: unlimited; Worker `/api/*`: `100,000` req/day; Neon: `0.5 GB` / `191.9` compute-hrs/mo | `10M` Worker req/mo; `30,000 ms` CPU | `1 TB` bandwidth |
| **Implementation Effort** | Medium (~1–2 focused engineering sessions to split `worker/api.ts` + static export build) | Low (already prototyped on `infra/cloudflare-evaluation`) | Minimal (already live on Vercel Staging) |

---

## 6. Verification Gate Before Any Production Cutover

Before connecting `bvilderlabs.com` to this zero-cost architecture (requires explicit founder approval to build):
1. Prototype on a dedicated isolated branch (`infra/cloudflare-static-api`) behind fail-closed `401` + `noindex` preview protection.
2. Verify `wrangler tail` telemetry confirms:
   - **Zero** Worker invocations on public static routes (`/`, `/projects`, `/research`, `/experiments`, `/journal`, `/about`, `/contact`).
   - **`P95 < 8 ms` CPU and `0` invocations > `10 ms`** across all `/api/*` endpoints (`/api/contact`, OAuth flow, `/api/studio/content` CRUD/restore/delete).
3. Verify Lighthouse parity (`>= 94` mobile, `100` desktop) and RC3 WebGL FPS (`60fps` desktop / `30fps` mobile) on the static Cloudflare export.
4. Verify full end-to-end Neon persistence, optimistic concurrency `409`, revision restore, unpublished draft exclusion from static build, and fail-closed `503` contact behavior.
5. Keep Vercel Staging untouched throughout and defer production DNS, DNSSEC, Production Neon branch, Production OAuth App, and PR #1 merge until founder sign-off.

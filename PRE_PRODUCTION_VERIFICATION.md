# Pre-Production Performance & Verification Report — BVILDER LABS

**Branch:** `feature/cinematic-experience` (isolated from baseline `main` `v1.0.0-baseline`)  
**Release Candidate:** `v1.2.0-rc1-neon-studio` + Editorial Desk Structured Forms & Least-Privilege `bvilder_app_runtime` (`98ad5e5`)  
**Verification Date:** December 5, 2026

## 1. Before-and-After Benchmark Comparison (Comparable Controlled Runs)

All local runs measured against compiled production server (`next start`, `127.0.0.1:3100`) using Google Chrome + Lighthouse CLI (mobile: simulated slow 4G + 4× CPU throttle; desktop: `--preset=desktop`). Live baseline measured over HTTPS at `https://bvilder-labs.vercel.app/`.

| Build & Route | Mode | Perf | A11y | BP | SEO | FCP | LCP | TBT | CLS | Transfer |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Baseline `main` (`v1.0.0`)** `/` (Live HTTPS) | Desktop | 99 | 100 | 96 | 100 | 0.4s | 0.4s | 10ms | 0.001 | — |
| **Baseline `main` (`v1.0.0`)** `/` (Live HTTPS) | Mobile | 96 | 100 | 96 | 100 | 1.4s | 1.4s | 200ms | 0 | 509 KiB |
| **RC1 Cinematic (`v1.1.0-rc1`)** `/` (Local) | Desktop | 98 | 100 | 100 | 100 | 0.5s | 0.5s | 130ms | 0 | 753 KiB |
| **RC1 Cinematic (`v1.1.0-rc1`)** `/` (Local) | Mobile | **71** | 100 | 100 | 100 | 1.2s | 1.2s | **2,310ms** | 0 | 714 KiB |
| **RC1 Cinematic (`v1.1.0-rc1`)** `/projects/treasury-guard` | Mobile | 85 | 100 | 100 | 100 | 1.4s | 1.4s | 580ms | 0 | — |
| **RC2 Optimized (`v1.1.0-rc2`)** `/` (Local) | **Desktop** | **100** | **100** | **100** | **100** | **0.3s** | **0.3s** | **20ms** | **0** | **545 KiB** |
| **RC2 Optimized (`v1.1.0-rc2`)** `/` (Local) | **Mobile** | **95–98** | **100** | **100** | **100** | **1.0–1.3s** | **1.0–1.3s** | **170–240ms** | **0** | **505 KiB** |
| **RC2 Optimized (`v1.1.0-rc2`)** `/projects/treasury-guard` | **Mobile** | **97** | **100** | **100** | **100** | **1.1s** | **1.1s** | **180ms** | **0** | **515 KiB** |
| **RC3 Post-Activation Hardened (`v1.1.0-rc3`)** `/` (Local) | **Desktop** | **100** | **100** | **100** | **100** | **0.4s** | **0.4s** | **20ms** | **0** | **545 KiB** |
| **RC3 Post-Activation Hardened (`v1.1.0-rc3`)** `/` (Local) | **Mobile** | **92** | **100** | **100** | **100** | **1.1s** | **1.1s** | **340ms** | **0** | **505 KiB** |
| **Neon Studio + ISR (`v1.2.0-rc1`)** `/` (Local) | **Desktop** | **100** | **100** | **100** | **100** | **0.3s** | **0.3s** | **30ms** | **0** | **561 KiB** |
| **Neon Studio + ISR (`v1.2.0-rc1`)** `/` (Local) | **Mobile** | **94** | **100** | **100** | **100** | **1.0s** | **1.0s** | **280ms** | **0** | **520 KiB** |

### Key Measured Improvements (RC1 → RC2)
- **Home Mobile Performance:** `71` → **`95–98`** (`+24` to `+27` points)
- **Home Mobile TBT:** `2,310ms` → **`170–240ms`** (`-90%` to `-93%`)
- **Home Desktop Performance:** `98` → **`100`** (`TBT: 130ms` → **`20ms`**, `LCP: 0.3s`, `CLS: 0`)
- **Case Study Mobile Performance:** `85` → **`97`** (`TBT: 580ms` → **`180ms`**, `-69%`)
- **Initial Transfer Weight (`/` Mobile):** `714 KiB` → **`505 KiB`** (`-209 KiB`)
- **Client Bundle Waste Eliminated:**
  - Removed **`108 KB` `zod`** from browser bundles via pure `src/lib/constants.ts`.
  - Removed **`117 KB` `framer-motion`** from critical routes via GPU-composited `IntersectionObserver` + CSS `Reveal`.
  - Enforced automated CI bundle budgets via `npm run check:bundles`.

## 2. Root-Cause Diagnosis & Completed Optimizations

1. **Client Bundle Isolation:** Extracted runtime constants into `src/lib/constants.ts` and replaced `framer-motion` in `src/components/motion.tsx` (`-225 KB` raw / `-70 KB` gzipped critical JS across all routes).
2. **Custom GLSL Architectural Shader:** Replaced heavy Three.js `MeshStandardMaterial` PBR lighting (`~2,000` GLSL lines + 4 lights) with a ~25-line analytical Fresnel glass/metallic shader (`ARCH_GLASS_*`) compiling in `<3ms`.
3. **Tree-Shakeable Named Imports & Progressive Scene Build:** Switched `engine.ts` from `import * as THREE` to named imports, built Genesis immediately, deferred particle buffers to idle tick, and deferred Chapter 02/03 network & monolith construction until `progress > 0.05`.
4. **5-Tier Adaptive Performance Controller (`src/lib/cinematic/performance-controller.ts`):** Added `ultra`, `high`, `balanced`, `lite`, and `static` tiers with a zero-allocation `Float32Array(30)` P95 frame-time ring buffer, proactive downshift before stutter, 10s anti-oscillation hysteresis cooldown, gradual recovery on sustained stability, and single-context software-renderer detection (`SwiftShader`/`llvmpipe`).
5. **Interaction-Driven Progressive WebGL Activation & Zero-Re-Render Scroll:** Initial paint renders the lightweight luminous Genesis visual (`0` WebGL contexts in idle background tabs); first engagement (`pointermove`, `pointerdown`, `touchstart`, `wheel`, `scroll`, `keydown`, or chapter click) activates Three.js seamlessly. Scroll updates WebGL, Audio, and the `scaleX` progress bar imperatively via refs instead of 60Hz React state updates.

## 3. RC3 Post-Activation Interactive 3D vs Static Benchmarks & Forced-GC Memory Audit

Post-activation profiling of RC2 on Intel Iris Plus Graphics 645 (Metal) exposed two bottlenecks: (1) a one-time `1,439ms` main-thread spike when crossing `progress > 0.05` (synchronous `LineBasicMaterial` + `InstancedMesh` shader compilation) and (2) prolonged `15–18 FPS` rendering on Retina integrated GPUs caused by a 10s downshift cooldown and 2× Retina DPR + 4× MSAA fill-rate pressure.

RC3 resolves both via:
- **4 shared custom GLSL shaders total** (`singularity`, `particle`, `arch-line`, `arch-glass` with merged 48-node `BufferGeometry`; zero `LineBasicMaterial`, zero `InstancedMesh` variant, zero `FogExp2`).
- **Staggered 4-stage progressive construction** across isolated idle frames (`+28ms`, `+123ms`, `+218ms`, `+313ms`) with single-frame sub-visible PSO warm-up (zero `compileAsync` regression).
- **Resolution-first `AdaptivePerformanceController`**: integrated GPU detection (`balanced` @ `1.0×` native CSS DPR ceiling), skipping redundant 4× MSAA on HiDPI (`>= 1.5×`) screens, `resolutionScale` DPR cut (`1.0 → 0.8`) BEFORE dropping visual tiers, asymmetric cooldowns (`1.2s` downshift / `10s` upshift), and 1-window severe-lag response.
- **Deterministic disposal:** `scene.clear()`, `renderer.renderLists.dispose()`, `renderer.forceContextLoss()`, array/reference zeroing, and stale-closure fix in `LaboratoryCanvas`.

### Interactive 3D vs Static Fallback Measurements (Controlled CDP Runs)

| Profile & Mode | First-Interaction `<canvas>` | Activation Long Tasks | 5-Chapter Scroll Long Tasks | 5-Chapter Scroll FPS (Med / Mean) | Scroll P95 / P99 Frame | Dropped (>33ms) | Sustained Ch03 (3.5s) | Active Tier & DPR |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| **RC2 Desktop 3D** (Intel Iris 645, before) | 486ms | 780ms (`max 263ms`) | **1,666ms (`max 1,439ms`)** | 30.0 / 19.4 | 116.7 / 433.3ms | 42 | Stuck 15–18 FPS | `BALANCED` @ `1.4x` (`2015×1170`) |
| **RC3 Desktop 3D** (Intel Iris 645, **live 3D**) | **357ms** | **0ms (`0` tasks)** | **0ms (`0` tasks)** | **59.9 / 60.2** | **16.8 / 16.8ms** | **0** | **60.2 FPS (`P95 16.7ms`, `0` drops)** | `BALANCED` @ `1.0x` (`1440×836`), 540 pts |
| **RC3 Mobile 2× CPU** (**live 3D**, constrained) | **499ms** | 347ms (`max 147ms`) | 121ms (`21ms` blocking) | **59.9 / 58.0** (30/30 WebGL) | **16.8 / 16.8ms** | 2 | **30/30 WebGL / 60.1 rAF (`0` drops)** | `LITE` @ `0.85x → 0.70x` (`273×546`), 240 pts |
| **RC3 Mobile 4× CPU** (extreme adaptive fallback) | 671ms | 1,159ms (`max 270ms`) | 2,399ms (`max 259ms`) | 59.9 / 40.9 | 66.7 / 200.0ms | 31 | 54.5 FPS (`P95 33.3ms`) | Auto-stepped to `STATIC` (2D SVG) |
| **RC3 Mobile 4× CPU** (`prefers-reduced-motion` **static**) | N/A (0 KB 3D) | 303ms | 924ms (`max 123ms`) | 59.9 / 48.4 | 33.4 / 116.6ms | 14 | 49.8 FPS (`P95 33.3ms`) | `STATIC` (0 canvas, 2D SVG) |

### Controlled 5-Cycle SPA Forced-GC Memory Stability Audit
Using Next.js `<Link>` client-side navigations (`/` → `/projects` → `/projects/treasury-guard` → `/` with full 3D activation + Ch03 monolith mount each cycle) and double `HeapProfiler.collectGarbage` before every sample:
- **Cycles 1 → 5:** `tgCanvas: 0`, `homeCanvas: 1`, `domNodes: 683` (**identical every cycle**), `jsEventListeners: 363` (**identical every cycle**), `consoleErrors: 0`, `consoleWarnings: 0`.
- **Retained JS Heap (`JSHeapUsedSize`):** `5.52` → `5.96` → `6.13` → `6.29` → `6.35` → `6.41 MB` (asymptotic delta `+0.44 → +0.17 → +0.16 → +0.06 → +0.06 MB` from Next.js router cache warming — **zero WebGL, DOM, or listener leaks**).

## 4. Regression, Editorial Desk UX, Least-Privilege DB & Security Verification

- **`npm run check`:** `tsc --noEmit` (`0` errors), `validate:content` (passed: 3 projects, 3 research, 3 experiments, 5 journal entries), `eslint` (`0` errors, `0` warnings), Vitest **`44 / 44` passed** across 6 suites (`security`, `content`, `cinematic`, `api-routes`, `oauth-and-db`, `studio-editor`).
- **`npm run check:bundles`:** Passed (`status: "ok"`, `19` chunks, `0` Zod client leaks, `0` budget violations; lazy WebGL chunk unchanged at `553 KB`, `/studio` structured editor chunk `27.7 KB`).
- **`npm audit --omit=dev --audit-level=high`:** `0` production vulnerabilities.
- **Editorial Desk Structured Forms & Mobile/Desktop E2E Verification (`4416cbf`):**
  - Replaced raw JSON default with structured, accessible forms across Projects, Research, Experiments, and Journal while retaining an optional two-way **Advanced JSON** editor.
  - Verified on Desktop (`1440×900`) and Mobile (`390×844`) in headless Chrome: clicking **New Experiment** scrolls automatically (`1,119px` on mobile), focuses `#studio-field-title`, displays the draft-initialized confirmation banner + sidebar card, live-generates editable slugs/IDs, enforces inline validation and unsaved-change guards (browser unload, internal links, tab switches, sign-out), and passes create → edit → delete with `0` console/page errors and `0` horizontal overflow.
- **Live Neon Persistence, Cross-Deployment Audit Trail & Least-Privilege `bvilder_app_runtime` Verification (`98ad5e5`, `bvilder-labs-5uf6lxz1q-bvilder-labs.vercel.app`):**
  - **Idempotent Migrations & Synthetic Cleanup:** Applied `001` & `002` to isolated `bvilder-labs-studio` PostgreSQL (zero unrelated/Treasury Guard tables), seeded 14 Git baseline records idempotently, and deleted synthetic contact records `INQ-MX96AM9R` & `INQ-MX96AR5T`.
  - **Live Interactive Owner GitHub OAuth & Logout Verified:** Confirmed `studio.auth_success` for `@thebvilder`, strict allowlist enforcement, same-origin CSRF (`403` cross-origin), and immediate session invalidation (`401` post-logout).
  - **Live Cross-Deployment Editorial Persistence, Restore & Draft Deletion Verified:**
    - `2026-12-05T08:36:55.906Z` (`dpl_3NUgXfgY7MpmRRPMJhEEjgoeYUw1`) — `studio.content_updated` · `create` (`v1`) · `studio-persistudio-persistence-teststence-test` → `neon-postgresql`
    - `2026-12-05T08:42:42.820Z` (`dpl_3NUgXfgY7MpmRRPMJhEEjgoeYUw1`) — `studio.content_updated` · `update` (`v2`) → `neon-postgresql`
    - Fresh Preview redeploy (`dpl_G7fJ8SXaP7NVX3BTcGYCaNCVqCvD`) confirmed unpublished draft excluded (`0` hits on `/`, `/experiments`, `/projects`, `/research`, `/journal`, `/sitemap.xml`, unauthenticated `/studio`) while persisting intact at `v2` inside authenticated `/studio`.
    - `2026-12-05T08:53:27.204Z` (`dpl_G7fJ8SXaP7NVX3BTcGYCaNCVqCvD`) — `studio.content_restored` (`restoredFromVersion: 1` → `newVersion: 3`)
    - `2026-12-05T08:53:39.354Z` (`dpl_G7fJ8SXaP7NVX3BTcGYCaNCVqCvD`) — `studio.content_deleted` (`version: 4`, immutable audit history preserved; DB holds exact 14 active content records and 18 revision records).
  - **Least-Privilege Runtime Role (`bvilder_app_runtime` via `scripts/setup-runtime-role.mjs`) Activated & Verified Live:**
    - Verified `42501 permission denied` on `SELECT contact_inquiries`, `UPDATE/DELETE studio_content_revisions`, and `CREATE TABLE` DDL; verified `INSERT`-only on `contact_inquiries` and read/write on `studio_content`.
    - Redeployed Preview (`https://bvilder-labs-5uf6lxz1q-bvilder-labs.vercel.app`) on `bvilder_app_runtime`: all 15 public routes returned `HTTP 200` with zero `content.db_fallback` errors; live `POST /api/contact` returned `HTTP 201` (`INQ-MXA6NTTJ`, `persisted: true`, `mode: "neon-postgresql"`); public Vercel SSO (`302`), full security headers, unauthenticated `401`, and cross-origin CSRF `403` verified live.
  - **Preview Env Hygiene & Untouched Production:** Exactly 6 Preview-only env vars (`DATABASE_URL`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `STUDIO_SESSION_SECRET`, `OWNER_GITHUB_LOGIN`, `NEXT_PUBLIC_SITE_URL`), zero `GITHUB_CONTENT_TOKEN`. Production (`https://bvilder-labs.vercel.app`) remains completely untouched (`content-repository-only`).

## 5. Remaining Pre-Cutover Items (Founder Gate)

- **Physical Device Sign-Off:** Physical iPhone Safari, physical Android Chrome, Firefox, and in-app browser (X/LinkedIn) checks remain to be visually confirmed on real hardware (only macOS Intel Iris Plus 645 Metal Chrome and 2×/4×-throttled mobile emulation have been benchmarked).
- **Remote PR #1 CI Check Confirmation:** Local parity checks (`npm run check`, `npm run build`, `npm run check:bundles`, `npm audit --omit=dev --audit-level=high`) all passed; confirm the green GitHub Actions workflow badge directly on private PR #1 (`https://github.com/thebvilder/bvilder-labs/pull/1`) because `gh` CLI is not installed locally.
- **Optional Verification Inquiry Cleanup:** Live `bvilder_app_runtime` `INSERT`-only probe created synthetic contact record `INQ-MXA6NTTJ` in Preview `contact_inquiries` (removable via owner SQL `DELETE FROM contact_inquiries WHERE reference_id = 'INQ-MXA6NTTJ';` — `bvilder_app_runtime` intentionally lacks `DELETE` permission on `contact_inquiries`).
- **Optional 15-Second Live Authenticated Write Check on `bvilder_app_runtime`:** Because `STUDIO_SESSION_SECRET` is a hidden Vercel Secret, interactive owner writes after activating `bvilder_app_runtime` can only be executed from `@thebvilder`'s authenticated browser session.
- **Production Cutover Approvals:** Commercial hosting tier choice (`Vercel Pro \$20/seat/mo` vs `Cloudflare Pages/Workers \$0/mo`), `bvilderlabs.com` purchase, Production Neon branch (`db:migrate` + `db:setup-role`), Production GitHub OAuth App, and PR #1 merge into `main` await explicit founder authorization.

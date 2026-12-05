# Pre-Production Performance & Verification Report — BVILDER LABS

**Branch:** `feature/cinematic-experience` (isolated from baseline `main` `v1.0.0-baseline`)  
**Release Candidate Tag:** `v1.1.0-rc3-cinematic` (supersedes `v1.1.0-rc2-cinematic`)  
**Verification Date:** December 4, 2026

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

## 4. Regression & Security Verification

- **`npm run check`:** `tsc --noEmit` (`0` errors), `validate:content` (passed: 3 projects, 3 research, 3 experiments, 5 journal entries), `eslint` (`0` errors, `0` warnings), Vitest **`35 / 35` passed** across 5 suites (`security`, `content`, `cinematic`, `api-routes`, `oauth-and-db`).
- **`npm run check:bundles`:** Passed (`0` Zod client leaks, `0` budget violations; lazy WebGL chunk `<= 580 KB`).
- **`npm audit --omit=dev`:** `0` production vulnerabilities.
- **Authenticated Live Vercel Preview Verification (`vercel curl` + live browser, Deployment Protection intact):**
  - Verified `HTTP/2 200`, full CSP, HSTS, COOP/CORP, `X-Frame-Options: DENY`, `X-Robots-Tag: noindex`, and `/api/health` (`persistenceMode: "neon-postgresql"`) on `https://bvilder-labs-git-feature-cinematic-experience-bvilder-labs.vercel.app`.
  - **Live Interactive Owner GitHub OAuth Verified:** Confirmed `studio.auth_success` for `@thebvilder` (`2026-12-04T21:32:16Z`, `dpl_9tjsq3GDdrDwWJah7PUkgHYQPoYo`) with full Editorial Desk access; verified `POST /api/auth/logout` same-origin enforcement (`403` cross-origin, `200` clearing `bvilder_studio_session` with `Max-Age=0; Secure; HttpOnly; SameSite=lax`) and immediate `401` on subsequent `/api/studio/content` requests.
  - **Permanent Neon-Backed `/studio` Architecture (Zero GitHub Write Tokens):** Eliminated `GITHUB_CONTENT_TOKEN` completely so hosted editorial writes can never mutate production source code. Implemented versioned idempotent migrations (`db/migrations/001_contact_inquiries.sql`, `002_studio_content_and_revisions.sql`, `scripts/migrate-db.mjs`), least-privilege runtime DB role template (`db/roles.sql`), atomic CTE optimistic-concurrency saves/restores/draft-deletions (`src/lib/studio-db.ts`), revision diff & restore UI (`src/app/api/studio/revisions/route.ts`), ISR (`revalidate = 300`) with targeted `revalidatePath()` invalidation, and automatic Git baseline fallback during Neon outages.
  - **Preview Env Var Hygiene:** Removed unused mistyped key `Ov23liSyLe0VEIFoiIVQ`; all active Preview variables verified scoped strictly to Preview while Production (`main`) remains completely untouched (`content-repository-only`, `Fail-Closed Mode Active`).

## 5. Remaining Honest Limitations

- Physical iPhone Safari, physical Android Chrome, Firefox, and in-app browser (X/LinkedIn) testing have **not** yet been run on physical hardware—only macOS Intel Iris Plus 645 Metal Chrome and 2×/4×-throttled mobile emulation have been measured.
- Applying `002_studio_content_and_revisions.sql` + idempotent Git seeding (`npm run db:migrate -- --cleanup-synthetic-inquiries`) against the live `bvilder-labs-studio` Preview database requires the founder's terminal (because `DATABASE_URL` is stored as a Hidden Secret in Vercel), followed by the live interactive `/studio` draft create → edit → redeploy → retrieve → restore → delete walkthrough.
- Production Neon DB, Production GitHub OAuth App (`BVILDER LABS Studio (Production)`), commercial hosting tier choice, and `bvilderlabs.com` purchase await explicit founder approval before merging PR #1.

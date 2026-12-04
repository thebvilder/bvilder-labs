# Pre-Production Performance & Verification Report — BVILDER LABS

**Branch:** `feature/cinematic-experience` (isolated from baseline `main` `v1.0.0-baseline`)  
**Release Candidate Tag:** `v1.1.0-rc2-cinematic`  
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

## 3. Stability, Memory & Regression Verification

- **`npm run check`:** `tsc --noEmit` (`0` errors), `validate:content` (passed), `eslint` (`0` errors, `0` warnings), Vitest **`29 / 29` passed** across 5 suites (`security`, `content`, `cinematic`, `api-routes`, `oauth-and-db`).
- **`npm run check:bundles`:** Passed (`18` JS chunks, `0` Zod client leaks, `0` budget violations).
- **`npm audit --omit=dev`:** `0` production vulnerabilities.
- **Repeated Navigation Memory Stability (Live Browser QA, 1440×900):** Executed 3 full round-trip navigation cycles (`/` → `/projects` → `/projects/treasury-guard` → `/projects` → `/projects/the-glass-between` → `/`). Observed **`0` console errors**, **`0` WebGL context-exhaustion warnings**, **`0` failed network requests**, clean `<canvas>` disposal & remount (`1` active canvas), and live verified tier progression (`balanced` → `lite` → `static` under constrained headless pacing).

## 4. Remaining Honest Limitations

- Physical iPhone Safari, physical Android Chrome, Firefox, and in-app browser (X/LinkedIn) testing have **not** yet been run on physical hardware—only local Chrome/Chromium desktop & emulated mobile have been measured so far.
- The isolated Vercel Preview URL (`https://bvilder-labs-git-feature-cinematic-experience-bvilder-labs.vercel.app`) remains protected by Vercel Deployment Protection (SSO) per security policy; live remote HTTPS testing against that preview awaits founder sign-in or `vercel login`.
- Live end-to-end GitHub OAuth sign-in on `/studio` and Neon PostgreSQL `/api/contact` persistence require configuring separate production/staging env vars (independent of Treasury Guard's database).

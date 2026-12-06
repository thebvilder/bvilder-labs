# BVILDER LABS

Independent research and product development. **Built to work.**

This repository contains the production web platform, typed content repository, owner-only editorial desk, and operational infrastructure for **BVILDER LABS** — an independent technology studio focused on AI, software, financial technology, applied research, and creative technology.

## Verified Public Channels

- **GitHub:** https://github.com/thebvilder
- **X:** https://x.com/thebvilderlabs
- **YouTube:** https://www.youtube.com/@thebvilderlabs

## Featured Shipped Product

- **Treasury Guard** (*Know before payday.* — Shipped hackathon preview, Solana Long Tail Hackathon, AI Agents track, December 3, 2026)
  - Live application: https://treasury-guard-seven.vercel.app/
  - Source repository: https://github.com/thebvilder/treasury-guard
  - Demo video: https://youtu.be/6OdWlZjrTeI
  - Technical verification: https://github.com/thebvilder/treasury-guard/blob/main/docs/VERIFICATION.md

## Technical Stack

- **Framework:** Next.js 16.5 (App Router, React 19.3, TypeScript 5.8 strict mode)
- **Styling:** Tailwind CSS v4 (CSS-first `@theme` tokens, dark charcoal & warm ivory palette)
- **Motion:** Framer Motion with `<MotionConfig reducedMotion="user">`
- **Content Layer:** Git-backed JSON content repository validated via Zod (`content/`)
- **Optional Persistence:** Neon PostgreSQL (`@neondatabase/serverless`) strictly for contact inquiry storage when `DATABASE_URL` is configured (zero database required for public pages)
- **Authentication:** GitHub OAuth + HMAC-SHA256 signed `HttpOnly` session cookies (`OWNER_GITHUB_LOGIN` allowlist, fail-closed)
- **Testing & CI:** Vitest, ESLint, TypeScript strict check, content schema validator, GitHub Actions CI + weekly dependency audit

## Quick Start (Reproducible Local Setup)

Prerequisites: **Node.js 20.9+** (Node.js 22 LTS recommended) and **npm**.

```bash
# 1. Install exact lockfile dependencies
npm ci

# 2. (Optional) Copy environment template for local OAuth or Neon DB testing
cp .env.example .env.local

# 3. Run full verification suite (typecheck, content validation, lint, tests)
npm run check

# 4. Build production bundle locally
npm run build

# 5. Start local development server
npm run dev
```

Open `http://localhost:3000`. All public sections (`/`, `/projects`, `/projects/treasury-guard`, `/research`, `/experiments`, `/journal`, `/about`, `/contact`) work immediately with **zero external credentials or database required**.

## Available Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start Next.js Turbopack development server |
| `npm run build` | Compile optimized production build |
| `npm run start` | Serve compiled production build |
| `npm run typecheck` | Run TypeScript strict compiler checks (`tsc --noEmit`) |
| `npm run validate:content` | Validate all `content/**/*.json` files and verify screenshot assets exist |
| `npm run lint` | Run ESLint with Next.js Core Web Vitals & TypeScript rules |
| `npm test` | Run Vitest automated unit, content, security, and API route tests |
| `npm run check` | Run typecheck, content validation, lint, and tests sequentially |

## Documentation Map

- [ARCHITECTURE.md](./ARCHITECTURE.md) — System boundaries, content-as-code model, CMS migration path, and multi-product expansion guide
- [SECURITY.md](./SECURITY.md) — Threat model, CSP/headers, GitHub OAuth session design, CSRF/rate limiting, and reporting policy
- [DEPLOYMENT.md](./DEPLOYMENT.md) — Local, Preview/Staging, and Production environments, Vercel + GitHub Actions CI/CD, DNS/HTTPS, and rollback runbook
- [OPERATIONS.md](./OPERATIONS.md) — Monitoring, error handling, Neon backups/recovery, dependency maintenance, and cost model
- [CONTRIBUTING.md](./CONTRIBUTING.md) — Branch strategy, content PR workflow, and verification gates
- [DOMAIN_APPROVAL.md](./DOMAIN_APPROVAL.md) — Verified domain availability, registrar pricing comparison, and founder purchase approval checklist

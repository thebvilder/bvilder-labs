# BVILDER LABS — Agent Operating Instructions

Concise, irreducible coordination rules for **ChatGPT** (strategy, specs, review, QA) and **Antigravity** (implementation, infra, tests, profiling, verification).

## 1. Shared Source of Truth (Read First)
1. [PROJECT_STATE.json](./PROJECT_STATE.json) — current branches, commits, deployments, verified evidence, risks, and founder gates.
2. [TASK_QUEUE.json](./TASK_QUEUE.json) — prioritized engineering & review tasks with owners (`antigravity`, `chatgpt`, `founder`).
3. [DECISIONS.md](./DECISIONS.md) — recorded architectural and founder decisions (ADRs).
4. [ENGINEERING_STANDARDS.md](./ENGINEERING_STANDARDS.md) — non-negotiable quality, security, accessibility, and performance gates.

## 2. Mechanically Enforced Quality Gates
Run before every milestone push (`npm run check && npm run build && npm run check:bundles`):
- `npm run typecheck` — strict TypeScript (`tsc --noEmit`).
- `npm run validate:content` — Zod schema + screenshot file integrity check.
- `npm run lint` — zero-warning ESLint.
- `npm test` — Vitest security, OAuth/Neon CTE, Studio editor, governance, and cinematic suites.
- `npm run check:bundles` — zero Zod client-bundle leaks; non-3D chunk `<= 260 KB`, lazy WebGL chunk `<= 580 KB`.

## 3. Irreducible Human & Architectural Judgment
- **Evidence over claims:** Never mark a capability live, verified, or zero-risk without repository, test, or runtime log proof. Separate interactive 3D benchmarks from static fallback metrics.
- **Strict isolation:** Never share databases, secrets, or deployment configs across independent BVILDER LABS products (`bvilder-labs`, `treasury-guard`, `velo`, `the-glass-between`).
- **Fail closed in hosted runtimes:** Unconfigured auth secrets or missing `DATABASE_URL` must return `401`/`503` (never silently drop contact inquiries or allow local filesystem writes).
- **Zero credentials in Git:** Never commit secrets, tokens, connection strings, or personal PII.
- **Cross-agent sync:** Update `PROJECT_STATE.json`, `TASK_QUEUE.json`, and `DECISIONS.md` on every material milestone so any reading agent (e.g., ChatGPT) has full context without manual copy-paste.

## 4. Founder Authorization Gates (Always Pause)
Pause immediately before any of the following:
- Merging PR #1 into `main` or executing final production DNS cutover (`bvilderlabs.com`).
- Purchasing domains/services, upgrading hosting/DB plans, or introducing recurring costs.
- Authenticating new external CLIs (`wrangler login`) or creating security-sensitive credentials.
- Changing repository visibility, exposing private staging, or performing destructive operations.

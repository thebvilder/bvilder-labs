# BVILDER LABS — Engineering Standards

**Version:** 1.0  
**Applies to:** All BVILDER LABS web platforms, AI systems, fintech products, creative engineering builds, and shared libraries.  
**Core Principle:** **Built to work.** Advanced technology must be fast, verifiable, secure, and accessible without being heavy.

---

## 1. Performance Budgets & Measurable Optimization

Performance is treated as a primary product feature and release gate—never an afterthought.

| Metric | Target Budget | Measurement Scope |
|---|---|---|
| **Desktop Lighthouse Performance** | `>= 98` | Compiled production build / live HTTPS |
| **Mobile Lighthouse Performance** | `>= 90–95+` | Compiled production build (document hardware vs. software WebGL clearly) |
| **Largest Contentful Paint (LCP)** | `<= 1.5s` (hard ceiling `<= 2.5s`) | Cold & warm loads |
| **Total Blocking Time (TBT)** | `<= 150ms` | Controlled production profiles |
| **Interaction to Next Paint (INP)** | `<= 200ms` | Real interactive sessions |
| **Cumulative Layout Shift (CLS)** | `<= 0.01` (hard ceiling `<= 0.1`) | All viewports |
| **Max Critical Non-3D JS Chunk** | `<= 260 KB` raw (enforced in CI) | `.next/static/chunks/` |
| **Interactive Frame Rate** | Stable `60 FPS` (capable) / `30 FPS` (constrained) | Adaptive P95 frame-time controller |

### Mandatory Optimization Loop
Every performance change must follow:
`PROFILE → DIAGNOSE → OPTIMIZE → TEST → BENCHMARK → COMPARE → RETAIN OR REVERT`.

- Never detect benchmark tools, sniff Lighthouse User-Agents, or serve altered experiences to synthetic testers.
- Never import server-only validation libraries (`zod`) or large animation runtimes into public client bundles when lightweight constants or native CSS transitions suffice.
- Heavy optional modules (WebGL / Three.js, charting, rich editors) must be dynamically imported, initialized progressively after first paint, and bypassed cleanly on devices that cannot accelerate them.

## 2. Secure-by-Default Architecture

- **Headers on every route:** Strict `Content-Security-Policy`, `Strict-Transport-Security` (`preload`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `COOP`, `CORP`, and `X-Powered-By` disabled.
- **Zero custom password systems:** Delegate owner/user authentication to audited OAuth/OIDC providers with constant-time CSRF state verification, allowlists, and signed `HttpOnly; SameSite=Lax; Secure` session cookies.
- **Fail-closed defaults:** Unconfigured auth secrets or scheduler flags disable privileged routes (HTTP `401`/`503`) rather than falling back to insecure access.
- **Data boundary isolation:** Every BVILDER LABS product maintains its own database/schema and secret store. Never share credentials or databases across independent products (e.g., studio website vs. Treasury Guard).
- **Secrets hygiene:** Never commit `.env` files, API tokens, or preview bypass secrets to Git. Validate history before release checkpoints.

## 3. Mobile-First & Adaptive Graphics Engineering

- Design for `390×844` portrait mobile first with zero horizontal page overflow.
- Preserve native vertical scrolling (`touch-action: pan-y`) over interactive canvases.
- Use multi-tier adaptive quality (`Ultra`, `High`, `Balanced`, `Lite`, `Static`) driven by real hardware capabilities and P95 frame-time hysteresis—never rapid tier oscillation.
- Maintain a single WebGL rendering context per page; suspend animation loops automatically when offscreen (`IntersectionObserver`) or tab-hidden (`visibilitychange`); dispose every geometry, material, texture, listener, timer, and `AudioContext` on unmount.

## 4. Accessibility (WCAG 2.2 AA Minimum)

- Automated Lighthouse/axe-core Accessibility score must equal **`100` (`0` failing audits)** before release.
- Provide skip-to-content links, semantic landmarks, logical heading order, visible `:focus-visible` outlines, WCAG AA+ contrast ratios, matching visible labels and accessible names (WCAG 2.5.3), keyboard operation for every interactive control/modal, and full `prefers-reduced-motion: reduce` support.
- Audio must always start muted and initialize only on explicit user interaction.

## 5. Automated Testing & Regression Prevention

Every repository must run the following CI gates on pull requests and pushes to `main`:
1. Strict TypeScript compilation (`tsc --noEmit`)
2. Content/schema and media asset integrity validation (`validate:content`)
3. Zero-warning ESLint (`eslint .`)
4. Unit & route security tests (`vitest run`) covering auth, CSRF, rate limiting, validation, and domain logic
5. Production build (`next build`) + automated client bundle-budget verification (`check:bundles`)
6. Weekly automated `npm audit --omit=dev --audit-level=high` + Dependabot updates

## 6. Dependency, Privacy & Infrastructure Efficiency

- Evaluate every new dependency against bundle weight, tree-shaking, React/Next compatibility, and CVE posture; prefer named imports and standard Web APIs over monolithic wrappers.
- Static/editorial routes must remain static/SSG—never force a database onto pages that do not need runtime state.
- Collect zero third-party tracking cookies; redact IPs (truncated HMAC hashes only), emails, tokens, and message bodies from runtime logs.
- Verify hosting Terms of Service compliance before transitioning from non-commercial staging to commercial production.

## 7. Documentation, Observability & Release Checkpoints

- Every shipped project ships with `README.md`, `ARCHITECTURE.md`, `SECURITY.md`, `DEPLOYMENT.md`, `OPERATIONS.md`, `.env.example`, and an explicit verification record distinguishing simulated behavior from verified live behavior.
- Expose a redacted `/api/health` endpoint (`Cache-Control: no-store`) on every hosted service.
- Use isolated feature branches (`feature/*`), protected `main`, annotated release tags (`vX.Y.Z-baseline`, `vX.Y.Z-rcN`), and never merge unverified work into `main`.

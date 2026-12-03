# Security Engineering — BVILDER LABS

## 1. Security Posture Summary

BVILDER LABS implements proportionate production security controls across transport, HTTP headers, input validation, authentication, CSRF protection, spam defense, and secrets hygiene.

## 2. Implemented Controls

### HTTP Security Headers (`next.config.ts`)
Applied to all routes:
- `Content-Security-Policy`: Restricts `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`, and permits only `youtube-nocookie.com` / `youtube.com` for embedded demo videos.
- `Strict-Transport-Security`: `max-age=63072000; includeSubDomains; preload`
- `X-Content-Type-Options`: `nosniff`
- `X-Frame-Options`: `DENY`
- `Referrer-Policy`: `strict-origin-when-cross-origin`
- `Permissions-Policy`: Disables camera, microphone, geolocation, and FLoC/interest-cohort.
- `Cross-Origin-Opener-Policy`: `same-origin`
- `Cross-Origin-Resource-Policy`: `same-origin`
- `X-Powered-By`: Disabled (`poweredByHeader: false`).

### Owner-Only Authentication (`/studio` & `/api/auth/*`)
- **No custom password system.** Authentication delegates to GitHub OAuth (`read:user` scope only).
- **CSRF State Binding:** Cryptographically random 24-byte `state` parameter stored in an `HttpOnly; SameSite=Lax` cookie and verified with `crypto.timingSafeEqual`.
- **Strict Owner Allowlist:** Only the GitHub username configured in `OWNER_GITHUB_LOGIN` (default `thebvilder`) can establish a session; any other GitHub user is rejected with an audit event and redirected with `error=unauthorized`.
- **Stateless Signed Sessions:** HMAC-SHA256 signed `HttpOnly; SameSite=Lax; Secure` (in production) session cookies using `STUDIO_SESSION_SECRET` (minimum 32 characters; fails closed if unset).
- **Zero Public Admin Exposure:** Both `/studio` (SSR) and `/api/studio/content` (`GET`/`PUT`) verify `getOwnerSession()` server-side and return HTTP `401` to unauthenticated callers. `/studio` sets `robots: noindex, nofollow` and is excluded in `robots.txt`.

### Input Validation, CSRF & Bot Prevention (`/api/contact`, `/api/studio/content`)
- Every inbound request body is parsed against strict Zod schemas (`src/lib/content-schema.ts`).
- Mutating endpoints enforce same-origin checks (`verifySameOrigin`).
- Contact form includes a hidden honeypot field (`website`), a 1.5-second minimum human dwell check (`formRenderedAt`), and sliding-window rate limiting (5 requests per 15 minutes per SHA-256 hashed client identifier).
- Relative asset paths are checked against directory traversal (`..`) and non-image extensions; external URLs reject `javascript:` and non-HTTP(S) schemes.

### Secrets, Database Isolation & Logging
- Secrets are loaded strictly from server-side environment variables and never prefixed with `NEXT_PUBLIC_`.
- `.env` and `.env.*` (except `.env.example`) are git-ignored.
- Parameterized tagged-template SQL queries via `@neondatabase/serverless` prevent SQL injection when `DATABASE_URL` is configured.
- Structured audit logs (`auditLog`) omit raw IP addresses (storing only truncated HMAC hashes), emails, message contents, and tokens.

### Dependency Auditing
- Weekly automated `npm audit --omit=dev --audit-level=high` via `.github/workflows/security-audit.yml`.
- Dependabot configured in `.github/dependabot.yml` for npm and GitHub Actions.

## 3. Responsible Disclosure

If you discover a security vulnerability in BVILDER LABS infrastructure or public repositories, please report it privately via GitHub Security Advisories on the relevant repository or reach out directly via https://x.com/notabeinstein without posting exploit details publicly.

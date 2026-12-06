# Security Engineering — BVILDER LABS

## 1. Security Posture Summary

BVILDER LABS implements proportionate, defense-in-depth production security controls across transport, HTTP headers, owner-only OAuth, source-code isolation, transactional editorial persistence, CSRF protection, spam defense, and secrets hygiene.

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
- **No custom password system.** Authentication delegates strictly to GitHub OAuth (`read:user` scope only, `allow_signup=false`, RFC 6749 form-encoded token exchange with matching `redirect_uri`).
- **CSRF State Binding:** Cryptographically random 24-byte `state` parameter stored in an `HttpOnly; Secure; SameSite=Lax` cookie, verified with `crypto.timingSafeEqual`, and cleared (`Max-Age=0`) on every callback exit (success or failure).
- **Strict Owner Allowlist:** Only the GitHub username configured in `OWNER_GITHUB_LOGIN` (`thebvilder`) can establish a session; all other GitHub accounts are rejected (`error=unauthorized`) and audit-logged.
- **Stateless Signed Sessions:** HMAC-SHA256 signed `HttpOnly; SameSite=Lax; Secure` session cookies using `STUDIO_SESSION_SECRET` (minimum 32 characters; fails closed if unset). Logout enforces same-origin (`403` cross-origin) and immediately clears the session cookie (`Max-Age=0`).
- **Zero Public Admin Exposure:** `/studio`, `/api/studio/content` (`GET`/`PUT`/`DELETE`), and `/api/studio/revisions` (`GET`/`POST`) verify `getOwnerSession()` server-side and return `HTTP 401` to unauthenticated callers. `/studio` sets `robots: noindex, nofollow` and is excluded in `robots.txt`.

### Source-Code & Database Isolation
- **Zero Hosted GitHub Write Tokens:** `GITHUB_CONTENT_TOKEN` has been permanently removed. Hosted Editorial Desk writes persist exclusively to Neon PostgreSQL (`studio_content` + `studio_content_revisions`) and can **never** mutate application source code, CI workflows, or Git branches (`main`).
- **Strict Product Database Isolation:** BVILDER LABS uses its own dedicated `bvilder-labs-studio` Neon PostgreSQL project—strictly separate from Treasury Guard and VELO. `scripts/migrate-db.mjs` automatically aborts if any unrelated/Treasury Guard tables are detected.
- **Least-Privilege Runtime DB Role (`db/roles.sql`):** Separates DDL migration privileges from runtime execution (`bvilder_app_runtime` receives `INSERT`-only on `contact_inquiries`, `SELECT/INSERT/UPDATE/DELETE` on `studio_content`, and strictly append-only `SELECT/INSERT` on `studio_content_revisions`—preventing runtime modification or deletion of audit history).
- **Unpublished Draft Protection:** Neon rows override Git baseline records prior to public `publicationStatus === "published"` filtering, guaranteeing drafts never leak into public pages, metadata, or `sitemap.xml`.

### Input Validation, Concurrency, CSRF & Bot Prevention
- Every inbound request body (`/api/contact`, `/api/studio/content`, `/api/studio/revisions`) is parsed against strict Zod schemas (`src/lib/content-schema.ts`).
- All mutating endpoints enforce same-origin checks (`verifySameOrigin`) and sliding-window rate limiting.
- Editorial writes require `expectedVersion` for optimistic concurrency control (`HTTP 409 Conflict` on stale updates) and record every mutation atomically in `studio_content_revisions` via parameterized SQL CTEs (`@neondatabase/serverless`).
- Contact form includes a hidden honeypot (`website`), 1.5-second minimum human dwell check (`formRenderedAt`), and rate limiting (5 requests / 15 min per HMAC-hashed client key).
- Relative asset paths reject directory traversal (`..`) and non-image extensions; external URLs reject `javascript:` and non-HTTP(S) schemes.

### Secrets, Sanitized Logging & Dependency Auditing
- Secrets are strictly server-side environment variables (never `NEXT_PUBLIC_`, never committed to Git).
- Structured audit logs (`auditLog`) omit raw IP addresses, emails, message contents, auth codes, client secrets, and session tokens (logging only sanitized alphanumeric error codes and non-sensitive metadata).
- Weekly automated `npm audit --omit=dev --audit-level=high` via `.github/workflows/security-audit.yml` and Dependabot via `.github/dependabot.yml`.

## 3. Responsible Disclosure

If you discover a security vulnerability in BVILDER LABS infrastructure or public repositories, please report it privately via GitHub Security Advisories on the relevant repository or reach out directly via https://x.com/thebvilderlabs without posting exploit details publicly.

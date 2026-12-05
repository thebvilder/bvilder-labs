# BVILDER LABS — Architecture & Founder Decision Log (ADRs)

Records meaningful architectural and founder decisions so ChatGPT and Antigravity share permanent context without repeating debates.

## ADR-001 — Neon PostgreSQL Editorial Persistence Over GitHub Write PATs
- **Date:** 2026-12-04 | **Status:** Approved & Implemented (`v1.2.0-rc1-neon-studio`)
- **Context:** GitHub Free does not enforce branch rulesets on private personal repositories, and fine-grained PATs cannot be scoped solely to `content/`.
- **Decision:** Permanently eliminated `GITHUB_CONTENT_TOKEN`. Hosted Editorial Desk writes persist exclusively to isolated Neon PostgreSQL (`bvilder-labs-studio`: `studio_content` + append-only `studio_content_revisions`) using single-statement atomic CTEs, optimistic concurrency (`expectedVersion`), and statically bundled Git JSON as immutable seed/outage fallback.

## ADR-002 — Least-Privilege Database Runtime Role (`bvilder_app_runtime`)
- **Date:** 2026-12-05 | **Status:** Approved & Verified Live on Preview
- **Decision:** Separated DDL migration privileges from runtime access via `db/roles.sql` and `scripts/setup-runtime-role.mjs`. `bvilder_app_runtime` (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT`) holds `INSERT`-only on `contact_inquiries`, `SELECT/INSERT/UPDATE/DELETE` on `studio_content`, and append-only `SELECT/INSERT` on `studio_content_revisions`. All denied privileges (`42501`) were verified live.

## ADR-003 — Structured Editorial Desk Forms With Optional Advanced JSON
- **Date:** 2026-12-05 | **Status:** Approved & Deployed to Preview (`4416cbf`)
- **Decision:** Replaced raw JSON as the default `/studio` interface with accessible structured forms across Projects, Research, Experiments, and Journal, adding auto-scroll/focus on draft initialization, live editable slug/ID generation, zero-Zod client inline validation, two-way Advanced JSON toggle, and unsaved-changes navigation guards.

## ADR-004 — Domain Registration (`bvilderlabs.com`) & Cloudflare Production Evaluation
- **Date:** 2026-12-05 | **Status:** In Evaluation (`infra/cloudflare-evaluation`)
- **Context:** Founder registered `bvilderlabs.com` via Cloudflare Registrar (`nena.ns.cloudflare.com`, `rodney.ns.cloudflare.com`). Vercel Hobby prohibits commercial use (`Vercel Pro` is `\$20/seat/mo`).
- **Decision:** Preserve Vercel as private SSO-protected Staging (`*.vercel.app`, `noindex`). Evaluate Cloudflare Workers Free (`\$0/mo`, commercial use permitted) on an isolated `infra/cloudflare-evaluation` branch before connecting `bvilderlabs.com`. Assess `@opennextjs/cloudflare` vs `vinext`, and verify actual edge CPU (`10 ms` Free limit) on a protected `*.workers.dev` preview before production cutover.

## ADR-005 — Fail-Closed Hosted Contact Persistence
- **Date:** 2026-12-05 | **Status:** Implemented
- **Decision:** Removed silent `validated-log-only` `HTTP 201` fallback on hosted runtimes (Vercel and Cloudflare Workers). When `DATABASE_URL` is missing or unreachable in hosted runtimes, `POST /api/contact` fails closed with `HTTP 503` so visitor inquiries never silently disappear.

## ADR-006 — GitHub Repository as Shared Cross-Agent Coordination Layer
- **Date:** 2026-12-05 | **Status:** Implemented
- **Context:** ChatGPT currently has repository read access without confirmed write permissions; Antigravity executes repository, CLI, and verification workflows.
- **Decision:** Maintain machine-readable `PROJECT_STATE.json`, `TASK_QUEUE.json`, `DECISIONS.md`, and concise `AGENTS.md` in GitHub (validated by automated tests with secret-leak checks) instead of broad tokens or exposing local terminals/secrets. Any future automated ChatGPT-to-GitHub write bridge must be scoped strictly to PR/issue creation on coordination files with explicit founder authorization.

## ADR-007 — Fail-Closed Cloudflare Evaluation Gate & Deferred Email DNS
- **Date:** 2026-12-05 | **Status:** Implemented (`bvilder-labs-eval`, `89b6297e`)
- **Context:** Independent review flagged that `wrangler.jsonc` must override `NEXT_PUBLIC_SITE_URL` for evaluation origins, enforce private staging protection before exposure, and avoid premature restrictive email DNS records (`SPF -all` / `DMARC p=reject`).
- **Decision:** Added an isolated `env.evaluation` target (`bvilder-labs-eval`) backed by `cloudflare/eval-worker.mjs` with `run_worker_first: true` (`HTTP 503` if `EVAL_ACCESS_TOKEN` missing, `HTTP 401` + `X-Robots-Tag: noindex, nofollow` on unauthenticated routes/assets), exact `https://bvilder-labs-eval.bvilder-labs.workers.dev` origin override, and deferred all email DNS records until email architecture is finalized.

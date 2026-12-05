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
- **Decision:** Maintain machine-readable `PROJECT_STATE.json`, `TASK_QUEUE.json`, `STUDIO_REGISTRY.json`, `DECISIONS.md`, and concise `AGENTS.md` in GitHub (validated by automated tests with secret-leak checks) instead of broad tokens or exposing local terminals/secrets. Any future automated ChatGPT-to-GitHub write bridge must be scoped strictly to PR/issue creation on coordination files with explicit founder authorization.

## ADR-007 — Fail-Closed Cloudflare Evaluation Gate & Deferred Email DNS
- **Date:** 2026-12-05 | **Status:** Implemented (`bvilder-labs-eval`, `4fc1209`)
- **Decision:** Isolated `env.evaluation` target backed by fail-closed `401` + `X-Robots-Tag: noindex, nofollow` Worker gate, exact evaluation origin override, and deferred email DNS records (`MX`/`SPF`/`DKIM`/`DMARC`) until email architecture is confirmed.

## ADR-008 — Cloudflare Workers Free NO-GO (OpenNext & `vinext`); Workers Paid (`\$5/mo`) + OpenNext + R2 Cache Recommended
- **Date:** 2026-12-05 | **Status:** Recommended (Awaiting Founder Financial Approval)
- **Context:** Live `wrangler tail` edge telemetry proved both OpenNext (`15/17` calls > `10 ms`, median `189 ms`) and `vinext@1.4.7` (`22/25` calls > `10 ms`, median `34 ms`, warm `/` `74 ms`, `/studio` `23–25 ms`, API `14–15 ms`) exceed Cloudflare Workers Free's guaranteed `10 ms` CPU ceiling.
- **Decision:** Stopped the `vinext` experiment within time-box and recommended **Cloudflare Workers Paid (`\$5/mo`, 30,000 ms CPU, 10 MiB script, 10M req/mo) + OpenNext (`@opennextjs/cloudflare`) + Cloudflare R2 Incremental Cache** for 100% Next.js `16.5.0` parity with Vercel Staging at 75% lower cost than Vercel Pro (`\$20/seat/mo`).

## ADR-009 — Bounded Cross-Agent Sync (`TG-SYNC-001` & Hourly Automation)
- **Date:** 2026-12-05 | **Status:** Handshake Complete; Automation Pending Founder Enablement
- **Decision:** Completed `TG-SYNC-001` acknowledgement (`d3c04ad` on `thebvilder/treasury-guard` `infra/studio-coordination`), implemented `scripts/studio-sync.mjs` with strict schema/scope allowlist, atomic TTL lock, deduplication, bounded retries, and pause control (zero arbitrary command execution), and created native Antigravity scheduled automation `BVILDER LABS Hourly Agent Sync` (`CRON_TZ=Africa/Lagos 15 * * * *`) pending 1-click founder enablement.

## ADR-010 — Hardened Unattended Sync Policy & Technical Enforcement Boundaries
- **Date:** 2026-12-05 | **Status:** Implemented & Paused Pending Independent Review
- **Decision:** Replaced broad automation grants (`git *`, generic `node`, `write_file`, and broad workspace grants) with a single reviewed POSIX wrapper (`scripts/run-studio-sync.sh`) plus read-only access to `PROJECT_STATE.json` and `TASK_QUEUE.json`, and zero MCP/plugin grants. Hardened `scripts/studio-sync.mjs` and `src/lib/studio-sync.ts` with:
  - Strict CLI argument rejection (accepts at most one flag: `--apply` or `--dry-run`, exit `64` otherwise).
  - Child environment secret scrubbing in `scripts/run-studio-sync.sh`.
  - Explicit Git subcommand allowlist, forbidden flag/refspec blocking (zero `--force`/`-f`/`--force-with-lease`/`--delete`/`--mirror`/`--no-verify`/`+refs/...`), and fast-forward refspec push exclusively to `refs/heads/infra/studio-coordination:refs/heads/infra/studio-coordination`.
  - Protected-branch denial (`main`, `master`, `prod`, `production`, `release/*`, `hotfix/*`), dirty-worktree refusal, pre-commit staged-file allowlist (`AGENT_ACK.json` only with automatic `git reset HEAD` on violation), and automatic original-branch restoration.
  - Sensitive/self-modification path denial (`.env*`, `*.pem`, `*.key`, `.ssh`, `.aws`, `.wrangler`, runner source files, and automation configuration paths) and embedded shell-command blocking in remote task instructions.
- **Technical Restrictions That Cannot Be Enforced by Automation Policy Alone:**
  1. **Host Global Permission Inheritance:** Antigravity's automation runtime inherits global permissions/presets; narrowing the automation-specific policy cannot revoke broad global `Always Allow` rules if previously approved by the user.
  2. **Local Git Credential Scope:** Pushing relies on the workstation's existing macOS Keychain GitHub credential, which has broader repository/branch scope than `infra/studio-coordination` (and GitHub Free does not enforce branch rulesets on private personal repositories).
  3. **Same macOS UID Process Boundary:** Both Antigravity and `run-studio-sync.sh` run under the same OS user (`mac`), so OS UID separation does not isolate user-owned files; containment depends on zero broad file/shell grants, env scrubbing, and zero arbitrary shell execution (`shell: false`).
  4. **Git File Mode Tracking:** Git tracks only `0644`/`0755` (not read-only `0555`), so self-modification protection relies on zero write/workspace/shell grants in the automation policy plus the mechanical staged-file allowlist.
  5. **Network & State Directory Access:** Because `git fetch origin` requires outbound network and lock/ledger files are written to `~/.gemini/antigravity/studio-sync`, running the wrapper inside a zero-network sandbox fails with `EPERM`; scheduled unattended runs require host/network execution approval exclusively for `scripts/run-studio-sync.sh`.

## ADR-011 — Closure of Unattended Sync Blockers (Isolated Clones, Unified Policy, Pinned SHA-256 Runtime & `env -i`)
- **Date:** 2026-12-05 | **Status:** Implemented on `infra/studio-coordination`; Scheduled Writes Paused Pending Independent Review
- **Decision:** Closed all 6 blockers identified in ChatGPT's independent audit of `8f8a8a8`:
  1. **Dedicated Isolated Coordination Clones:** Sync operates exclusively inside `~/.gemini/antigravity/studio-sync/clones/{bvilder-labs,treasury-guard}` on `infra/studio-coordination`. Active development worktrees are mechanically refused (`validateIsolatedClonePath`), and `checkout -B` / `reset --hard` are completely removed in favor of fast-forward `merge --ff-only`.
  2. **Exact Repository Identity & Remote Verification:** `validateRemoteIdentity` verifies canonical `origin` GitHub HTTPS URL (`https://github.com/<owner>/<repo>`) before every fetch or write. Created `thebvilder/bvilder-labs` `infra/studio-coordination` without touching `main` or PR #1.
  3. **Single Unified Policy Implementation:** Eliminated duplicated validation by consolidating all runtime policy, schemas, Git guards, and the sync engine into `scripts/studio-sync-policy.mjs` (imported directly by `scripts/studio-sync.mjs`, `src/lib/studio-sync.ts`, and `tests/studio-sync.test.ts`). Remote `instructions` are treated strictly as inert data and never passed to any command interpreter.
  4. **Pinned Runtime + `env -i` Minimal Environment + Global Permission Audit:** Installed a read-only (`0555`/`0444`) pinned copy outside mutable dev worktrees (`~/.gemini/antigravity/studio-sync/pinned/`) verified at runtime via `/usr/bin/shasum -a 256 -c SHA256SUMS` (exits `78` on tampering). Replaced env-var denylist with `exec /usr/bin/env -i` minimal allowlist (`PATH`, `HOME`, `USER`, `LANG`, `LC_ALL`, `TERM`, `TMPDIR`, `GIT_TERMINAL_PROMPT=0`, `STUDIO_SYNC_PAUSED`). Read-only global permission audit confirmed `mcp_config.json` is empty (`0` bytes) and Antigravity enforces a hardcoded system protection boundary blocking agent read/write access to global `config.json` (requiring direct founder review of global `Always Allow` rules in UI settings).
  5. **Disposable-Repository Integration Tests:** Verified successful ack push (`main` untouched), duplicate task skip, failed push hook + `2/2` bounded retry stop, dirty worktree refusal, wrong clone branch refusal, remote mismatch refusal, malicious handoff rejection, and SHA-256 tamper rejection against real disposable Git repositories.
  6. **Phase-1 Scope Lock:** Unattended scope is strictly restricted to `"read-only coordination handshake"` (`AGENT_ACK.json` `status: "acknowledged"` only). Autonomous task completion is explicitly NOT claimed until separately verified.

## ADR-012 — Zero-Cost Production Hosting Specification (Static Public Delivery + Lightweight `/api/*` Worker)
- **Date:** 2026-12-05 | **Status:** Proposed Specification (`ZERO_COST_HOSTING_ARCHITECTURE.md`; No Paid Activation)
- **Decision:** Documented a `\$0/mo` commercial-permitted architecture splitting static public delivery (`Next.js output: "export"` on Cloudflare Workers Static Assets at `0 ms` Worker CPU, preserving full client-side RC3 Three.js/WebGL and build-time static OG images) from a lightweight pure Web-Fetch `/api/*` Worker (`< 120 KiB` gzip, `1–6 ms` CPU, zero React/Next.js SSR runtime, Web Crypto HMAC OAuth, Neon `bvilder_app_runtime`, fail-closed `503` contact persistence). Awaiting founder decision between prototyping this `\$0/mo` architecture on an isolated branch vs activating Workers Paid (`\$5/mo`) + OpenNext + R2 cache.

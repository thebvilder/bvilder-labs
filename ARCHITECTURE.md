# Architecture — BVILDER LABS

## 1. Design Goals

BVILDER LABS is engineered as durable multi-product studio infrastructure rather than a disposable portfolio template:

- **Fast cached public delivery with controlled resilience:** Public pages (Home, Projects, Case Studies, Research, Experiments, Build Journal, Sitemap) use Next.js Incremental Static Regeneration (`revalidate = 300`) with on-demand `revalidatePath()` invalidation when editorial updates are published. Immutable Git-bundled JSON (`content/**/*.json`) serves as the versioned seed and automatic outage fallback.
- **Complete isolation between editorial writes and source code:** Owner editorial writes (`/studio`, `/api/studio/content`, `/api/studio/revisions`) persist exclusively to the independent **`bvilder-labs-studio`** Neon PostgreSQL database (`studio_content` + append-only `studio_content_revisions`). Hosted deployments carry **zero GitHub write tokens** (`GITHUB_CONTENT_TOKEN` eliminated).
- **Fail-closed security:** Unconfigured credentials disable privileged write paths instead of falling back to weak passwords or open admin pages.
- **Extensible multi-product foundation:** Adding new products, independent product landing pages, waitlists, changelogs, or documentation requires zero architectural rewrites.

## 2. Repository Structure

```text
bvilder-labs/
├── content/
│   ├── projects/          # Immutable Git baseline & seed JSON (treasury-guard, the-glass-between, velo)
│   ├── research/          # Research articles & technical investigations
│   ├── experiments/       # Prototypes & proofs of concept
│   └── journal/           # Chronological Build Journal ledger (entries.json)
├── db/
│   ├── migrations/        # Versioned idempotent SQL migrations (001_contact_inquiries, 002_studio_content_and_revisions)
│   ├── roles.sql          # Least-privilege Neon runtime role template (bvilder_app_runtime)
│   └── schema.sql         # Consolidated idempotent schema reference
├── public/
│   └── images/projects/   # Verified product screenshots (checked by validate:content)
├── scripts/
│   ├── check-bundle-budget.mjs  # Automated CI bundle-size & client Zod leak gate
│   ├── migrate-db.mjs           # Isolation-guarded versioned migrator & idempotent Git seeder
│   └── validate-content.ts      # Build/CI validator verifying schemas and image existence
├── src/
│   ├── app/               # Next.js App Router pages (ISR), metadata, sitemap, and API route handlers
│   ├── components/        # Reusable UI primitives, cinematic WebGL stage, catalog, Studio CMS + diff/restore UI
│   └── lib/               # Schemas, Neon transactional studio-db, content loader/fallback, security, auth
└── tests/                 # Vitest automated tests (security, content, cinematic, API routes, OAuth & Neon transactions)
```

## 3. Permanent Editorial Persistence Architecture (`/studio` + Neon PostgreSQL)

- **Owner Authentication:** GitHub OAuth (`read:user` scope only, allowlisted exclusively to `OWNER_GITHUB_LOGIN=thebvilder`, RFC 6749 form-encoded token exchange, HMAC-SHA256 signed `HttpOnly; Secure; SameSite=Lax` session cookies).
- **Durable Transactional Storage (`src/lib/studio-db.ts`):**
  - `studio_content`: Authoritative current state keyed by `(collection, item_id)` with `publication_status` (`draft | published`), optimistic-concurrency `version`, Zod-validated `payload JSONB`, `content_sha256`, and `source` (`git-seed | studio`).
  - `studio_content_revisions`: Append-only immutable audit and snapshot history recording every `seed`, `create`, `update`, `publish`, `unpublish`, `restore`, and `delete_draft` event atomically inside single-statement PostgreSQL CTE transactions.
  - **Optimistic Concurrency Control:** Every `PUT`, `POST` (restore), and `DELETE` verifies `WHERE version = $expectedVersion`, returning `HTTP 409 Conflict` with `currentVersion` rather than silently overwriting concurrent edits.
  - **Draft-Only Deletion:** Published records cannot be deleted (`HTTP 409`); records must be switched to `draft` first, and deletion appends a permanent `delete_draft` revision snapshot.
- **Immutable Git Seed & Outage Fallback (`src/lib/content.ts`):**
  - `npm run db:migrate` seeds Git baseline records via `ON CONFLICT (collection, item_id) DO NOTHING`, preventing duplicate seeds or accidental overwrites of Studio edits during deployments.
  - Neon records override Git baseline records by `(collection, item_id)` **before** filtering `publicationStatus === "published"`, guaranteeing unpublished drafts never leak into public pages, metadata, or `sitemap.xml`.
  - If `DATABASE_URL` is unset or Neon is temporarily unreachable during a public request, `content.ts` logs a sanitized `content.db_fallback` event and serves immutable Git baseline JSON cleanly, while Studio writes fail closed (`HTTP 503`).
- **Targeted Cache Invalidation:** On Studio save, publish, unpublish, restore, or draft delete, `revalidateTargetedPaths()` invalidates `/studio`, `/`, `/sitemap.xml`, and only the affected collection and detail routes.

## 4. Cinematic 3D WebGL & Audio Layer ("From Thought to Reality")

The interactive 5-chapter laboratory experience is strictly decoupled from core business logic and routing so it can never become a single point of failure:

- **Single WebGL Context (`src/lib/cinematic/engine.ts`):** Modular tree-shaken Three.js imports with **4 minimal shared custom GLSL shaders** (`singularity`, `particle`, `arch-line`, `arch-glass` with merged 48-node `BufferGeometry` — zero `MeshStandardMaterial`, `LineBasicMaterial`, `InstancedMesh`, or `FogExp2` overhead).
- **Staggered Non-Blocking Construction:** 4 isolated progressive build stages (`+28ms`, `+123ms`, `+218ms`, `+313ms`) with single-frame sub-visible PSO warm-up — eliminating synchronous multi-chapter shader compilation spikes.
- **Interaction-Driven Progressive Activation & 5-Tier Adaptive Controller (`performance-controller.ts`):**
  - Initial paint renders the lightweight luminous Genesis visual (`0` WebGL contexts before engagement).
  - First interaction activates Three.js with single-context software-renderer rejection, integrated-GPU detection (`balanced` @ `1.0x` DPR ceiling), HiDPI MSAA skipping, resolution-first DPR stepping (`1.0 → 0.8`) before visual tier drops, asymmetric cooldowns (`1.2s` downshift / `10s` recovery), and graceful static SVG architectural fallback.
- **Original Generative Audio (`src/lib/cinematic/audio-engine.ts`):** Pure Web Audio API synthesis, muted by default, initialized strictly on explicit user gesture.
- **Hidden Craftsmanship:** Unannounced Technical Diagnostic HUD (`Shift+D` or triple-click chapter telemetry code) and Blueprint Vector Transformation (`Shift+B`, typing `bvilder`, or 5 taps on the Genesis singularity core).

## 5. Multi-Product Expansion Architecture

- **Additional Projects:** Add via `/studio` (persisted immediately in `studio_content` with versioned history) or as immutable Git baseline JSON under `content/projects/<slug>.json`.
- **Independent Product Landing Pages & Subdomains:** Mount under `src/app/(products)/<product>/` or attach product subdomains (e.g., `treasuryguard.bvilderlabs.com`) via separate projects sharing the BVILDER LABS domain.
- **Strict Database Boundaries:** Each commercial product maintains its own independent database; `bvilder-labs-studio` exclusively serves the BVILDER LABS studio platform (`contact_inquiries`, `studio_content`, `studio_content_revisions`) and never shares tables with Treasury Guard or VELO.

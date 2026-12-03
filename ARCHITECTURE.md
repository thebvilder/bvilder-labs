# Architecture — BVILDER LABS

## 1. Design Goals

BVILDER LABS is engineered as durable multi-product studio infrastructure rather than a disposable portfolio template:

- **Static where static excels:** Public pages (Home, Projects, Case Studies, Research, Experiments, Build Journal, About) render directly from a typed Git-backed content repository with zero database dependency.
- **Proportionate runtime boundaries:** Only two paths require runtime execution—inbound contact inquiries (`/api/contact`) and the owner-only editorial desk (`/studio` + `/api/auth/*` + `/api/studio/content`).
- **Fail-closed security:** Unconfigured credentials disable privileged write paths instead of falling back to weak passwords or open admin pages.
- **Extensible multi-product foundation:** Adding new products, independent product landing pages, waitlists, changelogs, or documentation requires zero architectural rewrites.

## 2. Repository Structure

```text
bvilder-labs/
├── content/
│   ├── projects/          # Zod-validated project case studies (e.g., treasury-guard.json)
│   ├── research/          # Research articles & technical investigations
│   ├── experiments/       # Prototypes & proofs of concept
│   └── journal/           # Chronological Build Journal ledger (entries.json)
├── db/
│   └── schema.sql         # Optional Neon PostgreSQL schema for contact_inquiries
├── public/
│   └── images/projects/   # Verified product screenshots (checked by validate:content)
├── scripts/
│   └── validate-content.ts# Build/CI validator verifying schemas and image existence
├── src/
│   ├── app/               # Next.js App Router pages, metadata, and API route handlers
│   ├── components/        # Reusable UI primitives, interactive catalog, lightbox, CMS UI
│   └── lib/               # Schemas, content loader, security, rate-limit, auth, optional DB
└── tests/                 # Vitest automated tests for security, content, and API routes
```

## 3. Content Management & CMS Migration Path

### Phase 1 (Current): Content-as-Code + Owner Editorial Desk (`/studio`)
- All studio records live as structured JSON under `content/`, validated by `src/lib/content-schema.ts` (Zod).
- The founder can edit records either via Git/PRs or through `/studio` after signing in with GitHub OAuth (`OWNER_GITHUB_LOGIN`).
- In local/self-hosted mode, `/studio` writes atomically to `content/*.json`.
- In serverless production (Vercel), setting `GITHUB_CONTENT_TOKEN` and `GITHUB_CONTENT_REPO` makes `/studio` commit schema-validated changes directly to GitHub via the Contents API, triggering a clean CI check and Vercel deployment.

### Phase 2 (Future Migration Path): Headless CMS or PostgreSQL CMS
When BVILDER LABS adds multiple editors, rich collaborative workflows, or large media libraries:
1. Keep `src/lib/content-schema.ts` as the domain contract.
2. Replace only the read/write adapters in `src/lib/content.ts` to query a headless CMS (e.g. Sanity/Payload) or Neon PostgreSQL tables while keeping every page component untouched.
3. Move large binary media (video assets, high-res galleries) to Cloudflare R2 or Vercel Blob behind signed upload URLs.

## 4. Multi-Product Expansion Architecture

The platform is structured so BVILDER LABS can host multiple future products cleanly:

- **Additional Projects:** Add `content/projects/<slug>.json` + screenshots in `public/images/projects/<slug>/`. Static params, sitemap, catalog search/filters, and structured JSON-LD update automatically.
- **Independent Product Landing Pages:** Add dedicated route groups under `src/app/(products)/<product>/` or attach product subdomains (e.g., `treasuryguard.bvilderlabs.com`) via separate Vercel projects sharing the BVILDER LABS domain.
- **Waitlists & Private Betas:** Add a `waitlist_signups` table in `db/schema.sql` and a dedicated rate-limited Route Handler (`src/app/api/waitlist/route.ts`) reusing `src/lib/security.ts` and `src/lib/rate-limit.ts`.
- **Documentation & Public Changelogs:** Extend `content/` with `content/docs/<product>/*.json` and `content/changelogs/<product>.json` using the same Zod schema pipeline.
- **Privacy-Conscious Analytics:** Prefer cookieless, first-party or GDPR-compliant analytics (e.g., Vercel Web Analytics or Plausible self-hosted) without third-party ad trackers.

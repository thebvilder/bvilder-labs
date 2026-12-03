# Contributing — BVILDER LABS

## Workflow

1. Create a scoped feature branch from `main`:
   ```bash
   git checkout -b feat/short-description
   ```
2. Make focused, verifiable changes.
3. Run the full verification gate locally before committing:
   ```bash
   npm run check && npm run build
   ```
4. Open a Pull Request targeting `main`. Verify the Vercel Preview deployment and wait for all GitHub Actions CI checks to pass before merging.

## Content Accuracy Standards

Every addition to `content/` must pass `npm run validate:content` and follow studio truthfulness standards:

- Never fabricate clients, revenue, funding, awards, team members, or benchmark scores.
- Clearly distinguish fictional or simulated product scenarios from verified live behavior.
- Reference only real screenshot captures committed under `public/images/projects/<slug>/`.
- Keep all external references grounded in primary repositories, verification logs, or official technical documentation.

import expBoundedLlm from "../../content/experiments/bounded-llm-finding-ranker.json";
import expPayrollShock from "../../content/experiments/payroll-shock-policy-simulator.json";
import expSchemaValidator from "../../content/experiments/studio-content-schema-validator.json";
import journalEntries from "../../content/journal/entries.json";
import projGlassBetween from "../../content/projects/the-glass-between.json";
import projTreasuryGuard from "../../content/projects/treasury-guard.json";
import projVelo from "../../content/projects/velo.json";
import resContentAsCode from "../../content/research/content-as-code-studio-infrastructure.json";
import resGuardrails from "../../content/research/deterministic-guardrails-for-ai-financial-agents.json";
import resTreasuryIntel from "../../content/research/read-only-treasury-intelligence-without-custody.json";

/**
 * Statically bundled immutable Git baseline content.
 * Ensures zero runtime filesystem (`fs.readdir`) dependencies on edge/serverless
 * runtimes such as Cloudflare Workers (`workerd`), while preserving identical
 * fallback resilience during database outages across both Vercel and Cloudflare.
 */
export const BUNDLED_GIT_BASELINE = {
  projects: [projGlassBetween, projTreasuryGuard, projVelo] as unknown[],
  research: [resContentAsCode, resGuardrails, resTreasuryIntel] as unknown[],
  experiments: [expBoundedLlm, expPayrollShock, expSchemaValidator] as unknown[],
  journal: (Array.isArray(journalEntries) ? journalEntries : []) as unknown[],
} as const;

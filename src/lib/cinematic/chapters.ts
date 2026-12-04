export type ChapterId =
  | "genesis"
  | "intelligence"
  | "engineering"
  | "lab"
  | "beyond";

export interface NarrativeChapter {
  id: ChapterId;
  index: string;
  label: string;
  headline: string;
  subline: string;
  telemetryTag: string;
  start: number;
  end: number;
  targetProgress: number;
}

export const NARRATIVE_CHAPTERS: readonly NarrativeChapter[] = [
  {
    id: "genesis",
    index: "01",
    label: "Genesis",
    headline: "Everything begins with an idea.",
    subline:
      "A single question isolated from noise—framed with clarity before a single line of code is written.",
    telemetryTag: "SINGULARITY · SEED STATE",
    start: 0.0,
    end: 0.2,
    targetProgress: 0.04,
  },
  {
    id: "intelligence",
    index: "02",
    label: "Intelligence",
    headline: "Ideas become systems.",
    subline:
      "Research, deterministic reasoning, and bounded AI organize raw insight into living interconnected networks.",
    telemetryTag: "TOPOLOGY · ADAPTIVE GRAPH",
    start: 0.2,
    end: 0.42,
    targetProgress: 0.31,
  },
  {
    id: "engineering",
    index: "03",
    label: "Engineering",
    headline: "Systems become products.",
    subline:
      "Layered software architectures, verifiable boundaries, and resilient interfaces built for real operational load.",
    telemetryTag: "MONOLITH · 4-LAYER STACK",
    start: 0.42,
    end: 0.66,
    targetProgress: 0.54,
  },
  {
    id: "lab",
    index: "04",
    label: "The Lab",
    headline: "Built to work.",
    subline:
      "Every shipped preview and active production build carries explicit documentation, test evidence, and honest scope.",
    telemetryTag: "PORTFOLIO · VERIFIED BUILDS",
    start: 0.66,
    end: 0.85,
    targetProgress: 0.76,
  },
  {
    id: "beyond",
    index: "05",
    label: "Beyond",
    headline: "The future is built, not predicted.",
    subline:
      "Across AI, fintech, cybersecurity, software, applied research, and creative technology—compounding into durable tools.",
    telemetryTag: "HORIZON · CONNECTED ECOSYSTEM",
    start: 0.85,
    end: 1.0,
    targetProgress: 0.96,
  },
] as const;

export interface ArchitecturalModuleSpec {
  id: string;
  layerIndex: number;
  code: string;
  title: string;
  summary: string;
  exampleInStudio: string;
  boundary: string;
}

export const STUDIO_ARCHITECTURE_MODULES: readonly ArchitecturalModuleSpec[] = [
  {
    id: "data-acquisition",
    layerIndex: 0,
    code: "L01 / INGESTION",
    title: "Read-Only Data & Signal Acquisition",
    summary: "Timestamped on-chain RPC queries, contract-address pricing, and verified external feeds.",
    exampleInStudio: "Treasury Guard: Solana RPC (SPL/Token-2022) + CoinGecko Analyst & Onchain APIs",
    boundary: "Zero custody · Frozen tokens excluded · Missing prices stay unknown",
  },
  {
    id: "deterministic-core",
    layerIndex: 1,
    code: "L02 / DETERMINISTIC CORE",
    title: "Pure Risk, Policy & Validation Engine",
    summary: "Unit-tested calculations, policy thresholds, schema validation, and state transitions.",
    exampleInStudio: "Treasury Guard 48/48 tested risk core · BVILDER LABS Zod content & CSRF engine",
    boundary: "100% reproducible arithmetic · Zero LLM math on financial numbers",
  },
  {
    id: "bounded-ai",
    layerIndex: 2,
    code: "L03 / BOUNDED AI",
    title: "Constrained Reasoning & Explanation",
    summary: "Prioritization, query routing, and creative synthesis operating strictly inside guardrails.",
    exampleInStudio: "Groq GPT-OSS 20B alert ranking with daily cap & deterministic rule fallback",
    boundary: "No wallet addresses or credentials in prompts · Graceful degradation",
  },
  {
    id: "delivery-surface",
    layerIndex: 3,
    code: "L04 / DELIVERY & OPS",
    title: "Interfaces, Persistence & Verification",
    summary: "Accessible Next.js applications, isolated PostgreSQL storage, and automated CI checks.",
    exampleInStudio: "Vercel edge delivery · Neon PostgreSQL · GitHub Actions scheduled ticks",
    boundary: "Fail-closed auth (HTTP 401) · Strict CSP & HSTS headers",
  },
] as const;

export interface ChapterWeights {
  genesis: number;
  intelligence: number;
  engineering: number;
  lab: number;
  beyond: number;
  activeChapterIndex: number;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Computes smooth cross-fade weights across the 5 narrative chapters for scroll progress t in [0, 1].
 */
export function computeChapterWeights(rawProgress: number): ChapterWeights {
  const t = clamp01(rawProgress);

  const genesis = 1 - smoothstep(0.14, 0.28, t);
  const intelligence =
    smoothstep(0.14, 0.28, t) * (1 - smoothstep(0.38, 0.5, t));
  const engineering =
    smoothstep(0.38, 0.5, t) * (1 - smoothstep(0.62, 0.74, t));
  const lab = smoothstep(0.62, 0.74, t) * (1 - smoothstep(0.81, 0.91, t));
  const beyond = smoothstep(0.81, 0.92, t);

  let activeChapterIndex = 0;
  for (let i = 0; i < NARRATIVE_CHAPTERS.length; i++) {
    const ch = NARRATIVE_CHAPTERS[i];
    if (t >= ch.start && (t < ch.end || i === NARRATIVE_CHAPTERS.length - 1)) {
      activeChapterIndex = i;
      break;
    }
  }

  return {
    genesis,
    intelligence,
    engineering,
    lab,
    beyond,
    activeChapterIndex,
  };
}

export type QualityTier = "high" | "balanced" | "low";

export interface QualityProfile {
  tier: QualityTier;
  particleCount: number;
  networkNodeCount: number;
  maxDpr: number;
  antialias: boolean;
}

export function detectQualityProfile(
  viewportWidth: number,
  hardwareConcurrency: number,
  devicePixelRatio: number
): QualityProfile {
  const isMobile = viewportWidth < 768;
  const lowCores = hardwareConcurrency > 0 && hardwareConcurrency <= 4;

  if (isMobile && lowCores) {
    return {
      tier: "low",
      particleCount: 320,
      networkNodeCount: 32,
      maxDpr: 1,
      antialias: false,
    };
  }

  if (isMobile || lowCores) {
    return {
      tier: "balanced",
      particleCount: 680,
      networkNodeCount: 52,
      maxDpr: Math.min(devicePixelRatio || 1, 1.5),
      antialias: true,
    };
  }

  return {
    tier: "high",
    particleCount: 1350,
    networkNodeCount: 84,
    maxDpr: Math.min(devicePixelRatio || 1, 2),
    antialias: true,
  };
}

export const SITE_CONFIG = {
  name: "BVILDER LABS",
  positioning: "AI-native venture studio. Independent research and product engineering.",
  statement: "Built to work.",
  narrativeTitle: "From Thought to Reality",
  description:
    "BVILDER LABS is an AI-native venture studio that discovers high-stakes operational problems, builds deterministic software and autonomous defense systems, and ships commercially viable products across finance, cybersecurity, AI, and creative technology. Built to work.",
  defaultUrl: "https://bvilderlabs.com",
  email: {
    general: "hello@bvilderlabs.com",
    contact: "contact@bvilderlabs.com",
    security: "security@bvilderlabs.com",
  },
  demos: {
    syntheticSuite: "https://bvilder-synthetic-demo.bvilder-labs.workers.dev",
  },
  social: {
    x: "https://x.com/thebvilderlabs",
    xHandle: "@thebvilderlabs",
    github: "https://github.com/thebvilder",
    githubHandle: "thebvilder",
    youtube: "https://www.youtube.com/@thebvilderlabs",
    youtubeHandle: "@thebvilderlabs",
  },
  focusAreas: [
    {
      title: "Applied AI Systems",
      summary:
        "Bounded reasoning interfaces layered over deterministic software cores—built for clarity, auditability, and graceful degradation.",
    },
    {
      title: "Financial Technology",
      summary:
        "Read-only risk intelligence, cross-border financial education, reserve modeling, and operational decision-support tools with strict custody boundaries.",
    },
    {
      title: "Cybersecurity & Trust Engineering",
      summary:
        "Defensive security architecture, fail-closed authentication, and exploratory work in predictive social-engineering protection.",
    },
    {
      title: "Durable Software & Applied Research",
      summary:
        "Minimal, maintainable infrastructure and structured technical investigations engineered for longevity and repeatable product launches.",
    },
    {
      title: "Creative Technology & Storytelling",
      summary:
        "Cinematic interactive interfaces, WebGL engineering, animation direction, and clear visual communication for complex products.",
    },
  ],
  principles: [
    {
      index: "01",
      title: "Built to work.",
      body: "Software is measured by verifiable execution under realistic constraints, not by pitch decks, inflated projections, or unsupported claims.",
    },
    {
      index: "02",
      title: "Evidence over claims.",
      body: "Every shipped system documents what was tested, what remains simulated or in production, and where its current boundaries lie.",
    },
    {
      index: "03",
      title: "Deterministic cores, bounded AI.",
      body: "Critical math, risk policies, and access controls run in deterministic code. Language models explain, route, and prioritize within explicit guardrails.",
    },
    {
      index: "04",
      title: "Repeatable product velocity.",
      body: "We invest in reusable studio infrastructure so every build ships with clear problem framing, verification evidence, documentation, and a path to market.",
    },
  ],
  sprintStandard: {
    title: "30-Day Execution Sprint — December 2026",
    summary:
      "An intensive portfolio-building sprint focused on accumulating verifiable proof of problem identification, engineering execution, design craft, and market readiness.",
    requirements: [
      "Clearly defined problem and specific target customer",
      "Meaningful value proposition with a functional implementation",
      "Technical documentation, automated testing, and verification evidence",
      "Professional product demonstration and dedicated case study",
      "Clear distribution or commercialization strategy where appropriate",
    ],
  },
  explorationPipeline: [
    {
      domain: "AI-Powered Business Operating Systems",
      note: "Operational decision and workflow layers for small high-output teams.",
    },
    {
      domain: "Predictive Cybersecurity & Social-Engineering Protection",
      note: "Early detection patterns for phishing, impersonation, and operational fraud.",
    },
    {
      domain: "Financial Technology",
      note: "Treasury visibility, obligation protection, and cross-border financial clarity.",
    },
    {
      domain: "Opportunity Intelligence Platforms",
      note: "Structured signal gathering for builders, founders, and researchers.",
    },
    {
      domain: "Consumer Social Applications & Marketplaces",
      note: "High-trust coordination and discovery interfaces.",
    },
    {
      domain: "Voice-Data Infrastructure & Creative Technology",
      note: "Audio/voice tooling, interactive storytelling, and cinematic software craft.",
    },
  ],
} as const;

export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : null) ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null) ||
    SITE_CONFIG.defaultUrl;

  return raw.replace(/\/+$/, "");
}

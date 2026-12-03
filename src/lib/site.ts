export const SITE_CONFIG = {
  name: "BVILDER LABS",
  positioning: "Independent research and product development.",
  statement: "Built to work.",
  description:
    "BVILDER LABS is an independent technology studio focused on AI, software, financial technology, applied research, and creative technology. Built to work.",
  defaultUrl: "https://bvilderlabs.com",
  social: {
    x: "https://x.com/notabeinstein",
    xHandle: "@notabeinstein",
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
        "Read-only risk intelligence, reserve modeling, and operational decision-support tools designed with strict custody boundaries.",
    },
    {
      title: "Durable Software",
      summary:
        "Minimal, maintainable web and backend infrastructure engineered for longevity, security, and low operational overhead.",
    },
    {
      title: "Applied Research & Creative Tech",
      summary:
        "Structured technical investigations, market intelligence, and human-centered interfaces that turn complex systems into clear tools.",
    },
  ],
  principles: [
    {
      index: "01",
      title: "Built to work.",
      body: "Software is measured by verifiable execution under realistic constraints, not by pitch decks, inflated projections, or synthetic demos.",
    },
    {
      index: "02",
      title: "Evidence over claims.",
      body: "Every shipped system documents what was tested, what remains simulated, and where its current boundaries lie. Missing data stays explicit.",
    },
    {
      index: "03",
      title: "Deterministic cores, bounded AI.",
      body: "Critical math, risk policies, and access controls run in deterministic code. Language models explain, route, and prioritize within explicit guardrails.",
    },
    {
      index: "04",
      title: "Independent and durable.",
      body: "We prefer simple, inspectable architectures with minimal recurring dependencies so every product remains maintainable over years.",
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

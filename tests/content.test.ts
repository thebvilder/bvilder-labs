import fs from "fs/promises";
import path from "path";
import { describe, expect, it } from "vitest";
import {
  getAllExperiments,
  getAllJournalEntries,
  getAllProjects,
  getAllResearch,
  getProjectBySlug,
} from "@/lib/content";
import { projectSchema } from "@/lib/content-schema";

describe("Content repository & factual accuracy", () => {
  it("loads and validates all published projects, research, experiments, and journal entries", async () => {
    const [projects, research, experiments, journal] = await Promise.all([
      getAllProjects(),
      getAllResearch(),
      getAllExperiments(),
      getAllJournalEntries(),
    ]);

    expect(projects.length).toBeGreaterThanOrEqual(1);
    expect(research.length).toBeGreaterThanOrEqual(3);
    expect(experiments.length).toBeGreaterThanOrEqual(3);
    expect(journal.length).toBeGreaterThanOrEqual(3);
  });

  it("includes complete verified Treasury Guard case study with genuine screenshot files", async () => {
    const tg = await getProjectBySlug("treasury-guard");
    expect(tg).not.toBeNull();
    expect(tg?.name).toBe("Treasury Guard");
    expect(tg?.tagline).toBe("Know before payday.");
    expect(tg?.competition?.name).toBe("Solana Long Tail Hackathon");
    expect(tg?.competition?.track).toBe("AI Agents");
    expect(tg?.links.liveApp).toBe("https://treasury-guard-seven.vercel.app/");
    expect(tg?.links.github).toBe("https://github.com/thebvilder/treasury-guard");
    expect(tg?.links.demoVideo).toBe("https://youtu.be/lFfrLugjUB8");
    expect(tg?.screenshots).toHaveLength(3);

    for (const shot of tg?.screenshots ?? []) {
      const fullPath = path.join(process.cwd(), "public", shot.src.replace(/^\/+/, ""));
      const stat = await fs.stat(fullPath);
      expect(stat.size).toBeGreaterThan(10_000);
    }

    // Ensure explicit non-claims prevent misleading assertions
    const nonClaimsJoined = (tg?.nonClaims ?? []).join(" ").toLowerCase();
    expect(nonClaimsJoined).toContain("lock funds");
    expect(nonClaimsJoined).toContain("execute transactions");
    expect(nonClaimsJoined).toContain("paying customers");
    expect(nonClaimsJoined).toContain("pending");
    expect(tg?.competition?.organizer).toBe("CoinGecko API & Superteam");
  });

  it("includes THE GLASS BETWEEN with verified Track C production milestones and honest pre-publish boundary", async () => {
    const glass = await getProjectBySlug("the-glass-between");
    expect(glass).not.toBeNull();
    expect(glass?.name).toBe("THE GLASS BETWEEN");
    expect(glass?.status).toBe("In Development");
    expect(glass?.competition?.name).toBe("Raenest Global Bounty");
    expect(glass?.competition?.track).toBe("Track C — Animation");
    const nonClaims = (glass?.nonClaims ?? []).join(" ").toLowerCase();
    expect(nonClaims).toContain("not yet publicly posted or submitted");
    expect(nonClaims).toContain("bounty award");
  });

  it("includes VELO in honest In Development Sandbox MVP status without invented live-money claims", async () => {
    const velo = await getProjectBySlug("velo");
    expect(velo).not.toBeNull();
    expect(velo?.name).toBe("VELO");
    expect(velo?.tagline).toBe("Own the Art. Shape the Culture.");
    expect(velo?.status).toBe("In Development");
    const nonClaims = (velo?.nonClaims ?? []).join(" ").toLowerCase();
    expect(nonClaims).toContain("live-money platform");
    expect(nonClaims).toContain("copyright");
    expect(nonClaims).toContain("crypto tokens");
  });

  it("rejects unsafe screenshot paths or javascript URLs in schema validation", () => {
    const invalid = projectSchema.safeParse({
      slug: "bad-project",
      name: "Bad Project",
      tagline: "Invalid URL test",
      summary: "Summary with enough characters to test URL safety validation.",
      categories: ["Software"],
      status: "Research",
      statusDetail: "Research",
      publicationStatus: "draft",
      releaseDate: "2026-12-03",
      links: {
        liveApp: "javascript:alert(1)",
      },
      problem: "A problem statement with more than thirty characters.",
      targetUsers: ["Developers"],
      solution: ["A valid solution statement for testing."],
      simulationBoundaryNotice: "Explicit boundary notice for schema validation.",
      screenshots: [
        {
          id: "bad",
          src: "/images/../../../etc/passwd.jpg",
          alt: "Traversal test alt text",
          stageLabel: "Test",
          caption: "Caption long enough for validation.",
          dataMode: "simulated-demo",
          width: 100,
          height: 100,
        },
      ],
      architecture: {
        overview: "Overview text long enough for schema.",
        layers: [{ layer: "Core", components: ["App"], boundaryNote: "Boundary note" }],
      },
      technologies: [{ name: "Next.js", role: "Web framework" }],
      timeline: [
        { date: "2026-12-03", milestone: "Start", details: "Details long enough." },
      ],
      verification: {
        summary: "Verification summary text.",
        items: [{ boundary: "Tests", evidence: "Evidence text", status: "pending" }],
      },
      limitations: ["Current limitation text."],
      nonClaims: ["Explicit non-claim text."],
      futurePlans: ["Future plan text."],
    });

    expect(invalid.success).toBe(false);
  });
});

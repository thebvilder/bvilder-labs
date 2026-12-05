import { describe, expect, it } from "vitest";
import {
  getAllExperiments,
  getAllJournalEntries,
  getAllProjects,
  getAllResearch,
} from "@/lib/content";
import {
  experimentSchema,
  journalEntrySchema,
  projectSchema,
  researchArticleSchema,
} from "@/lib/content-schema";
import {
  COLLECTION_META,
  computeTopLevelFieldDiff,
  createDraftTemplate,
  generateJournalId,
  normalizeRecordForSave,
  slugifyTitle,
  validateContentRecord,
} from "@/lib/studio-editor";

describe("Studio Editorial Desk utilities & schema parity", () => {
  it("exposes grammatical singular labels for all four collections", () => {
    expect(COLLECTION_META.projects.newButtonLabel).toBe("New Project");
    expect(COLLECTION_META.research.newButtonLabel).toBe("New Research Article");
    expect(COLLECTION_META.experiments.newButtonLabel).toBe("New Experiment");
    expect(COLLECTION_META.journal.newButtonLabel).toBe("New Journal Entry");
  });

  it("auto-generates clean URL-safe slugs and dated journal IDs", () => {
    expect(slugifyTitle("Deterministic Policy Engine v2!")).toBe(
      "deterministic-policy-engine-v2"
    );
    expect(slugifyTitle("Café & Résumé — Prototype #4")).toBe(
      "cafe-resume-prototype-4"
    );
    expect(slugifyTitle("   ---Hello___World---   ")).toBe("hello-world");

    expect(generateJournalId("Neon Editorial Desk Shipped!", "2026-12-05")).toBe(
      "2026-12-05-neon-editorial-desk-shipped"
    );
    expect(generateJournalId("", "2026-12-05")).toBe("2026-12-05");
  });

  it("reports actionable inline validation errors on empty draft templates", () => {
    for (const col of ["projects", "research", "experiments", "journal"] as const) {
      const blank = createDraftTemplate(col, "2026-12-05");
      const result = validateContentRecord(col, blank);
      expect(result.valid).toBe(false);
      expect(result.issues.length).toBeGreaterThan(2);
    }
  });

  it("normalizes blank optional fields and matches server Zod schemas for experiments", () => {
    const draft = createDraftTemplate("experiments", "2026-12-05");
    draft.title = "Realtime Telemetry Filter";
    draft.slug = slugifyTitle(String(draft.title));
    draft.summary = "Lightweight deterministic telemetry filter verified under synthetic burst loads.";
    draft.hypothesis = "A zero-allocation ring buffer sustains 60 FPS telemetry updates.";
    draft.whatWorks = ["Sustains 60 FPS under 10k events/sec synthetic replay."];
    draft.honestStatusNote = "Tested in local sandbox only; not deployed to production pipelines.";
    draft.technologies = ["TypeScript", "Web Workers"];
    draft.demoUrl = "   ";
    draft.repoUrl = "";
    draft.relatedProjectSlug = "";

    const normalized = normalizeRecordForSave("experiments", draft);
    expect(normalized.demoUrl).toBeUndefined();
    expect(normalized.repoUrl).toBeUndefined();

    const clientCheck = validateContentRecord("experiments", normalized);
    expect(clientCheck.valid).toBe(true);
    expect(() => experimentSchema.parse(normalized)).not.toThrow();
  });

  it("normalizes and matches server Zod schemas for journal entries", () => {
    const draft = createDraftTemplate("journal", "2026-12-05");
    draft.title = "Editorial Desk Structured Forms Released";
    draft.id = generateJournalId(String(draft.title), "2026-12-05");
    draft.summary = "Replaced default raw JSON editing with structured forms, auto-slugs, and unsaved guards.";
    draft.highlights = ["Added structured forms for all 4 collections.", "Kept optional Advanced JSON mode."];
    draft.links = [
      { label: "", url: "" },
      { label: "Editorial Desk", url: "/studio" },
    ];

    const normalized = normalizeRecordForSave("journal", draft);
    expect((normalized.links as unknown[]).length).toBe(1);
    expect(validateContentRecord("journal", normalized).valid).toBe(true);
    expect(() => journalEntrySchema.parse(normalized)).not.toThrow();
  });

  it("normalizes and matches server Zod schemas for research articles", () => {
    const draft = createDraftTemplate("research", "2026-12-05");
    draft.title = "Bounded Concurrency in Neon Editorial Writes";
    draft.slug = slugifyTitle(String(draft.title));
    draft.subtitle = "Evaluating single-statement CTE optimistic locking in serverless PostgreSQL.";
    draft.abstract = "This technical investigation documents single-statement transactional revision recording under concurrent writes.";
    draft.sections = [
      {
        heading: "Optimistic Concurrency",
        paragraphs: [
          "Single-statement CTEs eliminate lost updates by validating expectedVersion atomically before inserting the audit revision.",
        ],
      },
    ];
    draft.references = [
      {
        label: "PostgreSQL CTE Documentation",
        url: "https://www.postgresql.org/docs/current/queries-with.html",
        note: "Primary reference on data-modifying CTE atomicity.",
      },
    ];

    const normalized = normalizeRecordForSave("research", draft);
    expect(validateContentRecord("research", normalized).valid).toBe(true);
    expect(() => researchArticleSchema.parse(normalized)).not.toThrow();
  });

  it("normalizes and matches server Zod schemas for projects", () => {
    const draft = createDraftTemplate("projects", "2026-12-05");
    draft.name = "Signal Workbench";
    draft.slug = slugifyTitle(String(draft.name));
    draft.tagline = "Deterministic policy verification workbench.";
    draft.summary = "Internal verification workbench for testing deterministic state transitions across policy pipelines.";
    draft.problem = "Policy engines often drift between staging and production without reproducible trace replay.";
    draft.targetUsers = ["Security and platform engineers"];
    draft.solution = ["Captures deterministic execution traces and validates invariants before deployment."];
    draft.simulationBoundaryNotice = "All current runs operate against recorded synthetic fixtures; live connectors are out of scope.";
    draft.architecture = {
      overview: "Two-layer TypeScript verification engine isolating trace capture from rule evaluation.",
      layers: [
        {
          layer: "1. Trace Evaluator",
          components: ["Rule AST compiler", "Replay runner"],
          boundaryNote: "Executes pure functions with zero outbound network access.",
        },
      ],
    };
    draft.technologies = [{ name: "TypeScript", role: "Deterministic evaluator core" }];
    draft.timeline = [
      {
        date: "2026-12-05",
        milestone: "Prototype Verified",
        details: "Completed initial deterministic replay harness and unit suite.",
      },
    ];
    draft.verification = {
      summary: "Verified via automated Vitest replay checks across 50 synthetic fixtures.",
      items: [
        {
          boundary: "Replay engine",
          evidence: "50/50 fixtures passed locally.",
          status: "verified",
          evidenceUrl: "",
        },
      ],
    };
    draft.limitations = ["Currently operates only on offline JSON fixtures."];
    draft.nonClaims = ["Does not connect to live banking or production brokerage APIs."];
    draft.futurePlans = ["Add CLI diff viewer for failed policy assertions."];
    draft.links = { liveApp: "", github: "https://github.com/thebvilder" };
    draft.competition = { name: "", track: "" };

    const normalized = normalizeRecordForSave("projects", draft);
    expect(normalized.competition).toBeUndefined();
    expect(validateContentRecord("projects", normalized).valid).toBe(true);
    expect(() => projectSchema.parse(normalized)).not.toThrow();
  });

  it("validates every existing repository content record with zero false positives", async () => {
    const [projects, research, experiments, journal] = await Promise.all([
      getAllProjects({ includeDrafts: true }),
      getAllResearch({ includeDrafts: true }),
      getAllExperiments({ includeDrafts: true }),
      getAllJournalEntries({ includeDrafts: true }),
    ]);

    for (const p of projects) {
      const check = validateContentRecord("projects", p as unknown as Record<string, unknown>);
      expect(check.issues, `project ${p.slug}`).toEqual([]);
    }
    for (const r of research) {
      const check = validateContentRecord("research", r as unknown as Record<string, unknown>);
      expect(check.issues, `research ${r.slug}`).toEqual([]);
    }
    for (const e of experiments) {
      const check = validateContentRecord("experiments", e as unknown as Record<string, unknown>);
      expect(check.issues, `experiment ${e.slug}`).toEqual([]);
    }
    for (const j of journal) {
      const check = validateContentRecord("journal", j as unknown as Record<string, unknown>);
      expect(check.issues, `journal ${j.id}`).toEqual([]);
    }
  });

  it("computes top-level field diffs cleanly", () => {
    const diffs = computeTopLevelFieldDiff(
      { title: "Old", summary: "Same", legacy: true },
      { title: "New", summary: "Same", status: "draft" }
    );
    expect(diffs.map((d) => `${d.field}:${d.status}`)).toEqual([
      "legacy:removed",
      "status:added",
      "title:changed",
    ]);
  });
});

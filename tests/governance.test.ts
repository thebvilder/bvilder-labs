import fs from "fs/promises";
import path from "path";
import { describe, expect, it } from "vitest";
import { z } from "zod";

const ROOT = process.cwd();

const projectStateSchema = z.object({
  schemaVersion: z.string().min(1),
  updatedAt: z.string().min(10),
  studio: z.literal("BVILDER LABS"),
  repository: z.string().min(3),
  visibility: z.enum(["private", "public"]),
  branches: z.object({
    production: z.object({
      name: z.string(),
      commit: z.string(),
      deploymentUrl: z.string().url(),
      status: z.string(),
    }),
    staging: z.object({
      name: z.string(),
      prNumber: z.number().int().positive(),
      deploymentUrl: z.string().url(),
      status: z.string(),
    }),
  }),
  knownRisks: z.array(
    z.object({
      id: z.string().min(1),
      severity: z.enum(["high", "medium", "low"]),
      summary: z.string().min(10),
    })
  ),
  requiredFounderIntervention: z.array(z.string().min(5)),
  nextExecutableAction: z.string().min(10),
});

const taskQueueSchema = z.object({
  schemaVersion: z.string().min(1),
  updatedAt: z.string().min(10),
  tasks: z
    .array(
      z.object({
        id: z.string().regex(/^TASK-\d{3}$/),
        priority: z.enum(["P0", "P1", "P2"]),
        title: z.string().min(5),
        owner: z.enum(["antigravity", "chatgpt", "founder"]),
        branch: z.string().min(1),
        status: z.enum([
          "completed",
          "in_progress",
          "ready_for_review",
          "blocked_founder_auth",
          "awaiting_approval",
          "pending",
        ]),
      })
    )
    .min(1),
});

const studioRegistrySchema = z.object({
  schemaVersion: z.string().min(1),
  updatedAt: z.string().min(10),
  studio: z.literal("BVILDER LABS"),
  governancePolicy: z.object({
    strictProjectIsolation: z.literal(true),
    sharedCredentialsPermitted: z.literal(false),
    privacyBoundary: z.string().min(10),
  }),
  projects: z
    .array(
      z.object({
        id: z.string().regex(/^[a-z0-9-]+$/),
        name: z.string().min(2),
        priority: z.enum(["P0", "P1", "P2"]),
        stage: z.enum([
          "research",
          "concept",
          "prototype",
          "sandbox-mvp",
          "submitted-competition-entry",
          "hackathon-preview",
          "shipped-preview",
          "production",
        ]),
        repository: z.string().nullable(),
        repositoryStatus: z.string().min(3),
        coordinationIntegrated: z.boolean(),
        releaseEvidence: z.string().min(10),
        founderBlockers: z.array(z.string().min(5)),
      })
    )
    .min(4),
});

const SECRET_LEAK_PATTERNS = [
  /ghp_[A-Za-z0-9]{20,}/,
  /gho_[A-Za-z0-9]{20,}/,
  /github_pat_[A-Za-z0-9_]{20,}/,
  /postgresql:\/\/[^:\s]+:[^@\s]+@/,
  /STUDIO_SESSION_SECRET=[A-Fa-f0-9]{32,}/,
  /GITHUB_CLIENT_SECRET=[A-Za-z0-9]{20,}/,
];

describe("Studio shared coordination governance", () => {
  it("validates PROJECT_STATE.json, TASK_QUEUE.json, and STUDIO_REGISTRY.json schemas", async () => {
    const stateRaw = await fs.readFile(path.join(ROOT, "PROJECT_STATE.json"), "utf8");
    const queueRaw = await fs.readFile(path.join(ROOT, "TASK_QUEUE.json"), "utf8");
    const registryRaw = await fs.readFile(
      path.join(ROOT, "STUDIO_REGISTRY.json"),
      "utf8"
    );

    expect(() => projectStateSchema.parse(JSON.parse(stateRaw))).not.toThrow();
    expect(() => taskQueueSchema.parse(JSON.parse(queueRaw))).not.toThrow();
    expect(() => studioRegistrySchema.parse(JSON.parse(registryRaw))).not.toThrow();
  });

  it("ensures coordination files exist and contain zero leaked credentials", async () => {
    const files = [
      "AGENTS.md",
      "DECISIONS.md",
      "PROJECT_STATE.json",
      "TASK_QUEUE.json",
      "STUDIO_REGISTRY.json",
      "ENGINEERING_STANDARDS.md",
    ];

    for (const file of files) {
      const content = await fs.readFile(path.join(ROOT, file), "utf8");
      expect(content.trim().length, `${file} should not be empty`).toBeGreaterThan(100);
      for (const pattern of SECRET_LEAK_PATTERNS) {
        expect(pattern.test(content), `Potential secret leak in ${file}`).toBe(false);
      }
    }
  });
});

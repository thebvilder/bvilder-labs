import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OAUTH_STATE_COOKIE,
  SESSION_TTL_MS,
  STUDIO_SESSION_COOKIE,
} from "@/lib/auth-config";
import { BUNDLED_GIT_BASELINE } from "@/lib/git-baseline";
import { clearRateLimitBuckets } from "@/lib/rate-limit";
import { signSessionToken } from "@/lib/security";

interface MockContentRow {
  collection: string;
  item_id: string;
  publication_status: "draft" | "published";
  version: number;
  payload: unknown;
  content_sha256: string;
  source: "git-seed" | "studio";
  updated_by: string;
  created_at: string;
  updated_at: string;
}

interface MockRevisionRow {
  id: number;
  collection: string;
  item_id: string;
  version: number;
  action: string;
  publication_status: "draft" | "published";
  payload: unknown;
  content_sha256: string;
  actor_login: string;
  summary: string | null;
  restored_from_version: number | null;
  created_at: string;
}

const mockContactInserts: Array<{ values: unknown[] }> = [];
const mockContentStore = new Map<string, MockContentRow>();
const mockRevisionsStore: MockRevisionRow[] = [];
let mockRevisionSeq = 1;
let mockDbShouldThrow = false;

vi.mock("@neondatabase/serverless", () => ({
  neon: vi.fn(() => {
    return async (strings: TemplateStringsArray, ...values: unknown[]) => {
      if (mockDbShouldThrow) {
        throw new Error("Simulated Neon PostgreSQL outage");
      }

      const sqlText = strings.join(" ").replace(/\s+/g, " ").trim();

      if (sqlText.includes("INSERT INTO contact_inquiries")) {
        mockContactInserts.push({ values });
        return [];
      }

      if (sqlText.startsWith("SELECT collection, item_id, publication_status")) {
        const filterCol = values[0] ? String(values[0]) : null;
        return Array.from(mockContentStore.values()).filter(
          (r) => !filterCol || r.collection === filterCol
        );
      }

      if (sqlText.startsWith("SELECT version, publication_status, source FROM studio_content")) {
        const key = `${String(values[0])}:${String(values[1])}`;
        const row = mockContentStore.get(key);
        return row
          ? [
              {
                version: row.version,
                publication_status: row.publication_status,
                source: row.source,
              },
            ]
          : [];
      }

      if (sqlText.includes("'git-seed', 'Initial immutable Git baseline seed'")) {
        const [collection, itemId, pubStatus, serialized, sha256] = values as [
          string,
          string,
          "draft" | "published",
          string,
          string,
        ];
        const key = `${collection}:${itemId}`;
        if (mockContentStore.has(key)) return [];
        const now = new Date().toISOString();
        const payload = JSON.parse(serialized);
        mockContentStore.set(key, {
          collection,
          item_id: itemId,
          publication_status: pubStatus,
          version: 1,
          payload,
          content_sha256: sha256,
          source: "git-seed",
          updated_by: "git-seed",
          created_at: now,
          updated_at: now,
        });
        mockRevisionsStore.push({
          id: mockRevisionSeq++,
          collection,
          item_id: itemId,
          version: 1,
          action: "seed",
          publication_status: pubStatus,
          payload,
          content_sha256: sha256,
          actor_login: "git-seed",
          summary: "Initial immutable Git baseline seed",
          restored_from_version: null,
          created_at: now,
        });
        return [{ version: 1 }];
      }

      if (sqlText.startsWith("WITH ins AS ( INSERT INTO studio_content")) {
        const [collection, itemId, pubStatus, serialized, sha256, actor, action, revActor, summary] =
          values as [
            string,
            string,
            "draft" | "published",
            string,
            string,
            string,
            string,
            string,
            string,
          ];
        const key = `${collection}:${itemId}`;
        if (mockContentStore.has(key)) return [];
        const now = new Date().toISOString();
        const payload = JSON.parse(serialized);
        mockContentStore.set(key, {
          collection,
          item_id: itemId,
          publication_status: pubStatus,
          version: 1,
          payload,
          content_sha256: sha256,
          source: "studio",
          updated_by: actor,
          created_at: now,
          updated_at: now,
        });
        const id = mockRevisionSeq++;
        mockRevisionsStore.push({
          id,
          collection,
          item_id: itemId,
          version: 1,
          action,
          publication_status: pubStatus,
          payload,
          content_sha256: sha256,
          actor_login: revActor,
          summary,
          restored_from_version: null,
          created_at: now,
        });
        return [{ id, version: 1 }];
      }

      if (sqlText.includes("'restore',")) {
        const [
          pubStatus,
          serialized,
          sha256,
          actor,
          collection,
          itemId,
          expectedVersion,
          revActor,
          summary,
          targetVersion,
        ] = values as [
          "draft" | "published",
          string,
          string,
          string,
          string,
          string,
          number,
          string,
          string,
          number,
        ];
        const key = `${collection}:${itemId}`;
        const existing = mockContentStore.get(key);
        if (!existing || existing.version !== expectedVersion) return [];
        const now = new Date().toISOString();
        const nextVersion = existing.version + 1;
        const payload = JSON.parse(serialized);
        mockContentStore.set(key, {
          ...existing,
          publication_status: pubStatus,
          version: nextVersion,
          payload,
          content_sha256: sha256,
          source: "studio",
          updated_by: actor,
          updated_at: now,
        });
        const id = mockRevisionSeq++;
        mockRevisionsStore.push({
          id,
          collection,
          item_id: itemId,
          version: nextVersion,
          action: "restore",
          publication_status: pubStatus,
          payload,
          content_sha256: sha256,
          actor_login: revActor,
          summary,
          restored_from_version: targetVersion,
          created_at: now,
        });
        return [{ id, version: nextVersion }];
      }

      if (sqlText.startsWith("WITH upd AS ( UPDATE studio_content")) {
        const [
          pubStatus,
          serialized,
          sha256,
          actor,
          collection,
          itemId,
          expectedVersion,
          action,
          revActor,
          summary,
        ] = values as [
          "draft" | "published",
          string,
          string,
          string,
          string,
          string,
          number,
          string,
          string,
          string,
        ];
        const key = `${collection}:${itemId}`;
        const existing = mockContentStore.get(key);
        if (!existing || existing.version !== expectedVersion) return [];
        const now = new Date().toISOString();
        const nextVersion = existing.version + 1;
        const payload = JSON.parse(serialized);
        mockContentStore.set(key, {
          ...existing,
          publication_status: pubStatus,
          version: nextVersion,
          payload,
          content_sha256: sha256,
          source: "studio",
          updated_by: actor,
          updated_at: now,
        });
        const id = mockRevisionSeq++;
        mockRevisionsStore.push({
          id,
          collection,
          item_id: itemId,
          version: nextVersion,
          action,
          publication_status: pubStatus,
          payload,
          content_sha256: sha256,
          actor_login: revActor,
          summary,
          restored_from_version: null,
          created_at: now,
        });
        return [{ id, version: nextVersion }];
      }

      if (sqlText.startsWith("SELECT id, collection, item_id, version, action")) {
        const [collection, itemId, limit] = values as [string, string, number];
        return mockRevisionsStore
          .filter((r) => r.collection === collection && r.item_id === itemId)
          .sort((a, b) => b.version - a.version || b.id - a.id)
          .slice(0, limit);
      }

      if (sqlText.startsWith("SELECT version, payload, publication_status FROM studio_content_revisions")) {
        const [collection, itemId, targetVersion] = values as [string, string, number];
        const match = mockRevisionsStore
          .filter(
            (r) =>
              r.collection === collection &&
              r.item_id === itemId &&
              r.version === targetVersion
          )
          .sort((a, b) => b.id - a.id)[0];
        return match
          ? [
              {
                version: match.version,
                payload: match.payload,
                publication_status: match.publication_status,
              },
            ]
          : [];
      }

      if (sqlText.startsWith("WITH del AS ( DELETE FROM studio_content")) {
        const [collection, itemId, expectedVersion, actor, summary] = values as [
          string,
          string,
          number,
          string,
          string,
        ];
        const key = `${collection}:${itemId}`;
        const existing = mockContentStore.get(key);
        if (
          !existing ||
          existing.publication_status !== "draft" ||
          existing.version !== expectedVersion
        ) {
          return [];
        }
        mockContentStore.delete(key);
        const id = mockRevisionSeq++;
        const nextVersion = existing.version + 1;
        mockRevisionsStore.push({
          id,
          collection,
          item_id: itemId,
          version: nextVersion,
          action: "delete_draft",
          publication_status: "draft",
          payload: existing.payload,
          content_sha256: existing.content_sha256,
          actor_login: actor,
          summary,
          restored_from_version: null,
          created_at: new Date().toISOString(),
        });
        return [{ id, version: nextVersion }];
      }

      return [];
    };
  }),
}));

import {
  getAllExperiments,
  getAllJournalEntries,
  getAllProjects,
  getAllResearch,
  getStudioCollections,
  saveContentItem,
} from "@/lib/content";
import {
  experimentSchema,
  journalEntrySchema,
  parseExperimentFast,
  parseJournalEntryFast,
  parseProjectFast,
  parseResearchArticleFast,
  projectSchema,
  researchArticleSchema,
} from "@/lib/content-schema";
import worker from "../worker/index";

const ROOT = process.cwd();

function seedCompleteBaselineIntoMockDb() {
  const now = new Date().toISOString();
  const entries: Array<{ collection: string; itemId: string; payload: Record<string, unknown> }> = [
    ...BUNDLED_GIT_BASELINE.projects.map((p) => {
      const rec = p as Record<string, unknown>;
      return { collection: "projects", itemId: String(rec.slug), payload: rec };
    }),
    ...BUNDLED_GIT_BASELINE.research.map((r) => {
      const rec = r as Record<string, unknown>;
      return { collection: "research", itemId: String(rec.slug), payload: rec };
    }),
    ...BUNDLED_GIT_BASELINE.experiments.map((e) => {
      const rec = e as Record<string, unknown>;
      return { collection: "experiments", itemId: String(rec.slug), payload: rec };
    }),
    ...BUNDLED_GIT_BASELINE.journal.map((j) => {
      const rec = j as Record<string, unknown>;
      return { collection: "journal", itemId: String(rec.id), payload: rec };
    }),
  ];

  for (const entry of entries) {
    mockContentStore.set(`${entry.collection}:${entry.itemId}`, {
      collection: entry.collection,
      item_id: entry.itemId,
      publication_status: (entry.payload.publicationStatus as "draft" | "published") ?? "published",
      version: 1,
      payload: entry.payload,
      content_sha256: "baseline-sha",
      source: "git-seed",
      updated_by: "git-seed",
      created_at: now,
      updated_at: now,
    });
  }

  return entries.length;
}

function createMinimalValidExport(dirPath: string, marker = "v1") {
  fs.mkdirSync(path.join(dirPath, "_next", "static", "chunks"), { recursive: true });
  const files: Record<string, string> = {
    "index.html": `<!doctype html><html><body>Home ${marker}</body></html>`,
    "404.html": `<!doctype html><html><body>Not Found ${marker}</body></html>`,
    "_headers": "/*\n  X-Frame-Options: DENY\n",
    "robots.txt": "User-agent: *\nAllow: /\n",
    "sitemap.xml": "<urlset></urlset>\n",
    "projects.html": `<html><body>Projects ${marker}</body></html>`,
    "research.html": `<html><body>Research ${marker}</body></html>`,
    "experiments.html": `<html><body>Experiments ${marker}</body></html>`,
    "journal.html": `<html><body>Journal ${marker}</body></html>`,
    "about.html": `<html><body>About ${marker}</body></html>`,
    "contact.html": `<html><body>Contact ${marker}</body></html>`,
    "studio.html": `<html><body>Studio ${marker}</body></html>`,
    "_next/static/chunks/app-main.js": `console.log("bvilder-${marker}");`,
  };
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dirPath, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, "utf8");
  }
}

function extractSetCookies(res: Response): string[] {
  const headersWithGetSetCookie = res.headers as Headers & {
    getSetCookie?: () => string[];
  };
  if (typeof headersWithGetSetCookie.getSetCookie === "function") {
    return headersWithGetSetCookie.getSetCookie();
  }
  const single = res.headers.get("set-cookie");
  return single ? [single] : [];
}

describe("Cloudflare P0 release hardening", () => {
  const savedEnv = { ...process.env };
  const tempDirs: string[] = [];

  beforeEach(() => {
    clearRateLimitBuckets();
    mockContactInserts.length = 0;
    mockContentStore.clear();
    mockRevisionsStore.length = 0;
    mockRevisionSeq = 1;
    mockDbShouldThrow = false;
    delete process.env.STRICT_PUBLISHED_CONTENT;
    delete process.env.DATABASE_URL;
    delete process.env.CLOUDFLARE_WORKERS;
    delete process.env.VERCEL;
    delete process.env.GITHUB_CLIENT_ID;
    delete process.env.GITHUB_CLIENT_SECRET;
    delete process.env.STUDIO_SESSION_SECRET;
    process.env.OWNER_GITHUB_LOGIN = "thebvilder";
    process.env.NEXT_PUBLIC_SITE_URL = "https://bvilderlabs.com";
  });

  afterEach(() => {
    vi.restoreAllMocks();
    for (const key of Object.keys(process.env)) {
      if (!(key in savedEnv)) {
        delete process.env[key];
      }
    }
    Object.assign(process.env, savedEnv);
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  describe("1. Config separation, artifact provenance & target-lock verifier", () => {
    it("enforces production vs evaluation worker separation and disabled workers_dev/preview_urls in wrangler.jsonc", async () => {
      const lib = await import("../scripts/cloudflare-artifact-lib.mjs");
      const config = lib.loadWranglerConfig(ROOT);
      const check = lib.validateWranglerConfig(config);

      expect(check.ok).toBe(true);
      expect(check.errors).toEqual([]);
      expect(config.name).toBe("bvilder-labs");
      expect(config.workers_dev).toBe(false);
      expect(config.preview_urls).toBe(false);
      expect(config.vars?.EVAL_GATE_ENABLED).toBe("false");
      expect(config.vars?.STUDIO_ADMIN_ENABLED).toBe("false");
      expect(config.assets?.run_worker_first).toEqual(["/api/*", "/studio", "/studio/*"]);

      expect(config.env?.evaluation?.name).toBe("bvilder-labs-static-api");
      expect(config.env?.evaluation?.workers_dev).toBe(true);
      expect(config.env?.evaluation?.preview_urls).toBe(false);
      expect(config.env?.evaluation?.vars?.EVAL_GATE_ENABLED).toBe("true");
      expect(config.env?.evaluation?.vars?.STUDIO_ADMIN_ENABLED).toBe("true");
      expect(config.name).not.toBe(config.env?.evaluation?.name);
    });

    it("fails closed on evaluation/production target mismatch, non-strict production artifact, and tampered out/ hash", async () => {
      const lib = await import("../scripts/cloudflare-artifact-lib.mjs");
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bvl-target-lock-"));
      tempDirs.push(tmpRoot);

      fs.copyFileSync(
        path.join(ROOT, "wrangler.jsonc"),
        path.join(tmpRoot, "wrangler.jsonc")
      );
      const outDir = path.join(tmpRoot, "out");
      const provPath = path.join(tmpRoot, ".cloudflare-build", "provenance.json");
      createMinimalValidExport(outDir, "eval-build");

      // Evaluation build provenance
      const evalProv = lib.createArtifactProvenance({
        root: tmpRoot,
        outDir,
        target: "evaluation",
        strictPublishedContent: false,
      });
      lib.writeArtifactProvenance(evalProv, provPath);

      // PASS on matching evaluation target via CLI
      const evalCli = spawnSync(
        process.execPath,
        [
          path.join(ROOT, "scripts", "verify-deploy-target.mjs"),
          "--target=evaluation",
          `--root=${tmpRoot}`,
        ],
        { encoding: "utf8" }
      );
      expect(evalCli.status).toBe(0);

      // FAIL on mismatched production target via CLI
      const evalAsProdCli = spawnSync(
        process.execPath,
        [
          path.join(ROOT, "scripts", "verify-deploy-target.mjs"),
          "--target=production",
          `--root=${tmpRoot}`,
        ],
        { encoding: "utf8" }
      );
      expect(evalAsProdCli.status).toBe(1);
      expect(evalAsProdCli.stderr).toContain("Build/deploy target mismatch");

      // Production provenance with strictPublishedContent === true
      const prodProv = lib.createArtifactProvenance({
        root: tmpRoot,
        outDir,
        target: "production",
        strictPublishedContent: true,
      });
      lib.writeArtifactProvenance(prodProv, provPath);

      expect(
        lib.verifyDeployTarget({
          root: tmpRoot,
          requestedTarget: "production",
          outDir,
          provenancePath: provPath,
        }).ok
      ).toBe(true);

      // Reject production artifact deployed to evaluation
      const prodAsEval = lib.verifyDeployTarget({
        root: tmpRoot,
        requestedTarget: "evaluation",
        outDir,
        provenancePath: provPath,
      });
      expect(prodAsEval.ok).toBe(false);
      expect(prodAsEval.errors.join(" ")).toContain("Build/deploy target mismatch");

      // Reject production artifact lacking strictPublishedContent === true
      lib.writeArtifactProvenance({ ...prodProv, strictPublishedContent: false }, provPath);
      const nonStrictProd = lib.verifyDeployTarget({
        root: tmpRoot,
        requestedTarget: "production",
        outDir,
        provenancePath: provPath,
      });
      expect(nonStrictProd.ok).toBe(false);
      expect(nonStrictProd.errors.join(" ")).toContain("strictPublishedContent === true");

      // Restore valid prod provenance, then tamper with 1 byte in out/index.html
      lib.writeArtifactProvenance(prodProv, provPath);
      fs.appendFileSync(path.join(outDir, "index.html"), "<!-- tampered -->", "utf8");
      const tampered = lib.verifyDeployTarget({
        root: tmpRoot,
        requestedTarget: "production",
        outDir,
        provenancePath: provPath,
      });
      expect(tampered.ok).toBe(false);
      expect(tampered.errors.join(" ")).toContain("Artifact integrity mismatch");
    });

    it("supports atomic staging, swap, failure preservation, and verified rollback", async () => {
      const lib = await import("../scripts/cloudflare-artifact-lib.mjs");
      const atomic = await import("../scripts/atomic-static-publish.mjs");
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bvl-atomic-"));
      tempDirs.push(tmpRoot);
      fs.copyFileSync(
        path.join(ROOT, "wrangler.jsonc"),
        path.join(tmpRoot, "wrangler.jsonc")
      );

      const srcV1 = path.join(tmpRoot, "src-v1");
      const srcV2 = path.join(tmpRoot, "src-v2");
      const srcBroken = path.join(tmpRoot, "src-broken");
      createMinimalValidExport(srcV1, "release-v1");
      createMinimalValidExport(srcV2, "release-v2");
      createMinimalValidExport(srcBroken, "release-broken");
      fs.rmSync(path.join(srcBroken, "sitemap.xml"));

      const defaultProvPath = path.join(tmpRoot, ".cloudflare-build", "provenance.json");
      const provV2Path = path.join(tmpRoot, ".cloudflare-build", "provenance.v2.json");
      const provBrokenPath = path.join(tmpRoot, ".cloudflare-build", "provenance.broken.json");

      lib.writeArtifactProvenance(
        lib.createArtifactProvenance({
          root: tmpRoot,
          outDir: srcV1,
          target: "evaluation",
          strictPublishedContent: false,
        }),
        defaultProvPath
      );
      lib.writeArtifactProvenance(
        lib.createArtifactProvenance({
          root: tmpRoot,
          outDir: srcV2,
          target: "evaluation",
          strictPublishedContent: false,
        }),
        provV2Path
      );
      lib.writeArtifactProvenance(
        lib.createArtifactProvenance({
          root: tmpRoot,
          outDir: srcBroken,
          target: "evaluation",
          strictPublishedContent: false,
        }),
        provBrokenPath
      );

      // Publish v1 using default verified evaluation provenance
      const pub1 = atomic.atomicStaticPublish({
        root: tmpRoot,
        target: "evaluation",
        sourceDir: srcV1,
      });
      expect(pub1.status).toBe("ok");
      expect(pub1.target).toBe("evaluation");
      expect(pub1.strictPublishedContent).toBe(false);
      expect(fs.readFileSync(path.join(tmpRoot, "out", "index.html"), "utf8")).toContain(
        "release-v1"
      );

      // Attempt broken publish -> must fail completeness check and preserve v1 untouched
      expect(() =>
        atomic.atomicStaticPublish({
          root: tmpRoot,
          target: "evaluation",
          sourceDir: srcBroken,
          sourceProvenancePath: provBrokenPath,
        })
      ).toThrow(/Missing or empty required static asset: sitemap\.xml/);
      expect(fs.readFileSync(path.join(tmpRoot, "out", "index.html"), "utf8")).toContain(
        "release-v1"
      );

      // Publish v2 -> swaps v1 into .out-previous and v2 into out
      const pub2 = atomic.atomicStaticPublish({
        root: tmpRoot,
        target: "evaluation",
        sourceDir: srcV2,
        sourceProvenancePath: provV2Path,
      });
      expect(pub2.status).toBe("ok");
      expect(pub2.previousBackupAvailable).toBe(true);
      expect(pub2.manifestSha256).not.toBe(pub1.manifestSha256);
      expect(fs.readFileSync(path.join(tmpRoot, "out", "index.html"), "utf8")).toContain(
        "release-v2"
      );

      // Rollback with mismatched expectedTarget -> must fail closed and leave v2 untouched
      expect(() =>
        atomic.rollbackStaticPublish({ root: tmpRoot, expectedTarget: "production" })
      ).toThrow(/Build\/deploy target mismatch/);
      expect(fs.readFileSync(path.join(tmpRoot, "out", "index.html"), "utf8")).toContain(
        "release-v2"
      );

      // Rollback with matching expectedTarget -> restores v1 + v1 provenance atomically
      const rb = atomic.rollbackStaticPublish({
        root: tmpRoot,
        expectedTarget: "evaluation",
      });
      expect(rb.status).toBe("ok");
      expect(rb.action).toBe("rollback");
      expect(rb.target).toBe("evaluation");
      expect(rb.manifestSha256).toBe(pub1.manifestSha256);
      expect(fs.readFileSync(path.join(tmpRoot, "out", "index.html"), "utf8")).toContain(
        "release-v1"
      );
    });

    it("forbids --source-dir on production atomic publish both without and with DATABASE_URL", async () => {
      const atomic = await import("../scripts/atomic-static-publish.mjs");
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bvl-prod-no-srcdir-"));
      tempDirs.push(tmpRoot);
      fs.copyFileSync(
        path.join(ROOT, "wrangler.jsonc"),
        path.join(tmpRoot, "wrangler.jsonc")
      );

      const srcDir = path.join(tmpRoot, "unverified-src");
      createMinimalValidExport(srcDir, "forged-prod");

      // Fails closed when DATABASE_URL is unset
      delete process.env.DATABASE_URL;
      expect(() =>
        atomic.atomicStaticPublish({
          root: tmpRoot,
          target: "production",
          sourceDir: srcDir,
        })
      ).toThrow(/Production atomic publish forbids --source-dir/);

      // Fails closed even when DATABASE_URL IS set
      process.env.DATABASE_URL =
        "postgresql://bvilder_app_runtime:test@ep-test.neon.tech/neondb";
      expect(() =>
        atomic.atomicStaticPublish({
          root: tmpRoot,
          target: "production",
          sourceDir: srcDir,
          strictPublishedContent: true,
        })
      ).toThrow(/Production atomic publish forbids --source-dir/);

      // Fresh production publish still unconditionally requires DATABASE_URL
      delete process.env.DATABASE_URL;
      expect(() =>
        atomic.atomicStaticPublish({
          root: tmpRoot,
          target: "production",
        })
      ).toThrow(/Production atomic publish requires DATABASE_URL/);
    });

    it("CLI --target=production --source-dir exits non-zero (1) and leaves live out/ and provenance untouched", async () => {
      const lib = await import("../scripts/cloudflare-artifact-lib.mjs");
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bvl-prod-cli-block-"));
      tempDirs.push(tmpRoot);
      fs.copyFileSync(
        path.join(ROOT, "wrangler.jsonc"),
        path.join(tmpRoot, "wrangler.jsonc")
      );

      const liveOut = path.join(tmpRoot, "out");
      const liveProvPath = path.join(tmpRoot, ".cloudflare-build", "provenance.json");
      createMinimalValidExport(liveOut, "live-prod-v1");
      lib.writeArtifactProvenance(
        lib.createArtifactProvenance({
          root: tmpRoot,
          outDir: liveOut,
          target: "production",
          strictPublishedContent: true,
        }),
        liveProvPath
      );

      const originalIndex = fs.readFileSync(path.join(liveOut, "index.html"), "utf8");
      const originalProv = fs.readFileSync(liveProvPath, "utf8");

      const forgedSrc = path.join(tmpRoot, "forged-src");
      createMinimalValidExport(forgedSrc, "forged-bypass");

      const cliRes = spawnSync(
        process.execPath,
        [
          path.join(ROOT, "scripts", "atomic-static-publish.mjs"),
          "--target=production",
          `--root=${tmpRoot}`,
          `--source-dir=${forgedSrc}`,
        ],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            DATABASE_URL:
              "postgresql://bvilder_app_runtime:test@ep-test.neon.tech/neondb",
          },
        }
      );

      expect(cliRes.status).toBe(1);
      expect(cliRes.stderr).toContain("Production atomic publish forbids --source-dir");
      expect(fs.readFileSync(path.join(liveOut, "index.html"), "utf8")).toBe(originalIndex);
      expect(fs.readFileSync(liveProvPath, "utf8")).toBe(originalProv);
      expect(
        fs.readdirSync(tmpRoot).filter((entry) => entry.startsWith(".out-staging-"))
      ).toEqual([]);
    });

    it("forbids strictPublishedContent=false on production atomic publish via API and CLI", async () => {
      const atomic = await import("../scripts/atomic-static-publish.mjs");
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bvl-prod-strict-"));
      tempDirs.push(tmpRoot);
      fs.copyFileSync(
        path.join(ROOT, "wrangler.jsonc"),
        path.join(tmpRoot, "wrangler.jsonc")
      );

      process.env.DATABASE_URL =
        "postgresql://bvilder_app_runtime:test@ep-test.neon.tech/neondb";

      expect(() =>
        atomic.atomicStaticPublish({
          root: tmpRoot,
          target: "production",
          strictPublishedContent: false,
        })
      ).toThrow(/Production atomic publish requires STRICT_PUBLISHED_CONTENT=1/);

      const cliRes = spawnSync(
        process.execPath,
        [
          path.join(ROOT, "scripts", "atomic-static-publish.mjs"),
          "--target=production",
          "--strict=0",
          `--root=${tmpRoot}`,
        ],
        {
          encoding: "utf8",
          env: {
            ...process.env,
            DATABASE_URL:
              "postgresql://bvilder_app_runtime:test@ep-test.neon.tech/neondb",
          },
        }
      );

      expect(cliRes.status).toBe(1);
      expect(cliRes.stderr).toContain(
        "Production atomic publish requires STRICT_PUBLISHED_CONTENT=1."
      );
    });

    it("forbids forging strictPublishedContent=true on evaluation --source-dir", async () => {
      const lib = await import("../scripts/cloudflare-artifact-lib.mjs");
      const atomic = await import("../scripts/atomic-static-publish.mjs");
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bvl-eval-strict-"));
      tempDirs.push(tmpRoot);
      fs.copyFileSync(
        path.join(ROOT, "wrangler.jsonc"),
        path.join(tmpRoot, "wrangler.jsonc")
      );

      const evalSrc = path.join(tmpRoot, "eval-src");
      const evalProvPath = path.join(tmpRoot, ".cloudflare-build", "eval-prov.json");
      createMinimalValidExport(evalSrc, "eval-candidate");
      lib.writeArtifactProvenance(
        lib.createArtifactProvenance({
          root: tmpRoot,
          outDir: evalSrc,
          target: "evaluation",
          strictPublishedContent: false,
        }),
        evalProvPath
      );

      expect(() =>
        atomic.atomicStaticPublish({
          root: tmpRoot,
          target: "evaluation",
          sourceDir: evalSrc,
          sourceProvenancePath: evalProvPath,
          strictPublishedContent: true,
        })
      ).toThrow(/Cannot assert strictPublishedContent=true when staging from --source-dir/);

      const cliRes = spawnSync(
        process.execPath,
        [
          path.join(ROOT, "scripts", "atomic-static-publish.mjs"),
          "--target=evaluation",
          "--strict=1",
          `--root=${tmpRoot}`,
          `--source-dir=${evalSrc}`,
          `--source-provenance=${evalProvPath}`,
        ],
        { encoding: "utf8" }
      );
      expect(cliRes.status).toBe(1);
      expect(cliRes.stderr).toContain(
        "Cannot assert strictPublishedContent=true when staging from --source-dir"
      );
    });

    it("fails closed for evaluation --source-dir on missing, mismatched, or tampered provenance and copies verified provenance verbatim", async () => {
      const lib = await import("../scripts/cloudflare-artifact-lib.mjs");
      const atomic = await import("../scripts/atomic-static-publish.mjs");
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bvl-eval-prov-"));
      tempDirs.push(tmpRoot);
      fs.copyFileSync(
        path.join(ROOT, "wrangler.jsonc"),
        path.join(tmpRoot, "wrangler.jsonc")
      );

      const evalSrc = path.join(tmpRoot, "eval-src");
      createMinimalValidExport(evalSrc, "eval-verified");

      // 1. Missing default provenance
      expect(() =>
        atomic.atomicStaticPublish({
          root: tmpRoot,
          target: "evaluation",
          sourceDir: evalSrc,
        })
      ).toThrow(/Missing artifact provenance file/);

      // 2. Mismatched provenance target (production provenance presented to evaluation --source-dir)
      const prodProvPath = path.join(tmpRoot, ".cloudflare-build", "prod-prov.json");
      lib.writeArtifactProvenance(
        lib.createArtifactProvenance({
          root: tmpRoot,
          outDir: evalSrc,
          target: "production",
          strictPublishedContent: true,
        }),
        prodProvPath
      );
      expect(() =>
        atomic.atomicStaticPublish({
          root: tmpRoot,
          target: "evaluation",
          sourceDir: evalSrc,
          sourceProvenancePath: prodProvPath,
        })
      ).toThrow(/Build\/deploy target mismatch/);

      // 3. Tampered source directory fails integrity check before staging
      const evalProvPath = path.join(tmpRoot, ".cloudflare-build", "eval-prov.json");
      const fixedBuiltAt = "2026-01-15T12:00:00.000Z";
      const validEvalProv = lib.createArtifactProvenance({
        root: tmpRoot,
        outDir: evalSrc,
        target: "evaluation",
        strictPublishedContent: false,
        builtAt: fixedBuiltAt,
      });
      lib.writeArtifactProvenance(validEvalProv, evalProvPath);

      const tamperedSrc = path.join(tmpRoot, "eval-tampered");
      fs.cpSync(evalSrc, tamperedSrc, { recursive: true });
      fs.appendFileSync(path.join(tamperedSrc, "index.html"), "<!-- tampered -->", "utf8");

      expect(() =>
        atomic.atomicStaticPublish({
          root: tmpRoot,
          target: "evaluation",
          sourceDir: tamperedSrc,
          sourceProvenancePath: evalProvPath,
        })
      ).toThrow(/Artifact integrity mismatch/);

      // 4. Valid verified evaluation artifact + matching provenance succeeds and preserves original provenance verbatim
      const result = atomic.atomicStaticPublish({
        root: tmpRoot,
        target: "evaluation",
        sourceDir: evalSrc,
        sourceProvenancePath: evalProvPath,
      });
      expect(result.status).toBe("ok");
      expect(result.target).toBe("evaluation");
      expect(result.strictPublishedContent).toBe(false);
      expect(result.manifestSha256).toBe(validEvalProv.manifestSha256);

      const liveProv = JSON.parse(
        fs.readFileSync(path.join(tmpRoot, ".cloudflare-build", "provenance.json"), "utf8")
      );
      expect(liveProv.builtAt).toBe(fixedBuiltAt);
      expect(liveProv.strictPublishedContent).toBe(false);
      expect(liveProv.manifestSha256).toBe(validEvalProv.manifestSha256);
    });
  });

  describe("2. Authoritative DB & parity gates (STRICT_PUBLISHED_CONTENT=1)", () => {
    it("throws hard error when DATABASE_URL is missing in strict mode", async () => {
      process.env.STRICT_PUBLISHED_CONTENT = "1";
      delete process.env.DATABASE_URL;

      await expect(getAllProjects()).rejects.toThrow(
        "Authoritative content database required for production export"
      );
      await expect(getAllResearch()).rejects.toThrow(
        "Authoritative content database required for production export"
      );
      await expect(getAllExperiments()).rejects.toThrow(
        "Authoritative content database required for production export"
      );
      await expect(getAllJournalEntries()).rejects.toThrow(
        "Authoritative content database required for production export"
      );
    });

    it("throws hard error on DB outage in strict mode (zero silent Git fallback)", async () => {
      process.env.STRICT_PUBLISHED_CONTENT = "1";
      process.env.DATABASE_URL = "postgresql://bvilder_app_runtime:test@ep-test.neon.tech/neondb";
      mockDbShouldThrow = true;

      await expect(getAllProjects()).rejects.toThrow(
        "Authoritative content read failed; refusing static release"
      );
    });

    it("throws hard error on malformed DB row in strict mode", async () => {
      process.env.STRICT_PUBLISHED_CONTENT = "1";
      process.env.DATABASE_URL = "postgresql://bvilder_app_runtime:test@ep-test.neon.tech/neondb";
      mockContentStore.set("projects:corrupted-project", {
        collection: "projects",
        item_id: "corrupted-project",
        publication_status: "published",
        version: 1,
        payload: { slug: "corrupted-project", broken: true },
        content_sha256: "bad",
        source: "studio",
        updated_by: "thebvilder",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      await expect(getAllProjects()).rejects.toThrow(
        "Invalid authoritative content row; refusing static release"
      );
    });

    it("verifies exact 14-item baseline parity and excludes unpublished/draft items from public output", async () => {
      const seededCount = seedCompleteBaselineIntoMockDb();
      expect(seededCount).toBe(14);

      process.env.STRICT_PUBLISHED_CONTENT = "1";
      process.env.DATABASE_URL = "postgresql://bvilder_app_runtime:test@ep-test.neon.tech/neondb";

      const [projects, research, experiments, journal] = await Promise.all([
        getAllProjects(),
        getAllResearch(),
        getAllExperiments(),
        getAllJournalEntries(),
      ]);

      expect(projects).toHaveLength(3);
      expect(research).toHaveLength(3);
      expect(experiments).toHaveLength(3);
      expect(journal).toHaveLength(5);
      expect(projects.length + research.length + experiments.length + journal.length).toBe(14);

      // Exact payload identity parity for projects
      const baselineSlugs = BUNDLED_GIT_BASELINE.projects
        .map((p) => String((p as Record<string, unknown>).slug))
        .sort();
      expect(projects.map((p) => p.slug).sort()).toEqual(baselineSlugs);

      // Unpublish 'velo' in authoritative Neon DB and add a brand-new draft experiment
      const veloRow = mockContentStore.get("projects:velo")!;
      mockContentStore.set("projects:velo", {
        ...veloRow,
        publication_status: "draft",
        version: 2,
        payload: { ...(veloRow.payload as Record<string, unknown>), publicationStatus: "draft" },
      });

      const baseExp = BUNDLED_GIT_BASELINE.experiments[0] as Record<string, unknown>;
      mockContentStore.set("experiments:strict-draft-only", {
        collection: "experiments",
        item_id: "strict-draft-only",
        publication_status: "draft",
        version: 1,
        payload: {
          ...baseExp,
          slug: "strict-draft-only",
          title: "Unpublished Strict Draft Experiment",
          publicationStatus: "draft",
        },
        content_sha256: "draft-sha",
        source: "studio",
        updated_by: "thebvilder",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      const publicProjects = await getAllProjects();
      expect(publicProjects.map((p) => p.slug)).not.toContain("velo");
      expect(publicProjects).toHaveLength(2);

      const allProjectsWithDrafts = await getAllProjects({ includeDrafts: true });
      expect(allProjectsWithDrafts.map((p) => p.slug)).toContain("velo");

      const publicExperiments = await getAllExperiments();
      expect(publicExperiments.map((e) => e.slug)).not.toContain("strict-draft-only");
      expect(publicExperiments).toHaveLength(3);
    });

    it("build-static-cloudflare.mjs fails fast when STATIC_EXPORT_TARGET=production and DATABASE_URL is unset", () => {
      const res = spawnSync(
        process.execPath,
        [path.join(ROOT, "scripts", "build-static-cloudflare.mjs")],
        {
          cwd: ROOT,
          encoding: "utf8",
          env: {
            ...process.env,
            STATIC_EXPORT_TARGET: "production",
            DATABASE_URL: "",
          },
        }
      );
      expect(res.status).not.toBe(0);
      expect(res.stderr).toContain("Production export requires authoritative database");

      const invalidTarget = spawnSync(
        process.execPath,
        [path.join(ROOT, "scripts", "build-static-cloudflare.mjs")],
        {
          cwd: ROOT,
          encoding: "utf8",
          env: {
            ...process.env,
            STATIC_EXPORT_TARGET: "staging",
          },
        }
      );
      expect(invalidTarget.status).not.toBe(0);
      expect(invalidTarget.stderr).toContain("Invalid STATIC_EXPORT_TARGET");
    });
  });

  describe("3. Isolated Cloudflare Worker security, OAuth, Contact & Studio CRUD", () => {
    const mockAssets = {
      async fetch() {
        return new Response("<html><body>Static OK</body></html>", {
          status: 200,
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      },
    };

    const prodEnv = {
      ASSETS: mockAssets,
      EVAL_GATE_ENABLED: "false",
      CLOUDFLARE_WORKERS: "1",
      OWNER_GITHUB_LOGIN: "thebvilder",
      NEXT_PUBLIC_SITE_URL: "https://bvilderlabs.com",
    };

    it("enforces fail-closed EVAL_GATE_ENABLED with 401 and X-Robots-Tag: noindex, nofollow", async () => {
      const evalEnv = {
        ...prodEnv,
        EVAL_GATE_ENABLED: "true",
        EVAL_ACCESS_TOKEN: "top-secret-eval-token",
      };

      const unauthRes = await worker.fetch(
        new Request("https://bvilder-labs-static-api.bvilder-labs.workers.dev/"),
        evalEnv
      );
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
      expect(unauthRes.headers.get("X-Frame-Options")).toBe("DENY");

      // Missing EVAL_ACCESS_TOKEN must still fail closed
      const missingSecretRes = await worker.fetch(
        new Request("https://bvilder-labs-static-api.bvilder-labs.workers.dev/", {
          headers: { "x-eval-token": "anything" },
        }),
        { ...prodEnv, EVAL_GATE_ENABLED: "true" }
      );
      expect(missingSecretRes.status).toBe(401);

      // Valid token header passes and preserves noindex
      const headerOk = await worker.fetch(
        new Request("https://bvilder-labs-static-api.bvilder-labs.workers.dev/", {
          headers: { "x-eval-token": "top-secret-eval-token" },
        }),
        evalEnv
      );
      expect(headerOk.status).toBe(200);
      expect(headerOk.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");

      // Valid token cookie passes
      const cookieOk = await worker.fetch(
        new Request("https://bvilder-labs-static-api.bvilder-labs.workers.dev/", {
          headers: { cookie: "bvilder_eval_token=top-secret-eval-token" },
        }),
        evalEnv
      );
      expect(cookieOk.status).toBe(200);
    });

    it("fails closed with 404 on /studio, /api/auth/*, and /api/studio/* when STUDIO_ADMIN_ENABLED='false' (Option A production)", async () => {
      const optionAProdEnv = {
        ...prodEnv,
        STUDIO_ADMIN_ENABLED: "false",
      };

      for (const pathName of [
        "/studio",
        "/studio/login",
        "/api/auth/session",
        "/api/auth/github",
        "/api/auth/callback",
        "/api/auth/logout",
        "/api/studio/content",
        "/api/studio/revisions",
      ]) {
        const res = await worker.fetch(
          new Request(`https://bvilderlabs.com${pathName}`, {
            method: pathName.endsWith("/logout") ? "POST" : "GET",
          }),
          optionAProdEnv
        );
        expect(res.status, `Expected 404 on ${pathName} when STUDIO_ADMIN_ENABLED=false`).toBe(404);
        expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
        expect(res.headers.get("Cache-Control")).toContain("no-store");
      }

      // Public static pages and /api/health remain active with zero noindex on public HTML
      const homeRes = await worker.fetch(new Request("https://bvilderlabs.com/"), optionAProdEnv);
      expect(homeRes.status).toBe(200);
      expect(homeRes.headers.get("X-Robots-Tag")).toBeNull();

      const healthRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/health"),
        optionAProdEnv
      );
      expect(healthRes.status).toBe(200);
    });

    it("enforces fail-closed POST /api/contact (503 without DB, 403 CSRF, 201 with Neon runtime insert)", async () => {
      process.env.CLOUDFLARE_WORKERS = "1";
      const validPayload = {
        name: "Founder Partner",
        email: "partner@example.org",
        organization: "Research Capital",
        inquiryType: "Product Collaboration",
        message: "Verifying fail-closed contact persistence on Cloudflare Worker runtime.",
        website: "",
        formRenderedAt: Date.now() - 5000,
      };

      // Cross-origin CSRF rejection -> 403
      const csrfRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/contact", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            origin: "https://attacker.example",
            host: "bvilderlabs.com",
          },
          body: JSON.stringify(validPayload),
        }),
        prodEnv
      );
      expect(csrfRes.status).toBe(403);

      // No DATABASE_URL on Cloudflare Worker -> fail-closed 503
      delete process.env.DATABASE_URL;
      const noDbRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/contact", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            origin: "https://bvilderlabs.com",
            host: "bvilderlabs.com",
            "cf-connecting-ip": "198.51.100.51",
          },
          body: JSON.stringify(validPayload),
        }),
        prodEnv
      );
      expect(noDbRes.status).toBe(503);

      // Configured Neon runtime role -> 201 + DB insert
      process.env.DATABASE_URL =
        "postgresql://bvilder_app_runtime:redacted@ep-isolated.neon.tech/neondb?sslmode=require";
      const persistedRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/contact", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            origin: "https://bvilderlabs.com",
            host: "bvilderlabs.com",
            "cf-connecting-ip": "198.51.100.52",
          },
          body: JSON.stringify(validPayload),
        }),
        prodEnv
      );
      expect(persistedRes.status).toBe(201);
      const body = (await persistedRes.json()) as {
        ok: boolean;
        referenceId: string;
        mode: string;
      };
      expect(body.ok).toBe(true);
      expect(body.mode).toBe("neon-postgresql");
      expect(body.referenceId).toMatch(/^INQ-/);
      expect(mockContactInserts).toHaveLength(1);
    });

    it("enforces GitHub OAuth state cookie, CSRF mismatch rejection, non-owner denial, and owner HMAC session", async () => {
      process.env.CLOUDFLARE_WORKERS = "1";
      process.env.GITHUB_CLIENT_ID = "test_github_client_id";
      process.env.GITHUB_CLIENT_SECRET = "test_github_client_secret_value";
      process.env.STUDIO_SESSION_SECRET =
        "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

      // 1. Initiate OAuth -> sets state cookie and redirects to GitHub
      const initRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/auth/github"),
        prodEnv
      );
      expect(initRes.status).toBe(302);
      const location = initRes.headers.get("Location") || "";
      expect(location).toContain("https://github.com/login/oauth/authorize");
      const redirectUrl = new URL(location);
      const issuedState = redirectUrl.searchParams.get("state") || "";
      expect(issuedState.length).toBeGreaterThanOrEqual(32);

      const initCookies = extractSetCookies(initRes);
      const stateCookieHeader = initCookies.find((c) => c.startsWith(`${OAUTH_STATE_COOKIE}=`));
      expect(stateCookieHeader).toContain("HttpOnly");
      expect(stateCookieHeader).toContain("Secure");
      expect(stateCookieHeader).toContain("SameSite=Lax");

      // 2. Callback with CSRF state mismatch -> rejected, no session cookie
      const mismatchRes = await worker.fetch(
        new Request(
          "https://bvilderlabs.com/api/auth/callback?code=abc123&state=forged-state",
          {
            headers: { cookie: `${OAUTH_STATE_COOKIE}=${issuedState}` },
          }
        ),
        prodEnv
      );
      expect(mismatchRes.status).toBe(302);
      expect(mismatchRes.headers.get("Location")).toBe(
        "https://bvilderlabs.com/studio?error=invalid_state"
      );
      expect(
        extractSetCookies(mismatchRes).some((c) => c.startsWith(`${STUDIO_SESSION_COOKIE}=`))
      ).toBe(false);

      // 3. Callback with non-owner GitHub account -> denied
      vi.spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ access_token: "gho_mock_non_owner" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ login: "random-attacker", name: "Intruder" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        );

      const nonOwnerRes = await worker.fetch(
        new Request(
          `https://bvilderlabs.com/api/auth/callback?code=validcode&state=${issuedState}`,
          {
            headers: { cookie: `${OAUTH_STATE_COOKIE}=${issuedState}` },
          }
        ),
        prodEnv
      );
      expect(nonOwnerRes.status).toBe(302);
      expect(nonOwnerRes.headers.get("Location")).toBe(
        "https://bvilderlabs.com/studio?error=unauthorized"
      );
      expect(
        extractSetCookies(nonOwnerRes).some((c) => c.startsWith(`${STUDIO_SESSION_COOKIE}=`))
      ).toBe(false);

      // 4. Callback with allowlisted owner -> issues valid HMAC session cookie
      vi.spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ access_token: "gho_mock_owner" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        )
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ login: "thebvilder", name: "BVILDER Founder" }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        );

      const ownerRes = await worker.fetch(
        new Request(
          `https://bvilderlabs.com/api/auth/callback?code=ownercode&state=${issuedState}`,
          {
            headers: { cookie: `${OAUTH_STATE_COOKIE}=${issuedState}` },
          }
        ),
        prodEnv
      );
      expect(ownerRes.status).toBe(302);
      expect(ownerRes.headers.get("Location")).toBe("https://bvilderlabs.com/studio");

      const sessionCookieFull = extractSetCookies(ownerRes).find((c) =>
        c.startsWith(`${STUDIO_SESSION_COOKIE}=`)
      );
      expect(sessionCookieFull).toBeTruthy();
      const sessionCookiePair = sessionCookieFull!.split(";")[0];

      // 5. Verify session endpoint recognizes owner cookie
      const sessionRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/auth/session", {
          headers: { cookie: sessionCookiePair },
        }),
        prodEnv
      );
      expect(sessionRes.status).toBe(200);
      const sessionJson = (await sessionRes.json()) as {
        authenticated: boolean;
        login?: string;
      };
      expect(sessionJson.authenticated).toBe(true);
      expect(sessionJson.login).toBe("thebvilder");
    });

    it("enforces full authenticated Studio CRUD lifecycle, 401/403 guards, 409 conflicts, revision restore & draft-only delete", async () => {
      process.env.CLOUDFLARE_WORKERS = "1";
      process.env.DATABASE_URL =
        "postgresql://bvilder_app_runtime:redacted@ep-isolated.neon.tech/neondb?sslmode=require";
      process.env.STUDIO_SESSION_SECRET =
        "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";

      const now = Date.now();
      const ownerCookie = `${STUDIO_SESSION_COOKIE}=${encodeURIComponent(
        signSessionToken({
          login: "thebvilder",
          name: "BVILDER Founder",
          iat: now,
          exp: now + SESSION_TTL_MS,
        })
      )}`;

      // Unauthenticated GET & PUT -> 401
      const unauthGet = await worker.fetch(
        new Request("https://bvilderlabs.com/api/studio/content"),
        prodEnv
      );
      expect(unauthGet.status).toBe(401);

      const unauthPut = await worker.fetch(
        new Request("https://bvilderlabs.com/api/studio/content", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            origin: "https://bvilderlabs.com",
            host: "bvilderlabs.com",
          },
          body: JSON.stringify({ collection: "experiments", item: {} }),
        }),
        prodEnv
      );
      expect(unauthPut.status).toBe(401);

      // Authenticated GET -> 200
      const authGet = await worker.fetch(
        new Request("https://bvilderlabs.com/api/studio/content", {
          headers: { cookie: ownerCookie },
        }),
        prodEnv
      );
      expect(authGet.status).toBe(200);
      expect(authGet.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");

      const baseExp = BUNDLED_GIT_BASELINE.experiments[0] as Record<string, unknown>;
      const draftItem = {
        ...baseExp,
        slug: "worker-crud-e2e-test",
        title: "Worker CRUD E2E Draft",
        publicationStatus: "draft",
      };

      // Cross-origin PUT -> 403
      const csrfPut = await worker.fetch(
        new Request("https://bvilderlabs.com/api/studio/content", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            origin: "https://evil.example",
            host: "bvilderlabs.com",
            cookie: ownerCookie,
          },
          body: JSON.stringify({ collection: "experiments", item: draftItem }),
        }),
        prodEnv
      );
      expect(csrfPut.status).toBe(403);

      // 1. Create draft -> v1
      const createRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/studio/content", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            origin: "https://bvilderlabs.com",
            host: "bvilderlabs.com",
            cookie: ownerCookie,
          },
          body: JSON.stringify({
            collection: "experiments",
            item: draftItem,
            expectedVersion: null,
          }),
        }),
        prodEnv
      );
      expect(createRes.status).toBe(200);
      const created = (await createRes.json()) as { version: number; action: string };
      expect(created.version).toBe(1);
      expect(created.action).toBe("create");

      // 2. Publish -> v2
      const publishRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/studio/content", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            origin: "https://bvilderlabs.com",
            host: "bvilderlabs.com",
            cookie: ownerCookie,
          },
          body: JSON.stringify({
            collection: "experiments",
            item: { ...draftItem, title: "Worker CRUD Published", publicationStatus: "published" },
            expectedVersion: 1,
          }),
        }),
        prodEnv
      );
      expect(publishRes.status).toBe(200);
      const published = (await publishRes.json()) as { version: number; action: string };
      expect(published.version).toBe(2);
      expect(published.action).toBe("publish");

      // 3. Optimistic concurrency conflict (stale expectedVersion: 1) -> 409
      const conflictRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/studio/content", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            origin: "https://bvilderlabs.com",
            host: "bvilderlabs.com",
            cookie: ownerCookie,
          },
          body: JSON.stringify({
            collection: "experiments",
            item: { ...draftItem, title: "Stale Overwrite", publicationStatus: "published" },
            expectedVersion: 1,
          }),
        }),
        prodEnv
      );
      expect(conflictRes.status).toBe(409);
      const conflict = (await conflictRes.json()) as { code: string; currentVersion: number };
      expect(conflict.code).toBe("version_conflict");
      expect(conflict.currentVersion).toBe(2);

      // 4. Draft-only delete protection on published item -> 409
      const deletePublishedRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/studio/content", {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            origin: "https://bvilderlabs.com",
            host: "bvilderlabs.com",
            cookie: ownerCookie,
          },
          body: JSON.stringify({
            collection: "experiments",
            id: "worker-crud-e2e-test",
            expectedVersion: 2,
          }),
        }),
        prodEnv
      );
      expect(deletePublishedRes.status).toBe(409);
      const delPubJson = (await deletePublishedRes.json()) as { code: string };
      expect(delPubJson.code).toBe("cannot_delete_published");

      // 5. Unpublish -> v3
      const unpubRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/studio/content", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            origin: "https://bvilderlabs.com",
            host: "bvilderlabs.com",
            cookie: ownerCookie,
          },
          body: JSON.stringify({
            collection: "experiments",
            item: { ...draftItem, title: "Worker CRUD Unpublished", publicationStatus: "draft" },
            expectedVersion: 2,
          }),
        }),
        prodEnv
      );
      expect(unpubRes.status).toBe(200);
      const unpublished = (await unpubRes.json()) as { version: number; action: string };
      expect(unpublished.version).toBe(3);
      expect(unpublished.action).toBe("unpublish");

      // 6. Revision history & restore v1 (draft) -> v4
      const revListRes = await worker.fetch(
        new Request(
          "https://bvilderlabs.com/api/studio/revisions?collection=experiments&id=worker-crud-e2e-test",
          { headers: { cookie: ownerCookie } }
        ),
        prodEnv
      );
      expect(revListRes.status).toBe(200);
      const revList = (await revListRes.json()) as { revisions: Array<{ version: number }> };
      expect(revList.revisions).toHaveLength(3);

      const restoreRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/studio/revisions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            origin: "https://bvilderlabs.com",
            host: "bvilderlabs.com",
            cookie: ownerCookie,
          },
          body: JSON.stringify({
            collection: "experiments",
            id: "worker-crud-e2e-test",
            targetVersion: 1,
            expectedVersion: 3,
          }),
        }),
        prodEnv
      );
      expect(restoreRes.status).toBe(200);
      const restored = (await restoreRes.json()) as {
        version: number;
        action: string;
        restoredFromVersion: number;
      };
      expect(restored.version).toBe(4);
      expect(restored.action).toBe("restore");
      expect(restored.restoredFromVersion).toBe(1);

      // 7. Delete draft v4 -> 200
      const deleteDraftRes = await worker.fetch(
        new Request("https://bvilderlabs.com/api/studio/content", {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            origin: "https://bvilderlabs.com",
            host: "bvilderlabs.com",
            cookie: ownerCookie,
          },
          body: JSON.stringify({
            collection: "experiments",
            id: "worker-crud-e2e-test",
            expectedVersion: 4,
          }),
        }),
        prodEnv
      );
      expect(deleteDraftRes.status).toBe(200);
      const deleted = (await deleteDraftRes.json()) as { action: string };
      expect(deleted.action).toBe("delete_draft");
      expect(mockContentStore.has("experiments:worker-crud-e2e-test")).toBe(false);
    });
  });

  describe("4. Section 3A — Baseline cache isolation, fresh Neon reads & fast validator parity", () => {
    it("isolates module-scope BUNDLED_GIT_BASELINE cache from caller mutations (top-level & nested)", async () => {
      process.env.CLOUDFLARE_WORKERS = "1";
      delete process.env.DATABASE_URL;

      const first = await getStudioCollections();
      expect(first.projects.length).toBe(3);
      const originalName = first.projects[0].name;
      const originalCategoriesCount = first.projects[0].categories.length;
      const originalGithubLink = first.projects[0].links.github;

      // Mutate returned objects and nested arrays/objects aggressively
      first.projects[0].name = "MUTATED_BY_CALLER";
      first.projects[0].categories.push("AI");
      first.projects[0].links.github = "https://evil.example/mutated";
      first.journal[0].highlights.push("MUTATED_HIGHLIGHT");

      // Subsequent call must receive untouched immutable baseline values
      const second = await getStudioCollections();
      expect(second.projects[0].name).toBe(originalName);
      expect(second.projects[0].categories).toHaveLength(originalCategoriesCount);
      expect(second.projects[0].links.github).toBe(originalGithubLink);
      expect(second.journal[0].highlights).not.toContain("MUTATED_HIGHLIGHT");
    });

    it("never caches Neon rows across requests and reflects fresh DB updates immediately", async () => {
      process.env.CLOUDFLARE_WORKERS = "1";
      process.env.DATABASE_URL =
        "postgresql://bvilder_app_runtime:redacted@ep-isolated.neon.tech/neondb?sslmode=require";
      seedCompleteBaselineIntoMockDb();

      const snap1 = await getStudioCollections();
      const velo1 = snap1.projects.find((p) => p.slug === "velo");
      expect(velo1?.tagline).toBe("Own the Art. Shape the Culture.");
      expect(snap1.meta.projects["velo"]?.version).toBe(1);

      // Update Neon row directly -> must be reflected immediately on next read (zero cross-request DB cache)
      const veloRow = mockContentStore.get("projects:velo")!;
      mockContentStore.set("projects:velo", {
        ...veloRow,
        version: 2,
        updated_by: "thebvilder",
        source: "studio",
        payload: {
          ...(veloRow.payload as Record<string, unknown>),
          tagline: "Updated Live Tagline v2",
        },
      });

      const snap2 = await getStudioCollections();
      const velo2 = snap2.projects.find((p) => p.slug === "velo");
      expect(velo2?.tagline).toBe("Updated Live Tagline v2");
      expect(snap2.meta.projects["velo"]?.version).toBe(2);
      expect(snap2.meta.projects["velo"]?.source).toBe("studio");
    });

    it("skips malformed Neon rows safely in non-strict mode while throwing in STRICT_PUBLISHED_CONTENT=1", async () => {
      process.env.CLOUDFLARE_WORKERS = "1";
      process.env.DATABASE_URL =
        "postgresql://bvilder_app_runtime:redacted@ep-isolated.neon.tech/neondb?sslmode=require";
      seedCompleteBaselineIntoMockDb();

      // Inject a malformed Neon row into experiments
      mockContentStore.set("experiments:malformed-row", {
        collection: "experiments",
        item_id: "malformed-row",
        publication_status: "published",
        version: 1,
        payload: { slug: "INVALID SLUG!!", title: "x" },
        content_sha256: "bad-sha",
        source: "studio",
        updated_by: "thebvilder",
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });

      // Non-strict mode skips the malformed row and returns the valid 3 baseline experiments
      delete process.env.STRICT_PUBLISHED_CONTENT;
      const nonStrict = await getStudioCollections();
      expect(nonStrict.experiments).toHaveLength(3);
      expect(nonStrict.experiments.map((e) => e.slug)).not.toContain("INVALID SLUG!!");

      // Strict mode throws a hard error
      process.env.STRICT_PUBLISHED_CONTENT = "1";
      await expect(getStudioCollections()).rejects.toThrow(
        "Invalid authoritative content row; refusing static release"
      );
    });

    it("maintains 100% parity between fast validators and Zod schemas on valid records, defaults, and invalid payloads", () => {
      for (const raw of BUNDLED_GIT_BASELINE.projects) {
        expect(parseProjectFast(raw)).toEqual(projectSchema.parse(raw));
      }
      for (const raw of BUNDLED_GIT_BASELINE.research) {
        expect(parseResearchArticleFast(raw)).toEqual(researchArticleSchema.parse(raw));
      }
      for (const raw of BUNDLED_GIT_BASELINE.experiments) {
        expect(parseExperimentFast(raw)).toEqual(experimentSchema.parse(raw));
      }
      for (const raw of BUNDLED_GIT_BASELINE.journal) {
        expect(parseJournalEntryFast(raw)).toEqual(journalEntrySchema.parse(raw));
      }

      // Defaults parity: featured defaults to false on projects, links defaults to [] on journal
      const projectWithoutFeatured = {
        ...(BUNDLED_GIT_BASELINE.projects[0] as Record<string, unknown>),
      };
      delete projectWithoutFeatured.featured;
      expect(parseProjectFast(projectWithoutFeatured)).toEqual(
        projectSchema.parse(projectWithoutFeatured)
      );
      expect(parseProjectFast(projectWithoutFeatured).featured).toBe(false);

      const journalWithoutLinks = {
        ...(BUNDLED_GIT_BASELINE.journal[0] as Record<string, unknown>),
      };
      delete journalWithoutLinks.links;
      expect(parseJournalEntryFast(journalWithoutLinks)).toEqual(
        journalEntrySchema.parse(journalWithoutLinks)
      );
      expect(parseJournalEntryFast(journalWithoutLinks).links).toEqual([]);

      // Invalid payload rejection parity (unsafe URL, path traversal screenshot, bad date)
      const baseProj = BUNDLED_GIT_BASELINE.projects[0] as Record<string, unknown>;
      expect(() =>
        parseProjectFast({
          ...baseProj,
          links: { liveApp: "javascript:alert(1)" },
        })
      ).toThrow();
      expect(() =>
        parseProjectFast({
          ...baseProj,
          screenshots: [
            {
              id: "bad",
              src: "/images/../secret.png",
              alt: "Traversal test alt text",
              stageLabel: "Test",
              caption: "Caption long enough for validation.",
              dataMode: "simulated-demo",
              width: 100,
              height: 100,
            },
          ],
        })
      ).toThrow();
      expect(() =>
        parseJournalEntryFast({
          ...(BUNDLED_GIT_BASELINE.journal[0] as Record<string, unknown>),
          date: "not-a-date",
        })
      ).toThrow();
    });

    it("seeds Git baseline item via O(1) cached lookup on expectedVersion=0 write", async () => {
      process.env.CLOUDFLARE_WORKERS = "1";
      process.env.DATABASE_URL =
        "postgresql://bvilder_app_runtime:redacted@ep-isolated.neon.tech/neondb?sslmode=require";

      const veloBaseline = BUNDLED_GIT_BASELINE.projects.find(
        (p) => (p as Record<string, unknown>).slug === "velo"
      ) as Record<string, unknown>;

      const res = await saveContentItem(
        "projects",
        { ...veloBaseline, tagline: "Seeded & Updated via O(1) Cache" },
        "thebvilder",
        { expectedVersion: 0 }
      );

      expect(res.savedTo).toBe("neon-postgresql");
      expect(res.itemId).toBe("velo");
      expect(res.version).toBe(2); // v1 git-seed + v2 studio update
      expect(mockRevisionsStore.some((r) => r.item_id === "velo" && r.action === "seed")).toBe(
        true
      );
    });
  });
});

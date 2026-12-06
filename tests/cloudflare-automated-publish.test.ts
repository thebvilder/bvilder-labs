import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BUNDLED_GIT_BASELINE } from "@/lib/git-baseline";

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

const mockContentStore = new Map<string, MockContentRow>();
let mockDbShouldThrow = false;

vi.mock("@neondatabase/serverless", () => ({
  neon: vi.fn(() => {
    return async (strings: TemplateStringsArray, ...values: unknown[]) => {
      if (mockDbShouldThrow) {
        throw new Error("Simulated Neon outage during automated publish");
      }
      const sqlText = strings.join(" ").replace(/\s+/g, " ").trim();
      if (sqlText.startsWith("SELECT collection, item_id, publication_status")) {
        const filterCol = values[0] ? String(values[0]) : null;
        return Array.from(mockContentStore.values()).filter(
          (r) => !filterCol || r.collection === filterCol
        );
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
} from "@/lib/content";

const ROOT = process.cwd();
const WORKFLOW_PATH = path.join(
  ROOT,
  ".github",
  "workflows",
  "cloudflare-eval-republish.yml"
);

function createValidExportFixture(dirPath: string, marker: string) {
  fs.mkdirSync(path.join(dirPath, "_next", "static", "chunks"), { recursive: true });
  const files: Record<string, string> = {
    "index.html": `<!doctype html><html><body>Home ${marker}</body></html>`,
    "404.html": `<!doctype html><html><body>Not Found ${marker}</body></html>`,
    "_headers": "/*\n  X-Frame-Options: DENY\n",
    "robots.txt": "User-agent: *\nAllow: /\n",
    "sitemap.xml": `<urlset><url><loc>https://bvilderlabs.com/#${marker}</loc></url></urlset>\n`,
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

function seedBaselineIntoMockDb() {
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
}

describe("Cloudflare automated publishing, concurrency & idempotency guards (Section 3C)", () => {
  const savedEnv = { ...process.env };
  const tempDirs: string[] = [];

  beforeEach(() => {
    mockContentStore.clear();
    mockDbShouldThrow = false;
    delete process.env.STRICT_PUBLISHED_CONTENT;
    delete process.env.DATABASE_URL;
    delete process.env.CLOUDFLARE_WORKERS;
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

  describe("1. GitHub Actions workflow (.github/workflows/cloudflare-eval-republish.yml)", () => {
    it("is strictly target-locked to evaluation with least privilege, serialized concurrency, fail-closed checks, and rollback", () => {
      expect(fs.existsSync(WORKFLOW_PATH)).toBe(true);
      const yaml = fs.readFileSync(WORKFLOW_PATH, "utf8");

      // Required triggers
      expect(yaml).toMatch(/^\s*workflow_dispatch:/m);
      expect(yaml).toMatch(/^\s*repository_dispatch:/m);
      expect(yaml).toContain("studio_content_published");

      // Least-privilege permissions (contents: read only; zero write scopes)
      expect(yaml).toMatch(/permissions:\s*\n\s*contents:\s*read/);
      expect(yaml).not.toMatch(/:\s*write\b/);

      // Serialized concurrency (cancel-in-progress: false prevents stale overwrites)
      expect(yaml).toMatch(/concurrency:\s*\n\s*group:\s*cloudflare-eval-republish/);
      expect(yaml).toMatch(/cancel-in-progress:\s*false/);

      // Target-locked to evaluation
      expect(yaml).toContain("STATIC_EXPORT_TARGET: evaluation");
      expect(yaml).toContain("node scripts/atomic-static-publish.mjs --target=evaluation");
      expect(yaml).toContain("node scripts/verify-deploy-target.mjs --target=evaluation");
      expect(yaml).toContain("npm run check:bundles");
      expect(yaml).toContain("wrangler@4 versions upload --env evaluation");
      expect(yaml).toContain("wrangler@4 versions deploy");
      expect(yaml).toContain("--env evaluation --yes");

      // Zero production deploy commands or production secrets
      expect(yaml).not.toContain("--target=production");
      expect(yaml).not.toContain("STATIC_EXPORT_TARGET: production");
      expect(yaml).not.toContain("STATIC_EXPORT_TARGET=production");
      expect(yaml).not.toMatch(/secrets\.PROD/i);
      expect(yaml).not.toMatch(/secrets\.PRODUCTION/i);
      expect(yaml).not.toMatch(/wrangler(?:@\d+)?\s+deploy\b(?!.*--env\s+evaluation)/);

      // Every wrangler CLI invocation must pass --env evaluation
      const wranglerLines = yaml
        .split("\n")
        .filter(
          (line) =>
            /\bnpx\b.*\bwrangler(?:@\d+)?\s+(?:versions|deployments|rollback|deploy)\b/.test(line)
        );
      expect(wranglerLines.length).toBeGreaterThanOrEqual(5);
      for (const line of wranglerLines) {
        expect(line).toContain("--env evaluation");
      }

      // Allowed secrets only
      const secretRefs = Array.from(yaml.matchAll(/secrets\.([A-Z0-9_]+)/g)).map((m) => m[1]);
      expect(new Set(secretRefs)).toEqual(
        new Set([
          "CLOUDFLARE_API_TOKEN",
          "CLOUDFLARE_ACCOUNT_ID",
          "EVAL_NEON_DATABASE_URL",
        ])
      );

      // Fail-closed 401 + X-Robots-Tag verification & automatic rollback present
      expect(yaml).toContain("res.status !== 401");
      expect(yaml).toContain("noindex");
      expect(yaml).toContain("nofollow");
      expect(yaml).toContain("if: failure() && steps.deploy_eval.outcome == 'success'");
      expect(yaml).toContain("wrangler@4 rollback --env evaluation --yes");
    });
  });

  describe("2. atomic-static-publish.mjs lockfile, watermark staleness, idempotency & rollback", () => {
    function setupWorkspace() {
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bvl-auto-pub-"));
      tempDirs.push(tmpRoot);
      fs.copyFileSync(
        path.join(ROOT, "wrangler.jsonc"),
        path.join(tmpRoot, "wrangler.jsonc")
      );
      return tmpRoot;
    }

    it("blocks concurrent publishes and rollbacks while an active lock is held and preserves live out/", async () => {
      const lib = await import("../scripts/cloudflare-artifact-lib.mjs");
      const atomic = await import("../scripts/atomic-static-publish.mjs");
      const tmpRoot = setupWorkspace();

      const srcV1 = path.join(tmpRoot, "src-v1");
      const srcV2 = path.join(tmpRoot, "src-v2");
      createValidExportFixture(srcV1, "v1-live");
      createValidExportFixture(srcV2, "v2-contender");

      const provV1 = path.join(tmpRoot, ".cloudflare-build", "prov.v1.json");
      const provV2 = path.join(tmpRoot, ".cloudflare-build", "prov.v2.json");
      lib.writeArtifactProvenance(
        lib.createArtifactProvenance({
          root: tmpRoot,
          outDir: srcV1,
          target: "evaluation",
          strictPublishedContent: false,
        }),
        provV1
      );
      lib.writeArtifactProvenance(
        lib.createArtifactProvenance({
          root: tmpRoot,
          outDir: srcV2,
          target: "evaluation",
          strictPublishedContent: false,
        }),
        provV2
      );

      // Publish v1 cleanly first
      const pub1 = atomic.atomicStaticPublish({
        root: tmpRoot,
        target: "evaluation",
        sourceDir: srcV1,
        sourceProvenancePath: provV1,
        watermark: 1,
      });
      expect(pub1.status).toBe("ok");

      const lockPath = path.join(tmpRoot, lib.DEFAULT_LOCK_REL_PATH);
      expect(fs.existsSync(lockPath)).toBe(false);

      // Simulate an active concurrent publisher holding the lock
      const releaseHolder = atomic.acquirePublishLock({
        root: tmpRoot,
        action: "publish",
        target: "evaluation",
        lockTtlMs: 60_000,
      });
      expect(fs.existsSync(lockPath)).toBe(true);

      try {
        // Concurrent publish must fail closed
        expect(() =>
          atomic.atomicStaticPublish({
            root: tmpRoot,
            target: "evaluation",
            sourceDir: srcV2,
            sourceProvenancePath: provV2,
            watermark: 2,
          })
        ).toThrow(/Concurrent static publish blocked/);

        // Concurrent rollback must also fail closed
        expect(() =>
          atomic.rollbackStaticPublish({
            root: tmpRoot,
            expectedTarget: "evaluation",
          })
        ).toThrow(/Concurrent static publish blocked/);

        // Active lockfile was NOT deleted by blocked contenders and live out/ is untouched
        expect(fs.existsSync(lockPath)).toBe(true);
        expect(fs.readFileSync(path.join(tmpRoot, "out", "index.html"), "utf8")).toContain(
          "v1-live"
        );
      } finally {
        releaseHolder();
      }

      // After holder releases lock, v2 publishes cleanly
      expect(fs.existsSync(lockPath)).toBe(false);
      const pub2 = atomic.atomicStaticPublish({
        root: tmpRoot,
        target: "evaluation",
        sourceDir: srcV2,
        sourceProvenancePath: provV2,
        watermark: 2,
      });
      expect(pub2.status).toBe("ok");
      expect(fs.existsSync(lockPath)).toBe(false);
      expect(fs.readFileSync(path.join(tmpRoot, "out", "index.html"), "utf8")).toContain(
        "v2-contender"
      );
    });

    it("reclaims stale locks past TTL and always releases lock on build/staging failure", async () => {
      const lib = await import("../scripts/cloudflare-artifact-lib.mjs");
      const atomic = await import("../scripts/atomic-static-publish.mjs");
      const tmpRoot = setupWorkspace();

      const srcV1 = path.join(tmpRoot, "src-v1");
      const srcBroken = path.join(tmpRoot, "src-broken");
      createValidExportFixture(srcV1, "stale-recovered");
      createValidExportFixture(srcBroken, "broken-missing-robots");
      fs.rmSync(path.join(srcBroken, "robots.txt"));

      const provV1 = path.join(tmpRoot, ".cloudflare-build", "prov.v1.json");
      const provBroken = path.join(tmpRoot, ".cloudflare-build", "prov.broken.json");
      lib.writeArtifactProvenance(
        lib.createArtifactProvenance({
          root: tmpRoot,
          outDir: srcV1,
          target: "evaluation",
          strictPublishedContent: false,
        }),
        provV1
      );
      lib.writeArtifactProvenance(
        lib.createArtifactProvenance({
          root: tmpRoot,
          outDir: srcBroken,
          target: "evaluation",
          strictPublishedContent: false,
        }),
        provBroken
      );

      // Write an already-expired stale lockfile (e.g. crashed CI runner)
      const lockPath = path.join(tmpRoot, lib.DEFAULT_LOCK_REL_PATH);
      fs.mkdirSync(path.dirname(lockPath), { recursive: true });
      fs.writeFileSync(
        lockPath,
        JSON.stringify({
          pid: 999999,
          token: "crashed-holder",
          action: "publish",
          target: "evaluation",
          acquiredAt: "2020-01-01T00:00:00.000Z",
          expiresAt: "2020-01-01T00:15:00.000Z",
        }),
        "utf8"
      );

      const pub = atomic.atomicStaticPublish({
        root: tmpRoot,
        target: "evaluation",
        sourceDir: srcV1,
        sourceProvenancePath: provV1,
      });
      expect(pub.status).toBe("ok");
      expect(fs.existsSync(lockPath)).toBe(false);

      // Failed publish must preserve last known-good out/ AND release the lock in finally
      expect(() =>
        atomic.atomicStaticPublish({
          root: tmpRoot,
          target: "evaluation",
          sourceDir: srcBroken,
          sourceProvenancePath: provBroken,
        })
      ).toThrow(/Missing or empty required static asset: robots\.txt/);

      expect(fs.existsSync(lockPath)).toBe(false);
      expect(fs.readFileSync(path.join(tmpRoot, "out", "index.html"), "utf8")).toContain(
        "stale-recovered"
      );
    });

    it("rejects stale integer and ISO watermarks (fail-closed) while allowing monotonic advancement and duplicate idempotency", async () => {
      const lib = await import("../scripts/cloudflare-artifact-lib.mjs");
      const atomic = await import("../scripts/atomic-static-publish.mjs");
      const tmpRoot = setupWorkspace();

      const srcV10 = path.join(tmpRoot, "src-v10");
      const srcV9Stale = path.join(tmpRoot, "src-v9");
      const srcV10Dup = path.join(tmpRoot, "src-v10-dup");
      const srcV11 = path.join(tmpRoot, "src-v11");
      createValidExportFixture(srcV10, "seq-10");
      createValidExportFixture(srcV9Stale, "seq-9-stale");
      createValidExportFixture(srcV10Dup, "seq-10"); // byte-for-byte identical to srcV10
      createValidExportFixture(srcV11, "seq-11");

      const mkProv = (dir: string, name: string) => {
        const p = path.join(tmpRoot, ".cloudflare-build", name);
        lib.writeArtifactProvenance(
          lib.createArtifactProvenance({
            root: tmpRoot,
            outDir: dir,
            target: "evaluation",
            strictPublishedContent: false,
          }),
          p
        );
        return p;
      };

      const prov10 = mkProv(srcV10, "prov.10.json");
      const prov9 = mkProv(srcV9Stale, "prov.9.json");
      const prov10Dup = mkProv(srcV10Dup, "prov.10-dup.json");
      const prov11 = mkProv(srcV11, "prov.11.json");

      // 1. Publish watermark 10
      const pub10 = atomic.atomicStaticPublish({
        root: tmpRoot,
        target: "evaluation",
        sourceDir: srcV10,
        sourceProvenancePath: prov10,
        watermark: 10,
      });
      expect(pub10.contentRevisionWatermark).toBe("10");
      expect(pub10.publishSequence).toBe(10);

      // 2. Reject stale watermark 9 via API and CLI -> live out/ remains seq-10
      expect(() =>
        atomic.atomicStaticPublish({
          root: tmpRoot,
          target: "evaluation",
          sourceDir: srcV9Stale,
          sourceProvenancePath: prov9,
          watermark: 9,
        })
      ).toThrow(/Refusing stale static publish: incoming watermark '9' is older than live verified watermark '10'/);

      const cliStale = spawnSync(
        process.execPath,
        [
          path.join(ROOT, "scripts", "atomic-static-publish.mjs"),
          "--target=evaluation",
          `--root=${tmpRoot}`,
          `--source-dir=${srcV9Stale}`,
          `--source-provenance=${prov9}`,
          "--watermark=9",
        ],
        { encoding: "utf8" }
      );
      expect(cliStale.status).toBe(1);
      expect(cliStale.stderr).toContain("Refusing stale static publish");
      expect(fs.readFileSync(path.join(tmpRoot, "out", "index.html"), "utf8")).toContain("seq-10");

      // 3. Reject incompatible watermark format (ISO vs existing int)
      expect(() =>
        atomic.atomicStaticPublish({
          root: tmpRoot,
          target: "evaluation",
          sourceDir: srcV11,
          sourceProvenancePath: prov11,
          watermark: "2026-12-06T12:00:00.000Z",
        })
      ).toThrow(/Incompatible watermark formats/);

      // 4. Duplicate publication event with identical content & equal watermark -> deterministic identical manifestSha256
      const pub10Dup = atomic.atomicStaticPublish({
        root: tmpRoot,
        target: "evaluation",
        sourceDir: srcV10Dup,
        sourceProvenancePath: prov10Dup,
        watermark: 10,
      });
      expect(pub10Dup.status).toBe("ok");
      expect(pub10Dup.manifestSha256).toBe(pub10.manifestSha256);

      // 5. Monotonic advancement to watermark 11 succeeds, and rollback restores watermark 10
      const pub11 = atomic.atomicStaticPublish({
        root: tmpRoot,
        target: "evaluation",
        sourceDir: srcV11,
        sourceProvenancePath: prov11,
        watermark: 11,
      });
      expect(pub11.contentRevisionWatermark).toBe("11");
      expect(pub11.publishSequence).toBe(11);
      expect(pub11.manifestSha256).not.toBe(pub10.manifestSha256);

      const rb = atomic.rollbackStaticPublish({
        root: tmpRoot,
        expectedTarget: "evaluation",
      });
      expect(rb.status).toBe("ok");
      expect(rb.manifestSha256).toBe(pub10.manifestSha256);
      expect(rb.contentRevisionWatermark).toBe("10");
      expect(fs.readFileSync(path.join(tmpRoot, "out", "index.html"), "utf8")).toContain("seq-10");

      // 6. Verify ISO-8601 watermark monotonicity in a clean root
      const isoRoot = setupWorkspace();
      const isoNew = path.join(isoRoot, "iso-new");
      const isoOld = path.join(isoRoot, "iso-old");
      createValidExportFixture(isoNew, "iso-new");
      createValidExportFixture(isoOld, "iso-old");
      const provIsoNew = path.join(isoRoot, ".cloudflare-build", "iso-new.json");
      const provIsoOld = path.join(isoRoot, ".cloudflare-build", "iso-old.json");
      lib.writeArtifactProvenance(
        lib.createArtifactProvenance({
          root: isoRoot,
          outDir: isoNew,
          target: "evaluation",
          strictPublishedContent: false,
        }),
        provIsoNew
      );
      lib.writeArtifactProvenance(
        lib.createArtifactProvenance({
          root: isoRoot,
          outDir: isoOld,
          target: "evaluation",
          strictPublishedContent: false,
        }),
        provIsoOld
      );

      const pubIso = atomic.atomicStaticPublish({
        root: isoRoot,
        target: "evaluation",
        sourceDir: isoNew,
        sourceProvenancePath: provIsoNew,
        watermark: "2026-12-06T12:00:00.000Z",
      });
      expect(pubIso.contentRevisionWatermark).toBe("2026-12-06T12:00:00.000Z");

      expect(() =>
        atomic.atomicStaticPublish({
          root: isoRoot,
          target: "evaluation",
          sourceDir: isoOld,
          sourceProvenancePath: provIsoOld,
          watermark: "2026-12-06T11:59:59.000Z",
        })
      ).toThrow(/Refusing stale static publish/);
    });
  });

  describe("3. Strict publish/unpublish lifecycle parity (STRICT_PUBLISHED_CONTENT=1)", () => {
    it("enforces draft absent -> published present -> unpublished absent with zero Git resurrection, and fails on DB outage", async () => {
      process.env.CLOUDFLARE_WORKERS = "1";
      process.env.STRICT_PUBLISHED_CONTENT = "1";
      process.env.DATABASE_URL =
        "postgresql://bvilder_app_runtime:redacted@ep-isolated.neon.tech/neondb?sslmode=require";
      seedBaselineIntoMockDb();

      const baseExp = BUNDLED_GIT_BASELINE.experiments[0] as Record<string, unknown>;
      const lifecycleSlug = "automated-publish-lifecycle-check";
      const now = new Date().toISOString();

      // Stage 1: Draft item created in Neon -> absent from public export, present with includeDrafts
      mockContentStore.set(`experiments:${lifecycleSlug}`, {
        collection: "experiments",
        item_id: lifecycleSlug,
        publication_status: "draft",
        version: 1,
        payload: {
          ...baseExp,
          slug: lifecycleSlug,
          title: "Lifecycle Check Draft",
          publicationStatus: "draft",
        },
        content_sha256: "sha-v1",
        source: "studio",
        updated_by: "thebvilder",
        created_at: now,
        updated_at: now,
      });

      const pubStage1 = await getAllExperiments();
      expect(pubStage1.map((e) => e.slug)).not.toContain(lifecycleSlug);
      const draftStage1 = await getAllExperiments({ includeDrafts: true });
      expect(draftStage1.map((e) => e.slug)).toContain(lifecycleSlug);

      // Stage 2: Promoted to published -> present in public export
      const rowV1 = mockContentStore.get(`experiments:${lifecycleSlug}`)!;
      mockContentStore.set(`experiments:${lifecycleSlug}`, {
        ...rowV1,
        publication_status: "published",
        version: 2,
        payload: {
          ...(rowV1.payload as Record<string, unknown>),
          title: "Lifecycle Check Published",
          publicationStatus: "published",
        },
      });

      const pubStage2 = await getAllExperiments();
      expect(pubStage2.map((e) => e.slug)).toContain(lifecycleSlug);

      // Stage 3: Unpublished back to draft -> absent from public export; AND unpublishing an
      // existing Git-baseline project ('treasury-guard') cannot be resurrected by Git fallback!
      mockContentStore.set(`experiments:${lifecycleSlug}`, {
        ...rowV1,
        publication_status: "draft",
        version: 3,
        payload: {
          ...(rowV1.payload as Record<string, unknown>),
          title: "Lifecycle Check Unpublished",
          publicationStatus: "draft",
        },
      });

      const tgRow = mockContentStore.get("projects:treasury-guard")!;
      mockContentStore.set("projects:treasury-guard", {
        ...tgRow,
        publication_status: "draft",
        version: 2,
        payload: {
          ...(tgRow.payload as Record<string, unknown>),
          publicationStatus: "draft",
        },
      });

      const [pubExpsStage3, pubProjsStage3, pubResStage3, pubJourStage3] = await Promise.all([
        getAllExperiments(),
        getAllProjects(),
        getAllResearch(),
        getAllJournalEntries(),
      ]);
      expect(pubExpsStage3.map((e) => e.slug)).not.toContain(lifecycleSlug);
      expect(pubProjsStage3.map((p) => p.slug)).not.toContain("treasury-guard");
      expect(pubProjsStage3).toHaveLength(2);
      expect(pubResStage3).toHaveLength(3);
      expect(pubJourStage3).toHaveLength(5);

      // Stage 4: DB outage fails strict build immediately (zero silent fallback)
      mockDbShouldThrow = true;
      await expect(getAllProjects()).rejects.toThrow(
        "Authoritative content read failed; refusing static release"
      );
      await expect(getAllExperiments()).rejects.toThrow(
        "Authoritative content read failed; refusing static release"
      );
    });
  });
});

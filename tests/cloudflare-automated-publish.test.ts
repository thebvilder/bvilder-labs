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
    it("is strictly locked to the cloudflare-evaluation environment & branch with durable cross-run tracking, authenticated verification, and rollback", () => {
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

      // Isolated GitHub Environment + branch enforcement
      expect(yaml).toMatch(/environment:\s*\n\s*name:\s*cloudflare-evaluation/);
      expect(yaml).toContain("refs/heads/infra/cloudflare-static-api");
      expect(yaml).toContain("ref: infra/cloudflare-static-api");

      // Target-locked to evaluation with strict authoritative Neon content & durable ledger
      expect(yaml).toContain("STATIC_EXPORT_TARGET: evaluation");
      expect(yaml).toContain('STRICT_PUBLISHED_CONTENT: "1"');
      expect(yaml).toContain("node scripts/publish-ledger.mjs");
      expect(yaml).toContain("node scripts/atomic-static-publish.mjs --target=evaluation --strict=1");
      expect(yaml).toContain("node scripts/verify-deploy-target.mjs --target=evaluation");
      expect(yaml).toContain("npm run check:bundles");
      expect(yaml).toContain("wrangler@4 versions upload --env evaluation");
      expect(yaml).toContain("wrangler@4 versions deploy");
      expect(yaml).toContain("--env evaluation --yes");
      expect(yaml).toContain("node scripts/verify-eval-edge-content.mjs");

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

      // Allowed environment-scoped evaluation secrets only
      const secretRefs = Array.from(yaml.matchAll(/secrets\.([A-Z0-9_]+)/g)).map((m) => m[1]);
      expect(new Set(secretRefs)).toEqual(
        new Set([
          "CLOUDFLARE_API_TOKEN",
          "CLOUDFLARE_ACCOUNT_ID",
          "EVAL_NEON_DATABASE_URL",
          "EVAL_ACCESS_TOKEN",
        ])
      );

      // Automatic verified previous-version rollback & durable lease release present
      expect(yaml).toContain("if: failure() && steps.deploy_eval.outcome == 'success'");
      expect(yaml).toContain("wrangler@4 rollback --env evaluation --yes");
      expect(yaml).toContain("node scripts/publish-ledger.mjs rollback");
      expect(yaml).toContain("node scripts/publish-ledger.mjs release");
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

  describe("4. Durable cross-run monotonic publish ledger (scripts/publish-ledger.mjs)", () => {
    function createMockLedgerSql(initialRevId = 10) {
      let maxRevisionId = initialRevId;
      const stateMap = new Map<string, Record<string, unknown>>();
      const runs: Array<Record<string, unknown>> = [];
      const contentRows: Array<Record<string, unknown>> = [
        {
          collection: "projects",
          item_id: "treasury-guard",
          publication_status: "published",
          version: 2,
          content_sha256: "sha-tg-v2",
          payload: { name: "Treasury Guard" },
        },
        {
          collection: "experiments",
          item_id: "hidden-draft-exp",
          publication_status: "draft",
          version: 1,
          content_sha256: "sha-draft-v1",
          payload: { title: "Hidden Draft Experiment" },
        },
      ];

      const sql = async (strings: TemplateStringsArray, ...values: unknown[]) => {
        const q = strings.join(" ").replace(/\s+/g, " ").trim();
        if (q.startsWith("INSERT INTO static_publish_state")) {
          const [target, workerName] = values as [string, string];
          if (!stateMap.has(target)) {
            stateMap.set(target, {
              target,
              worker_name: workerName,
              last_content_revision_id: 0,
              last_content_snapshot_sha256: "",
              last_manifest_sha256: "",
              active_worker_version_id: null,
              previous_worker_version_id: null,
              active_git_sha: null,
              active_run_id: null,
              lease_owner: null,
              lease_expires_at: null,
            });
          }
          return [];
        }
        if (q.startsWith("UPDATE static_publish_state SET lease_owner =") && q.includes("RETURNING")) {
          const [leaseOwner, ttlSec, target] = values as [string, number, string];
          const row = stateMap.get(target);
          if (!row) return [];
          const now = Date.now();
          const exp = row.lease_expires_at ? Date.parse(String(row.lease_expires_at)) : 0;
          if (row.lease_owner && exp > now) {
            return [];
          }
          row.lease_owner = leaseOwner;
          row.lease_expires_at = new Date(now + ttlSec * 1000).toISOString();
          return [{ ...row }];
        }
        if (q.startsWith("SELECT lease_owner, lease_expires_at FROM static_publish_state")) {
          const [target] = values as [string];
          const row = stateMap.get(target);
          return row ? [{ lease_owner: row.lease_owner, lease_expires_at: row.lease_expires_at }] : [];
        }
        if (q.startsWith("UPDATE static_publish_state SET lease_owner = NULL")) {
          const [target, leaseOwner] = values as [string, string];
          const row = stateMap.get(target);
          if (row && row.lease_owner === leaseOwner) {
            row.lease_owner = null;
            row.lease_expires_at = null;
            return [{ target }];
          }
          return [];
        }
        if (q.startsWith("SELECT COALESCE(MAX(id), 0) AS max_revision_id")) {
          return [{ max_revision_id: maxRevisionId }];
        }
        if (q.startsWith("SELECT collection, item_id, publication_status")) {
          return [...contentRows];
        }
        if (q.startsWith("INSERT INTO static_publish_runs")) {
          const [
            target,
            action,
            contentRevisionId,
            contentSnapshotSha256,
            manifestSha256,
            workerVersionId,
            previousWorkerVersionId,
            gitSha,
            runnerId,
            reason,
          ] = values;
          runs.push({
            target,
            action,
            contentRevisionId,
            contentSnapshotSha256,
            manifestSha256,
            workerVersionId,
            previousWorkerVersionId,
            gitSha,
            runnerId,
            reason,
          });
          return [];
        }
        if (q.startsWith("UPDATE static_publish_state SET last_content_revision_id =")) {
          const [rev, snap, manifest, prevVer, newVer, gitSha, runnerId, target, leaseOwner] =
            values as [number, string, string, string | null, string, string | null, string | null, string, string];
          const row = stateMap.get(target);
          if (!row || row.lease_owner !== leaseOwner || Number(row.last_content_revision_id) > rev) {
            return [];
          }
          row.previous_worker_version_id = prevVer ?? row.active_worker_version_id;
          row.active_worker_version_id = newVer;
          row.last_content_revision_id = rev;
          row.last_content_snapshot_sha256 = snap;
          row.last_manifest_sha256 = manifest;
          row.active_git_sha = gitSha;
          row.active_run_id = runnerId;
          row.lease_owner = null;
          row.lease_expires_at = null;
          return [{ ...row }];
        }
        if (q.startsWith("UPDATE static_publish_state SET active_worker_version_id =")) {
          const [restored, leaseOwner, , target] = values as [string, string, string, string];
          const row = stateMap.get(target);
          if (row) {
            row.active_worker_version_id = restored;
            if (row.lease_owner === leaseOwner) {
              row.lease_owner = null;
              row.lease_expires_at = null;
            }
          }
          return [];
        }
        return [];
      };

      return {
        sql,
        runs,
        stateMap,
        setMaxRevision: (n: number) => {
          maxRevisionId = n;
        },
        contentRows,
      };
    }

    it("enforces cross-runner leases, durable monotonic revisions, idempotent skips, commit & rollback", async () => {
      const ledger = await import("../scripts/publish-ledger.mjs");
      const mock = createMockLedgerSql(10);
      const v1 = "11111111-1111-4111-8111-111111111111";
      const v2 = "22222222-2222-4222-8222-222222222222";

      // Runner A acquires durable lease and plans rev 10
      const planA = await ledger.planDurablePublish(mock.sql, {
        target: "evaluation",
        gitSha: "aaaa111",
        runnerId: "gha-runner-1",
      });
      expect(planA.action).toBe("publish");
      expect(planA.currentRevisionId).toBe(10);
      expect(planA.publishedItems.map((i: { itemId: string }) => i.itemId)).toEqual(["treasury-guard"]);
      expect(planA.draftItems.map((i: { itemId: string }) => i.itemId)).toEqual(["hidden-draft-exp"]);

      // Concurrent Runner B is blocked fail-closed across separate hosts
      const planB = await ledger.planDurablePublish(mock.sql, {
        target: "evaluation",
        gitSha: "aaaa111",
        runnerId: "gha-runner-2",
      });
      expect(planB.action).toBe("lease_held");

      // Runner A commits rev 10 + v1
      const commitA = await ledger.commitDurablePublish(mock.sql, {
        target: "evaluation",
        leaseOwner: planA.leaseOwner,
        revisionId: 10,
        contentSnapshotSha256: planA.contentSnapshotSha256,
        manifestSha256: "a".repeat(64),
        workerVersionId: v1,
        gitSha: "aaaa111",
        runnerId: "gha-runner-1",
      });
      expect(commitA.action).toBe("committed");
      expect(commitA.activeWorkerVersionId).toBe(v1);

      // Separate Runner C with identical revision/snapshot/sha skips idempotently
      const planIdem = await ledger.planDurablePublish(mock.sql, {
        target: "evaluation",
        gitSha: "aaaa111",
        runnerId: "gha-runner-3",
      });
      expect(planIdem.action).toBe("skip_idempotent");

      // Separate Runner D arriving late with stale requestedRevision=9 is rejected fail-closed
      const planStale = await ledger.planDurablePublish(mock.sql, {
        target: "evaluation",
        requestedRevision: 9,
        gitSha: "aaaa111",
        runnerId: "gha-runner-4",
      });
      expect(planStale.action).toBe("rejected_stale");
      expect(planStale.error).toContain("Refusing stale cross-run publish");

      // New content revision 11 advances cleanly and supports verified rollback to v1
      mock.setMaxRevision(11);
      const planNext = await ledger.planDurablePublish(mock.sql, {
        target: "evaluation",
        gitSha: "aaaa111",
        runnerId: "gha-runner-5",
      });
      expect(planNext.action).toBe("publish");
      expect(planNext.previousActiveVersionId).toBe(v1);

      const rb = await ledger.recordDurableRollback(mock.sql, {
        target: "evaluation",
        leaseOwner: planNext.leaseOwner,
        restoredVersionId: v1,
        failedVersionId: v2,
        revisionId: 11,
        contentSnapshotSha256: planNext.contentSnapshotSha256,
        gitSha: "aaaa111",
        runnerId: "gha-runner-5",
      });
      expect(rb.action).toBe("rolled_back");
      expect(rb.restoredWorkerVersionId).toBe(v1);
      expect(mock.runs.map((r) => r.action)).toEqual([
        "published",
        "skipped_idempotent",
        "rejected_stale",
        "rolled_back",
      ]);
    });
  });

  describe("5. Authenticated evaluation edge content verifier (scripts/verify-eval-edge-content.mjs)", () => {
    it("verifies unauth 401/noindex, auth health, published presence, draft absence, and fails closed on leaked drafts", async () => {
      const verifier = await import("../scripts/verify-eval-edge-content.mjs");
      const token = "eval-token-unit-test";
      let leakDraft = false;

      const mockFetch = async (input: string, init?: RequestInit) => {
        const u = new URL(input);
        const h = new Headers(init?.headers || {});
        const provided = h.get("x-eval-token");
        const baseHeaders = {
          "x-robots-tag": "noindex, nofollow",
          "x-frame-options": "DENY",
          "cache-control": "no-store",
        };
        if (provided !== token) {
          return new Response("Unauthorized", { status: 401, headers: baseHeaders });
        }
        if (u.pathname === "/api/health") {
          return new Response(
            JSON.stringify({ persistenceMode: "neon-postgresql", studioStorage: "neon-postgresql" }),
            { status: 200, headers: { ...baseHeaders, "content-type": "application/json" } }
          );
        }
        if (u.pathname === "/projects/treasury-guard") {
          return new Response("<html>Treasury Guard</html>", { status: 200, headers: baseHeaders });
        }
        if (u.pathname === "/projects/unpublished-secret-proj") {
          return new Response(leakDraft ? "<html>Unpublished Secret</html>" : "Not Found", {
            status: leakDraft ? 200 : 404,
            headers: baseHeaders,
          });
        }
        if (u.pathname === "/projects") {
          return new Response(
            leakDraft ? "<html>Treasury Guard Unpublished Secret</html>" : "<html>Treasury Guard</html>",
            { status: 200, headers: baseHeaders }
          );
        }
        return new Response("<html>OK</html>", { status: 200, headers: baseHeaders });
      };

      const passRes = await verifier.verifyEvaluationEdgeContent({
        baseUrl: "https://bvilder-labs-static-api.bvilder-labs.workers.dev",
        evalToken: token,
        publishedItems: [{ collection: "projects", itemId: "treasury-guard", title: "Treasury Guard" }],
        draftItems: [{ collection: "projects", itemId: "unpublished-secret-proj", title: "Unpublished Secret" }],
        fetchImpl: mockFetch,
      });
      expect(passRes.ok).toBe(true);
      expect(passRes.errors).toEqual([]);

      // Simulate leaked draft -> must fail closed!
      leakDraft = true;
      const failRes = await verifier.verifyEvaluationEdgeContent({
        baseUrl: "https://bvilder-labs-static-api.bvilder-labs.workers.dev",
        evalToken: token,
        publishedItems: [{ collection: "projects", itemId: "treasury-guard", title: "Treasury Guard" }],
        draftItems: [{ collection: "projects", itemId: "unpublished-secret-proj", title: "Unpublished Secret" }],
        fetchImpl: mockFetch,
      });
      expect(failRes.ok).toBe(false);
      expect(failRes.errors.join("\n")).toContain("Unpublished Secret");
      expect(failRes.errors.join("\n")).toContain("expected 404, got 200");
    });
  });

  describe("6. Protected interactive browser eval-gate unlock + OAuth round-trip (worker/index.ts)", () => {
    it("serves 401 HTML gate on /studio, unlocks via POST /__eval_unlock cookie, completes real OAuth callback & logout", async () => {
      const workerMod = await import("../worker/index");
      const worker = workerMod.default;

      process.env.GITHUB_CLIENT_ID = "eval-client-id";
      process.env.GITHUB_CLIENT_SECRET = "eval-client-secret";
      process.env.STUDIO_SESSION_SECRET = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
      process.env.OWNER_GITHUB_LOGIN = "thebvilder";
      process.env.NEXT_PUBLIC_SITE_URL = "https://bvilder-labs-static-api.bvilder-labs.workers.dev";

      const env = {
        EVAL_GATE_ENABLED: "true",
        EVAL_ACCESS_TOKEN: "super-secret-eval-gate-token",
        ASSETS: {
          fetch: async () =>
            new Response("<html><body>Studio Shell</body></html>", {
              status: 200,
              headers: { "content-type": "text/html; charset=utf-8" },
            }),
        },
      };

      const origin = "https://bvilder-labs-static-api.bvilder-labs.workers.dev";
      const host = "bvilder-labs-static-api.bvilder-labs.workers.dev";

      // 1. Unauthenticated browser GET /studio returns HTTP 401 + noindex + HTML unlock form
      const gateRes = await worker.fetch(
        new Request(`${origin}/studio`, { headers: { Accept: "text/html", Host: host } }),
        env
      );
      expect(gateRes.status).toBe(401);
      expect(gateRes.headers.get("x-robots-tag")).toBe("noindex, nofollow");
      const gateHtml = await gateRes.text();
      expect(gateHtml).toContain('action="/__eval_unlock"');

      // 2. Wrong token rejected with 401
      const badUnlock = await worker.fetch(
        new Request(`${origin}/__eval_unlock`, {
          method: "POST",
          headers: {
            Host: host,
            Origin: origin,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: "token=wrong-token&next=/studio",
        }),
        env
      );
      expect(badUnlock.status).toBe(401);

      // 3. Valid token sets HttpOnly Secure SameSite=Lax cookie & redirects 303 to /studio
      const okUnlock = await worker.fetch(
        new Request(`${origin}/__eval_unlock`, {
          method: "POST",
          headers: {
            Host: host,
            Origin: origin,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: `token=${encodeURIComponent(env.EVAL_ACCESS_TOKEN)}&next=/studio`,
        }),
        env
      );
      expect(okUnlock.status).toBe(303);
      expect(okUnlock.headers.get("location")).toBe(`${origin}/studio`);
      const evalSetCookie = okUnlock.headers.get("set-cookie") || "";
      expect(evalSetCookie).toContain("bvilder_eval_token=");
      expect(evalSetCookie).toContain("HttpOnly");
      expect(evalSetCookie).toContain("Secure");
      expect(evalSetCookie).toContain("SameSite=Lax");
      const evalCookiePair = evalSetCookie.split(";")[0];

      // 4. With eval cookie, browser initiates GitHub OAuth and receives state cookie
      const initRes = await worker.fetch(
        new Request(`${origin}/api/auth/github`, {
          headers: { Cookie: evalCookiePair },
        }),
        env
      );
      expect(initRes.status).toBe(302);
      const ghUrl = new URL(initRes.headers.get("location")!);
      expect(ghUrl.origin).toBe("https://github.com");
      expect(ghUrl.searchParams.get("scope")).toBe("read:user");
      expect(ghUrl.searchParams.get("redirect_uri")).toBe(`${origin}/api/auth/callback`);
      const state = ghUrl.searchParams.get("state")!;
      const stateCookiePair = (initRes.headers.get("set-cookie") || "").split(";")[0];

      // 5. GitHub redirects back to /api/auth/callback with authorization code + cookies
      const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const u = String(input);
        if (u === "https://github.com/login/oauth/access_token") {
          return new Response(JSON.stringify({ access_token: "gho_test_exchange_token" }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        if (u === "https://api.github.com/user") {
          return new Response(JSON.stringify({ login: "thebvilder", name: "BVILDER LABS" }), {
            status: 200,
            headers: { "content-type": "application/json" },
          });
        }
        throw new Error(`Unexpected external fetch: ${u}`);
      });

      try {
        const cbRes = await worker.fetch(
          new Request(`${origin}/api/auth/callback?code=real_auth_code_123&state=${state}`, {
            headers: { Cookie: `${evalCookiePair}; ${stateCookiePair}` },
          }),
          env
        );
        expect(cbRes.status).toBe(302);
        expect(cbRes.headers.get("location")).toBe(`${origin}/studio`);
        const setCookies = cbRes.headers.getSetCookie ? cbRes.headers.getSetCookie() : [cbRes.headers.get("set-cookie") || ""];
        const sessionCookieLine = setCookies.find((c) => c.startsWith("bvilder_studio_session="));
        expect(sessionCookieLine).toBeTruthy();
        const sessionPair = sessionCookieLine!.split(";")[0];

        // 6. Owner session verified active
        const sessRes = await worker.fetch(
          new Request(`${origin}/api/auth/session`, {
            headers: { Cookie: `${evalCookiePair}; ${sessionPair}` },
          }),
          env
        );
        expect(sessRes.status).toBe(200);
        const sessJson = (await sessRes.json()) as { authenticated: boolean; login: string };
        expect(sessJson.authenticated).toBe(true);
        expect(sessJson.login).toBe("thebvilder");

        // 7. Logout revokes owner session
        const logoutRes = await worker.fetch(
          new Request(`${origin}/api/auth/logout`, {
            method: "POST",
            headers: { Host: host, Origin: origin, Cookie: `${evalCookiePair}; ${sessionPair}` },
          }),
          env
        );
        expect(logoutRes.status).toBe(200);
        expect(logoutRes.headers.get("set-cookie")).toContain("Max-Age=0");
      } finally {
        fetchSpy.mockRestore();
      }
    });
  });
});

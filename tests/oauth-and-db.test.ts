import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STUDIO_SESSION_COOKIE, OAUTH_STATE_COOKIE } from "@/lib/auth";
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

const mockCookieMap = new Map<string, string>();
const mockContactCalls: Array<{ values: unknown[] }> = [];
const mockContentStore = new Map<string, MockContentRow>();
const mockRevisionsStore: MockRevisionRow[] = [];
let mockRevisionSeq = 1;
let mockDbShouldThrow = false;

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) => {
      const value = mockCookieMap.get(name);
      return value ? { name, value } : undefined;
    },
  })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock("@neondatabase/serverless", () => ({
  neon: vi.fn(() => {
    return async (strings: TemplateStringsArray, ...values: unknown[]) => {
      if (mockDbShouldThrow) {
        throw new Error("Simulated Neon PostgreSQL connection timeout");
      }

      const sqlText = strings.join(" ").replace(/\s+/g, " ").trim();

      if (sqlText.includes("INSERT INTO contact_inquiries")) {
        mockContactCalls.push({ values });
        return [];
      }

      // SELECT list from studio_content
      if (sqlText.startsWith("SELECT collection, item_id, publication_status")) {
        const filterCol = values[0] ? String(values[0]) : null;
        return Array.from(mockContentStore.values()).filter(
          (r) => !filterCol || r.collection === filterCol
        );
      }

      // SELECT meta from studio_content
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

      // Seed baseline CTE (ON CONFLICT DO NOTHING)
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

      // Create new record CTE
      if (sqlText.includes("WITH ins AS ( INSERT INTO studio_content")) {
        const [collection, itemId, pubStatus, serialized, sha256, actor, action, , summary] =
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
          actor_login: actor,
          summary,
          restored_from_version: null,
          created_at: now,
        });
        return [{ id, version: 1 }];
      }

      // Restore revision CTE
      if (sqlText.includes("'restore', publication_status")) {
        const [
          pubStatus,
          serialized,
          sha256,
          actor,
          collection,
          itemId,
          expectedVersion,
          ,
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
        const nextVersion = existing.version + 1;
        const now = new Date().toISOString();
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
          actor_login: actor,
          summary,
          restored_from_version: targetVersion,
          created_at: now,
        });
        return [{ id, version: nextVersion }];
      }

      // Update record CTE
      if (sqlText.includes("WITH upd AS ( UPDATE studio_content")) {
        const [
          pubStatus,
          serialized,
          sha256,
          actor,
          collection,
          itemId,
          expectedVersion,
          action,
          ,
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
        const nextVersion = existing.version + 1;
        const now = new Date().toISOString();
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
          actor_login: actor,
          summary,
          restored_from_version: null,
          created_at: now,
        });
        return [{ id, version: nextVersion }];
      }

      // Delete draft CTE
      if (sqlText.includes("WITH del AS ( DELETE FROM studio_content")) {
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
        const deletedVersion = existing.version + 1;
        const id = mockRevisionSeq++;
        mockRevisionsStore.push({
          id,
          collection,
          item_id: itemId,
          version: deletedVersion,
          action: "delete_draft",
          publication_status: "draft",
          payload: existing.payload,
          content_sha256: existing.content_sha256,
          actor_login: actor,
          summary,
          restored_from_version: null,
          created_at: new Date().toISOString(),
        });
        return [{ id, version: deletedVersion }];
      }

      // Fetch single revision for restore
      if (sqlText.startsWith("SELECT version, payload, publication_status FROM studio_content_revisions")) {
        const [collection, itemId, targetVersion] = values as [string, string, number];
        const match = [...mockRevisionsStore]
          .reverse()
          .find(
            (r) =>
              r.collection === collection &&
              r.item_id === itemId &&
              r.version === targetVersion
          );
        return match ? [match] : [];
      }

      // List revisions for item
      if (sqlText.includes("FROM studio_content_revisions WHERE collection =")) {
        const [collection, itemId, limit] = values as [string, string, number];
        return mockRevisionsStore
          .filter((r) => r.collection === collection && r.item_id === itemId)
          .sort((a, b) => b.version - a.version || b.id - a.id)
          .slice(0, limit);
      }

      return [];
    };
  }),
}));

import { GET as githubAuthGet } from "@/app/api/auth/github/route";
import { GET as githubCallbackGet } from "@/app/api/auth/callback/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import {
  DELETE as studioContentDelete,
  GET as studioContentGet,
  PUT as studioContentPut,
} from "@/app/api/studio/content/route";
import {
  GET as studioRevisionsGet,
  POST as studioRevisionsPost,
} from "@/app/api/studio/revisions/route";
import sitemap from "@/app/sitemap";
import { getAllProjects, getProjectBySlug } from "@/lib/content";
import { persistContactInquiry } from "@/lib/db";
import { clearRateLimitBuckets } from "@/lib/rate-limit";
import { seedBaselineRecordIfMissing } from "@/lib/studio-db";

function grantOwnerSession() {
  const signedToken = signSessionToken({
    login: "thebvilder",
    name: "BVILDER LABS",
    iat: Date.now(),
    exp: Date.now() + 60_000,
  });
  mockCookieMap.set(STUDIO_SESSION_COOKIE, signedToken);
}

describe("GitHub OAuth, Owner-Only Admin & Neon Studio Persistence", () => {
  const savedEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    mockCookieMap.clear();
    mockContactCalls.length = 0;
    mockContentStore.clear();
    mockRevisionsStore.length = 0;
    mockRevisionSeq = 1;
    mockDbShouldThrow = false;
    clearRateLimitBuckets();
    process.env.GITHUB_CLIENT_ID = "test-client-id";
    process.env.GITHUB_CLIENT_SECRET = "test-client-secret";
    process.env.OWNER_GITHUB_LOGIN = "thebvilder";
    process.env.STUDIO_SESSION_SECRET =
      "0123456789abcdef0123456789abcdef0123456789abcdef";
    delete process.env.DATABASE_URL;
    delete process.env.VERCEL;
  });

  afterEach(() => {
    process.env = { ...savedEnv };
    global.fetch = originalFetch;
  });

  it("fails closed (HTTP 503) on /api/auth/github when OAuth env vars are missing", async () => {
    delete process.env.GITHUB_CLIENT_ID;
    const req = new Request("http://localhost:3000/api/auth/github");
    const res = await githubAuthGet(req);
    expect(res.status).toBe(503);
  });

  it("initiates GitHub OAuth with HttpOnly state cookie when configured", async () => {
    const req = new Request("http://localhost:3000/api/auth/github");
    const res = await githubAuthGet(req);
    expect(res.status).toBe(307);

    const location = res.headers.get("location") ?? "";
    expect(location).toContain("https://github.com/login/oauth/authorize");
    expect(location).toContain("client_id=test-client-id");
    expect(location).toContain("scope=read%3Auser");

    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${OAUTH_STATE_COOKIE}=`);
    expect(setCookie.toLowerCase()).toContain("httponly");
  });

  it("rejects callback with mismatched CSRF state parameter", async () => {
    mockCookieMap.set(OAUTH_STATE_COOKIE, "expected-state-token");
    const req = new Request(
      "http://localhost:3000/api/auth/callback?code=abc&state=wrong-state"
    );
    const res = await githubCallbackGet(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/studio?error=invalid_state");
  });

  it("rejects non-owner GitHub accounts even after valid OAuth token exchange", async () => {
    mockCookieMap.set(OAUTH_STATE_COOKIE, "valid-state-123");
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "gho_fake_token" }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ login: "intruder-account", name: "Intruder" }), {
          status: 200,
        })
      );

    const req = new Request(
      "http://localhost:3000/api/auth/callback?code=valid-code&state=valid-state-123"
    );
    const res = await githubCallbackGet(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/studio?error=unauthorized");
    expect(res.headers.get("set-cookie") ?? "").not.toContain(
      `${STUDIO_SESSION_COOKIE}=`
    );
  });

  it("sends RFC 6749 form-encoded token exchange with matching redirect_uri and logs sanitized GitHub OAuth error codes without exposing secrets", async () => {
    mockCookieMap.set(OAUTH_STATE_COOKIE, "valid-state-diag");
    const logSpy = vi.spyOn(console, "info").mockImplementation(() => {});

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          error: "incorrect_client_credentials",
          error_description: "The client_id and/or client_secret passed are incorrect.",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    global.fetch = fetchMock;

    const req = new Request(
      "http://localhost:3000/api/auth/callback?code=secret-auth-code-xyz&state=valid-state-diag"
    );
    const res = await githubCallbackGet(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/studio?error=exchange_failed");
    expect(res.headers.get("set-cookie") ?? "").toContain("Max-Age=0");

    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(tokenUrl).toBe("https://github.com/login/oauth/access_token");
    const headers = tokenInit.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/x-www-form-urlencoded");
    expect(headers.Accept).toBe("application/json");
    expect(headers["User-Agent"]).toBe("bvilder-labs-studio");
    const form = new URLSearchParams(String(tokenInit.body));
    expect(form.get("redirect_uri")).toBe("http://localhost:3000/api/auth/callback");

    const logged = logSpy.mock.calls.map((c) => String(c[0])).join("\n");
    expect(logged).toContain("studio.auth_token_exchange_failed");
    expect(logged).toContain("incorrect_client_credentials");
    expect(logged).not.toContain("test-client-secret");
    expect(logged).not.toContain("secret-auth-code-xyz");
    logSpy.mockRestore();
  });

  it("handles provider access_denied cleanly without calling token endpoint", async () => {
    const fetchMock = vi.fn();
    global.fetch = fetchMock;
    const req = new Request(
      "http://localhost:3000/api/auth/callback?error=access_denied"
    );
    const res = await githubCallbackGet(req);
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toContain("/studio?error=access_denied");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("grants signed HttpOnly session cookie exclusively to allowlisted owner and enforces logout invalidation", async () => {
    mockCookieMap.set(OAUTH_STATE_COOKIE, "valid-state-owner");
    global.fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: "gho_owner_token" }), {
          status: 200,
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ login: "thebvilder", name: "BVILDER LABS" }), {
          status: 200,
        })
      );

    const cbRes = await githubCallbackGet(
      new Request("http://localhost:3000/api/auth/callback?code=owner-code&state=valid-state-owner")
    );
    expect(cbRes.status).toBe(307);
    expect(cbRes.headers.get("location")).toMatch(/\/studio$/);
    expect(cbRes.headers.get("set-cookie") ?? "").toContain(`${STUDIO_SESSION_COOKIE}=`);

    grantOwnerSession();
    const studioRes = await studioContentGet();
    expect(studioRes.status).toBe(200);

    // Cross-origin logout blocked
    const crossOrigin = new Request("http://localhost:3000/api/auth/logout", {
      method: "POST",
      headers: { origin: "https://evil.example", host: "localhost:3000" },
    });
    expect((await logoutPost(crossOrigin)).status).toBe(403);

    // Valid logout clears cookie and revokes access to /api/studio/content & /api/studio/revisions
    const validLogout = new Request("http://localhost:3000/api/auth/logout", {
      method: "POST",
      headers: { origin: "http://localhost:3000", host: "localhost:3000" },
    });
    const logoutRes = await logoutPost(validLogout);
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get("set-cookie") ?? "").toContain("Max-Age=0");

    mockCookieMap.delete(STUDIO_SESSION_COOKIE);
    expect((await studioContentGet()).status).toBe(401);
    expect(
      (
        await studioRevisionsGet(
          new Request("http://localhost:3000/api/studio/revisions?collection=projects&id=velo")
        )
      ).status
    ).toBe(401);
  });

  it("supports full Neon transactional lifecycle: create, optimistic concurrency 409, revision restore, publish/unpublish, and draft-only delete", async () => {
    process.env.DATABASE_URL = "postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require";
    process.env.VERCEL = "1";
    grantOwnerSession();

    const baseDraft = {
      slug: "synthetic-neon-draft",
      title: "Synthetic Neon Draft v1",
      summary: "Temporary experiment verifying Neon transactional persistence and revision history.",
      category: "Software",
      status: "Technical Spike",
      publicationStatus: "draft",
      date: "2026-12-05",
      hypothesis: "Neon CTE transactions record every revision atomically with optimistic locking.",
      whatWorks: ["Optimistic concurrency, revision diff/restore, and draft-only delete."],
      honestStatusNote: "Synthetic automated test record only.",
      technologies: ["TypeScript", "PostgreSQL"],
    };

    const jsonReq = (url: string, method: string, body: unknown, origin = "http://localhost:3000") =>
      new Request(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          origin,
          host: "localhost:3000",
        },
        body: JSON.stringify(body),
      });

    // Cross-origin write blocked (CSRF)
    expect(
      (
        await studioContentPut(
          jsonReq(
            "http://localhost:3000/api/studio/content",
            "PUT",
            { collection: "experiments", item: baseDraft, expectedVersion: null },
            "https://attacker.example"
          )
        )
      ).status
    ).toBe(403);

    // Invalid schema rejected (HTTP 400)
    expect(
      (
        await studioContentPut(
          jsonReq("http://localhost:3000/api/studio/content", "PUT", {
            collection: "experiments",
            item: { ...baseDraft, slug: "INVALID SLUG!" },
            expectedVersion: null,
          })
        )
      ).status
    ).toBe(400);

    // 1. Create draft (v1)
    const createRes = await studioContentPut(
      jsonReq("http://localhost:3000/api/studio/content", "PUT", {
        collection: "experiments",
        item: baseDraft,
        expectedVersion: null,
        summary: "Initial draft creation",
      })
    );
    expect(createRes.status).toBe(200);
    const created = (await createRes.json()) as { savedTo: string; version: number; action: string };
    expect(created.savedTo).toBe("neon-postgresql");
    expect(created.version).toBe(1);
    expect(created.action).toBe("create");

    // Duplicate create conflict (409)
    const dupRes = await studioContentPut(
      jsonReq("http://localhost:3000/api/studio/content", "PUT", {
        collection: "experiments",
        item: baseDraft,
        expectedVersion: null,
      })
    );
    expect(dupRes.status).toBe(409);

    // 2. Edit draft (v1 -> v2)
    const editedDraft = { ...baseDraft, title: "Synthetic Neon Draft v2 Edited" };
    const editRes = await studioContentPut(
      jsonReq("http://localhost:3000/api/studio/content", "PUT", {
        collection: "experiments",
        item: editedDraft,
        expectedVersion: 1,
        summary: "Updated title",
      })
    );
    expect(editRes.status).toBe(200);
    expect(((await editRes.json()) as { version: number }).version).toBe(2);

    // 3. Concurrent stale edit (expectedVersion: 1 while DB is at v2 -> 409 Conflict)
    const staleRes = await studioContentPut(
      jsonReq("http://localhost:3000/api/studio/content", "PUT", {
        collection: "experiments",
        item: { ...baseDraft, title: "Stale Overwrite Attempt" },
        expectedVersion: 1,
      })
    );
    expect(staleRes.status).toBe(409);
    const staleBody = (await staleRes.json()) as { code: string; currentVersion: number };
    expect(staleBody.code).toBe("version_conflict");
    expect(staleBody.currentVersion).toBe(2);

    // 4. List revisions and restore v1 as new v3
    const revListRes = await studioRevisionsGet(
      new Request(
        "http://localhost:3000/api/studio/revisions?collection=experiments&id=synthetic-neon-draft"
      )
    );
    expect(revListRes.status).toBe(200);
    const revList = (await revListRes.json()) as { revisions: Array<{ version: number }> };
    expect(revList.revisions.map((r) => r.version)).toEqual([2, 1]);

    const restoreRes = await studioRevisionsPost(
      jsonReq("http://localhost:3000/api/studio/revisions", "POST", {
        collection: "experiments",
        id: "synthetic-neon-draft",
        targetVersion: 1,
        expectedVersion: 2,
      })
    );
    expect(restoreRes.status).toBe(200);
    const restored = (await restoreRes.json()) as { version: number; restoredFromVersion: number };
    expect(restored.version).toBe(3);
    expect(restored.restoredFromVersion).toBe(1);

    // 5. Publish (v3 -> v4) and confirm published record cannot be deleted (409)
    const pubRes = await studioContentPut(
      jsonReq("http://localhost:3000/api/studio/content", "PUT", {
        collection: "experiments",
        item: { ...baseDraft, publicationStatus: "published" },
        expectedVersion: 3,
      })
    );
    expect(pubRes.status).toBe(200);
    expect(((await pubRes.json()) as { action: string }).action).toBe("publish");

    const blockedDelRes = await studioContentDelete(
      jsonReq("http://localhost:3000/api/studio/content", "DELETE", {
        collection: "experiments",
        id: "synthetic-neon-draft",
        expectedVersion: 4,
      })
    );
    expect(blockedDelRes.status).toBe(409);

    // 6. Unpublish back to draft (v4 -> v5) and delete draft cleanly
    const unpubRes = await studioContentPut(
      jsonReq("http://localhost:3000/api/studio/content", "PUT", {
        collection: "experiments",
        item: { ...baseDraft, publicationStatus: "draft" },
        expectedVersion: 4,
      })
    );
    expect(unpubRes.status).toBe(200);
    expect(((await unpubRes.json()) as { action: string }).action).toBe("unpublish");

    const delRes = await studioContentDelete(
      jsonReq("http://localhost:3000/api/studio/content", "DELETE", {
        collection: "experiments",
        id: "synthetic-neon-draft",
        expectedVersion: 5,
      })
    );
    expect(delRes.status).toBe(200);
    expect(mockContentStore.has("experiments:synthetic-neon-draft")).toBe(false);
    expect(mockRevisionsStore.some((r) => r.action === "delete_draft")).toBe(true);
  });

  it("excludes unpublished Neon drafts and unpublished Git overrides from public pages and sitemap, and prevents duplicate seeding", async () => {
    process.env.DATABASE_URL = "postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require";

    const veloPublished = await getProjectBySlug("velo");
    expect(veloPublished).not.toBeNull();

    // Seed once -> true; second seed -> false (no duplicate overwrite!)
    const firstSeed = await seedBaselineRecordIfMissing({
      collection: "projects",
      itemId: "velo",
      publicationStatus: "published",
      payload: veloPublished,
    });
    expect(firstSeed).toBe(true);
    const secondSeed = await seedBaselineRecordIfMissing({
      collection: "projects",
      itemId: "velo",
      publicationStatus: "published",
      payload: { ...veloPublished, name: "OVERWRITTEN" },
    });
    expect(secondSeed).toBe(false);

    // Unpublish VELO in Neon -> MUST disappear from public getAllProjects, getProjectBySlug, and sitemap!
    grantOwnerSession();
    const unpubRes = await studioContentPut(
      new Request("http://localhost:3000/api/studio/content", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          origin: "http://localhost:3000",
          host: "localhost:3000",
        },
        body: JSON.stringify({
          collection: "projects",
          item: { ...veloPublished, publicationStatus: "draft" },
          expectedVersion: 1,
        }),
      })
    );
    expect(unpubRes.status).toBe(200);

    expect(await getProjectBySlug("velo")).toBeNull();
    const publicProjects = await getAllProjects();
    expect(publicProjects.some((p) => p.slug === "velo")).toBe(false);

    const map = await sitemap();
    expect(map.some((entry) => entry.url.endsWith("/projects/velo"))).toBe(false);
  });

  it("degrades public reads cleanly to Git baseline during Neon outages while failing closed on Studio writes (HTTP 503)", async () => {
    process.env.DATABASE_URL = "postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require";
    process.env.VERCEL = "1";
    mockDbShouldThrow = true;

    // Public reads survive Neon outage via immutable Git JSON fallback
    const publicProjects = await getAllProjects();
    expect(publicProjects.length).toBeGreaterThanOrEqual(3);
    expect(publicProjects.some((p) => p.slug === "treasury-guard")).toBe(true);

    // Owner Studio writes fail closed safely with HTTP 503
    grantOwnerSession();
    const res = await studioContentPut(
      new Request("http://localhost:3000/api/studio/content", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          origin: "http://localhost:3000",
          host: "localhost:3000",
        },
        body: JSON.stringify({
          collection: "experiments",
          item: {
            slug: "outage-test",
            title: "Outage Test Draft",
            summary: "Verifies safe HTTP 503 fail-closed behavior during DB outage.",
            category: "Software",
            status: "Technical Spike",
            publicationStatus: "draft",
            date: "2026-12-05",
            hypothesis: "Writes fail closed during database outages.",
            whatWorks: ["Controlled fallback on public reads, fail-closed 503 on writes."],
            honestStatusNote: "Outage simulation test.",
            technologies: ["TypeScript"],
          },
          expectedVersion: null,
        }),
      })
    );
    expect(res.status).toBe(503);
  });

  it("persists contact inquiries to Neon PostgreSQL when DATABASE_URL is configured and degrades cleanly when unset", async () => {
    const sample = {
      name: "Pilot Lead",
      email: "lead@example.org",
      organization: "Solana Team",
      inquiryType: "Product Collaboration" as const,
      message: "Requesting a read-only pilot review of Treasury Guard.",
      website: "",
      formRenderedAt: Date.now() - 4000,
    };

    delete process.env.DATABASE_URL;
    const logOnly = await persistContactInquiry(sample, "hash-a");
    expect(logOnly.persisted).toBe(false);
    expect(logOnly.mode).toBe("validated-log-only");
    expect(mockContactCalls).toHaveLength(0);

    process.env.DATABASE_URL = "postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require";
    const dbRes = await persistContactInquiry(sample, "hash-b");
    expect(dbRes.persisted).toBe(true);
    expect(dbRes.mode).toBe("neon-postgresql");
    expect(mockContactCalls).toHaveLength(1);
    expect(mockContactCalls[0]?.values).toContain("Pilot Lead");
    expect(mockContactCalls[0]?.values).toContain("hash-b");
  });
});

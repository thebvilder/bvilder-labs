import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STUDIO_SESSION_COOKIE, OAUTH_STATE_COOKIE } from "@/lib/auth";
import { signSessionToken } from "@/lib/security";

const mockCookieMap = new Map<string, string>();
const mockSqlCalls: Array<{ strings: TemplateStringsArray; values: unknown[] }> = [];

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
}));

vi.mock("@neondatabase/serverless", () => ({
  neon: vi.fn(() => {
    return async (strings: TemplateStringsArray, ...values: unknown[]) => {
      mockSqlCalls.push({ strings, values });
      return [];
    };
  }),
}));

import { GET as githubAuthGet } from "@/app/api/auth/github/route";
import { GET as githubCallbackGet } from "@/app/api/auth/callback/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as studioContentGet } from "@/app/api/studio/content/route";
import { persistContactInquiry } from "@/lib/db";
import { clearRateLimitBuckets } from "@/lib/rate-limit";

describe("GitHub OAuth, Owner-Only Admin & Neon Contact Persistence", () => {
  const savedEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    mockCookieMap.clear();
    mockSqlCalls.length = 0;
    clearRateLimitBuckets();
    process.env.GITHUB_CLIENT_ID = "test-client-id";
    process.env.GITHUB_CLIENT_SECRET = "test-client-secret";
    process.env.OWNER_GITHUB_LOGIN = "thebvilder";
    process.env.STUDIO_SESSION_SECRET =
      "0123456789abcdef0123456789abcdef0123456789abcdef";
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

    // Verify RFC 6749 form-encoded request with matching redirect_uri and User-Agent
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(tokenUrl).toBe("https://github.com/login/oauth/access_token");
    const headers = tokenInit.headers as Record<string, string>;
    expect(headers["Content-Type"]).toBe("application/x-www-form-urlencoded");
    expect(headers.Accept).toBe("application/json");
    expect(headers["User-Agent"]).toBe("bvilder-labs-studio");
    const form = new URLSearchParams(String(tokenInit.body));
    expect(form.get("client_id")).toBe("test-client-id");
    expect(form.get("client_secret")).toBe("test-client-secret");
    expect(form.get("code")).toBe("secret-auth-code-xyz");
    expect(form.get("redirect_uri")).toBe("http://localhost:3000/api/auth/callback");

    // Verify sanitized diagnostic log contains error code but ZERO secret/code values
    const logged = logSpy.mock.calls.map((c) => String(c[0])).join("\n");
    expect(logged).toContain("studio.auth_token_exchange_failed");
    expect(logged).toContain("incorrect_client_credentials");
    expect(logged).not.toContain("test-client-secret");
    expect(logged).not.toContain("test-client-id");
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

  it("grants signed HttpOnly session cookie exclusively to allowlisted owner and unlocks /api/studio/content", async () => {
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

    const cbReq = new Request(
      "http://localhost:3000/api/auth/callback?code=owner-code&state=valid-state-owner"
    );
    const cbRes = await githubCallbackGet(cbReq);
    expect(cbRes.status).toBe(307);
    expect(cbRes.headers.get("location")).toMatch(/\/studio$/);
    const setCookie = cbRes.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${STUDIO_SESSION_COOKIE}=`);
    expect(setCookie.toLowerCase()).toContain("httponly");

    // Verify authenticated owner access to /api/studio/content
    const signedToken = signSessionToken({
      login: "thebvilder",
      name: "BVILDER LABS",
      iat: Date.now(),
      exp: Date.now() + 60_000,
    });
    mockCookieMap.set(STUDIO_SESSION_COOKIE, signedToken);

    const studioRes = await studioContentGet();
    expect(studioRes.status).toBe(200);
    const payload = (await studioRes.json()) as {
      owner: string;
      projects: unknown[];
    };
    expect(payload.owner).toBe("thebvilder");
    expect(payload.projects.length).toBeGreaterThanOrEqual(2);
  });

  it("enforces same-origin on logout and clears session cookie", async () => {
    const crossOrigin = new Request("http://localhost:3000/api/auth/logout", {
      method: "POST",
      headers: { origin: "https://evil.example", host: "localhost:3000" },
    });
    expect((await logoutPost(crossOrigin)).status).toBe(403);

    const validLogout = new Request("http://localhost:3000/api/auth/logout", {
      method: "POST",
      headers: { origin: "http://localhost:3000", host: "localhost:3000" },
    });
    const res = await logoutPost(validLogout);
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie") ?? "").toContain("Max-Age=0");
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
    expect(mockSqlCalls).toHaveLength(0);

    process.env.DATABASE_URL = "postgresql://user:pass@ep-test.neon.tech/neondb?sslmode=require";
    const dbRes = await persistContactInquiry(sample, "hash-b");
    expect(dbRes.persisted).toBe(true);
    expect(dbRes.mode).toBe("neon-postgresql");
    expect(mockSqlCalls).toHaveLength(1);
    expect(mockSqlCalls[0]?.values).toContain("Pilot Lead");
    expect(mockSqlCalls[0]?.values).toContain("hash-b");
  });
});

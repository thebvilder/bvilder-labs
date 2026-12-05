import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getStudioStorageStatus } from "@/lib/auth";
import { getAllProjects } from "@/lib/content";
import { checkRateLimit, clearRateLimitBuckets } from "@/lib/rate-limit";
import {
  getClientKey,
  safeCompare,
  sanitizeSlug,
  signSessionToken,
  verifySameOrigin,
  verifySessionToken,
} from "@/lib/security";

describe("Security primitives", () => {
  const originalSecret = process.env.STUDIO_SESSION_SECRET;

  beforeEach(() => {
    process.env.STUDIO_SESSION_SECRET =
      "0123456789abcdef0123456789abcdef0123456789abcdef";
    clearRateLimitBuckets();
  });

  afterEach(() => {
    process.env.STUDIO_SESSION_SECRET = originalSecret;
  });

  it("signs and verifies valid HMAC-SHA256 session tokens", () => {
    const token = signSessionToken({
      login: "thebvilder",
      name: "BVILDER LABS",
      iat: Date.now(),
      exp: Date.now() + 60_000,
    });

    const verified = verifySessionToken(token);
    expect(verified).not.toBeNull();
    expect(verified?.login).toBe("thebvilder");
  });

  it("rejects tampered or expired session tokens", () => {
    const token = signSessionToken({
      login: "thebvilder",
      name: "BVILDER LABS",
      iat: Date.now(),
      exp: Date.now() + 60_000,
    });

    const tampered = `${token.slice(0, -2)}xx`;
    expect(verifySessionToken(tampered)).toBeNull();

    const expired = signSessionToken({
      login: "thebvilder",
      name: "BVILDER LABS",
      iat: Date.now() - 120_000,
      exp: Date.now() - 1_000,
    });
    expect(verifySessionToken(expired)).toBeNull();
  });

  it("fails closed when STUDIO_SESSION_SECRET is missing or too short", () => {
    process.env.STUDIO_SESSION_SECRET = "too-short";
    expect(() =>
      signSessionToken({
        login: "thebvilder",
        name: "BVILDER LABS",
        iat: Date.now(),
        exp: Date.now() + 60_000,
      })
    ).toThrow();
    expect(verifySessionToken("abc.def")).toBeNull();
  });

  it("performs constant-time equality checks", () => {
    expect(safeCompare("secret-value", "secret-value")).toBe(true);
    expect(safeCompare("secret-value", "secret-valuX")).toBe(false);
    expect(safeCompare("short", "longer-string")).toBe(false);
  });

  it("enforces same-origin CSRF validation", () => {
    const validReq = new Request("https://bvilderlabs.com/api/contact", {
      method: "POST",
      headers: {
        origin: "https://bvilderlabs.com",
        host: "bvilderlabs.com",
      },
    });
    expect(verifySameOrigin(validReq)).toBe(true);

    const crossOriginReq = new Request("https://bvilderlabs.com/api/contact", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        host: "bvilderlabs.com",
      },
    });
    expect(verifySameOrigin(crossOriginReq)).toBe(false);
  });

  it("sanitizes slugs and rejects traversal payloads", () => {
    expect(sanitizeSlug("treasury-guard")).toBe("treasury-guard");
    expect(sanitizeSlug("../etc/passwd")).toBeNull();
    expect(sanitizeSlug("foo/bar")).toBeNull();
  });

  it("enforces sliding-window rate limits", () => {
    for (let i = 0; i < 3; i++) {
      const res = checkRateLimit("test-ns", "client-a", 3, 60_000);
      expect(res.allowed).toBe(true);
    }

    const blocked = checkRateLimit("test-ns", "client-a", 3, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    const otherClient = checkRateLimit("test-ns", "client-b", 3, 60_000);
    expect(otherClient.allowed).toBe(true);
  });

  it("prioritizes Cloudflare cf-connecting-ip over spoofable x-forwarded-for", () => {
    const reqA = new Request("https://bvilderlabs.com/api/contact", {
      headers: {
        "cf-connecting-ip": "198.51.100.10",
        "x-forwarded-for": "203.0.113.1",
      },
    });
    const reqB = new Request("https://bvilderlabs.com/api/contact", {
      headers: {
        "cf-connecting-ip": "198.51.100.10",
        "x-forwarded-for": "203.0.113.99",
      },
    });
    expect(getClientKey(reqA)).toBe(getClientKey(reqB));
  });

  it("detects Cloudflare Workers hosted runtime fail-closed mode and serves bundled Git baseline without disk reads", async () => {
    const prevCf = process.env.CLOUDFLARE_WORKERS;
    const prevDb = process.env.DATABASE_URL;
    try {
      process.env.CLOUDFLARE_WORKERS = "1";
      delete process.env.DATABASE_URL;
      const status = getStudioStorageStatus();
      expect(status.isHostedRuntime).toBe(true);
      expect(status.mode).toBe("hosted-read-only");

      const projects = await getAllProjects();
      expect(projects.map((p) => p.slug)).toContain("treasury-guard");
      expect(projects.map((p) => p.slug)).toContain("the-glass-between");
      expect(projects.map((p) => p.slug)).toContain("velo");
    } finally {
      if (prevCf === undefined) delete process.env.CLOUDFLARE_WORKERS;
      else process.env.CLOUDFLARE_WORKERS = prevCf;
      if (prevDb === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = prevDb;
    }
  });
});

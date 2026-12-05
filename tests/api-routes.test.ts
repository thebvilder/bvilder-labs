import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearRateLimitBuckets } from "@/lib/rate-limit";

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: () => undefined,
  })),
}));

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

import { POST as contactPost } from "@/app/api/contact/route";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as studioGet, PUT as studioPut } from "@/app/api/studio/content/route";

describe("API routes security and validation", () => {
  beforeEach(() => {
    clearRateLimitBuckets();
    delete process.env.DATABASE_URL;
  });

  it("GET /api/health returns 200 without leaking secrets", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.status).toBe("ok");
    expect(json.service).toBe("bvilder-labs");
    expect(JSON.stringify(json)).not.toContain("SECRET");
  });

  it("blocks unauthenticated public access to /api/studio/content (GET and PUT)", async () => {
    const getRes = await studioGet();
    expect(getRes.status).toBe(401);

    const putReq = new Request("http://localhost:3000/api/studio/content", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        origin: "http://localhost:3000",
        host: "localhost:3000",
      },
      body: JSON.stringify({ collection: "projects", item: {} }),
    });
    const putRes = await studioPut(putReq);
    expect(putRes.status).toBe(401);
  });

  it("rejects cross-origin POST /api/contact requests", async () => {
    const req = new Request("https://bvilderlabs.com/api/contact", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "https://attacker.example",
        host: "bvilderlabs.com",
      },
      body: JSON.stringify({}),
    });
    const res = await contactPost(req);
    expect(res.status).toBe(403);
  });

  it("rejects bot honeypot and instant-dwell contact submissions", async () => {
    const honeypotReq = new Request("http://localhost:3000/api/contact", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "http://localhost:3000",
        host: "localhost:3000",
      },
      body: JSON.stringify({
        name: "Bot User",
        email: "bot@example.com",
        inquiryType: "General",
        message: "This is a bot submission filling the hidden website field.",
        website: "https://spam.example",
        formRenderedAt: Date.now() - 5000,
      }),
    });
    const honeypotRes = await contactPost(honeypotReq);
    expect(honeypotRes.status).toBe(400);

    const fastReq = new Request("http://localhost:3000/api/contact", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        origin: "http://localhost:3000",
        host: "localhost:3000",
        "x-forwarded-for": "203.0.113.10",
      },
      body: JSON.stringify({
        name: "Fast Bot",
        email: "fast@example.com",
        inquiryType: "General",
        message: "Submitted immediately within 100 milliseconds of rendering.",
        website: "",
        formRenderedAt: Date.now() - 100,
      }),
    });
    const fastRes = await contactPost(fastReq);
    expect(fastRes.status).toBe(400);
  });

  it("accepts valid POST /api/contact submissions and enforces rate limits", async () => {
    const makeValidReq = () =>
      new Request("http://localhost:3000/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          origin: "http://localhost:3000",
          host: "localhost:3000",
          "x-forwarded-for": "198.51.100.22",
        },
        body: JSON.stringify({
          name: "Ada Researcher",
          email: "ada@example.org",
          organization: "Independent Lab",
          inquiryType: "Product Collaboration",
          message:
            "Interested in evaluating Treasury Guard in a consented read-only pilot.",
          website: "",
          formRenderedAt: Date.now() - 5000,
        }),
      });

    for (let i = 0; i < 5; i++) {
      const res = await contactPost(makeValidReq());
      expect(res.status).toBe(201);
      const data = (await res.json()) as { ok: boolean; referenceId: string };
      expect(data.ok).toBe(true);
      expect(data.referenceId).toMatch(/^INQ-/);
    }

    const sixth = await contactPost(makeValidReq());
    expect(sixth.status).toBe(429);
    expect(sixth.headers.get("Retry-After")).toBeTruthy();
  });

  it("fails closed (HTTP 503) on hosted runtimes when DATABASE_URL is missing so contact inquiries never silently drop", async () => {
    const prevVercel = process.env.VERCEL;
    const prevCf = process.env.CLOUDFLARE_WORKERS;

    const makeHostedReq = (ip: string) =>
      new Request("https://bvilderlabs.com/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          origin: "https://bvilderlabs.com",
          host: "bvilderlabs.com",
          "cf-connecting-ip": ip,
        },
        body: JSON.stringify({
          name: "Founder Inquiry",
          email: "partner@example.org",
          organization: "Venture Partner",
          inquiryType: "Business Inquiry",
          message:
            "Testing fail-closed hosted persistence guarantee for BVILDER LABS.",
          website: "",
          formRenderedAt: Date.now() - 5000,
        }),
      });

    try {
      process.env.VERCEL = "1";
      delete process.env.CLOUDFLARE_WORKERS;
      const vercelRes = await contactPost(makeHostedReq("198.51.100.70"));
      expect(vercelRes.status).toBe(503);

      delete process.env.VERCEL;
      process.env.CLOUDFLARE_WORKERS = "1";
      const cfRes = await contactPost(makeHostedReq("198.51.100.71"));
      expect(cfRes.status).toBe(503);
    } finally {
      if (prevVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = prevVercel;
      if (prevCf === undefined) delete process.env.CLOUDFLARE_WORKERS;
      else process.env.CLOUDFLARE_WORKERS = prevCf;
    }
  });
});

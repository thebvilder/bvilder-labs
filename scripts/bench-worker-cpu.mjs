import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

const WARM_ITERATIONS = 100;

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

function roundMs(val) {
  return Number(val.toFixed(3));
}

async function measureOnce(fn) {
  const cpuStart = process.cpuUsage();
  const wallStart = performance.now();
  const res = await fn();
  const wallMs = performance.now() - wallStart;
  const cpuDiff = process.cpuUsage(cpuStart);
  const cpuMs = (cpuDiff.user + cpuDiff.system) / 1000;
  return { status: res.status, cpuMs, wallMs };
}

async function main() {
  let workerModule;
  let securityModule;
  let rateLimitModule;
  let authConfigModule;

  try {
    workerModule = await import("../worker/index.ts");
    securityModule = await import("../src/lib/security.ts");
    rateLimitModule = await import("../src/lib/rate-limit.ts");
    authConfigModule = await import("../src/lib/auth-config.ts");
  } catch (err) {
    // Re-exec transparently via local tsx when invoked directly with plain `node`
    if (process.env.BVILDER_BENCH_TSX_REEXEC !== "1") {
      const tsxBin = path.join(process.cwd(), "node_modules", ".bin", "tsx");
      if (fs.existsSync(tsxBin)) {
        const res = spawnSync(tsxBin, [fileURLToPath(import.meta.url)], {
          cwd: process.cwd(),
          stdio: "inherit",
          env: {
            ...process.env,
            BVILDER_BENCH_TSX_REEXEC: "1",
          },
        });
        process.exit(res.status ?? 1);
      }
    }
    throw err;
  }

  const worker = workerModule.default;
  const { signSessionToken } = securityModule;
  const { clearRateLimitBuckets } = rateLimitModule;
  const { STUDIO_SESSION_COOKIE, SESSION_TTL_MS } = authConfigModule;

  // Configure isolated local env (never uses real secrets or network)
  process.env.CLOUDFLARE_WORKERS = "1";
  process.env.OWNER_GITHUB_LOGIN = "thebvilder";
  process.env.NEXT_PUBLIC_SITE_URL = "https://bvilderlabs.com";
  process.env.GITHUB_CLIENT_ID = "bench_client_id";
  process.env.GITHUB_CLIENT_SECRET = "bench_client_secret_value_not_real";
  process.env.STUDIO_SESSION_SECRET =
    "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
  delete process.env.DATABASE_URL;

  const evalToken = "bench-eval-access-token-local-only";
  const now = Date.now();
  const ownerCookie = `${STUDIO_SESSION_COOKIE}=${encodeURIComponent(
    signSessionToken({
      login: "thebvilder",
      name: "BVILDER Founder",
      iat: now,
      exp: now + SESSION_TTL_MS,
    })
  )}`;

  const mockAssets = {
    async fetch() {
      return new Response("<!doctype html><html><body>BVILDER LABS</body></html>", {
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

  const evalEnv = {
    ...prodEnv,
    EVAL_GATE_ENABLED: "true",
    EVAL_ACCESS_TOKEN: evalToken,
  };

  const routes = [
    {
      name: "GET / (eval gate 401 fail-closed)",
      make: () =>
        worker.fetch(
          new Request("https://bvilder-labs-static-api.bvilder-labs.workers.dev/"),
          evalEnv
        ),
    },
    {
      name: "GET / (eval gate 200 + ASSETS)",
      make: () =>
        worker.fetch(
          new Request("https://bvilder-labs-static-api.bvilder-labs.workers.dev/", {
            headers: { "x-eval-token": evalToken },
          }),
          evalEnv
        ),
    },
    {
      name: "GET /api/health",
      make: () =>
        worker.fetch(new Request("https://bvilderlabs.com/api/health"), prodEnv),
    },
    {
      name: "GET /api/auth/session (authenticated owner)",
      make: () =>
        worker.fetch(
          new Request("https://bvilderlabs.com/api/auth/session", {
            headers: { cookie: ownerCookie },
          }),
          prodEnv
        ),
    },
    {
      name: "GET /api/auth/github (OAuth init + state cookie)",
      make: (i) =>
        worker.fetch(
          new Request("https://bvilderlabs.com/api/auth/github", {
            headers: { "cf-connecting-ip": `198.51.100.${(i % 240) + 1}` },
          }),
          prodEnv
        ),
    },
    {
      name: "GET /api/studio/content (unauth 401)",
      make: () =>
        worker.fetch(new Request("https://bvilderlabs.com/api/studio/content"), prodEnv),
    },
    {
      name: "GET /api/studio/content (authenticated owner)",
      make: () =>
        worker.fetch(
          new Request("https://bvilderlabs.com/api/studio/content", {
            headers: { cookie: ownerCookie },
          }),
          prodEnv
        ),
    },
    {
      name: "POST /api/contact (Zod + fail-closed 503 no DB)",
      make: (i) =>
        worker.fetch(
          new Request("https://bvilderlabs.com/api/contact", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              origin: "https://bvilderlabs.com",
              host: "bvilderlabs.com",
              "cf-connecting-ip": `203.0.113.${(i % 240) + 1}`,
            },
            body: JSON.stringify({
              name: "Benchmark User",
              email: "bench@example.org",
              organization: "BVILDER QA",
              inquiryType: "Product Collaboration",
              message: "Benchmarking Zod validation and fail-closed persistence latency.",
              website: "",
              formRenderedAt: Date.now() - 5000,
            }),
          }),
          prodEnv
        ),
    },
  ];

  const results = [];
  const originalConsoleLog = console.log;
  const originalConsoleInfo = console.info;

  for (const route of routes) {
    clearRateLimitBuckets();
    console.log = () => {};
    console.info = () => {};
    let cold;
    const warmCpus = [];
    const warmWalls = [];
    let lastStatus = 0;

    try {
      cold = await measureOnce(() => route.make(0));
      lastStatus = cold.status;

      for (let i = 1; i <= WARM_ITERATIONS; i += 1) {
        if (i % 10 === 0) clearRateLimitBuckets();
        const sample = await measureOnce(() => route.make(i));
        warmCpus.push(sample.cpuMs);
        warmWalls.push(sample.wallMs);
        lastStatus = sample.status;
      }
    } finally {
      console.log = originalConsoleLog;
      console.info = originalConsoleInfo;
    }

    warmCpus.sort((a, b) => a - b);
    warmWalls.sort((a, b) => a - b);
    const warmMeanCpu =
      warmCpus.reduce((acc, v) => acc + v, 0) / Math.max(1, warmCpus.length);

    results.push({
      route: route.name,
      httpStatus: lastStatus,
      coldCpuMs: roundMs(cold.cpuMs),
      coldWallMs: roundMs(cold.wallMs),
      warmIterations: WARM_ITERATIONS,
      warmMedianCpuMs: roundMs(percentile(warmCpus, 50)),
      warmP95CpuMs: roundMs(percentile(warmCpus, 95)),
      warmMaxCpuMs: roundMs(warmCpus[warmCpus.length - 1]),
      warmMeanCpuMs: roundMs(warmMeanCpu),
      warmMedianWallMs: roundMs(percentile(warmWalls, 50)),
    });
  }

  console.log(
    JSON.stringify(
      {
        benchmarkKind: "local-pre-edge-v8-cpu-proxy",
        disclaimer:
          "Local Node.js V8 CPU proxy (process.cpuUsage) for regression tracking only; authoritative Cloudflare edge CPU telemetry is recorded from live `wrangler tail` (version 85b85755: 0/12 invocations > 10ms, median 1ms, max 6ms).",
        liveEdgeReference: {
          workerVersionId: "85b85755-745e-4779-ab38-142be1d764ac",
          invocationsOver10ms: "0/12",
          medianEdgeCpuMs: 1,
          maxEdgeCpuMs: 6,
          productionStaticRouteCpuMs: 0,
        },
        nodeVersion: process.version,
        warmIterationsPerRoute: WARM_ITERATIONS,
        routes: results,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

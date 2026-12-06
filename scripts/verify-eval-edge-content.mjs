import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_PLAN_REL_PATH } from "./publish-ledger.mjs";

const COLLECTION_ROUTE = {
  projects: "/projects",
  research: "/research",
  experiments: "/experiments",
  journal: "/journal",
};

const DETAIL_COLLECTIONS = new Set(["projects", "research"]);

function normalizeBaseUrl(raw) {
  const url = new URL(raw);
  if (url.protocol !== "https:") {
    throw new Error(`Evaluation edge verification requires HTTPS base URL; got '${raw}'.`);
  }
  return url.origin;
}

export async function verifyEvaluationEdgeContent({
  baseUrl,
  evalToken = null,
  publishedItems = [],
  draftItems = [],
  expectPresent = [],
  expectAbsent = [],
  fetchImpl = fetch,
} = {}) {
  const origin = normalizeBaseUrl(baseUrl);
  const errors = [];
  const checks = [];

  // 1. Unauthenticated fail-closed 401 + noindex + security headers check
  const unauthRes = await fetchImpl(`${origin}/`, { redirect: "manual" });
  const robots = (unauthRes.headers.get("x-robots-tag") || "").toLowerCase();
  const frame = (unauthRes.headers.get("x-frame-options") || "").toUpperCase();
  const cache = (unauthRes.headers.get("cache-control") || "").toLowerCase();
  if (unauthRes.status !== 401) {
    errors.push(`Unauthenticated GET / expected HTTP 401, got ${unauthRes.status}`);
  }
  if (!robots.includes("noindex") || !robots.includes("nofollow")) {
    errors.push(`Unauthenticated GET / missing X-Robots-Tag noindex, nofollow (got '${robots}')`);
  }
  if (frame !== "DENY") {
    errors.push(`Unauthenticated GET / missing X-Frame-Options: DENY (got '${frame}')`);
  }
  if (!cache.includes("no-store")) {
    errors.push(`Unauthenticated GET / missing Cache-Control: no-store (got '${cache}')`);
  }
  checks.push({
    name: "unauth_gate",
    status: unauthRes.status,
    ok: errors.length === 0,
  });

  if (!evalToken || !evalToken.trim()) {
    errors.push("EVAL_ACCESS_TOKEN is required for authenticated live content verification.");
    return { ok: false, origin, checks, errors };
  }

  const authHeaders = {
    "x-eval-token": evalToken.trim(),
    Accept: "text/html,application/json",
  };

  // 2. Authenticated /api/health Neon persistence check
  const healthRes = await fetchImpl(`${origin}/api/health`, {
    headers: authHeaders,
    redirect: "manual",
  });
  let healthJson = null;
  try {
    healthJson = await healthRes.json();
  } catch {
    healthJson = null;
  }
  if (healthRes.status !== 200) {
    errors.push(`Authenticated GET /api/health expected 200, got ${healthRes.status}`);
  } else if (
    healthJson?.persistenceMode !== "neon-postgresql" ||
    healthJson?.studioStorage !== "neon-postgresql"
  ) {
    errors.push(
      `Authenticated /api/health expected neon-postgresql storage, got persistenceMode='${healthJson?.persistenceMode}', studioStorage='${healthJson?.studioStorage}'`
    );
  }
  checks.push({
    name: "auth_health",
    status: healthRes.status,
    persistenceMode: healthJson?.persistenceMode ?? null,
    studioStorage: healthJson?.studioStorage ?? null,
  });

  // 3. Authenticated core static routes & collection HTML cache
  const routeHtml = new Map();
  const coreRoutes = ["/", "/projects", "/research", "/experiments", "/journal", "/studio"];
  for (const route of coreRoutes) {
    const res = await fetchImpl(`${origin}${route}`, {
      headers: authHeaders,
      redirect: "manual",
    });
    const html = await res.text();
    const rRobots = (res.headers.get("x-robots-tag") || "").toLowerCase();
    if (res.status !== 200) {
      errors.push(`Authenticated GET ${route} expected 200, got ${res.status}`);
    }
    if (!rRobots.includes("noindex") || !rRobots.includes("nofollow")) {
      errors.push(`Authenticated GET ${route} missing X-Robots-Tag noindex, nofollow`);
    }
    routeHtml.set(route, html);
    checks.push({ name: `route:${route}`, status: res.status, bytes: html.length });
  }

  // 4. Verify every published item appears on its collection/detail page
  for (const item of publishedItems) {
    const colRoute = COLLECTION_ROUTE[item.collection];
    if (!colRoute) continue;
    const colHtml = routeHtml.get(colRoute) || "";
    const marker = item.title || item.itemId;
    if (marker && !colHtml.includes(marker)) {
      errors.push(
        `Published item ${item.collection}/${item.itemId} ('${marker}') missing from live ${colRoute}`
      );
    }
    if (DETAIL_COLLECTIONS.has(item.collection)) {
      const detailRoute = `${colRoute}/${item.itemId}`;
      const detailRes = await fetchImpl(`${origin}${detailRoute}`, {
        headers: authHeaders,
        redirect: "manual",
      });
      const detailHtml = await detailRes.text();
      if (detailRes.status !== 200) {
        errors.push(`Published detail route ${detailRoute} expected 200, got ${detailRes.status}`);
      } else if (marker && !detailHtml.includes(marker)) {
        errors.push(`Published detail route ${detailRoute} missing expected title '${marker}'`);
      }
      checks.push({ name: `published:${detailRoute}`, status: detailRes.status });
    }
  }

  // 5. Verify every draft/unpublished item is strictly ABSENT (cannot reappear!)
  for (const item of draftItems) {
    const colRoute = COLLECTION_ROUTE[item.collection];
    if (!colRoute) continue;
    const colHtml = routeHtml.get(colRoute) || "";
    if (item.itemId && colHtml.includes(item.itemId)) {
      errors.push(
        `Draft/unpublished item ID '${item.itemId}' leaked into live ${colRoute}`
      );
    }
    if (item.title && colHtml.includes(item.title)) {
      errors.push(
        `Draft/unpublished item title '${item.title}' leaked into live ${colRoute}`
      );
    }
    if (DETAIL_COLLECTIONS.has(item.collection)) {
      const detailRoute = `${colRoute}/${item.itemId}`;
      const detailRes = await fetchImpl(`${origin}${detailRoute}`, {
        headers: authHeaders,
        redirect: "manual",
      });
      if (detailRes.status !== 404) {
        errors.push(
          `Draft/unpublished detail route ${detailRoute} expected 404, got ${detailRes.status}`
        );
      }
      checks.push({ name: `draft_absent:${detailRoute}`, status: detailRes.status });
    }
  }

  // 6. Explicit caller assertions (--expect-present=route::text, --expect-absent=route::text)
  for (const rule of expectPresent) {
    const { route, text } = rule;
    let html = routeHtml.get(route);
    if (html === undefined) {
      const res = await fetchImpl(`${origin}${route}`, {
        headers: authHeaders,
        redirect: "manual",
      });
      html = await res.text();
      if (res.status !== 200) {
        errors.push(`Expected present route ${route} returned HTTP ${res.status}`);
        continue;
      }
      routeHtml.set(route, html);
    }
    if (!html.includes(text)) {
      errors.push(`Expected text '${text}' NOT found on live ${route}`);
    }
    checks.push({ name: `expect_present:${route}`, matched: html.includes(text) });
  }

  for (const rule of expectAbsent) {
    const { route, text } = rule;
    let html = routeHtml.get(route);
    if (html === undefined) {
      const res = await fetchImpl(`${origin}${route}`, {
        headers: authHeaders,
        redirect: "manual",
      });
      if (res.status === 404) {
        checks.push({ name: `expect_absent:${route}`, status: 404, absent: true });
        continue;
      }
      html = await res.text();
      routeHtml.set(route, html);
    }
    if (html.includes(text)) {
      errors.push(`Forbidden text '${text}' unexpectedly found on live ${route}`);
    }
    checks.push({ name: `expect_absent:${route}`, absent: !html.includes(text) });
  }

  return {
    ok: errors.length === 0,
    origin,
    publishedVerifiedCount: publishedItems.length,
    draftAbsenceVerifiedCount: draftItems.length,
    checks,
    errors,
  };
}

function parseRule(raw) {
  const idx = raw.indexOf("::");
  if (idx <= 0) {
    throw new Error(`Invalid assertion '${raw}'; expected format '/route::Expected Text'.`);
  }
  return { route: raw.slice(0, idx), text: raw.slice(idx + 2) };
}

async function runCli() {
  let baseUrl = process.env.EVAL_WORKER_URL || "https://bvilder-labs-static-api.bvilder-labs.workers.dev";
  let planFile = path.resolve(process.cwd(), DEFAULT_PLAN_REL_PATH);
  const expectPresent = [];
  const expectAbsent = [];
  let skipPlan = false;

  for (const arg of process.argv.slice(2)) {
    if (arg.startsWith("--url=")) {
      baseUrl = arg.slice("--url=".length).trim();
    } else if (arg.startsWith("--plan=")) {
      planFile = path.resolve(arg.slice("--plan=".length).trim());
    } else if (arg === "--no-plan") {
      skipPlan = true;
    } else if (arg.startsWith("--expect-present=")) {
      expectPresent.push(parseRule(arg.slice("--expect-present=".length)));
    } else if (arg.startsWith("--expect-absent=")) {
      expectAbsent.push(parseRule(arg.slice("--expect-absent=".length)));
    }
  }

  let publishedItems = [];
  let draftItems = [];
  if (!skipPlan && fs.existsSync(planFile)) {
    const plan = JSON.parse(fs.readFileSync(planFile, "utf8"));
    publishedItems = Array.isArray(plan.publishedItems) ? plan.publishedItems : [];
    draftItems = Array.isArray(plan.draftItems) ? plan.draftItems : [];
  }

  const result = await verifyEvaluationEdgeContent({
    baseUrl,
    evalToken: process.env.EVAL_ACCESS_TOKEN || "",
    publishedItems,
    draftItems,
    expectPresent,
    expectAbsent,
  });

  console.log(JSON.stringify(result, null, 2));
  if (!result.ok) {
    process.exit(1);
  }
}

const isDirectExecution =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  runCli().catch((err) => {
    console.error(
      JSON.stringify(
        {
          ok: false,
          error: err instanceof Error ? err.message : String(err),
        },
        null,
        2
      )
    );
    process.exit(1);
  });
}

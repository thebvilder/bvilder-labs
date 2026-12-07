import crypto from "node:crypto";
import { ZodError } from "zod";
import {
  getAllowedOwnerLogin,
  getAuthConfigStatus,
  getOAuthRedirectUri,
  getStudioStorageStatus,
  OAUTH_STATE_COOKIE,
  sanitizeOAuthErrorCode,
  SESSION_TTL_MS,
  STUDIO_SESSION_COOKIE,
} from "../src/lib/auth-config";
import {
  ContentWritePolicyError,
  deleteContentDraft,
  getContentRevisions,
  getStudioCollections,
  restoreContentRevision,
  saveContentItem,
  type ContentCollection,
} from "../src/lib/content";
import { contactSubmissionSchema } from "../src/lib/content-schema";
import {
  ContactStorageUnavailableError,
  persistContactInquiry,
} from "../src/lib/db";
import { checkRateLimit } from "../src/lib/rate-limit";
import {
  auditLog,
  getClientKey,
  safeCompare,
  signSessionToken,
  verifySameOrigin,
  verifySessionToken,
  type SessionPayload,
} from "../src/lib/security";

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBinding;
  EVAL_GATE_ENABLED?: string;
  EVAL_ACCESS_TOKEN?: string;
  STUDIO_ADMIN_ENABLED?: string;
  CLOUDFLARE_WORKERS?: string;
  DATABASE_URL?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  STUDIO_SESSION_SECRET?: string;
  OWNER_GITHUB_LOGIN?: string;
  NEXT_PUBLIC_SITE_URL?: string;
}

const VALID_COLLECTIONS = new Set<ContentCollection>([
  "projects",
  "research",
  "experiments",
  "journal",
]);

const CONTACT_WINDOW_MS = 15 * 60 * 1000;
const CONTACT_MAX_REQUESTS = 5;
const MIN_HUMAN_DWELL_MS = 1500;
const EVAL_COOKIE = "bvilder_eval_token";

const CSP_HEADER = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ytimg.com",
  "font-src 'self' data:",
  "connect-src 'self'",
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
  "upgrade-insecure-requests",
].join("; ");

function parseCookies(request: Request): Record<string, string> {
  const header = request.headers.get("cookie") || "";
  const out: Record<string, string> = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function serializeCookie(name: string, value: string, maxAgeSeconds: number): string {
  const attrs = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
  ];
  return attrs.join("; ");
}

function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
  cookies: string[] = []
): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders,
  });
  for (const cookie of cookies) {
    headers.append("Set-Cookie", cookie);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function redirectResponse(location: string, cookies: string[] = []): Response {
  const headers = new Headers({
    Location: location,
    "Cache-Control": "no-store",
  });
  for (const cookie of cookies) {
    headers.append("Set-Cookie", cookie);
  }
  return new Response(null, { status: 302, headers });
}

function withSecurityHeaders(response: Response, noindex: boolean): Response {
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", CSP_HEADER);
  headers.set(
    "Strict-Transport-Security",
    "max-age=63072000; includeSubDomains; preload"
  );
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("X-Frame-Options", "DENY");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), interest-cohort=()"
  );
  headers.set("Cross-Origin-Opener-Policy", "same-origin");
  headers.set("Cross-Origin-Resource-Policy", "same-origin");
  if (noindex) {
    headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function getOwnerSessionFromRequest(request: Request): SessionPayload | null {
  const cookies = parseCookies(request);
  const session = verifySessionToken(cookies[STUDIO_SESSION_COOKIE]);
  if (!session) return null;
  if (session.login.toLowerCase() !== getAllowedOwnerLogin()) return null;
  return session;
}

function sanitizeEvalNextPath(raw: string | null | undefined): string {
  if (!raw || typeof raw !== "string") return "/studio";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\r") || trimmed.includes("\n")) {
    return "/studio";
  }
  return trimmed;
}

function renderEvalGateHtml(nextPath: string, invalidAttempt = false): string {
  const safeNext = sanitizeEvalNextPath(nextPath)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const errorNotice = invalidAttempt
    ? '<p style="color:#f87171;font-size:13px;margin:0 0 14px;">Invalid evaluation token. Access denied.</p>'
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>BVILDER LABS — Protected Evaluation Preview</title>
</head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0a0b0e;color:#f3f4f6;font-family:system-ui,-apple-system,sans-serif;padding:24px;">
  <main style="width:100%;max-width:420px;border:1px solid #23262f;background:#111319;padding:28px;border-radius:10px;">
    <p style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;color:#9ca3af;margin:0 0 8px;">BVILDER LABS · Isolated Evaluation</p>
    <h1 style="font-size:18px;font-weight:600;margin:0 0 10px;">Protected Preview Gate</h1>
    <p style="font-size:13px;line-height:1.5;color:#9ca3af;margin:0 0 18px;">Enter the evaluation access token to unlock this browser session (sets an HttpOnly Secure SameSite=Lax cookie so GitHub OAuth callbacks stay gated).</p>
    ${errorNotice}
    <form method="POST" action="/__eval_unlock" style="display:flex;flex-direction:column;gap:12px;">
      <input type="hidden" name="next" value="${safeNext}" />
      <label for="eval-token" style="font-size:12px;color:#d1d5db;">Evaluation Access Token</label>
      <input id="eval-token" name="token" type="password" autocomplete="off" required style="padding:10px 12px;border-radius:6px;border:1px solid #2e3340;background:#0a0b0e;color:#f9fafb;font-size:14px;" />
      <button type="submit" style="padding:10px 14px;border-radius:6px;border:none;background:#f3f4f6;color:#0a0b0e;font-weight:600;font-size:13px;cursor:pointer;">Unlock Evaluation Session</button>
    </form>
  </main>
</body>
</html>`;
}

function extractBearerToken(request: Request): string {
  const auth = request.headers.get("authorization") || "";
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return "";
}

async function checkEvaluationGate(request: Request, env: WorkerEnv): Promise<Response | null> {
  if (env.EVAL_GATE_ENABLED !== "true") return null;

  const url = new URL(request.url);
  const method = request.method.toUpperCase();
  const expected = env.EVAL_ACCESS_TOKEN?.trim();

  // Allow explicit session lock (clears eval cookie)
  if (url.pathname === "/__eval_lock" && method === "POST") {
    if (!verifySameOrigin(request)) {
      return withSecurityHeaders(jsonResponse({ error: "Invalid request origin." }, 403), true);
    }
    return withSecurityHeaders(
      jsonResponse({ ok: true, locked: true }, 200, {}, [
        serializeCookie(EVAL_COOKIE, "", 0),
      ]),
      true
    );
  }

  // Protected browser unlock endpoint: validates EVAL_ACCESS_TOKEN via POST body,
  // sets HttpOnly Secure SameSite=Lax cookie, and redirects to safe relative path
  // so interactive GitHub OAuth redirects back to /api/auth/callback remain gated.
  if (url.pathname === "/__eval_unlock" && method === "POST") {
    if (!verifySameOrigin(request)) {
      return withSecurityHeaders(
        new Response("Forbidden — Invalid request origin.", {
          status: 403,
          headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
        }),
        true
      );
    }

    const clientKey = getClientKey(request);
    const limit = checkRateLimit("eval-unlock", clientKey, 10, 15 * 60 * 1000);
    if (!limit.allowed) {
      return withSecurityHeaders(
        new Response("Too many evaluation unlock attempts.", {
          status: 429,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store",
            "Retry-After": String(limit.retryAfterSeconds),
          },
        }),
        true
      );
    }

    let submittedToken = "";
    let nextPath = "/studio";
    const contentType = (request.headers.get("content-type") || "").toLowerCase();
    try {
      if (contentType.includes("application/json")) {
        const body = (await request.json()) as { token?: unknown; next?: unknown };
        if (typeof body.token === "string") submittedToken = body.token.trim();
        if (typeof body.next === "string") nextPath = sanitizeEvalNextPath(body.next);
      } else {
        const rawForm = await request.text();
        const params = new URLSearchParams(rawForm);
        submittedToken = (params.get("token") || "").trim();
        nextPath = sanitizeEvalNextPath(params.get("next"));
      }
    } catch {
      submittedToken = "";
    }

    if (!expected || !submittedToken || !safeCompare(submittedToken, expected)) {
      auditLog("eval_gate.unlock_rejected", { clientKey });
      const wantsHtml = (request.headers.get("accept") || "").includes("text/html");
      return withSecurityHeaders(
        new Response(
          wantsHtml
            ? renderEvalGateHtml(nextPath, true)
            : "Unauthorized — Protected Cloudflare Evaluation Preview",
          {
            status: 401,
            headers: {
              "Content-Type": wantsHtml
                ? "text/html; charset=utf-8"
                : "text/plain; charset=utf-8",
              "Cache-Control": "no-store",
            },
          }
        ),
        true
      );
    }

    auditLog("eval_gate.unlock_succeeded", { clientKey, nextPath });
    const evalCookie = serializeCookie(EVAL_COOKIE, expected, 8 * 60 * 60);
    if (contentType.includes("application/json")) {
      return withSecurityHeaders(
        jsonResponse({ ok: true, next: nextPath }, 200, {}, [evalCookie]),
        true
      );
    }
    return withSecurityHeaders(
      new Response(null, {
        status: 303,
        headers: {
          Location: `${url.origin}${nextPath}`,
          "Cache-Control": "no-store",
          "Set-Cookie": evalCookie,
        },
      }),
      true
    );
  }

  const headerToken = request.headers.get("x-eval-token")?.trim() || "";
  const bearerToken = extractBearerToken(request);
  const cookieToken = parseCookies(request)[EVAL_COOKIE] || "";
  const provided = headerToken || bearerToken || cookieToken;

  if (!expected || !provided || !safeCompare(provided, expected)) {
    const wantsHtml =
      method === "GET" &&
      !url.pathname.startsWith("/api/") &&
      (request.headers.get("accept") || "").includes("text/html");
    return withSecurityHeaders(
      new Response(
        wantsHtml
          ? renderEvalGateHtml(url.pathname + url.search, false)
          : "Unauthorized — Protected Cloudflare Evaluation Preview",
        {
          status: 401,
          headers: {
            "Content-Type": wantsHtml
              ? "text/html; charset=utf-8"
              : "text/plain; charset=utf-8",
            "Cache-Control": "no-store",
          },
        }
      ),
      true
    );
  }

  return null;
}

async function handleApi(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;
  const method = request.method.toUpperCase();

  // 1. GET /api/health
  if (pathname === "/api/health" && method === "GET") {
    const storage = getStudioStorageStatus();
    return jsonResponse({
      status: "ok",
      service: "bvilder-labs",
      architecture: "cloudflare-static-plus-worker-api",
      timestamp: new Date().toISOString(),
      persistenceMode: storage.neonConfigured
        ? "neon-postgresql"
        : "content-repository-only",
      studioStorage: storage.mode,
    });
  }

  // 2. POST /api/contact
  if (pathname === "/api/contact" && method === "POST") {
    if (!verifySameOrigin(request)) {
      return jsonResponse(
        { error: "Cross-origin form submissions are not permitted." },
        403
      );
    }

    const clientKey = getClientKey(request);
    const limit = checkRateLimit(
      "contact",
      clientKey,
      CONTACT_MAX_REQUESTS,
      CONTACT_WINDOW_MS
    );
    if (!limit.allowed) {
      auditLog("contact.rate_limited", { clientKey });
      return jsonResponse(
        { error: "Too many submissions. Please wait a few minutes and try again." },
        429,
        { "Retry-After": String(limit.retryAfterSeconds) }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON payload." }, 400);
    }

    const parsed = contactSubmissionSchema.safeParse(body);
    if (!parsed.success) {
      return jsonResponse(
        { error: parsed.error.issues[0]?.message || "Invalid submission fields." },
        400
      );
    }

    const submission = parsed.data;
    if (submission.website && submission.website.length > 0) {
      auditLog("contact.honeypot_triggered", { clientKey });
      return jsonResponse({ error: "Submission rejected." }, 400);
    }

    if (Date.now() - submission.formRenderedAt < MIN_HUMAN_DWELL_MS) {
      auditLog("contact.dwell_rejected", { clientKey });
      return jsonResponse(
        { error: "Please take a moment to review your inquiry before submitting." },
        400
      );
    }

    try {
      const stored = await persistContactInquiry(submission, clientKey);
      auditLog("contact.accepted", {
        referenceId: stored.referenceId,
        inquiryType: submission.inquiryType,
        persisted: stored.persisted,
        mode: stored.mode,
        clientKey,
      });
      return jsonResponse(
        {
          ok: true,
          referenceId: stored.referenceId,
          mode: stored.mode,
          message: stored.persisted
            ? "Your inquiry has been securely recorded in our studio inbox. We will review and follow up directly."
            : "Your inquiry passed validation in local development mode.",
        },
        201
      );
    } catch (error) {
      if (error instanceof ContactStorageUnavailableError) {
        auditLog("contact.storage_unconfigured", { clientKey, code: error.code });
      } else {
        const pgErr = error as { code?: unknown; sourceError?: { code?: unknown } };
        const rawCode = pgErr?.code ?? pgErr?.sourceError?.code;
        const errorCode =
          typeof rawCode === "string" && /^[0-9A-Z]{5}$/.test(rawCode)
            ? rawCode
            : undefined;
        auditLog("contact.storage_error", {
          clientKey,
          errorName: error instanceof Error ? error.name : "UnknownError",
          ...(errorCode ? { errorCode } : {}),
        });
      }
      return jsonResponse(
        {
          error:
            "Studio inquiry storage is temporarily unavailable in this environment. Please try again later or reach out via GitHub or X.",
        },
        503
      );
    }
  }

  // 3. GET /api/auth/session
  if (pathname === "/api/auth/session" && method === "GET") {
    const session = getOwnerSessionFromRequest(request);
    const config = getAuthConfigStatus();
    return jsonResponse({
      authenticated: Boolean(session),
      ...(session ? { login: session.login } : {}),
      oauthConfigured: config.oauthConfigured,
      ownerLogin: config.ownerLogin,
      storageMode: config.storageMode,
    });
  }

  // 4. GET /api/auth/github
  if (pathname === "/api/auth/github" && method === "GET") {
    const clientKey = getClientKey(request);
    const limit = checkRateLimit("oauth-init", clientKey, 15, 15 * 60 * 1000);
    if (!limit.allowed) {
      return jsonResponse(
        { error: "Too many authentication attempts. Please retry later." },
        429,
        { "Retry-After": String(limit.retryAfterSeconds) }
      );
    }

    const config = getAuthConfigStatus();
    if (!config.oauthConfigured) {
      return jsonResponse(
        {
          error:
            "Owner GitHub OAuth is not configured in this environment. Set GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, and STUDIO_SESSION_SECRET.",
        },
        503
      );
    }

    const state = crypto.randomBytes(24).toString("hex");
    const redirectUri = getOAuthRedirectUri(request);
    const githubAuthUrl = new URL("https://github.com/login/oauth/authorize");
    githubAuthUrl.searchParams.set("client_id", process.env.GITHUB_CLIENT_ID!.trim());
    githubAuthUrl.searchParams.set("redirect_uri", redirectUri);
    githubAuthUrl.searchParams.set("scope", "read:user");
    githubAuthUrl.searchParams.set("state", state);
    githubAuthUrl.searchParams.set("allow_signup", "false");

    return redirectResponse(githubAuthUrl.toString(), [
      serializeCookie(OAUTH_STATE_COOKIE, state, 600),
    ]);
  }

  // 5. GET /api/auth/callback
  if (pathname === "/api/auth/callback" && method === "GET") {
    const clearState = serializeCookie(OAUTH_STATE_COOKIE, "", 0);
    const code = url.searchParams.get("code");
    const state = url.searchParams.get("state");
    const providerError = url.searchParams.get("error");
    const config = getAuthConfigStatus();

    if (!config.oauthConfigured) {
      return redirectResponse(`${url.origin}/studio?error=not_configured`, [clearState]);
    }
    if (providerError) {
      const githubError = sanitizeOAuthErrorCode(providerError);
      auditLog("studio.auth_provider_error", { githubError });
      const uiError = githubError === "access_denied" ? "access_denied" : "exchange_failed";
      return redirectResponse(`${url.origin}/studio?error=${uiError}`, [clearState]);
    }

    const storedState = parseCookies(request)[OAUTH_STATE_COOKIE];
    if (!code || !state || !storedState || !safeCompare(state, storedState)) {
      auditLog("studio.auth_state_mismatch", {});
      return redirectResponse(`${url.origin}/studio?error=invalid_state`, [clearState]);
    }

    try {
      const redirectUri = getOAuthRedirectUri(request);
      const tokenBody = new URLSearchParams({
        client_id: process.env.GITHUB_CLIENT_ID!.trim(),
        client_secret: process.env.GITHUB_CLIENT_SECRET!.trim(),
        code,
        redirect_uri: redirectUri,
      });

      const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "bvilder-labs-studio",
        },
        body: tokenBody.toString(),
      });
      const tokenJson = (await tokenRes.json().catch(() => ({}))) as {
        access_token?: string;
        error?: string;
      };
      if (!tokenRes.ok || !tokenJson.access_token) {
        return redirectResponse(`${url.origin}/studio?error=exchange_failed`, [clearState]);
      }

      const userRes = await fetch("https://api.github.com/user", {
        headers: {
          Authorization: `Bearer ${tokenJson.access_token}`,
          Accept: "application/vnd.github+json",
          "User-Agent": "bvilder-labs-studio",
        },
      });
      if (!userRes.ok) {
        return redirectResponse(`${url.origin}/studio?error=profile_failed`, [clearState]);
      }

      const user = (await userRes.json()) as {
        login?: string;
        name?: string;
        avatar_url?: string;
      };
      if (!user.login || user.login.toLowerCase() !== getAllowedOwnerLogin()) {
        auditLog("studio.auth_unauthorized_account", {
          attemptedLogin: user.login || "unknown",
        });
        return redirectResponse(`${url.origin}/studio?error=unauthorized`, [clearState]);
      }

      const now = Date.now();
      const sessionToken = signSessionToken({
        login: user.login,
        name: user.name || user.login,
        avatarUrl: user.avatar_url,
        iat: now,
        exp: now + SESSION_TTL_MS,
      });
      auditLog("studio.auth_success", { login: user.login });

      return redirectResponse(`${url.origin}/studio`, [
        serializeCookie(
          STUDIO_SESSION_COOKIE,
          sessionToken,
          Math.floor(SESSION_TTL_MS / 1000)
        ),
        clearState,
      ]);
    } catch {
      return redirectResponse(`${url.origin}/studio?error=unexpected`, [clearState]);
    }
  }

  // 6. POST /api/auth/logout
  if (pathname === "/api/auth/logout" && method === "POST") {
    if (!verifySameOrigin(request)) {
      return jsonResponse({ error: "Invalid request origin." }, 403);
    }
    return jsonResponse({ ok: true }, 200, {}, [
      serializeCookie(STUDIO_SESSION_COOKIE, "", 0),
    ]);
  }

  // 7. GET/PUT/DELETE /api/studio/content
  if (pathname === "/api/studio/content") {
    if (method === "GET") {
      const session = getOwnerSessionFromRequest(request);
      if (!session) return jsonResponse({ error: "Unauthorized." }, 401);
      const collections = await getStudioCollections();
      return jsonResponse({ owner: session.login, ...collections });
    }

    if (method === "PUT" || method === "DELETE") {
      if (!verifySameOrigin(request)) {
        return jsonResponse({ error: "Invalid request origin." }, 403);
      }
      const session = getOwnerSessionFromRequest(request);
      if (!session) return jsonResponse({ error: "Unauthorized." }, 401);

      const clientKey = getClientKey(request);
      const limit = checkRateLimit("studio-write", clientKey, 30, 15 * 60 * 1000);
      if (!limit.allowed) {
        return jsonResponse(
          { error: "Rate limit exceeded for studio updates." },
          429,
          { "Retry-After": String(limit.retryAfterSeconds) }
        );
      }

      let body: Record<string, unknown>;
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return jsonResponse({ error: "Invalid JSON body." }, 400);
      }

      if (
        typeof body.collection !== "string" ||
        !VALID_COLLECTIONS.has(body.collection as ContentCollection)
      ) {
        return jsonResponse({ error: "Invalid content collection." }, 400);
      }
      const collection = body.collection as ContentCollection;

      try {
        if (method === "PUT") {
          const expectedVersion =
            typeof body.expectedVersion === "number" ? body.expectedVersion : null;
          const summary =
            typeof body.summary === "string" ? body.summary.slice(0, 240) : undefined;
          const writeResult = await saveContentItem(collection, body.item, session.login, {
            expectedVersion,
            summary,
          });
          auditLog("studio.content_updated", {
            actor: session.login,
            collection,
            itemId: writeResult.itemId,
            action: writeResult.action,
            version: writeResult.version,
            savedTo: writeResult.savedTo,
          });
          return jsonResponse({ ok: true, ...writeResult });
        }

        if (typeof body.id !== "string" || !body.id.trim()) {
          return jsonResponse({ error: "Missing content identifier." }, 400);
        }
        const expectedVersion =
          typeof body.expectedVersion === "number" ? body.expectedVersion : undefined;
        const deleteResult = await deleteContentDraft(
          collection,
          body.id,
          session.login,
          expectedVersion
        );
        auditLog("studio.content_deleted", {
          actor: session.login,
          collection,
          itemId: deleteResult.itemId,
          version: deleteResult.version,
          savedTo: deleteResult.savedTo,
        });
        return jsonResponse({ ok: true, ...deleteResult });
      } catch (error) {
        if (error instanceof ZodError) {
          return jsonResponse(
            {
              error: "Content schema validation failed.",
              issues: error.issues.map((i) => ({
                path: i.path.join("."),
                message: i.message,
              })),
            },
            400
          );
        }
        if (error instanceof ContentWritePolicyError) {
          return jsonResponse(
            {
              error: error.message,
              code: error.code,
              ...(error.currentVersion !== undefined
                ? { currentVersion: error.currentVersion }
                : {}),
            },
            error.statusCode
          );
        }
        return jsonResponse({ error: "Studio write failed." }, 500);
      }
    }
  }

  // 8. GET/POST /api/studio/revisions
  if (pathname === "/api/studio/revisions") {
    const session = getOwnerSessionFromRequest(request);
    if (!session) return jsonResponse({ error: "Unauthorized." }, 401);

    if (method === "GET") {
      const collection = url.searchParams.get("collection") || "";
      const id = url.searchParams.get("id") || "";
      if (!VALID_COLLECTIONS.has(collection as ContentCollection) || !id.trim()) {
        return jsonResponse({ error: "Invalid collection or id." }, 400);
      }
      try {
        const revisions = await getContentRevisions(collection as ContentCollection, id);
        return jsonResponse({ collection, itemId: id, revisions });
      } catch (error) {
        if (error instanceof ContentWritePolicyError) {
          return jsonResponse({ error: error.message, code: error.code }, error.statusCode);
        }
        return jsonResponse({ error: "Unable to load revisions." }, 500);
      }
    }

    if (method === "POST") {
      if (!verifySameOrigin(request)) {
        return jsonResponse({ error: "Invalid request origin." }, 403);
      }
      let body: Record<string, unknown>;
      try {
        body = (await request.json()) as Record<string, unknown>;
      } catch {
        return jsonResponse({ error: "Invalid JSON body." }, 400);
      }
      if (
        typeof body.collection !== "string" ||
        !VALID_COLLECTIONS.has(body.collection as ContentCollection) ||
        typeof body.id !== "string" ||
        typeof body.targetVersion !== "number" ||
        typeof body.expectedVersion !== "number"
      ) {
        return jsonResponse({ error: "Invalid revision restore payload." }, 400);
      }
      try {
        const result = await restoreContentRevision(
          body.collection as ContentCollection,
          body.id,
          body.targetVersion,
          body.expectedVersion,
          session.login
        );
        return jsonResponse({ ok: true, ...result });
      } catch (error) {
        if (error instanceof ContentWritePolicyError) {
          return jsonResponse(
            {
              error: error.message,
              code: error.code,
              ...(error.currentVersion !== undefined
                ? { currentVersion: error.currentVersion }
                : {}),
            },
            error.statusCode
          );
        }
        return jsonResponse({ error: "Unable to restore revision." }, 500);
      }
    }
  }

  return jsonResponse({ error: "Not found." }, 404);
}

function isStudioAdminPath(pathname: string): boolean {
  return (
    pathname === "/studio" ||
    pathname.startsWith("/studio/") ||
    pathname.startsWith("/api/auth/") ||
    pathname.startsWith("/api/studio/") ||
    pathname === "/api/studio"
  );
}

const worker = {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const isEval = env.EVAL_GATE_ENABLED === "true";
    const blocked = await checkEvaluationGate(request, env);
    if (blocked) return blocked;

    const url = new URL(request.url);

    // Keep unverified Editorial Studio CRUD/OAuth endpoints isolated and fail-closed
    // when STUDIO_ADMIN_ENABLED is explicitly set to "false" (Option A initial production cutover).
    if (env.STUDIO_ADMIN_ENABLED === "false" && isStudioAdminPath(url.pathname)) {
      return withSecurityHeaders(
        url.pathname.startsWith("/api/")
          ? jsonResponse({ error: "Not found." }, 404)
          : new Response("Not Found", {
              status: 404,
              headers: {
                "Content-Type": "text/plain; charset=utf-8",
                "Cache-Control": "no-store",
              },
            }),
        true
      );
    }

    if (url.pathname.startsWith("/api/")) {
      const apiResponse = await handleApi(request);
      return withSecurityHeaders(apiResponse, isEval || url.pathname.startsWith("/api/studio"));
    }

    const assetResponse = await env.ASSETS.fetch(request);
    const out = withSecurityHeaders(assetResponse, isEval || url.pathname.startsWith("/studio"));
    if (url.pathname.endsWith("/opengraph-image") && !out.headers.get("content-type")) {
      const h = new Headers(out.headers);
      h.set("Content-Type", "image/png");
      return new Response(out.body, { status: out.status, statusText: out.statusText, headers: h });
    }
    return out;
  },
};

export default worker;

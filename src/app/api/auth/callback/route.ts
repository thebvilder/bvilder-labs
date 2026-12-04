import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getAllowedOwnerLogin,
  getAuthConfigStatus,
  getOAuthRedirectUri,
  getSessionCookieOptions,
  OAUTH_STATE_COOKIE,
  sanitizeOAuthErrorCode,
  SESSION_TTL_MS,
  STUDIO_SESSION_COOKIE,
} from "@/lib/auth";
import { auditLog, safeCompare, signSessionToken } from "@/lib/security";

function redirectWithClearedState(target: URL): NextResponse {
  const response = NextResponse.redirect(target);
  response.cookies.set(OAUTH_STATE_COOKIE, "", getSessionCookieOptions(0));
  return response;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const providerError = url.searchParams.get("error");

  const config = getAuthConfigStatus();
  if (!config.oauthConfigured) {
    return redirectWithClearedState(new URL("/studio?error=not_configured", url.origin));
  }

  if (providerError) {
    const githubError = sanitizeOAuthErrorCode(providerError);
    auditLog("studio.auth_provider_error", { githubError });
    const uiError = githubError === "access_denied" ? "access_denied" : "exchange_failed";
    return redirectWithClearedState(new URL(`/studio?error=${uiError}`, url.origin));
  }

  const cookieStore = await cookies();
  const storedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value;

  if (!code || !state || !storedState || !safeCompare(state, storedState)) {
    auditLog("studio.auth_state_mismatch", {});
    return redirectWithClearedState(new URL("/studio?error=invalid_state", url.origin));
  }

  const redirectUri = getOAuthRedirectUri(request);
  const redirectHost = new URL(redirectUri).host;

  try {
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
      cache: "no-store",
    });

    let tokenJson: { access_token?: string; error?: string } = {};
    const contentType = tokenRes.headers.get("content-type") || "";
    try {
      if (contentType.includes("application/json")) {
        tokenJson = (await tokenRes.json()) as { access_token?: string; error?: string };
      } else {
        const rawText = await tokenRes.text();
        try {
          tokenJson = JSON.parse(rawText) as { access_token?: string; error?: string };
        } catch {
          const parsedForm = new URLSearchParams(rawText);
          tokenJson = {
            access_token: parsedForm.get("access_token") || undefined,
            error: parsedForm.get("error") || undefined,
          };
        }
      }
    } catch {
      tokenJson = { error: "malformed_token_response" };
    }

    if (!tokenRes.ok || !tokenJson.access_token) {
      auditLog("studio.auth_token_exchange_failed", {
        status: tokenRes.status,
        githubError: sanitizeOAuthErrorCode(tokenJson.error),
        redirectHost,
        clientIdLength: process.env.GITHUB_CLIENT_ID!.trim().length,
        clientSecretLength: process.env.GITHUB_CLIENT_SECRET!.trim().length,
      });
      return redirectWithClearedState(new URL("/studio?error=exchange_failed", url.origin));
    }

    const userRes = await fetch("https://api.github.com/user", {
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "bvilder-labs-studio",
      },
      cache: "no-store",
    });

    if (!userRes.ok) {
      auditLog("studio.auth_profile_failed", { status: userRes.status });
      return redirectWithClearedState(new URL("/studio?error=profile_failed", url.origin));
    }

    const user = (await userRes.json()) as {
      login?: string;
      name?: string;
      avatar_url?: string;
    };

    const allowedLogin = getAllowedOwnerLogin();
    if (!user.login || user.login.toLowerCase() !== allowedLogin) {
      auditLog("studio.auth_unauthorized_account", {
        attemptedLogin: user.login || "unknown",
      });
      return redirectWithClearedState(new URL("/studio?error=unauthorized", url.origin));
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

    const response = NextResponse.redirect(new URL("/studio", url.origin));
    response.cookies.set(
      STUDIO_SESSION_COOKIE,
      sessionToken,
      getSessionCookieOptions(Math.floor(SESSION_TTL_MS / 1000))
    );
    response.cookies.set(OAUTH_STATE_COOKIE, "", getSessionCookieOptions(0));
    return response;
  } catch (error) {
    auditLog("studio.auth_unexpected_error", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return redirectWithClearedState(new URL("/studio?error=unexpected", url.origin));
  }
}

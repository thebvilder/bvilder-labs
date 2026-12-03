import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getAllowedOwnerLogin,
  getAuthConfigStatus,
  getSessionCookieOptions,
  OAUTH_STATE_COOKIE,
  SESSION_TTL_MS,
  STUDIO_SESSION_COOKIE,
} from "@/lib/auth";
import { auditLog, safeCompare, signSessionToken } from "@/lib/security";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const config = getAuthConfigStatus();
  if (!config.oauthConfigured) {
    return NextResponse.redirect(new URL("/studio?error=not_configured", url.origin));
  }

  const cookieStore = await cookies();
  const storedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value;

  if (!code || !state || !storedState || !safeCompare(state, storedState)) {
    auditLog("studio.auth_state_mismatch", {});
    return NextResponse.redirect(new URL("/studio?error=invalid_state", url.origin));
  }

  try {
    const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID!.trim(),
        client_secret: process.env.GITHUB_CLIENT_SECRET!.trim(),
        code,
      }),
      cache: "no-store",
    });

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenRes.ok || !tokenJson.access_token) {
      auditLog("studio.auth_token_exchange_failed", { status: tokenRes.status });
      return NextResponse.redirect(new URL("/studio?error=exchange_failed", url.origin));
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
      return NextResponse.redirect(new URL("/studio?error=profile_failed", url.origin));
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
      return NextResponse.redirect(new URL("/studio?error=unauthorized", url.origin));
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
  } catch {
    auditLog("studio.auth_unexpected_error", {});
    return NextResponse.redirect(new URL("/studio?error=unexpected", url.origin));
  }
}

import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  getAuthConfigStatus,
  getSessionCookieOptions,
  OAUTH_STATE_COOKIE,
} from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientKey } from "@/lib/security";
import { getSiteUrl } from "@/lib/site";

export async function GET(request: Request) {
  const clientKey = getClientKey(request);
  const limit = checkRateLimit("oauth-init", clientKey, 15, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many authentication attempts. Please retry later." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  const config = getAuthConfigStatus();
  if (!config.oauthConfigured) {
    return NextResponse.json(
      {
        error:
          "Owner GitHub OAuth is not configured in this environment. Set GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, and STUDIO_SESSION_SECRET.",
      },
      { status: 503 }
    );
  }

  const state = crypto.randomBytes(24).toString("hex");
  const requestOrigin = new URL(request.url).origin;
  const baseUrl =
    process.env.NODE_ENV === "production" ? getSiteUrl() : requestOrigin;
  const redirectUri = `${baseUrl}/api/auth/callback`;

  const githubAuthUrl = new URL("https://github.com/login/oauth/authorize");
  githubAuthUrl.searchParams.set("client_id", process.env.GITHUB_CLIENT_ID!.trim());
  githubAuthUrl.searchParams.set("redirect_uri", redirectUri);
  githubAuthUrl.searchParams.set("scope", "read:user");
  githubAuthUrl.searchParams.set("state", state);
  githubAuthUrl.searchParams.set("allow_signup", "false");

  const response = NextResponse.redirect(githubAuthUrl);
  response.cookies.set(OAUTH_STATE_COOKIE, state, getSessionCookieOptions(600));
  return response;
}

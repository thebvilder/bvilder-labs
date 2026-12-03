import { cookies } from "next/headers";
import { verifySessionToken, type SessionPayload } from "./security";

export const STUDIO_SESSION_COOKIE = "bvilder_studio_session";
export const OAUTH_STATE_COOKIE = "bvilder_oauth_state";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export function getAllowedOwnerLogin(): string {
  return (process.env.OWNER_GITHUB_LOGIN || "thebvilder").trim().toLowerCase();
}

export interface AuthConfigStatus {
  oauthConfigured: boolean;
  sessionSecretConfigured: boolean;
  ownerLogin: string;
  githubWriteConfigured: boolean;
}

export function getAuthConfigStatus(): AuthConfigStatus {
  const hasClientId = Boolean(process.env.GITHUB_CLIENT_ID?.trim());
  const hasClientSecret = Boolean(process.env.GITHUB_CLIENT_SECRET?.trim());
  const hasSessionSecret = Boolean(
    process.env.STUDIO_SESSION_SECRET && process.env.STUDIO_SESSION_SECRET.length >= 32
  );
  const hasGithubWrite = Boolean(
    process.env.GITHUB_CONTENT_TOKEN?.trim() && process.env.GITHUB_CONTENT_REPO?.trim()
  );

  return {
    oauthConfigured: hasClientId && hasClientSecret && hasSessionSecret,
    sessionSecretConfigured: hasSessionSecret,
    ownerLogin: getAllowedOwnerLogin(),
    githubWriteConfigured: hasGithubWrite,
  };
}

export async function getOwnerSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(STUDIO_SESSION_COOKIE)?.value;
  const session = verifySessionToken(raw);
  if (!session) return null;

  if (session.login.toLowerCase() !== getAllowedOwnerLogin()) {
    return null;
  }

  return session;
}

export function getSessionCookieOptions(maxAgeSeconds: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

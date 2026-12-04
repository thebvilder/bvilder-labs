import { cookies } from "next/headers";
import { verifySessionToken, type SessionPayload } from "./security";
import { getSiteUrl } from "./site";

export const STUDIO_SESSION_COOKIE = "bvilder_studio_session";
export const OAUTH_STATE_COOKIE = "bvilder_oauth_state";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

const PROTECTED_CONTENT_BRANCHES = new Set(["main", "master"]);

export function getAllowedOwnerLogin(): string {
  return (process.env.OWNER_GITHUB_LOGIN || "thebvilder").trim().toLowerCase();
}

export function getOAuthRedirectUri(request: Request): string {
  const requestOrigin = new URL(request.url).origin;
  const baseUrl =
    process.env.NODE_ENV === "production" ? getSiteUrl() : requestOrigin;
  return `${baseUrl}/api/auth/callback`;
}

export function sanitizeOAuthErrorCode(raw?: string | null): string {
  if (!raw) return "unknown";
  const cleaned = raw.trim().toLowerCase();
  return /^[a-z0-9_]{1,64}$/.test(cleaned) ? cleaned : "invalid_error_code";
}

export interface GitHubContentWriteConfig {
  configured: boolean;
  token: string;
  repo: string;
  branch: string;
  blockedProtectedBranch: boolean;
  isHostedRuntime: boolean;
}

/**
 * Resolves durable Git-backed content write configuration for hosted deployments.
 * Hard-blocks direct writes to protected branches (`main`, `master`) so every
 * production content change flows through Pull Request review and CI gates.
 */
export function getGitHubContentWriteConfig(): GitHubContentWriteConfig {
  const token = process.env.GITHUB_CONTENT_TOKEN?.trim() || "";
  const repo = process.env.GITHUB_CONTENT_REPO?.trim() || "";
  const branch = process.env.GITHUB_CONTENT_BRANCH?.trim() || "";
  const isHostedRuntime = Boolean(process.env.VERCEL);

  const normalizedBranch = branch.toLowerCase();
  const blockedProtectedBranch =
    normalizedBranch.length > 0 && PROTECTED_CONTENT_BRANCHES.has(normalizedBranch);

  const configured =
    Boolean(token && repo && branch) && !blockedProtectedBranch;

  return {
    configured,
    token,
    repo,
    branch,
    blockedProtectedBranch,
    isHostedRuntime,
  };
}

export interface AuthConfigStatus {
  oauthConfigured: boolean;
  sessionSecretConfigured: boolean;
  ownerLogin: string;
  githubWriteConfigured: boolean;
  githubWriteRepo: string | null;
  githubWriteBranch: string | null;
  blockedProtectedBranch: boolean;
  isHostedRuntime: boolean;
}

export function getAuthConfigStatus(): AuthConfigStatus {
  const hasClientId = Boolean(process.env.GITHUB_CLIENT_ID?.trim());
  const hasClientSecret = Boolean(process.env.GITHUB_CLIENT_SECRET?.trim());
  const hasSessionSecret = Boolean(
    process.env.STUDIO_SESSION_SECRET && process.env.STUDIO_SESSION_SECRET.length >= 32
  );
  const gitWrite = getGitHubContentWriteConfig();

  return {
    oauthConfigured: hasClientId && hasClientSecret && hasSessionSecret,
    sessionSecretConfigured: hasSessionSecret,
    ownerLogin: getAllowedOwnerLogin(),
    githubWriteConfigured: gitWrite.configured,
    githubWriteRepo: gitWrite.configured ? gitWrite.repo : null,
    githubWriteBranch: gitWrite.configured ? gitWrite.branch : null,
    blockedProtectedBranch: gitWrite.blockedProtectedBranch,
    isHostedRuntime: gitWrite.isHostedRuntime,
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

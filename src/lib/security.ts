import crypto from "crypto";

export function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashIdentifier(input: string): string {
  const salt = process.env.STUDIO_SESSION_SECRET || "bvilder-labs-local-salt";
  return crypto
    .createHmac("sha256", salt)
    .update(input)
    .digest("hex")
    .slice(0, 16);
}

export interface SessionPayload {
  login: string;
  name: string;
  avatarUrl?: string;
  iat: number;
  exp: number;
}

function getSigningSecret(): string | null {
  const secret = process.env.STUDIO_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    return null;
  }
  return secret;
}

export function signSessionToken(payload: SessionPayload): string {
  const secret = getSigningSecret();
  if (!secret) {
    throw new Error("STUDIO_SESSION_SECRET must be configured with at least 32 characters.");
  }
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${signature}`;
}

export function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token) return null;
  const secret = getSigningSecret();
  if (!secret) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");

  if (!safeCompare(providedSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;

    if (
      typeof parsed.login !== "string" ||
      typeof parsed.exp !== "number" ||
      typeof parsed.iat !== "number"
    ) {
      return null;
    }

    if (Date.now() >= parsed.exp) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export function verifySameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");

  if (!origin) {
    // Allow non-browser / server-to-server calls without an Origin only when Sec-Fetch-Site is absent or same-origin
    const secFetchSite = request.headers.get("sec-fetch-site");
    if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
      return false;
    }
    return true;
  }

  if (!host) return false;

  try {
    const originUrl = new URL(origin);
    return originUrl.host === host;
  } catch {
    return false;
  }
}

export function getClientKey(request: Request): string {
  const cfConnectingIp = request.headers.get("cf-connecting-ip");
  const forwarded = request.headers.get("x-forwarded-for");
  const realIp = request.headers.get("x-real-ip");
  const raw = (
    cfConnectingIp ||
    forwarded?.split(",")[0] ||
    realIp ||
    "local-client"
  ).trim();
  return hashIdentifier(raw);
}

export function sanitizeSlug(input: string): string | null {
  const trimmed = input.trim().toLowerCase();
  if (!/^[a-z0-9-]+$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

export function auditLog(event: string, metadata: Record<string, string | number | boolean>): void {
  const safeEntry = {
    timestamp: new Date().toISOString(),
    event,
    ...metadata,
  };
  console.info(JSON.stringify(safeEntry));
}

import { cookies } from "next/headers";
import { verifySessionToken, type SessionPayload } from "./security";
import {
  getAllowedOwnerLogin,
  STUDIO_SESSION_COOKIE,
} from "./auth-config";

export * from "./auth-config";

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

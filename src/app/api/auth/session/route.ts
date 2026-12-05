import { NextResponse } from "next/server";
import { getAuthConfigStatus, getOwnerSession } from "@/lib/auth";

export async function GET() {
  const [session, config] = await Promise.all([
    getOwnerSession(),
    Promise.resolve(getAuthConfigStatus()),
  ]);

  return NextResponse.json(
    {
      authenticated: Boolean(session),
      ...(session ? { login: session.login } : {}),
      oauthConfigured: config.oauthConfigured,
      ownerLogin: config.ownerLogin,
      storageMode: config.storageMode,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

import { NextResponse } from "next/server";
import { getSessionCookieOptions, STUDIO_SESSION_COOKIE } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(STUDIO_SESSION_COOKIE, "", getSessionCookieOptions(0));
  return response;
}

import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      status: "ok",
      service: "bvilder-labs",
      timestamp: new Date().toISOString(),
      persistenceMode: process.env.DATABASE_URL ? "neon-postgresql" : "content-repository-only",
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

import { NextResponse } from "next/server";
import { getStudioStorageStatus } from "@/lib/auth";

export async function GET() {
  const storage = getStudioStorageStatus();
  return NextResponse.json(
    {
      status: "ok",
      service: "bvilder-labs",
      timestamp: new Date().toISOString(),
      persistenceMode: storage.neonConfigured
        ? "neon-postgresql"
        : "content-repository-only",
      studioStorage: storage.mode,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

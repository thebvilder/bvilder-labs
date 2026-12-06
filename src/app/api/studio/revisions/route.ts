import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getOwnerSession } from "@/lib/auth";
import {
  ContentWritePolicyError,
  getContentRevisions,
  restoreContentRevision,
  type ContentCollection,
} from "@/lib/content";
import { checkRateLimit } from "@/lib/rate-limit";
import { auditLog, getClientKey, verifySameOrigin } from "@/lib/security";
import { revalidateTargetedPaths } from "@/lib/revalidate";

const VALID_COLLECTIONS = new Set<ContentCollection>([
  "projects",
  "research",
  "experiments",
  "journal",
]);

export async function GET(request: Request) {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const url = new URL(request.url);
  const collection = url.searchParams.get("collection") || "";
  const id = url.searchParams.get("id") || "";

  if (!VALID_COLLECTIONS.has(collection as ContentCollection)) {
    return NextResponse.json({ error: "Invalid content collection." }, { status: 400 });
  }
  if (!id.trim()) {
    return NextResponse.json({ error: "Missing content identifier." }, { status: 400 });
  }

  try {
    const revisions = await getContentRevisions(collection as ContentCollection, id);
    return NextResponse.json(
      { collection, itemId: id, revisions },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    if (error instanceof ContentWritePolicyError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unable to load revision history." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json({ error: "Invalid request origin." }, { status: 403 });
  }

  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const clientKey = getClientKey(request);
  const limit = checkRateLimit("studio-write", clientKey, 30, 15 * 60 * 1000);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded for studio updates." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } }
    );
  }

  let body: {
    collection?: unknown;
    id?: unknown;
    targetVersion?: unknown;
    expectedVersion?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (
    typeof body.collection !== "string" ||
    !VALID_COLLECTIONS.has(body.collection as ContentCollection)
  ) {
    return NextResponse.json({ error: "Invalid content collection." }, { status: 400 });
  }
  if (typeof body.id !== "string" || !body.id.trim()) {
    return NextResponse.json({ error: "Missing content identifier." }, { status: 400 });
  }
  if (
    typeof body.targetVersion !== "number" ||
    !Number.isInteger(body.targetVersion) ||
    body.targetVersion < 1
  ) {
    return NextResponse.json({ error: "Invalid targetVersion." }, { status: 400 });
  }
  if (
    typeof body.expectedVersion !== "number" ||
    !Number.isInteger(body.expectedVersion) ||
    body.expectedVersion < 1
  ) {
    return NextResponse.json({ error: "Invalid expectedVersion." }, { status: 400 });
  }

  const collection = body.collection as ContentCollection;

  try {
    const result = await restoreContentRevision(
      collection,
      body.id,
      body.targetVersion,
      body.expectedVersion,
      session.login
    );
    revalidateTargetedPaths(collection, result.itemId);

    auditLog("studio.content_restored", {
      actor: session.login,
      collection,
      itemId: result.itemId,
      restoredFromVersion: result.restoredFromVersion,
      newVersion: result.version,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Historical revision failed current schema validation." },
        { status: 400 }
      );
    }
    if (error instanceof ContentWritePolicyError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          ...(error.currentVersion !== undefined
            ? { currentVersion: error.currentVersion }
            : {}),
        },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Unable to restore revision." },
      { status: 500 }
    );
  }
}

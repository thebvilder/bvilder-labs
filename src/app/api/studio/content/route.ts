import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getOwnerSession } from "@/lib/auth";
import {
  ContentWritePolicyError,
  deleteContentDraft,
  getStudioCollections,
  saveContentItem,
  type ContentCollection,
} from "@/lib/content";
import { checkRateLimit } from "@/lib/rate-limit";
import { auditLog, getClientKey, verifySameOrigin } from "@/lib/security";

const VALID_COLLECTIONS = new Set<ContentCollection>([
  "projects",
  "research",
  "experiments",
  "journal",
]);

export function revalidateTargetedPaths(collection: ContentCollection, itemId?: string) {
  revalidatePath("/studio");
  revalidatePath("/");
  revalidatePath("/sitemap.xml");

  if (collection === "projects") {
    revalidatePath("/projects");
    if (itemId) revalidatePath(`/projects/${itemId}`);
  } else if (collection === "research") {
    revalidatePath("/research");
    if (itemId) revalidatePath(`/research/${itemId}`);
  } else if (collection === "experiments") {
    revalidatePath("/experiments");
  } else if (collection === "journal") {
    revalidatePath("/journal");
  }
}

export async function GET() {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const collections = await getStudioCollections();

  return NextResponse.json(
    {
      owner: session.login,
      ...collections,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PUT(request: Request) {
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
    item?: unknown;
    expectedVersion?: unknown;
    summary?: unknown;
  };
  try {
    body = (await request.json()) as {
      collection?: unknown;
      item?: unknown;
      expectedVersion?: unknown;
      summary?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (
    typeof body.collection !== "string" ||
    !VALID_COLLECTIONS.has(body.collection as ContentCollection)
  ) {
    return NextResponse.json({ error: "Invalid content collection." }, { status: 400 });
  }

  let expectedVersion: number | null = null;
  if (body.expectedVersion !== undefined && body.expectedVersion !== null) {
    if (
      typeof body.expectedVersion !== "number" ||
      !Number.isInteger(body.expectedVersion) ||
      body.expectedVersion < 0
    ) {
      return NextResponse.json(
        { error: "expectedVersion must be a non-negative integer or null." },
        { status: 400 }
      );
    }
    expectedVersion = body.expectedVersion;
  }

  const summary =
    typeof body.summary === "string" ? body.summary.slice(0, 240) : undefined;

  const collection = body.collection as ContentCollection;

  try {
    const writeResult = await saveContentItem(collection, body.item, session.login, {
      expectedVersion,
      summary,
    });
    revalidateTargetedPaths(collection, writeResult.itemId);

    auditLog("studio.content_updated", {
      actor: session.login,
      collection,
      itemId: writeResult.itemId,
      action: writeResult.action,
      version: writeResult.version,
      savedTo: writeResult.savedTo,
    });

    return NextResponse.json({ ok: true, ...writeResult });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Content schema validation failed.",
          issues: error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        },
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
      { error: "Unable to save content in this runtime environment." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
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

  let body: { collection?: unknown; id?: unknown; expectedVersion?: unknown };
  try {
    body = (await request.json()) as {
      collection?: unknown;
      id?: unknown;
      expectedVersion?: unknown;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (
    typeof body.collection !== "string" ||
    !VALID_COLLECTIONS.has(body.collection as ContentCollection)
  ) {
    return NextResponse.json({ error: "Invalid content collection." }, { status: 400 });
  }

  if (typeof body.id !== "string" || body.id.trim().length === 0) {
    return NextResponse.json({ error: "Missing content identifier." }, { status: 400 });
  }

  const expectedVersion =
    typeof body.expectedVersion === "number" ? body.expectedVersion : undefined;

  const collection = body.collection as ContentCollection;

  try {
    const deleteResult = await deleteContentDraft(
      collection,
      body.id,
      session.login,
      expectedVersion
    );
    revalidateTargetedPaths(collection, deleteResult.itemId);

    auditLog("studio.content_deleted", {
      actor: session.login,
      collection,
      itemId: deleteResult.itemId,
      version: deleteResult.version,
      savedTo: deleteResult.savedTo,
    });

    return NextResponse.json({ ok: true, ...deleteResult });
  } catch (error) {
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
      { error: "Unable to delete draft in this runtime environment." },
      { status: 500 }
    );
  }
}

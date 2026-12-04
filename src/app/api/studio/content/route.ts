import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getAuthConfigStatus, getOwnerSession } from "@/lib/auth";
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

function revalidateCollectionPaths(collection: ContentCollection, slug?: string) {
  revalidatePath("/");
  revalidatePath("/projects");
  revalidatePath("/research");
  revalidatePath("/experiments");
  revalidatePath("/journal");
  revalidatePath("/studio");
  if (collection === "projects" && slug) {
    revalidatePath(`/projects/${slug}`);
  }
  if (collection === "research" && slug) {
    revalidatePath(`/research/${slug}`);
  }
}

export async function GET() {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const [collections, config] = await Promise.all([
    getStudioCollections(),
    Promise.resolve(getAuthConfigStatus()),
  ]);

  return NextResponse.json(
    {
      owner: session.login,
      writeTarget: {
        mode: config.githubWriteConfigured
          ? "github-repository"
          : config.isHostedRuntime
            ? "hosted-read-only"
            : "local-repository",
        repo: config.githubWriteRepo,
        branch: config.githubWriteBranch,
        blockedProtectedBranch: config.blockedProtectedBranch,
      },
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

  let body: { collection?: unknown; item?: unknown };
  try {
    body = (await request.json()) as { collection?: unknown; item?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (
    typeof body.collection !== "string" ||
    !VALID_COLLECTIONS.has(body.collection as ContentCollection)
  ) {
    return NextResponse.json({ error: "Invalid content collection." }, { status: 400 });
  }

  const collection = body.collection as ContentCollection;

  try {
    const writeResult = await saveContentItem(collection, body.item, session.login);
    const slug =
      typeof (body.item as { slug?: unknown })?.slug === "string"
        ? (body.item as { slug: string }).slug
        : undefined;
    revalidateCollectionPaths(collection, slug);

    auditLog("studio.content_updated", {
      actor: session.login,
      collection,
      savedTo: writeResult.savedTo,
      branch: writeResult.branch ?? "local",
      path: writeResult.path,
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
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to save content in this runtime environment.",
      },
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

  let body: { collection?: unknown; id?: unknown };
  try {
    body = (await request.json()) as { collection?: unknown; id?: unknown };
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

  const collection = body.collection as ContentCollection;

  try {
    const deleteResult = await deleteContentDraft(collection, body.id, session.login);
    revalidateCollectionPaths(collection, body.id);

    auditLog("studio.content_deleted", {
      actor: session.login,
      collection,
      savedTo: deleteResult.savedTo,
      branch: deleteResult.branch ?? "local",
      path: deleteResult.path,
    });

    return NextResponse.json({ ok: true, ...deleteResult });
  } catch (error) {
    if (error instanceof ContentWritePolicyError) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Unable to delete draft in this runtime environment.",
      },
      { status: 500 }
    );
  }
}

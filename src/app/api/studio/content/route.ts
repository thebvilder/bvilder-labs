import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getOwnerSession } from "@/lib/auth";
import {
  getAllExperiments,
  getAllJournalEntries,
  getAllProjects,
  getAllResearch,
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

export async function GET() {
  const session = await getOwnerSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const [projects, research, experiments, journal] = await Promise.all([
    getAllProjects({ includeDrafts: true }),
    getAllResearch({ includeDrafts: true }),
    getAllExperiments({ includeDrafts: true }),
    getAllJournalEntries({ includeDrafts: true }),
  ]);

  return NextResponse.json(
    {
      owner: session.login,
      projects,
      research,
      experiments,
      journal,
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

    revalidatePath("/");
    revalidatePath("/projects");
    revalidatePath("/research");
    revalidatePath("/experiments");
    revalidatePath("/journal");
    if (collection === "projects" && typeof (body.item as { slug?: string })?.slug === "string") {
      revalidatePath(`/projects/${(body.item as { slug: string }).slug}`);
    }
    if (collection === "research" && typeof (body.item as { slug?: string })?.slug === "string") {
      revalidatePath(`/research/${(body.item as { slug: string }).slug}`);
    }

    auditLog("studio.content_updated", {
      actor: session.login,
      collection,
      savedTo: writeResult.savedTo,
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

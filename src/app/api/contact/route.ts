import { NextResponse } from "next/server";
import { contactSubmissionSchema } from "@/lib/content-schema";
import {
  ContactStorageUnavailableError,
  persistContactInquiry,
} from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import { auditLog, getClientKey, verifySameOrigin } from "@/lib/security";

const CONTACT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const CONTACT_MAX_REQUESTS = 5;
const MIN_HUMAN_DWELL_MS = 1500;

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return NextResponse.json(
      { error: "Cross-origin form submissions are not permitted." },
      { status: 403 }
    );
  }

  const clientKey = getClientKey(request);
  const limit = checkRateLimit(
    "contact",
    clientKey,
    CONTACT_MAX_REQUESTS,
    CONTACT_WINDOW_MS
  );

  if (!limit.allowed) {
    auditLog("contact.rate_limited", { clientKey });
    return NextResponse.json(
      { error: "Too many submissions. Please wait a few minutes and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const parsed = contactSubmissionSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || "Invalid submission fields.";
    return NextResponse.json({ error: firstIssue }, { status: 400 });
  }

  const submission = parsed.data;

  // Honeypot check (should already be caught by schema max(0), double-checked explicitly)
  if (submission.website && submission.website.length > 0) {
    auditLog("contact.honeypot_triggered", { clientKey });
    return NextResponse.json({ error: "Submission rejected." }, { status: 400 });
  }

  // Bot speed check: reject instant programmatic form submissions
  const elapsedMs = Date.now() - submission.formRenderedAt;
  if (elapsedMs < MIN_HUMAN_DWELL_MS) {
    auditLog("contact.dwell_rejected", { clientKey });
    return NextResponse.json(
      { error: "Please take a moment to review your inquiry before submitting." },
      { status: 400 }
    );
  }

  try {
    const stored = await persistContactInquiry(submission, clientKey);
    auditLog("contact.accepted", {
      referenceId: stored.referenceId,
      inquiryType: submission.inquiryType,
      persisted: stored.persisted,
      mode: stored.mode,
      clientKey,
    });

    const responseMessage = stored.persisted
      ? "Your inquiry has been securely recorded in our studio inbox. We will review and follow up directly."
      : "Your inquiry passed validation in local development mode (no database configured locally).";

    return NextResponse.json(
      {
        ok: true,
        referenceId: stored.referenceId,
        mode: stored.mode,
        message: responseMessage,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ContactStorageUnavailableError) {
      auditLog("contact.storage_unconfigured", {
        clientKey,
        code: error.code,
      });
      return NextResponse.json(
        {
          error:
            "Studio inquiry storage is temporarily unavailable in this environment. Please try again later or reach out via GitHub or X.",
        },
        { status: 503 }
      );
    }

    auditLog("contact.storage_error", {
      clientKey,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json(
      {
        error:
          "We could not persist your inquiry right now. Please try again later or reach out via GitHub or X.",
      },
      { status: 503 }
    );
  }
}

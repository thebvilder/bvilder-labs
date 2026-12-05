import { neon } from "@neondatabase/serverless";
import { isHostedDeploymentRuntime } from "./auth-config";
import type { ContactSubmission } from "./content-schema";

export interface StoredInquiryResult {
  persisted: boolean;
  mode: "neon-postgresql" | "local-dev-log-only";
  referenceId: string;
}

export class ContactStorageUnavailableError extends Error {
  public readonly code = "contact_storage_unconfigured";

  constructor(message: string) {
    super(message);
    this.name = "ContactStorageUnavailableError";
  }
}

export async function persistContactInquiry(
  submission: ContactSubmission,
  clientKeyHash: string
): Promise<StoredInquiryResult> {
  const referenceId = `INQ-${Date.now().toString(36).toUpperCase()}`;
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (!databaseUrl) {
    // Hosted deployments (Vercel & Cloudflare Workers) MUST fail closed so
    // real visitor inquiries can never silently disappear via log-only fallback.
    if (isHostedDeploymentRuntime()) {
      throw new ContactStorageUnavailableError(
        "Contact persistence database is not configured in this hosted runtime."
      );
    }

    return {
      persisted: false,
      mode: "local-dev-log-only",
      referenceId,
    };
  }

  const sql = neon(databaseUrl);
  await sql`
    INSERT INTO contact_inquiries (
      reference_id,
      sender_name,
      sender_email,
      organization,
      inquiry_type,
      message,
      client_hash
    ) VALUES (
      ${referenceId},
      ${submission.name},
      ${submission.email},
      ${submission.organization || null},
      ${submission.inquiryType},
      ${submission.message},
      ${clientKeyHash}
    )
  `;

  return {
    persisted: true,
    mode: "neon-postgresql",
    referenceId,
  };
}

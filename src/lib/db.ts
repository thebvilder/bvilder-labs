import { neon } from "@neondatabase/serverless";
import type { ContactSubmission } from "./content-schema";

export interface StoredInquiryResult {
  persisted: boolean;
  mode: "neon-postgresql" | "validated-log-only";
  referenceId: string;
}

export async function persistContactInquiry(
  submission: ContactSubmission,
  clientKeyHash: string
): Promise<StoredInquiryResult> {
  const referenceId = `INQ-${Date.now().toString(36).toUpperCase()}`;
  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (!databaseUrl) {
    return {
      persisted: false,
      mode: "validated-log-only",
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

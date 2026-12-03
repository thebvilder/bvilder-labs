"use client";

import { CheckCircle2, AlertCircle, Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { INQUIRY_TYPES } from "@/lib/content-schema";

interface FormResponse {
  ok?: boolean;
  referenceId?: string;
  mode?: string;
  message?: string;
  error?: string;
}

export function ContactForm() {
  const [renderedAt] = useState<number>(() => Date.now());
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [inquiryType, setInquiryType] = useState<(typeof INQUIRY_TYPES)[number]>(
    "Product Collaboration"
  );
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // Honeypot field
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<FormResponse | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setResult(null);

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          email,
          organization,
          inquiryType,
          message,
          website,
          formRenderedAt: renderedAt,
        }),
      });

      const data = (await response.json()) as FormResponse;
      if (!response.ok) {
        setResult({
          ok: false,
          error: data.error || "Unable to submit inquiry. Please check your entries.",
        });
      } else {
        setResult(data);
        setName("");
        setEmail("");
        setOrganization("");
        setMessage("");
      }
    } catch {
      setResult({
        ok: false,
        error: "Network error while submitting your message. Please try again.",
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-6 border border-[var(--color-rule)] bg-[var(--color-surface)] p-6 sm:p-8"
      noValidate
    >
      {/* Honeypot field invisible to human visitors */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="contact-website">Website</label>
        <input
          id="contact-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label
            htmlFor="contact-name"
            className="block font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory-muted)] uppercase"
          >
            Name <span className="text-[var(--color-brass)]">*</span>
          </label>
          <input
            id="contact-name"
            name="name"
            type="text"
            required
            minLength={2}
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            className="mt-2 w-full border border-[var(--color-rule)] bg-[var(--color-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-ivory)] placeholder:text-[var(--color-ivory-subtle)] focus:border-[var(--color-brass)] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="contact-email"
            className="block font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory-muted)] uppercase"
          >
            Email <span className="text-[var(--color-brass)]">*</span>
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            required
            maxLength={160}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@organization.com"
            className="mt-2 w-full border border-[var(--color-rule)] bg-[var(--color-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-ivory)] placeholder:text-[var(--color-ivory-subtle)] focus:border-[var(--color-brass)] focus:outline-none"
          />
        </div>
      </div>

      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label
            htmlFor="contact-org"
            className="block font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory-muted)] uppercase"
          >
            Organization (Optional)
          </label>
          <input
            id="contact-org"
            name="organization"
            type="text"
            maxLength={120}
            value={organization}
            onChange={(e) => setOrganization(e.target.value)}
            placeholder="Company, DAO, or research group"
            className="mt-2 w-full border border-[var(--color-rule)] bg-[var(--color-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-ivory)] placeholder:text-[var(--color-ivory-subtle)] focus:border-[var(--color-brass)] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="contact-type"
            className="block font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory-muted)] uppercase"
          >
            Inquiry Type <span className="text-[var(--color-brass)]">*</span>
          </label>
          <select
            id="contact-type"
            name="inquiryType"
            value={inquiryType}
            onChange={(e) =>
              setInquiryType(e.target.value as (typeof INQUIRY_TYPES)[number])
            }
            className="mt-2 w-full border border-[var(--color-rule)] bg-[var(--color-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-ivory)] focus:border-[var(--color-brass)] focus:outline-none"
          >
            {INQUIRY_TYPES.map((type) => (
              <option key={type} value={type} className="bg-[#0b0c0e] text-[#f4f1ea]">
                {type}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label
          htmlFor="contact-message"
          className="block font-mono text-[11px] tracking-[0.14em] text-[var(--color-ivory-muted)] uppercase"
        >
          Project or Inquiry Context <span className="text-[var(--color-brass)]">*</span>
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={6}
          required
          minLength={20}
          maxLength={3000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Describe what you are building, testing, or exploring..."
          className="mt-2 w-full resize-y border border-[var(--color-rule)] bg-[var(--color-canvas)] px-3.5 py-3 text-sm leading-relaxed text-[var(--color-ivory)] placeholder:text-[var(--color-ivory-subtle)] focus:border-[var(--color-brass)] focus:outline-none"
        />
        <p className="mt-1.5 text-xs text-[var(--color-ivory-subtle)]">
          Do not include private keys, credentials, or sensitive customer data.
        </p>
      </div>

      <div aria-live="polite" className="min-h-[1rem]">
        {result?.ok ? (
          <div className="flex items-start gap-3 border border-[color:rgba(125,184,146,0.35)] bg-[color:rgba(125,184,146,0.08)] p-4 text-sm text-[var(--color-ivory)]">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-sage)]"
              aria-hidden="true"
            />
            <div>
              <p className="font-medium">
                Inquiry received ({result.referenceId}).
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                {result.message}
              </p>
            </div>
          </div>
        ) : result?.error ? (
          <div className="flex items-start gap-3 border border-[color:rgba(217,107,94,0.4)] bg-[color:rgba(217,107,94,0.08)] p-4 text-sm text-[var(--color-ivory)]">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-rust)]"
              aria-hidden="true"
            />
            <p>{result.error}</p>
          </div>
        ) : null}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 bg-[var(--color-ivory)] px-6 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Send className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{submitting ? "Validating & Sending..." : "Send Inquiry"}</span>
        </button>

        <p className="font-mono text-[11px] text-[var(--color-ivory-subtle)]">
          Rate-limited · Same-origin CSRF &amp; honeypot protected
        </p>
      </div>
    </form>
  );
}

import type { Metadata } from "next";
import { Lock, ShieldCheck } from "lucide-react";
import { StudioDashboard } from "@/components/studio-dashboard";
import { getAuthConfigStatus, getOwnerSession } from "@/lib/auth";
import {
  getAllExperiments,
  getAllJournalEntries,
  getAllProjects,
  getAllResearch,
} from "@/lib/content";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Owner Editorial Desk",
  description: "Protected owner-only content management interface for BVILDER LABS.",
  robots: {
    index: false,
    follow: false,
  },
};

const ERROR_MESSAGES: Record<string, string> = {
  not_configured: "GitHub OAuth environment variables are not configured yet.",
  access_denied: "GitHub authorization was canceled. You can retry signing in below.",
  invalid_state: "OAuth state validation failed. Please retry signing in.",
  exchange_failed: "Could not complete GitHub OAuth token exchange.",
  profile_failed: "Unable to verify GitHub profile identity.",
  unauthorized:
    "Access denied. This editorial desk is restricted exclusively to the allowlisted BVILDER LABS owner account.",
  unexpected: "An unexpected authentication error occurred.",
};

export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const [{ error }, session] = await Promise.all([searchParams, getOwnerSession()]);
  const config = getAuthConfigStatus();

  if (!session) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-20 md:py-28">
        <div className="border border-[var(--color-rule)] bg-[var(--color-surface)] p-8 sm:p-10">
          <div className="flex items-center gap-3 text-[var(--color-brass)]">
            <Lock className="h-5 w-5" aria-hidden="true" />
            <span className="font-mono text-xs tracking-[0.18em] uppercase">
              Protected Owner Interface
            </span>
          </div>

          <h1 className="font-editorial mt-5 text-3xl font-normal text-[var(--color-ivory)] sm:text-4xl">
            BVILDER LABS Editorial Desk
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--color-ivory-muted)]">
            This management interface is restricted to the verified studio owner via
            GitHub OAuth (allowlisted account:{" "}
            <code className="font-mono text-[var(--color-ivory)]">
              @{config.ownerLogin}
            </code>
            ). Public visitors cannot view drafts or modify content.
          </p>

          {error && ERROR_MESSAGES[error] ? (
            <div className="mt-6 border border-[color:rgba(217,107,94,0.4)] bg-[color:rgba(217,107,94,0.08)] p-4 text-xs text-[var(--color-ivory)]">
              {ERROR_MESSAGES[error]}
            </div>
          ) : null}

          {config.oauthConfigured ? (
            <div className="mt-8">
              <a
                href="/api/auth/github"
                className="inline-flex items-center gap-2 bg-[var(--color-ivory)] px-6 py-3 text-xs font-medium tracking-[0.14em] text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Sign In with GitHub</span>
              </a>
            </div>
          ) : (
            <div className="mt-8 border border-[var(--color-rule)] bg-[var(--color-canvas)] p-5">
              <p className="font-mono text-xs tracking-[0.14em] text-[var(--color-amber)] uppercase">
                Fail-Closed Mode Active
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                GitHub OAuth credentials are not configured in this environment, so
                administrative login is disabled by default. Configure{" "}
                <code className="font-mono text-[var(--color-ivory)]">
                  GITHUB_CLIENT_ID
                </code>
                ,{" "}
                <code className="font-mono text-[var(--color-ivory)]">
                  GITHUB_CLIENT_SECRET
                </code>
                , and a 32+ character{" "}
                <code className="font-mono text-[var(--color-ivory)]">
                  STUDIO_SESSION_SECRET
                </code>{" "}
                in your deployment secrets (see <code className="font-mono">.env.example</code>{" "}
                and <code className="font-mono">SECURITY.md</code>). Content can also be
                edited directly in <code className="font-mono">content/*.json</code> via
                Pull Requests.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  }

  const [projects, research, experiments, journal] = await Promise.all([
    getAllProjects({ includeDrafts: true }),
    getAllResearch({ includeDrafts: true }),
    getAllExperiments({ includeDrafts: true }),
    getAllJournalEntries({ includeDrafts: true }),
  ]);

  return (
    <div className="mx-auto max-w-6xl px-6 py-14 md:py-20">
      <header className="mb-10 border-b border-[var(--color-rule)] pb-8">
        <p className="font-mono text-xs tracking-[0.2em] text-[var(--color-brass)] uppercase">
          Owner Content Management
        </p>
        <h1 className="font-editorial mt-3 text-4xl font-normal text-[var(--color-ivory)]">
          Editorial Desk
        </h1>
        <p className="mt-2 text-sm text-[var(--color-ivory-muted)]">
          Manage projects, screenshots, demo videos, research articles, experiments, build
          journal entries, and publication visibility.
        </p>
      </header>

      <StudioDashboard
        ownerLogin={session.login}
        githubWriteConfigured={config.githubWriteConfigured}
        initialData={{ projects, research, experiments, journal }}
      />
    </div>
  );
}

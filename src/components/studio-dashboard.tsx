"use client";

import { AlertCircle, CheckCircle2, LogOut, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { PROJECT_STATUSES, PUBLICATION_STATUSES } from "@/lib/constants";
import type {
  Experiment,
  JournalEntry,
  Project,
  ResearchArticle,
} from "@/lib/content-schema";
import type { ContentCollection } from "@/lib/content";

interface StudioDashboardProps {
  ownerLogin: string;
  githubWriteConfigured: boolean;
  githubWriteRepo: string | null;
  githubWriteBranch: string | null;
  isHostedRuntime: boolean;
  blockedProtectedBranch: boolean;
  initialData: {
    projects: Project[];
    research: ResearchArticle[];
    experiments: Experiment[];
    journal: JournalEntry[];
  };
}

const TEMPLATES: Record<ContentCollection, Record<string, unknown>> = {
  projects: {
    slug: "new-product-slug",
    name: "New Product Name",
    tagline: "Clear, verifiable tagline.",
    summary: "Concise description of what this product actually does.",
    categories: ["Software"],
    status: "In Development",
    statusDetail: "Active internal build",
    publicationStatus: "draft",
    featured: false,
    releaseDate: "2026-12-03",
    links: {},
    problem: "Describe the concrete operational problem being addressed.",
    targetUsers: ["Primary operator or team"],
    solution: ["Concrete architectural or product mechanism"],
    simulationBoundaryNotice:
      "Clearly state what is verified live vs. simulated in this product.",
    screenshots: [],
    architecture: {
      overview: "High-level summary of system boundaries.",
      layers: [
        {
          layer: "1. Core Layer",
          components: ["Primary module"],
          boundaryNote: "Document security and trust boundaries.",
        },
      ],
    },
    technologies: [{ name: "Next.js", role: "Web application framework" }],
    timeline: [
      {
        date: "2026-12-03",
        milestone: "Initial milestone",
        details: "Describe verified engineering work completed.",
      },
    ],
    verification: {
      summary: "Document automated tests and live checks.",
      items: [
        {
          boundary: "Automated tests",
          evidence: "Record exact test results here.",
          status: "pending",
        },
      ],
    },
    limitations: ["Document current technical limitations honestly."],
    nonClaims: ["Explicitly state what the product does not claim."],
    futurePlans: ["Next concrete engineering milestone."],
  },
  research: {
    slug: "new-research-note",
    title: "New Technical Investigation",
    subtitle: "Concise summary of the technical question investigated.",
    type: "Technical Investigation",
    category: "Research",
    publishedAt: "2026-12-03",
    readingTimeMinutes: 5,
    publicationStatus: "draft",
    abstract: "Provide a concise, grounded abstract of the investigation.",
    sections: [
      {
        heading: "Context",
        paragraphs: ["Write the first grounded technical paragraph here."],
      },
    ],
    references: [
      {
        label: "Primary Documentation",
        url: "https://github.com/thebvilder",
        note: "Describe how this primary source relates to the investigation.",
      },
    ],
  },
  experiments: {
    slug: "new-experiment",
    title: "New Technical Experiment",
    summary: "Concise description of the prototype or proof of concept.",
    category: "AI",
    status: "Active Concept",
    publicationStatus: "draft",
    date: "2026-12-03",
    hypothesis: "State the hypothesis being tested.",
    whatWorks: ["List verified behavior observed in testing."],
    honestStatusNote: "Document what is simulated or out of scope.",
    technologies: ["TypeScript"],
  },
  journal: {
    id: "2026-12-03-new-milestone",
    date: "2026-12-03",
    title: "New Build Journal Milestone",
    type: "Development Update",
    publicationStatus: "draft",
    summary: "Summarize the completed milestone and its verified evidence.",
    highlights: ["Specific completed engineering deliverable."],
    links: [],
  },
};

export function StudioDashboard({
  ownerLogin,
  githubWriteConfigured,
  githubWriteRepo,
  githubWriteBranch,
  isHostedRuntime,
  blockedProtectedBranch,
  initialData,
}: StudioDashboardProps) {
  const router = useRouter();
  const [collection, setCollection] = useState<ContentCollection>("projects");
  const [data, setData] = useState(initialData);
  const [selectedId, setSelectedId] = useState<string>(
    initialData.projects[0]?.slug ?? ""
  );
  const [editorValue, setEditorValue] = useState<string>(
    initialData.projects[0] ? JSON.stringify(initialData.projects[0], null, 2) : ""
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const items = data[collection];

  function getItemId(item: Project | ResearchArticle | Experiment | JournalEntry): string {
    return "slug" in item ? item.slug : item.id;
  }

  function getItemTitle(
    item: Project | ResearchArticle | Experiment | JournalEntry
  ): string {
    return "name" in item ? item.name : item.title;
  }

  function switchCollection(nextCollection: ContentCollection) {
    setCollection(nextCollection);
    setFeedback(null);
    const list = data[nextCollection];
    if (list[0]) {
      setSelectedId(getItemId(list[0]));
      setEditorValue(JSON.stringify(list[0], null, 2));
    } else {
      setSelectedId("");
      setEditorValue(JSON.stringify(TEMPLATES[nextCollection], null, 2));
    }
  }

  function selectItem(item: Project | ResearchArticle | Experiment | JournalEntry) {
    setSelectedId(getItemId(item));
    setEditorValue(JSON.stringify(item, null, 2));
    setFeedback(null);
  }

  function createNewFromTemplate() {
    setSelectedId("__new__");
    setEditorValue(JSON.stringify(TEMPLATES[collection], null, 2));
    setFeedback(null);
  }

  function patchQuickField(field: string, value: string) {
    try {
      const parsed = JSON.parse(editorValue) as Record<string, unknown>;
      parsed[field] = value;
      setEditorValue(JSON.stringify(parsed, null, 2));
    } catch {
      setFeedback({
        type: "error",
        message: "Fix JSON syntax errors before applying quick field controls.",
      });
    }
  }

  async function handleSave() {
    setSaving(true);
    setFeedback(null);

    let parsed: unknown;
    try {
      parsed = JSON.parse(editorValue);
    } catch {
      setFeedback({
        type: "error",
        message: "Invalid JSON syntax. Please check formatting before saving.",
      });
      setSaving(false);
      return;
    }

    try {
      const response = await fetch("/api/studio/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collection, item: parsed }),
      });

      const result = (await response.json()) as {
        ok?: boolean;
        savedTo?: string;
        path?: string;
        error?: string;
        issues?: Array<{ path: string; message: string }>;
      };

      if (!response.ok) {
        const issueSummary = result.issues
          ? ` (${result.issues.map((i) => `${i.path}: ${i.message}`).join("; ")})`
          : "";
        setFeedback({
          type: "error",
          message: `${result.error || "Save failed."}${issueSummary}`,
        });
      } else {
        setFeedback({
          type: "success",
          message: `Saved cleanly to ${result.savedTo} (${result.path}).`,
        });

        const refreshRes = await fetch("/api/studio/content", { cache: "no-store" });
        if (refreshRes.ok) {
          const fresh = (await refreshRes.json()) as StudioDashboardProps["initialData"];
          setData({
            projects: fresh.projects,
            research: fresh.research,
            experiments: fresh.experiments,
            journal: fresh.journal,
          });
        }
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Network error while saving content.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteDraft() {
    if (!selectedId || selectedId === "__new__") return;
    setSaving(true);
    setFeedback(null);

    try {
      const response = await fetch("/api/studio/content", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ collection, id: selectedId }),
      });

      const result = (await response.json()) as {
        ok?: boolean;
        savedTo?: string;
        path?: string;
        error?: string;
      };

      if (!response.ok) {
        setFeedback({
          type: "error",
          message: result.error || "Draft deletion failed.",
        });
      } else {
        setFeedback({
          type: "success",
          message: `Deleted draft cleanly from ${result.savedTo} (${result.path}).`,
        });

        const refreshRes = await fetch("/api/studio/content", { cache: "no-store" });
        if (refreshRes.ok) {
          const fresh = (await refreshRes.json()) as StudioDashboardProps["initialData"];
          setData({
            projects: fresh.projects,
            research: fresh.research,
            experiments: fresh.experiments,
            journal: fresh.journal,
          });
          const nextList = fresh[collection];
          if (nextList[0]) {
            setSelectedId(getItemId(nextList[0]));
            setEditorValue(JSON.stringify(nextList[0], null, 2));
          } else {
            setSelectedId("__new__");
            setEditorValue(JSON.stringify(TEMPLATES[collection], null, 2));
          }
        }
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Network error while deleting draft.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    if (res.ok) {
      router.replace("/studio");
      router.refresh();
    }
  }

  const writeTargetLabel = githubWriteConfigured
    ? `GitHub Contents API (${githubWriteRepo} @ ${githubWriteBranch} · main protected)`
    : blockedProtectedBranch
      ? "Blocked — Direct writes to main/master prohibited (use a non-main GITHUB_CONTENT_BRANCH)"
      : isHostedRuntime
        ? "Hosted Read-Only (configure GITHUB_CONTENT_TOKEN + non-main GITHUB_CONTENT_BRANCH for PR-gated Git saves)"
        : "Local Content Repository (content/*.json)";

  let parsedEditor: Record<string, unknown> | null = null;
  try {
    parsedEditor = JSON.parse(editorValue) as Record<string, unknown>;
  } catch {
    parsedEditor = null;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 border border-[var(--color-rule)] bg-[var(--color-surface)] p-5 sm:flex-row sm:items-center">
        <div>
          <p className="font-mono text-[11px] tracking-[0.16em] text-[var(--color-sage)] uppercase">
            Authenticated Owner Session · @{ownerLogin}
          </p>
          <p className="mt-1 text-xs text-[var(--color-ivory-muted)]">
            Write target:{" "}
            <span className="font-mono text-[var(--color-ivory)]">
              {writeTargetLabel}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleLogout}
          className="inline-flex items-center gap-2 border border-[var(--color-rule-strong)] px-4 py-2 font-mono text-xs text-[var(--color-ivory-muted)] transition-colors hover:border-[var(--color-rust)] hover:text-[var(--color-ivory)]"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* COLLECTION TABS */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--color-rule)] pb-4">
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Content collections">
          {(["projects", "research", "experiments", "journal"] as const).map((col) => {
            const active = collection === col;
            return (
              <button
                key={col}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => switchCollection(col)}
                className={`border px-4 py-2 font-mono text-xs uppercase transition-colors ${
                  active
                    ? "border-[var(--color-ivory)] bg-[var(--color-ivory)] font-medium text-[var(--color-canvas)]"
                    : "border-[var(--color-rule)] text-[var(--color-ivory-muted)] hover:border-[var(--color-rule-strong)] hover:text-[var(--color-ivory)]"
                }`}
              >
                {col} ({data[col].length})
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={createNewFromTemplate}
          className="inline-flex items-center gap-1.5 border border-[var(--color-brass)] px-4 py-2 font-mono text-xs text-[var(--color-brass)] uppercase transition-colors hover:bg-[var(--color-brass)] hover:text-[var(--color-canvas)]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>New {collection.slice(0, -1) || "Entry"}</span>
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* RECORD LIST */}
        <aside className="space-y-2 lg:col-span-4">
          {items.map((item) => {
            const id = getItemId(item);
            const active = selectedId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectItem(item)}
                className={`w-full border p-4 text-left transition-colors ${
                  active
                    ? "border-[var(--color-brass)] bg-[var(--color-surface-elevated)]"
                    : "border-[var(--color-rule)] bg-[var(--color-surface)] hover:border-[var(--color-rule-strong)]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] tracking-[0.14em] text-[var(--color-ivory-subtle)] uppercase">
                    {item.publicationStatus}
                  </span>
                  {"status" in item ? (
                    <span className="font-mono text-[10px] text-[var(--color-brass)]">
                      {item.status}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1.5 text-sm font-medium text-[var(--color-ivory)]">
                  {getItemTitle(item)}
                </p>
                <p className="mt-1 font-mono text-[11px] text-[var(--color-ivory-subtle)]">
                  {id}
                </p>
              </button>
            );
          })}
        </aside>

        {/* SCHEMA-VALIDATED EDITOR */}
        <div className="space-y-4 lg:col-span-8">
          <div className="flex flex-wrap items-center gap-4 border border-[var(--color-rule)] bg-[var(--color-surface)] p-4">
            <div className="flex items-center gap-2">
              <label
                htmlFor="studio-pub-status"
                className="font-mono text-[11px] text-[var(--color-ivory-subtle)] uppercase"
              >
                Visibility
              </label>
              <select
                id="studio-pub-status"
                value={String(parsedEditor?.publicationStatus ?? "draft")}
                onChange={(e) => patchQuickField("publicationStatus", e.target.value)}
                className="border border-[var(--color-rule)] bg-[var(--color-canvas)] px-2.5 py-1 font-mono text-xs text-[var(--color-ivory)]"
              >
                {PUBLICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {collection === "projects" ? (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="studio-proj-status"
                  className="font-mono text-[11px] text-[var(--color-ivory-subtle)] uppercase"
                >
                  Project Status
                </label>
                <select
                  id="studio-proj-status"
                  value={String(parsedEditor?.status ?? "In Development")}
                  onChange={(e) => patchQuickField("status", e.target.value)}
                  className="border border-[var(--color-rule)] bg-[var(--color-canvas)] px-2.5 py-1 font-mono text-xs text-[var(--color-ivory)]"
                >
                  {PROJECT_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="ml-auto flex items-center gap-2">
              {selectedId &&
              selectedId !== "__new__" &&
              parsedEditor?.publicationStatus === "draft" ? (
                <button
                  type="button"
                  onClick={handleDeleteDraft}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 border border-[color:rgba(217,107,94,0.45)] px-3 py-2 font-mono text-xs text-[var(--color-rust)] uppercase transition-colors hover:border-[var(--color-rust)] hover:text-[var(--color-ivory)] disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Delete Draft</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-2 bg-[var(--color-ivory)] px-4 py-2 font-mono text-xs font-medium text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{saving ? "Validating & Saving..." : "Validate & Save"}</span>
              </button>
            </div>
          </div>

          {feedback ? (
            <div
              role="status"
              className={`flex items-start gap-2.5 border p-4 text-xs ${
                feedback.type === "success"
                  ? "border-[color:rgba(125,184,146,0.4)] bg-[color:rgba(125,184,146,0.08)] text-[var(--color-ivory)]"
                  : "border-[color:rgba(217,107,94,0.4)] bg-[color:rgba(217,107,94,0.08)] text-[var(--color-ivory)]"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-sage)]" />
              ) : (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-rust)]" />
              )}
              <span>{feedback.message}</span>
            </div>
          ) : null}

          <label htmlFor="studio-json-editor" className="sr-only">
            Structured content record JSON
          </label>
          <textarea
            id="studio-json-editor"
            value={editorValue}
            onChange={(e) => setEditorValue(e.target.value)}
            rows={24}
            spellCheck={false}
            className="w-full border border-[var(--color-rule)] bg-[var(--color-canvas)] p-4 font-mono text-xs leading-relaxed text-[var(--color-ivory)] focus:border-[var(--color-brass)] focus:outline-none"
          />
          <p className="text-xs text-[var(--color-ivory-subtle)]">
            Every save is verified server-side against strict Zod schemas (validating
            relative screenshot paths under <code className="font-mono">/images/</code>,
            safe HTTPS video/repository links, and required verification fields).
          </p>
        </div>
      </div>
    </div>
  );
}

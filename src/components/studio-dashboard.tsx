"use client";

import {
  AlertCircle,
  CheckCircle2,
  History,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { PROJECT_STATUSES, PUBLICATION_STATUSES } from "@/lib/constants";
import type {
  Experiment,
  JournalEntry,
  Project,
  ResearchArticle,
} from "@/lib/content-schema";
import type { ContentCollection, StudioRecordMeta } from "@/lib/content";
import type { StudioRevisionRecord } from "@/lib/studio-db";

interface StudioDashboardProps {
  ownerLogin: string;
  storageMode: "neon-postgresql" | "local-repository" | "hosted-read-only";
  fallbackActive: boolean;
  initialData: {
    projects: Project[];
    research: ResearchArticle[];
    experiments: Experiment[];
    journal: JournalEntry[];
  };
  initialMeta: Record<ContentCollection, Record<string, StudioRecordMeta>>;
}

interface FieldDiffRow {
  field: string;
  status: "changed" | "added" | "removed";
  previousValue: string;
  currentValue: string;
}

function computeTopLevelFieldDiff(
  olderPayload: unknown,
  currentPayload: unknown
): FieldDiffRow[] {
  const older =
    olderPayload && typeof olderPayload === "object"
      ? (olderPayload as Record<string, unknown>)
      : {};
  const current =
    currentPayload && typeof currentPayload === "object"
      ? (currentPayload as Record<string, unknown>)
      : {};

  const keys = Array.from(new Set([...Object.keys(older), ...Object.keys(current)])).sort();
  const diffs: FieldDiffRow[] = [];

  for (const field of keys) {
    const hasOld = Object.prototype.hasOwnProperty.call(older, field);
    const hasCur = Object.prototype.hasOwnProperty.call(current, field);
    const oldStr = hasOld ? JSON.stringify(older[field]) : "";
    const curStr = hasCur ? JSON.stringify(current[field]) : "";
    if (oldStr === curStr) continue;

    diffs.push({
      field,
      status: !hasOld ? "added" : !hasCur ? "removed" : "changed",
      previousValue: oldStr.length > 180 ? `${oldStr.slice(0, 180)}…` : oldStr,
      currentValue: curStr.length > 180 ? `${curStr.slice(0, 180)}…` : curStr,
    });
  }

  return diffs;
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
    releaseDate: "2026-12-05",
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
        date: "2026-12-05",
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
    publishedAt: "2026-12-05",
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
    date: "2026-12-05",
    hypothesis: "State the hypothesis being tested.",
    whatWorks: ["List verified behavior observed in testing."],
    honestStatusNote: "Document what is simulated or out of scope.",
    technologies: ["TypeScript"],
  },
  journal: {
    id: "2026-12-05-new-milestone",
    date: "2026-12-05",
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
  storageMode,
  fallbackActive,
  initialData,
  initialMeta,
}: StudioDashboardProps) {
  const router = useRouter();
  const [collection, setCollection] = useState<ContentCollection>("projects");
  const [data, setData] = useState(initialData);
  const [meta, setMeta] = useState(initialMeta);
  const [selectedId, setSelectedId] = useState<string>(
    initialData.projects[0]?.slug ?? ""
  );
  const [editorValue, setEditorValue] = useState<string>(
    initialData.projects[0] ? JSON.stringify(initialData.projects[0], null, 2) : ""
  );
  const [changeSummary, setChangeSummary] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [conflictDetected, setConflictDetected] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Revision history & comparison state
  const [showRevisions, setShowRevisions] = useState(false);
  const [loadingRevisions, setLoadingRevisions] = useState(false);
  const [revisions, setRevisions] = useState<StudioRevisionRecord[]>([]);
  const [compareRevisionId, setCompareRevisionId] = useState<number | null>(null);

  const items = data[collection];

  function getItemId(item: Project | ResearchArticle | Experiment | JournalEntry): string {
    return "slug" in item ? item.slug : item.id;
  }

  function getItemTitle(
    item: Project | ResearchArticle | Experiment | JournalEntry
  ): string {
    return "name" in item ? item.name : item.title;
  }

  const activeRecordMeta: StudioRecordMeta | null =
    selectedId && selectedId !== "__new__"
      ? meta[collection]?.[selectedId] ?? null
      : null;

  const loadRevisions = useCallback(
    async (col: ContentCollection, itemId: string) => {
      if (!itemId || itemId === "__new__" || storageMode !== "neon-postgresql") {
        setRevisions([]);
        return;
      }
      setLoadingRevisions(true);
      try {
        const res = await fetch(
          `/api/studio/revisions?collection=${encodeURIComponent(col)}&id=${encodeURIComponent(itemId)}`,
          { cache: "no-store" }
        );
        if (res.ok) {
          const body = (await res.json()) as { revisions?: StudioRevisionRecord[] };
          const list = body.revisions ?? [];
          setRevisions(list);
          setCompareRevisionId(list[1]?.id ?? list[0]?.id ?? null);
        } else {
          setRevisions([]);
        }
      } catch {
        setRevisions([]);
      } finally {
        setLoadingRevisions(false);
      }
    },
    [storageMode]
  );

  const refreshFromServer = useCallback(
    async (preferredCollection?: ContentCollection, preferredId?: string) => {
      const targetCol = preferredCollection ?? collection;
      const refreshRes = await fetch("/api/studio/content", { cache: "no-store" });
      if (!refreshRes.ok) return;
      const fresh = (await refreshRes.json()) as StudioDashboardProps["initialData"] & {
        meta: StudioDashboardProps["initialMeta"];
      };
      setData({
        projects: fresh.projects,
        research: fresh.research,
        experiments: fresh.experiments,
        journal: fresh.journal,
      });
      if (fresh.meta) {
        setMeta(fresh.meta);
      }
      setConflictDetected(false);

      const list = fresh[targetCol];
      const match = preferredId
        ? list.find((item) => getItemId(item) === preferredId)
        : list[0];
      if (match) {
        const nextId = getItemId(match);
        setSelectedId(nextId);
        setEditorValue(JSON.stringify(match, null, 2));
        if (showRevisions) {
          void loadRevisions(targetCol, nextId);
        }
      } else {
        setSelectedId("__new__");
        setEditorValue(JSON.stringify(TEMPLATES[targetCol], null, 2));
        setRevisions([]);
      }
    },
    [collection, loadRevisions, showRevisions]
  );

  function switchCollection(nextCollection: ContentCollection) {
    setCollection(nextCollection);
    setFeedback(null);
    setConflictDetected(false);
    setChangeSummary("");
    const list = data[nextCollection];
    if (list[0]) {
      const nextId = getItemId(list[0]);
      setSelectedId(nextId);
      setEditorValue(JSON.stringify(list[0], null, 2));
      if (showRevisions) {
        void loadRevisions(nextCollection, nextId);
      }
    } else {
      setSelectedId("__new__");
      setEditorValue(JSON.stringify(TEMPLATES[nextCollection], null, 2));
      setRevisions([]);
    }
  }

  function selectItem(item: Project | ResearchArticle | Experiment | JournalEntry) {
    const id = getItemId(item);
    setSelectedId(id);
    setEditorValue(JSON.stringify(item, null, 2));
    setFeedback(null);
    setConflictDetected(false);
    setChangeSummary("");
    if (showRevisions) {
      void loadRevisions(collection, id);
    }
  }

  function createNewFromTemplate() {
    setSelectedId("__new__");
    setEditorValue(JSON.stringify(TEMPLATES[collection], null, 2));
    setFeedback(null);
    setConflictDetected(false);
    setChangeSummary("");
    setRevisions([]);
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
    setConflictDetected(false);

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(editorValue) as Record<string, unknown>;
    } catch {
      setFeedback({
        type: "error",
        message: "Invalid JSON syntax. Please check formatting before saving.",
      });
      setSaving(false);
      return;
    }

    const expectedVersion =
      selectedId === "__new__" ? null : (activeRecordMeta?.version ?? 0);

    try {
      const response = await fetch("/api/studio/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          collection,
          item: parsed,
          expectedVersion,
          summary: changeSummary.trim() || undefined,
        }),
      });

      const result = (await response.json()) as {
        ok?: boolean;
        savedTo?: string;
        itemId?: string;
        version?: number;
        action?: string;
        error?: string;
        code?: string;
        issues?: Array<{ path: string; message: string }>;
      };

      if (!response.ok) {
        if (response.status === 409) {
          setConflictDetected(true);
        }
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
          message: `Saved ${result.itemId} (v${result.version} · ${result.action}) to ${result.savedTo}.`,
        });
        setChangeSummary("");
        await refreshFromServer(collection, result.itemId);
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

  async function handleRestore(targetVersion: number) {
    if (!selectedId || selectedId === "__new__" || !activeRecordMeta) return;
    setSaving(true);
    setFeedback(null);
    setConflictDetected(false);

    try {
      const response = await fetch("/api/studio/revisions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          collection,
          id: selectedId,
          targetVersion,
          expectedVersion: activeRecordMeta.version,
        }),
      });
      const result = (await response.json()) as {
        ok?: boolean;
        version?: number;
        restoredFromVersion?: number;
        error?: string;
      };
      if (!response.ok) {
        if (response.status === 409) setConflictDetected(true);
        setFeedback({
          type: "error",
          message: result.error || "Failed to restore revision.",
        });
      } else {
        setFeedback({
          type: "success",
          message: `Restored ${selectedId} from v${result.restoredFromVersion} as new revision v${result.version}.`,
        });
        await refreshFromServer(collection, selectedId);
      }
    } catch {
      setFeedback({
        type: "error",
        message: "Network error while restoring revision.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteDraft() {
    if (!selectedId || selectedId === "__new__") return;
    setSaving(true);
    setFeedback(null);
    setConflictDetected(false);

    try {
      const response = await fetch("/api/studio/content", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          collection,
          id: selectedId,
          expectedVersion: activeRecordMeta?.version,
        }),
      });

      const result = (await response.json()) as {
        ok?: boolean;
        savedTo?: string;
        itemId?: string;
        error?: string;
      };

      if (!response.ok) {
        if (response.status === 409) setConflictDetected(true);
        setFeedback({
          type: "error",
          message: result.error || "Draft deletion failed.",
        });
      } else {
        setFeedback({
          type: "success",
          message: `Deleted draft '${result.itemId}' cleanly from ${result.savedTo} (audit revision preserved).`,
        });
        await refreshFromServer(collection);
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

  function toggleRevisionPanel() {
    const next = !showRevisions;
    setShowRevisions(next);
    if (next && selectedId && selectedId !== "__new__") {
      void loadRevisions(collection, selectedId);
    }
  }

  let parsedEditor: Record<string, unknown> | null = null;
  try {
    parsedEditor = JSON.parse(editorValue) as Record<string, unknown>;
  } catch {
    parsedEditor = null;
  }

  const comparedRevision =
    revisions.find((r) => r.id === compareRevisionId) ?? null;
  const fieldDiffs =
    comparedRevision && parsedEditor
      ? computeTopLevelFieldDiff(comparedRevision.payload, parsedEditor)
      : [];

  const writeTargetLabel =
    storageMode === "neon-postgresql"
      ? "Neon PostgreSQL (bvilder-labs-studio · versioned + Git seed fallback · zero source-code writes)"
      : storageMode === "hosted-read-only"
        ? "Hosted Read-Only (configure Neon DATABASE_URL for durable editorial writes)"
        : "Local Content Repository (content/*.json)";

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
          {fallbackActive ? (
            <p className="mt-1.5 font-mono text-[11px] text-[var(--color-amber)]">
              Fallback active: Neon database temporarily unreachable; displaying immutable Git baseline.
            </p>
          ) : null}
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
            const recMeta = meta[collection]?.[id];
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
                    {recMeta ? ` · v${recMeta.version}` : ""}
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

        {/* SCHEMA-VALIDATED EDITOR & REVISION HISTORY */}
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

            <span className="font-mono text-[11px] text-[var(--color-ivory-subtle)] tabular-nums-clean">
              {selectedId === "__new__"
                ? "NEW DRAFT"
                : activeRecordMeta
                  ? `v${activeRecordMeta.version} (${activeRecordMeta.source})`
                  : "v0"}
            </span>

            <div className="ml-auto flex flex-wrap items-center gap-2">
              {storageMode === "neon-postgresql" &&
              selectedId &&
              selectedId !== "__new__" ? (
                <button
                  type="button"
                  onClick={toggleRevisionPanel}
                  className={`inline-flex items-center gap-1.5 border px-3 py-2 font-mono text-xs uppercase transition-colors ${
                    showRevisions
                      ? "border-[var(--color-brass)] text-[var(--color-brass)]"
                      : "border-[var(--color-rule-strong)] text-[var(--color-ivory-muted)] hover:text-[var(--color-ivory)]"
                  }`}
                >
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Revisions</span>
                </button>
              ) : null}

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

          <div className="flex items-center gap-3">
            <label
              htmlFor="studio-change-summary"
              className="shrink-0 font-mono text-[11px] text-[var(--color-ivory-subtle)] uppercase"
            >
              Revision Note
            </label>
            <input
              id="studio-change-summary"
              type="text"
              value={changeSummary}
              onChange={(e) => setChangeSummary(e.target.value)}
              maxLength={200}
              placeholder="Optional summary recorded in immutable revision history"
              className="w-full border border-[var(--color-rule)] bg-[var(--color-canvas)] px-3 py-1.5 text-xs text-[var(--color-ivory)] placeholder:text-[var(--color-ivory-subtle)] focus:border-[var(--color-brass)] focus:outline-none"
            />
          </div>

          {feedback ? (
            <div
              role="status"
              className={`flex items-start justify-between gap-3 border p-4 text-xs ${
                feedback.type === "success"
                  ? "border-[color:rgba(125,184,146,0.4)] bg-[color:rgba(125,184,146,0.08)] text-[var(--color-ivory)]"
                  : "border-[color:rgba(217,107,94,0.4)] bg-[color:rgba(217,107,94,0.08)] text-[var(--color-ivory)]"
              }`}
            >
              <div className="flex items-start gap-2.5">
                {feedback.type === "success" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-sage)]" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-rust)]" />
                )}
                <span>{feedback.message}</span>
              </div>
              {conflictDetected ? (
                <button
                  type="button"
                  onClick={() => void refreshFromServer(collection, selectedId)}
                  className="inline-flex shrink-0 items-center gap-1 border border-[var(--color-brass)] px-2.5 py-1 font-mono text-[11px] text-[var(--color-brass)] uppercase hover:bg-[var(--color-brass)] hover:text-[var(--color-canvas)]"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Reload Latest</span>
                </button>
              ) : null}
            </div>
          ) : null}

          {showRevisions ? (
            <section
              aria-label="Revision history and comparison"
              className="space-y-4 border border-[var(--color-rule-strong)] bg-[var(--color-surface)] p-4"
            >
              <div className="flex items-center justify-between border-b border-[var(--color-rule)] pb-3">
                <p className="font-mono text-[11px] tracking-[0.16em] text-[var(--color-brass)] uppercase">
                  Immutable Revision History · {selectedId}
                </p>
                <span className="font-mono text-[11px] text-[var(--color-ivory-subtle)]">
                  {loadingRevisions
                    ? "Loading..."
                    : `${revisions.length} snapshot${revisions.length === 1 ? "" : "s"}`}
                </span>
              </div>

              {revisions.length === 0 ? (
                <p className="text-xs text-[var(--color-ivory-muted)]">
                  No persisted database revisions yet. Save this record once to record v1 in Neon.
                </p>
              ) : (
                <>
                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                    {revisions.map((rev) => {
                      const selected = compareRevisionId === rev.id;
                      const isCurrent =
                        activeRecordMeta && rev.version === activeRecordMeta.version;
                      return (
                        <div
                          key={rev.id}
                          className={`flex flex-wrap items-center justify-between gap-2 border px-3 py-2 text-xs ${
                            selected
                              ? "border-[var(--color-brass)] bg-[var(--color-canvas)]"
                              : "border-[var(--color-rule)] bg-[var(--color-canvas)]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setCompareRevisionId(rev.id)}
                            className="flex flex-1 flex-wrap items-center gap-2 text-left"
                          >
                            <span className="font-mono text-[11px] text-[var(--color-ivory)] tabular-nums-clean">
                              v{rev.version}
                            </span>
                            <span className="border border-[var(--color-rule)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-brass)] uppercase">
                              {rev.action}
                            </span>
                            <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)] uppercase">
                              {rev.publicationStatus}
                            </span>
                            <span className="text-[11px] text-[var(--color-ivory-muted)]">
                              {rev.summary || `@${rev.actorLogin}`}
                            </span>
                          </button>

                          {!isCurrent && rev.action !== "delete_draft" ? (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => void handleRestore(rev.version)}
                              className="inline-flex items-center gap-1 border border-[var(--color-rule-strong)] px-2 py-1 font-mono text-[10px] text-[var(--color-ivory)] uppercase transition-colors hover:border-[var(--color-brass)] hover:text-[var(--color-brass)] disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              <span>Restore v{rev.version}</span>
                            </button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>

                  {comparedRevision ? (
                    <div className="border-t border-[var(--color-rule)] pt-3">
                      <p className="font-mono text-[10px] tracking-[0.14em] text-[var(--color-ivory-subtle)] uppercase">
                        Field Comparison: Revision v{comparedRevision.version} vs. Current Editor
                      </p>
                      {fieldDiffs.length === 0 ? (
                        <p className="mt-2 text-xs text-[var(--color-sage)]">
                          No field differences between v{comparedRevision.version} and current editor state.
                        </p>
                      ) : (
                        <div className="mt-2 max-h-48 space-y-2 overflow-y-auto font-mono text-[11px]">
                          {fieldDiffs.map((diff) => (
                            <div
                              key={diff.field}
                              className="border border-[var(--color-rule)] bg-[var(--color-canvas)] p-2.5"
                            >
                              <p className="text-[var(--color-brass)]">
                                {diff.field}{" "}
                                <span className="text-[var(--color-ivory-subtle)] uppercase">
                                  ({diff.status})
                                </span>
                              </p>
                              {diff.previousValue ? (
                                <p className="mt-1 break-all text-[var(--color-rust)]">
                                  - {diff.previousValue}
                                </p>
                              ) : null}
                              {diff.currentValue ? (
                                <p className="mt-0.5 break-all text-[var(--color-sage)]">
                                  + {diff.currentValue}
                                </p>
                              ) : null}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : null}
                </>
              )}
            </section>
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
            Every save is verified server-side against strict Zod schemas, guarded by
            optimistic concurrency (<code className="font-mono">expectedVersion</code>),
            and recorded atomically in append-only{" "}
            <code className="font-mono">studio_content_revisions</code>. Unpublished
            drafts are strictly excluded from public pages, metadata, and sitemaps.
          </p>
        </div>
      </div>
    </div>
  );
}

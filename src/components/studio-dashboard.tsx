"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowUp,
  CheckCircle2,
  Code2,
  FileEdit,
  History,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  Experiment,
  JournalEntry,
  Project,
  ResearchArticle,
} from "@/lib/content-schema";
import type { ContentCollection, StudioRecordMeta } from "@/lib/content";
import type { StudioRevisionRecord } from "@/lib/studio-db";
import {
  COLLECTION_META,
  cloneRecord,
  computeTopLevelFieldDiff,
  createDraftTemplate,
  generateJournalId,
  normalizeRecordForSave,
  slugifyTitle,
  validateContentRecord,
} from "@/lib/studio-editor";
import { StudioFormFields } from "./studio-form-fields";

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

type StudioItem = Project | ResearchArticle | Experiment | JournalEntry;
type EditorMode = "form" | "json";

interface FeedbackBanner {
  type: "success" | "error" | "info";
  title: string;
  message: string;
  timestamp?: string;
}

type PendingNavigationAction =
  | { kind: "collection"; collection: ContentCollection }
  | { kind: "select"; item: StudioItem }
  | { kind: "new" }
  | { kind: "logout" }
  | { kind: "href"; href: string };

function getItemId(item: StudioItem): string {
  return "slug" in item ? item.slug : item.id;
}

function getItemTitle(item: StudioItem): string {
  return "name" in item ? item.name : item.title;
}

function serializeComparable(
  collection: ContentCollection,
  record: Record<string, unknown>
): string {
  return JSON.stringify(normalizeRecordForSave(collection, record));
}

function formatClockTime(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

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

  const initialRecord = useMemo<Record<string, unknown>>(
    () =>
      initialData.projects[0]
        ? cloneRecord(initialData.projects[0] as unknown as Record<string, unknown>)
        : createDraftTemplate("projects"),
    [initialData.projects]
  );

  const [selectedId, setSelectedId] = useState<string>(
    initialData.projects[0]?.slug ?? "__new__"
  );
  const [draftRecord, setDraftRecord] = useState<Record<string, unknown>>(initialRecord);
  const [editorMode, setEditorMode] = useState<EditorMode>("form");
  const [jsonText, setJsonText] = useState<string>(() =>
    JSON.stringify(initialRecord, null, 2)
  );
  const [jsonSyntaxError, setJsonSyntaxError] = useState<string | null>(null);
  const [baselineSnapshot, setBaselineSnapshot] = useState<string>(() =>
    serializeComparable("projects", initialRecord)
  );
  const [slugLockedToAuto, setSlugLockedToAuto] = useState<boolean>(
    !initialData.projects[0]
  );

  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [showAllErrors, setShowAllErrors] = useState<boolean>(false);
  const [serverFieldErrors, setServerFieldErrors] = useState<Record<string, string>>({});

  const [changeSummary, setChangeSummary] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [conflictDetected, setConflictDetected] = useState(false);
  const [feedback, setFeedback] = useState<FeedbackBanner | null>(null);
  const [highlightPulse, setHighlightPulse] = useState(false);

  // Unsaved navigation & delete confirmation dialogs
  const [pendingAction, setPendingAction] = useState<PendingNavigationAction | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Revision history & comparison state
  const [showRevisions, setShowRevisions] = useState(false);
  const [loadingRevisions, setLoadingRevisions] = useState(false);
  const [revisions, setRevisions] = useState<StudioRevisionRecord[]>([]);
  const [compareRevisionId, setCompareRevisionId] = useState<number | null>(null);

  // Refs for auto-scroll and immediate focus
  const editorSectionRef = useRef<HTMLDivElement | null>(null);
  const listSectionRef = useRef<HTMLElement | null>(null);
  const primaryTitleRef = useRef<HTMLInputElement | null>(null);
  const jsonEditorRef = useRef<HTMLTextAreaElement | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const items = data[collection];
  const colMeta = COLLECTION_META[collection];
  const isNew = selectedId === "__new__";

  const activeRecordMeta: StudioRecordMeta | null =
    !isNew && selectedId ? (meta[collection]?.[selectedId] ?? null) : null;

  // Determine current comparable object (even while editing raw JSON)
  const parsedCurrentRecord = useMemo<Record<string, unknown> | null>(() => {
    if (editorMode === "form") return draftRecord;
    try {
      const parsed = JSON.parse(jsonText) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  }, [draftRecord, editorMode, jsonText]);

  const isDirty = useMemo(() => {
    if (editorMode === "json" && !parsedCurrentRecord) {
      return true;
    }
    const target = parsedCurrentRecord ?? draftRecord;
    const currentSnapshot = serializeComparable(collection, target);
    return currentSnapshot !== baselineSnapshot || changeSummary.trim().length > 0;
  }, [baselineSnapshot, changeSummary, collection, draftRecord, editorMode, parsedCurrentRecord]);

  const validation = useMemo(() => {
    const target = parsedCurrentRecord ?? draftRecord;
    const base = validateContentRecord(collection, target);
    if (Object.keys(serverFieldErrors).length === 0) {
      return base;
    }
    const mergedErrors = { ...serverFieldErrors, ...base.errors };
    const mergedIssues = [...base.issues];
    for (const [path, message] of Object.entries(serverFieldErrors)) {
      if (!base.errors[path]) {
        mergedIssues.push({ path, label: path, message });
      }
    }
    return {
      valid: mergedIssues.length === 0,
      errors: mergedErrors,
      issues: mergedIssues,
    };
  }, [collection, draftRecord, parsedCurrentRecord, serverFieldErrors]);

  const scrollAndFocusEditor = useCallback(
    (focusTitle: boolean, pulse = false, targetMode?: EditorMode) => {
      const effectiveMode = targetMode ?? editorMode;
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      requestAnimationFrame(() => {
        editorSectionRef.current?.scrollIntoView({
          behavior: prefersReducedMotion ? "auto" : "smooth",
          block: "start",
        });

        if (focusTitle) {
          window.setTimeout(
            () => {
              if (effectiveMode === "json") {
                jsonEditorRef.current?.focus({ preventScroll: true });
              } else {
                primaryTitleRef.current?.focus({ preventScroll: true });
              }
            },
            prefersReducedMotion ? 0 : 120
          );
        }
      });

      if (pulse) {
        setHighlightPulse(true);
        if (pulseTimerRef.current !== null) {
          window.clearTimeout(pulseTimerRef.current);
        }
        pulseTimerRef.current = window.setTimeout(() => {
          setHighlightPulse(false);
        }, 1800);
      }
    },
    [editorMode]
  );

  const focusFieldByPath = useCallback((path: string) => {
    const container = editorSectionRef.current;
    if (!container) return;
    const targetGroup = container.querySelector<HTMLElement>(
      `[data-field-path="${CSS.escape(path)}"]`
    );
    if (!targetGroup) return;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    targetGroup.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "center",
    });
    const focusable = targetGroup.querySelector<HTMLElement>(
      "input, textarea, select, button"
    );
    focusable?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
    };
  }, []);

  // Browser tab close / reload warning when there are unsaved changes
  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  // Intercept in-app link clicks when there are unsaved changes
  useEffect(() => {
    if (!isDirty) return;
    const handleLinkClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return;
      }
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#")) return;

      try {
        const url = new URL(anchor.href, window.location.origin);
        if (url.origin !== window.location.origin) return;
        const nextPath = `${url.pathname}${url.search}${url.hash}`;
        const curPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (nextPath === curPath) return;

        event.preventDefault();
        event.stopPropagation();
        setPendingAction({ kind: "href", href: nextPath });
      } catch {
        // Ignore malformed hrefs
      }
    };

    document.addEventListener("click", handleLinkClick, true);
    return () => document.removeEventListener("click", handleLinkClick, true);
  }, [isDirty]);

  // Escape key dismisses active confirmation dialog
  useEffect(() => {
    if (!pendingAction && !confirmDeleteOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPendingAction(null);
        setConfirmDeleteOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pendingAction, confirmDeleteOpen]);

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

  const loadRecordIntoEditor = useCallback(
    (
      targetCol: ContentCollection,
      id: string,
      recordObj: Record<string, unknown>,
      options?: { autoSlug?: boolean; preserveFeedback?: boolean }
    ) => {
      const cloned = cloneRecord(recordObj);
      setSelectedId(id);
      setDraftRecord(cloned);
      setJsonText(JSON.stringify(cloned, null, 2));
      setJsonSyntaxError(null);
      setBaselineSnapshot(serializeComparable(targetCol, cloned));
      setSlugLockedToAuto(Boolean(options?.autoSlug));
      setTouched({});
      setShowAllErrors(false);
      setServerFieldErrors({});
      setConflictDetected(false);
      setChangeSummary("");
      if (!options?.preserveFeedback) {
        setFeedback(null);
      }
    },
    []
  );

  const refreshFromServer = useCallback(
    async (
      preferredCollection?: ContentCollection,
      preferredId?: string,
      preserveFeedback = false
    ) => {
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

      const list = fresh[targetCol];
      const match = preferredId
        ? list.find((item) => getItemId(item) === preferredId)
        : list[0];
      if (match) {
        const nextId = getItemId(match);
        loadRecordIntoEditor(
          targetCol,
          nextId,
          match as unknown as Record<string, unknown>,
          { autoSlug: false, preserveFeedback }
        );
        if (showRevisions) {
          void loadRevisions(targetCol, nextId);
        }
      } else {
        const blank = createDraftTemplate(targetCol);
        loadRecordIntoEditor(targetCol, "__new__", blank, {
          autoSlug: true,
          preserveFeedback,
        });
        setRevisions([]);
      }
    },
    [collection, loadRecordIntoEditor, loadRevisions, showRevisions]
  );

  const executeCollectionSwitch = useCallback(
    (nextCollection: ContentCollection) => {
      setCollection(nextCollection);
      const list = data[nextCollection];
      if (list[0]) {
        const nextId = getItemId(list[0]);
        loadRecordIntoEditor(
          nextCollection,
          nextId,
          list[0] as unknown as Record<string, unknown>,
          { autoSlug: false }
        );
        if (showRevisions) {
          void loadRevisions(nextCollection, nextId);
        }
      } else {
        const blank = createDraftTemplate(nextCollection);
        loadRecordIntoEditor(nextCollection, "__new__", blank, { autoSlug: true });
        setRevisions([]);
      }
    },
    [data, loadRecordIntoEditor, loadRevisions, showRevisions]
  );

  const executeSelectItem = useCallback(
    (item: StudioItem) => {
      const id = getItemId(item);
      loadRecordIntoEditor(
        collection,
        id,
        item as unknown as Record<string, unknown>,
        { autoSlug: false }
      );
      if (showRevisions) {
        void loadRevisions(collection, id);
      }
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        scrollAndFocusEditor(false, false);
      }
    },
    [collection, loadRecordIntoEditor, loadRevisions, scrollAndFocusEditor, showRevisions]
  );

  const executeCreateNewDraft = useCallback(() => {
    const blank = createDraftTemplate(collection);
    const label = COLLECTION_META[collection].singular;
    setEditorMode("form");
    setShowRevisions(false);
    setRevisions([]);
    loadRecordIntoEditor(collection, "__new__", blank, {
      autoSlug: true,
      preserveFeedback: true,
    });
    const titlePhrase =
      collection === "projects"
        ? "a project name"
        : collection === "research"
          ? "an article title"
          : collection === "experiments"
            ? "an experiment title"
            : "a milestone title";
    const idPhrase = collection === "journal" ? "entry ID" : "URL slug";
    setFeedback({
      type: "info",
      title: `New ${label} draft initialized`,
      message: `Enter ${titlePhrase} below — the ${idPhrase} generates automatically. Nothing is persisted until you click Save Draft.`,
      timestamp: formatClockTime(),
    });
    scrollAndFocusEditor(true, true, "form");
  }, [collection, loadRecordIntoEditor, scrollAndFocusEditor]);

  const executeLogout = useCallback(async () => {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    if (res.ok) {
      router.replace("/studio");
      router.refresh();
    }
  }, [router]);

  function requestActionWithDirtyGuard(action: PendingNavigationAction) {
    if (action.kind === "collection" && action.collection === collection) {
      return;
    }
    if (action.kind === "select" && getItemId(action.item) === selectedId) {
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        scrollAndFocusEditor(false, false);
      }
      return;
    }
    if (isDirty) {
      setPendingAction(action);
      return;
    }
    runPendingAction(action);
  }

  function runPendingAction(action: PendingNavigationAction) {
    setPendingAction(null);
    if (action.kind === "collection") {
      executeCollectionSwitch(action.collection);
    } else if (action.kind === "select") {
      executeSelectItem(action.item);
    } else if (action.kind === "new") {
      executeCreateNewDraft();
    } else if (action.kind === "logout") {
      void executeLogout();
    } else if (action.kind === "href") {
      router.push(action.href);
    }
  }

  function handleDiscardChanges() {
    if (isNew) {
      const blank = createDraftTemplate(collection);
      loadRecordIntoEditor(collection, "__new__", blank, { autoSlug: true });
      setFeedback({
        type: "info",
        title: "Draft cleared",
        message: `Reset unsaved ${colMeta.singular.toLowerCase()} fields to a clean blank draft.`,
        timestamp: formatClockTime(),
      });
      return;
    }
    const existing = items.find((item) => getItemId(item) === selectedId);
    if (existing) {
      loadRecordIntoEditor(
        collection,
        selectedId,
        existing as unknown as Record<string, unknown>,
        { autoSlug: false }
      );
      setFeedback({
        type: "info",
        title: "Changes discarded",
        message: `Reverted editor to the last saved state of '${selectedId}'.`,
        timestamp: formatClockTime(),
      });
    }
  }

  function handleSwitchEditorMode(nextMode: EditorMode) {
    if (nextMode === editorMode) return;
    if (nextMode === "json") {
      const normalized = normalizeRecordForSave(collection, draftRecord);
      setJsonText(JSON.stringify(normalized, null, 2));
      setJsonSyntaxError(null);
      setEditorMode("json");
      return;
    }
    // Switching JSON -> Form
    try {
      const parsed = JSON.parse(jsonText) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        setJsonSyntaxError("JSON root must be an object before switching to Form view.");
        return;
      }
      setDraftRecord(parsed as Record<string, unknown>);
      setJsonSyntaxError(null);
      setEditorMode("form");
    } catch {
      setJsonSyntaxError(
        "Fix JSON syntax errors before switching back to the Structured Form editor."
      );
    }
  }

  function handleResyncSlug() {
    if (!isNew) return;
    setSlugLockedToAuto(true);
    if (collection === "journal") {
      const nextId = generateJournalId(
        String(draftRecord.title ?? ""),
        String(draftRecord.date ?? "")
      );
      setDraftRecord({ ...draftRecord, id: nextId });
    } else if (collection === "projects") {
      setDraftRecord({
        ...draftRecord,
        slug: slugifyTitle(String(draftRecord.name ?? "")),
      });
    } else {
      setDraftRecord({
        ...draftRecord,
        slug: slugifyTitle(String(draftRecord.title ?? "")),
      });
    }
  }

  const handleSave = useCallback(async () => {
    setConflictDetected(false);
    setServerFieldErrors({});

    let rawCandidate: Record<string, unknown>;
    if (editorMode === "json") {
      try {
        const parsed = JSON.parse(jsonText) as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          setJsonSyntaxError("JSON root must be an object.");
          setFeedback({
            type: "error",
            title: "Invalid JSON structure",
            message: "JSON payload must be a valid object before saving.",
          });
          return;
        }
        rawCandidate = parsed as Record<string, unknown>;
        setDraftRecord(rawCandidate);
        setJsonSyntaxError(null);
      } catch {
        setJsonSyntaxError("Invalid JSON syntax. Please check commas, quotes, and braces.");
        setFeedback({
          type: "error",
          title: "JSON syntax error",
          message: "Fix JSON formatting errors in the Advanced JSON editor before saving.",
        });
        return;
      }
    } else {
      rawCandidate = draftRecord;
    }

    const normalized = normalizeRecordForSave(collection, rawCandidate);
    const clientValidation = validateContentRecord(collection, normalized);
    if (!clientValidation.valid) {
      setShowAllErrors(true);
      const count = clientValidation.issues.length;
      setFeedback({
        type: "error",
        title: `Please fix ${count} validation ${count === 1 ? "issue" : "issues"} before saving`,
        message: clientValidation.issues
          .slice(0, 3)
          .map((i) => `${i.label}: ${i.message}`)
          .join(" · "),
      });
      if (editorMode === "form" && clientValidation.issues[0]) {
        focusFieldByPath(clientValidation.issues[0].path);
      }
      return;
    }

    setSaving(true);
    setFeedback({
      type: "info",
      title: "Saving record...",
      message: `Validating schema and persisting to ${
        storageMode === "neon-postgresql" ? "Neon PostgreSQL" : "storage"
      }.`,
    });

    const expectedVersion = isNew ? null : (activeRecordMeta?.version ?? 0);

    try {
      const response = await fetch("/api/studio/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          collection,
          item: normalized,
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
        if (Array.isArray(result.issues) && result.issues.length > 0) {
          const mapped: Record<string, string> = {};
          for (const issue of result.issues) {
            if (issue.path) {
              mapped[issue.path] = issue.message;
            }
          }
          setServerFieldErrors(mapped);
          setShowAllErrors(true);
        }
        const issueSummary = result.issues
          ? ` (${result.issues.map((i) => `${i.path}: ${i.message}`).join("; ")})`
          : "";
        setFeedback({
          type: "error",
          title: response.status === 409 ? "Version conflict detected" : "Save failed",
          message: `${result.error || "Unable to save record."}${issueSummary}`,
          timestamp: formatClockTime(),
        });
      } else {
        setFeedback({
          type: "success",
          title: `Saved '${result.itemId}' (v${result.version})`,
          message: `Recorded ${result.action} in ${result.savedTo}${
            normalized.publicationStatus === "published"
              ? " and revalidated public pages."
              : " as a private draft (hidden from public pages & sitemap)."
          }`,
          timestamp: formatClockTime(),
        });
        setChangeSummary("");
        await refreshFromServer(collection, result.itemId, true);
      }
    } catch {
      setFeedback({
        type: "error",
        title: "Network error",
        message: "Could not reach the Studio API. Your unsaved edits remain safely in the editor.",
        timestamp: formatClockTime(),
      });
    } finally {
      setSaving(false);
    }
  }, [
    activeRecordMeta?.version,
    changeSummary,
    collection,
    draftRecord,
    editorMode,
    focusFieldByPath,
    isNew,
    jsonText,
    refreshFromServer,
    storageMode,
  ]);

  // Keyboard shortcut: Cmd/Ctrl + S to save
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        if (!saving) {
          void handleSave();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSave, saving]);

  async function handleRestore(targetVersion: number) {
    if (isNew || !selectedId || !activeRecordMeta) return;
    setSaving(true);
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
          title: "Restore failed",
          message: result.error || "Failed to restore revision.",
          timestamp: formatClockTime(),
        });
      } else {
        setFeedback({
          type: "success",
          title: `Restored '${selectedId}' to v${result.version}`,
          message: `Restored content from snapshot v${result.restoredFromVersion} as a new immutable revision.`,
          timestamp: formatClockTime(),
        });
        await refreshFromServer(collection, selectedId, true);
      }
    } catch {
      setFeedback({
        type: "error",
        title: "Network error",
        message: "Could not restore revision due to a network error.",
        timestamp: formatClockTime(),
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteDraft() {
    setConfirmDeleteOpen(false);
    if (isNew || !selectedId) return;
    setSaving(true);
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
          title: "Draft deletion failed",
          message: result.error || "Unable to delete draft.",
          timestamp: formatClockTime(),
        });
      } else {
        setFeedback({
          type: "success",
          title: `Deleted draft '${result.itemId}'`,
          message: `Removed cleanly from ${result.savedTo} (immutable audit revision preserved).`,
          timestamp: formatClockTime(),
        });
        await refreshFromServer(collection, undefined, true);
      }
    } catch {
      setFeedback({
        type: "error",
        title: "Network error",
        message: "Network error while deleting draft.",
        timestamp: formatClockTime(),
      });
    } finally {
      setSaving(false);
    }
  }

  function toggleRevisionPanel() {
    const next = !showRevisions;
    setShowRevisions(next);
    if (next && !isNew && selectedId) {
      void loadRevisions(collection, selectedId);
    }
  }

  const comparedRevision =
    revisions.find((r) => r.id === compareRevisionId) ?? null;
  const fieldDiffs =
    comparedRevision && parsedCurrentRecord
      ? computeTopLevelFieldDiff(comparedRevision.payload, parsedCurrentRecord)
      : [];

  const activeVisibility = String(
    (parsedCurrentRecord ?? draftRecord).publicationStatus ?? "draft"
  );
  const activeDraftDisplayTitle =
    String(
      collection === "projects"
        ? (parsedCurrentRecord ?? draftRecord).name ?? ""
        : (parsedCurrentRecord ?? draftRecord).title ?? ""
    ).trim() || `Untitled ${colMeta.singular}`;

  const writeTargetLabel =
    storageMode === "neon-postgresql"
      ? "Neon PostgreSQL (bvilder-labs-studio · versioned + Git seed fallback)"
      : storageMode === "hosted-read-only"
        ? "Hosted Read-Only (configure Neon DATABASE_URL for durable editorial writes)"
        : "Local Content Repository (content/*.json)";

  return (
    <div className="space-y-8">
      {/* SESSION BAR */}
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
          onClick={() => requestActionWithDirtyGuard({ kind: "logout" })}
          className="inline-flex items-center justify-center gap-2 border border-[var(--color-rule-strong)] px-4 py-2 font-mono text-xs text-[var(--color-ivory-muted)] transition-colors hover:border-[var(--color-rust)] hover:text-[var(--color-ivory)]"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* COLLECTION TABS + PRIMARY NEW ACTION */}
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--color-rule)] pb-4 sm:flex-row sm:flex-wrap sm:items-center">
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Content collections"
        >
          {(["projects", "research", "experiments", "journal"] as const).map((col) => {
            const active = collection === col;
            return (
              <button
                key={col}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() =>
                  requestActionWithDirtyGuard({ kind: "collection", collection: col })
                }
                className={`border px-3.5 py-2 font-mono text-xs uppercase transition-colors ${
                  active
                    ? "border-[var(--color-ivory)] bg-[var(--color-ivory)] font-medium text-[var(--color-canvas)]"
                    : "border-[var(--color-rule)] text-[var(--color-ivory-muted)] hover:border-[var(--color-rule-strong)] hover:text-[var(--color-ivory)]"
                }`}
              >
                {COLLECTION_META[col].plural} ({data[col].length})
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => requestActionWithDirtyGuard({ kind: "new" })}
          className="inline-flex items-center justify-center gap-1.5 border border-[var(--color-brass)] bg-[color:rgba(212,163,106,0.1)] px-4 py-2 font-mono text-xs font-medium text-[var(--color-brass)] uppercase transition-colors hover:bg-[var(--color-brass)] hover:text-[var(--color-canvas)]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{colMeta.newButtonLabel}</span>
        </button>
      </div>

      {/* MAIN WORKSPACE GRID */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* RECORD SIDEBAR */}
        <aside
          ref={listSectionRef}
          aria-label={`${colMeta.plural} records`}
          className="space-y-2 lg:sticky lg:top-24 lg:col-span-4 lg:self-start"
        >
          <div className="flex items-center justify-between px-1 pb-1">
            <span className="font-mono text-[10px] tracking-[0.16em] text-[var(--color-ivory-subtle)] uppercase">
              {colMeta.plural} ({items.length}
              {isNew ? " + 1 unsaved" : ""})
            </span>
            <button
              type="button"
              onClick={() => scrollAndFocusEditor(false, false)}
              className="font-mono text-[10px] text-[var(--color-brass)] uppercase hover:underline lg:hidden"
            >
              Jump to Editor ↓
            </button>
          </div>

          {isNew ? (
            <button
              type="button"
              onClick={() => scrollAndFocusEditor(true, false)}
              aria-current="true"
              className="w-full border border-[var(--color-brass)] bg-[color:rgba(212,163,106,0.12)] p-4 text-left"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 font-mono text-[10px] tracking-[0.14em] text-[var(--color-brass)] uppercase">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  <span>New Unsaved Draft</span>
                </span>
                <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)] uppercase">
                  {activeVisibility}
                </span>
              </div>
              <p className="mt-1.5 text-sm font-medium text-[var(--color-ivory)]">
                {activeDraftDisplayTitle}
              </p>
              <p className="mt-1 font-mono text-[11px] text-[var(--color-ivory-muted)]">
                {String(
                  (parsedCurrentRecord ?? draftRecord)[colMeta.idField] ?? ""
                ) || "slug pending title..."}
              </p>
            </button>
          ) : null}

          {items.map((item) => {
            const id = getItemId(item);
            const active = selectedId === id;
            const recMeta = meta[collection]?.[id];
            return (
              <button
                key={id}
                type="button"
                aria-current={active ? "true" : undefined}
                onClick={() =>
                  requestActionWithDirtyGuard({ kind: "select", item })
                }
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

        {/* STRUCTURED EDITOR & OPTIONAL ADVANCED JSON */}
        <div
          ref={editorSectionRef}
          tabIndex={-1}
          aria-label="Content editor"
          className={`scroll-mt-24 space-y-4 transition-shadow duration-500 focus:outline-none lg:col-span-8 ${
            highlightPulse
              ? "ring-2 ring-[var(--color-brass)] ring-offset-4 ring-offset-[var(--color-canvas)]"
              : ""
          }`}
        >
          {/* EDITOR HEADER & ACTIONS */}
          <div className="space-y-4 border border-[var(--color-rule)] bg-[var(--color-surface)] p-4 sm:p-5">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`border px-2 py-0.5 font-mono text-[10px] tracking-[0.14em] uppercase ${
                      isNew
                        ? "border-[var(--color-brass)] bg-[color:rgba(212,163,106,0.14)] text-[var(--color-brass)]"
                        : "border-[var(--color-rule-strong)] text-[var(--color-ivory-muted)]"
                    }`}
                  >
                    {isNew
                      ? `New ${colMeta.singular} Draft`
                      : activeRecordMeta
                        ? `v${activeRecordMeta.version} · ${activeRecordMeta.source}`
                        : "Saved Record"}
                  </span>

                  <span
                    className={`border px-2 py-0.5 font-mono text-[10px] uppercase ${
                      activeVisibility === "published"
                        ? "border-[color:rgba(125,184,146,0.45)] text-[var(--color-sage)]"
                        : "border-[var(--color-rule)] text-[var(--color-ivory-subtle)]"
                    }`}
                  >
                    {activeVisibility}
                  </span>

                  {isDirty ? (
                    <span className="inline-flex items-center gap-1 border border-[color:rgba(217,155,82,0.5)] bg-[color:rgba(217,155,82,0.12)] px-2 py-0.5 font-mono text-[10px] text-[var(--color-amber)] uppercase">
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-[var(--color-amber)]"
                        aria-hidden="true"
                      />
                      <span>Unsaved changes</span>
                    </span>
                  ) : null}
                </div>

                <h2 className="font-editorial mt-2 truncate text-2xl font-normal text-[var(--color-ivory)]">
                  {activeDraftDisplayTitle}
                </h2>
              </div>

              {/* MODE TOGGLE: STRUCTURED FORM vs ADVANCED JSON */}
              <div
                className="inline-flex shrink-0 self-start border border-[var(--color-rule-strong)] bg-[var(--color-canvas)] p-0.5"
                role="tablist"
                aria-label="Editor mode"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={editorMode === "form"}
                  onClick={() => handleSwitchEditorMode("form")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] uppercase transition-colors ${
                    editorMode === "form"
                      ? "bg-[var(--color-ivory)] font-medium text-[var(--color-canvas)]"
                      : "text-[var(--color-ivory-muted)] hover:text-[var(--color-ivory)]"
                  }`}
                >
                  <FileEdit className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Structured Form</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={editorMode === "json"}
                  onClick={() => handleSwitchEditorMode("json")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-mono text-[11px] uppercase transition-colors ${
                    editorMode === "json"
                      ? "bg-[var(--color-ivory)] font-medium text-[var(--color-canvas)]"
                      : "text-[var(--color-ivory-muted)] hover:text-[var(--color-ivory)]"
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Advanced JSON</span>
                </button>
              </div>
            </div>

            {/* TOOLBAR ACTIONS */}
            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-rule)] pt-3.5">
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="inline-flex items-center gap-2 bg-[var(--color-ivory)] px-4 py-2 font-mono text-xs font-medium text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {saving
                    ? "Saving..."
                    : activeVisibility === "published"
                      ? "Save & Publish"
                      : "Save Draft"}
                </span>
              </button>

              {isDirty ? (
                <button
                  type="button"
                  onClick={handleDiscardChanges}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 border border-[var(--color-rule-strong)] px-3 py-2 font-mono text-xs text-[var(--color-ivory-muted)] uppercase transition-colors hover:border-[var(--color-ivory)] hover:text-[var(--color-ivory)] disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Discard</span>
                </button>
              ) : null}

              {storageMode === "neon-postgresql" && !isNew && selectedId ? (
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

              {!isNew && selectedId && activeVisibility === "draft" ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  disabled={saving}
                  className="ml-auto inline-flex items-center gap-1.5 border border-[color:rgba(217,107,94,0.45)] px-3 py-2 font-mono text-xs text-[var(--color-rust)] uppercase transition-colors hover:border-[var(--color-rust)] hover:text-[var(--color-ivory)] disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Delete Draft</span>
                </button>
              ) : null}
            </div>

            {/* REVISION NOTE INPUT */}
            <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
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
                placeholder="Optional note recorded in immutable revision history (Cmd/Ctrl+S saves)"
                className="w-full border border-[var(--color-rule)] bg-[var(--color-canvas)] px-3 py-1.5 text-xs text-[var(--color-ivory)] placeholder:text-[var(--color-ivory-subtle)] focus:border-[var(--color-brass)] focus:outline-none"
              />
            </div>
          </div>

          {/* STATUS / CONFIRMATION / ERROR FEEDBACK BANNER */}
          {feedback ? (
            <div
              role={feedback.type === "error" ? "alert" : "status"}
              aria-live={feedback.type === "error" ? "assertive" : "polite"}
              className={`space-y-2 border p-4 text-xs ${
                feedback.type === "success"
                  ? "border-[color:rgba(125,184,146,0.45)] bg-[color:rgba(125,184,146,0.09)] text-[var(--color-ivory)]"
                  : feedback.type === "info"
                    ? "border-[color:rgba(212,163,106,0.5)] bg-[color:rgba(212,163,106,0.09)] text-[var(--color-ivory)]"
                    : "border-[color:rgba(217,107,94,0.45)] bg-[color:rgba(217,107,94,0.09)] text-[var(--color-ivory)]"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  {feedback.type === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-sage)]" />
                  ) : feedback.type === "info" ? (
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-brass)]" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-rust)]" />
                  )}
                  <div className="space-y-0.5">
                    <p className="font-mono text-[11px] font-medium tracking-[0.06em] uppercase">
                      {feedback.title}
                      {feedback.timestamp ? (
                        <span className="ml-2 font-normal text-[var(--color-ivory-subtle)]">
                          · {feedback.timestamp}
                        </span>
                      ) : null}
                    </p>
                    <p className="leading-relaxed text-[var(--color-ivory-muted)]">
                      {feedback.message}
                    </p>
                  </div>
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

              {showAllErrors &&
              editorMode === "form" &&
              validation.issues.length > 0 ? (
                <ul className="mt-2 space-y-1 border-t border-[var(--color-rule)] pt-2">
                  {validation.issues.slice(0, 8).map((issue, idx) => (
                    <li key={`${issue.path}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => focusFieldByPath(issue.path)}
                        className="text-left text-[11px] text-[var(--color-ivory)] underline decoration-[var(--color-rust)] underline-offset-2 hover:text-[var(--color-brass)]"
                      >
                        {issue.label}: {issue.message}
                      </button>
                    </li>
                  ))}
                  {validation.issues.length > 8 ? (
                    <li className="text-[11px] text-[var(--color-ivory-subtle)]">
                      + {validation.issues.length - 8} additional fields highlighted below.
                    </li>
                  ) : null}
                </ul>
              ) : null}
            </div>
          ) : null}

          {/* IMMUTABLE REVISION HISTORY PANEL */}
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

          {/* EDITOR BODY: STRUCTURED FORM (DEFAULT) OR ADVANCED JSON */}
          {editorMode === "form" ? (
            <StudioFormFields
              collection={collection}
              record={draftRecord}
              isNew={isNew}
              slugLockedToAuto={slugLockedToAuto}
              errors={validation.errors}
              touched={touched}
              showAllErrors={showAllErrors}
              primaryTitleRef={primaryTitleRef}
              onChange={(next) => {
                setDraftRecord(next);
                setServerFieldErrors({});
              }}
              onManualSlugChange={() => setSlugLockedToAuto(false)}
              onResyncSlug={handleResyncSlug}
              onTouch={(path) =>
                setTouched((prev) => (prev[path] ? prev : { ...prev, [path]: true }))
              }
            />
          ) : (
            <div className="space-y-3 border border-[var(--color-rule)] bg-[var(--color-surface)] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="studio-json-editor"
                  className="font-mono text-[11px] tracking-[0.14em] text-[var(--color-brass)] uppercase"
                >
                  Advanced JSON Editor
                </label>
                <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)]">
                  Full schema payload · validated server-side on save
                </span>
              </div>
              {jsonSyntaxError ? (
                <p
                  role="alert"
                  className="border border-[color:rgba(217,107,94,0.45)] bg-[color:rgba(217,107,94,0.08)] p-3 text-xs text-[var(--color-rust)]"
                >
                  {jsonSyntaxError}
                </p>
              ) : null}
              <textarea
                ref={jsonEditorRef}
                id="studio-json-editor"
                value={jsonText}
                onChange={(e) => {
                  setJsonText(e.target.value);
                  setJsonSyntaxError(null);
                }}
                rows={24}
                spellCheck={false}
                className="w-full border border-[var(--color-rule)] bg-[var(--color-canvas)] p-4 font-mono text-xs leading-relaxed text-[var(--color-ivory)] focus:border-[var(--color-brass)] focus:outline-none"
              />
            </div>
          )}

          {/* BOTTOM ACTION BAR FOR LONG FORMS & MOBILE */}
          <div className="flex flex-wrap items-center justify-between gap-3 border border-[var(--color-rule)] bg-[var(--color-surface)] p-4">
            <button
              type="button"
              onClick={() =>
                listSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
              }
              className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--color-ivory-muted)] uppercase hover:text-[var(--color-ivory)] lg:hidden"
            >
              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Records List</span>
            </button>

            <p className="hidden text-xs text-[var(--color-ivory-subtle)] sm:block">
              {isDirty
                ? "You have unsaved edits."
                : "All changes synced with server."}
            </p>

            <div className="ml-auto flex items-center gap-2">
              {isDirty ? (
                <button
                  type="button"
                  onClick={handleDiscardChanges}
                  disabled={saving}
                  className="border border-[var(--color-rule-strong)] px-3 py-2 font-mono text-xs text-[var(--color-ivory-muted)] uppercase hover:text-[var(--color-ivory)] disabled:opacity-50"
                >
                  Discard
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving}
                className="inline-flex items-center gap-2 bg-[var(--color-ivory)] px-4 py-2 font-mono text-xs font-medium text-[var(--color-canvas)] uppercase transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Save className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>
                  {saving
                    ? "Saving..."
                    : activeVisibility === "published"
                      ? "Save & Publish"
                      : "Save Draft"}
                </span>
              </button>
            </div>
          </div>

          <p className="text-xs text-[var(--color-ivory-subtle)]">
            Every save is verified server-side against strict Zod schemas, guarded by
            optimistic concurrency (<code className="font-mono">expectedVersion</code>),
            and recorded atomically in append-only{" "}
            <code className="font-mono">studio_content_revisions</code>. Unpublished
            drafts are strictly excluded from public pages, metadata, and sitemaps.
          </p>
        </div>
      </div>

      {/* UNSAVED CHANGES CONFIRMATION MODAL */}
      {pendingAction ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-dialog-title"
        >
          <div className="w-full max-w-md space-y-4 border border-[var(--color-rule-strong)] bg-[var(--color-surface)] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle
                className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-amber)]"
                aria-hidden="true"
              />
              <div>
                <h3
                  id="unsaved-dialog-title"
                  className="font-editorial text-xl font-normal text-[var(--color-ivory)]"
                >
                  Unsaved Changes
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                  You have unsaved edits in{" "}
                  <span className="font-medium text-[var(--color-ivory)]">
                    {activeDraftDisplayTitle}
                  </span>
                  . Leaving now will discard those edits.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--color-rule)] pt-4">
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="border border-[var(--color-rule-strong)] px-4 py-2 font-mono text-xs text-[var(--color-ivory)] uppercase hover:border-[var(--color-brass)]"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => runPendingAction(pendingAction)}
                className="border border-[var(--color-rust)] bg-[color:rgba(217,107,94,0.16)] px-4 py-2 font-mono text-xs text-[var(--color-ivory)] uppercase hover:bg-[var(--color-rust)] hover:text-[var(--color-canvas)]"
              >
                Discard &amp; Continue
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* DELETE DRAFT CONFIRMATION MODAL */}
      {confirmDeleteOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-dialog-title"
        >
          <div className="w-full max-w-md space-y-4 border border-[var(--color-rule-strong)] bg-[var(--color-surface)] p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <Trash2
                className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-rust)]"
                aria-hidden="true"
              />
              <div>
                <h3
                  id="delete-dialog-title"
                  className="font-editorial text-xl font-normal text-[var(--color-ivory)]"
                >
                  Delete Draft Record?
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-ivory-muted)]">
                  This removes draft{" "}
                  <code className="font-mono text-[var(--color-ivory)]">{selectedId}</code>{" "}
                  from active storage. An immutable{" "}
                  <code className="font-mono">delete_draft</code> audit revision remains in Neon
                  history.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--color-rule)] pt-4">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="border border-[var(--color-rule-strong)] px-4 py-2 font-mono text-xs text-[var(--color-ivory)] uppercase hover:border-[var(--color-brass)]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDeleteDraft()}
                disabled={saving}
                className="border border-[var(--color-rust)] bg-[var(--color-rust)] px-4 py-2 font-mono text-xs font-medium text-[var(--color-canvas)] uppercase hover:opacity-90 disabled:opacity-50"
              >
                Confirm Delete Draft
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

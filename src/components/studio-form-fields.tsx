"use client";

import { ChevronDown, Lock, Plus, RefreshCw, X } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import {
  PROJECT_CATEGORIES,
  PROJECT_CLASSIFICATIONS,
  PROJECT_STATUSES,
  PUBLICATION_STATUSES,
} from "@/lib/constants";
import type { ContentCollection } from "@/lib/content";
import {
  EXPERIMENT_STATUSES,
  JOURNAL_TYPES,
  RESEARCH_TYPES,
  VERIFICATION_STATUSES,
  generateJournalId,
  slugifyTitle,
} from "@/lib/studio-editor";

interface StudioFormFieldsProps {
  collection: ContentCollection;
  record: Record<string, unknown>;
  isNew: boolean;
  slugLockedToAuto: boolean;
  errors: Record<string, string>;
  touched: Record<string, boolean>;
  showAllErrors: boolean;
  primaryTitleRef: RefObject<HTMLInputElement | null>;
  onChange: (next: Record<string, unknown>) => void;
  onManualSlugChange: () => void;
  onResyncSlug: () => void;
  onTouch: (path: string) => void;
}

const INPUT_BASE =
  "w-full border bg-[var(--color-canvas)] px-3 py-2 text-sm text-[var(--color-ivory)] placeholder:text-[var(--color-ivory-subtle)] focus:border-[var(--color-brass)] focus:outline-none";

function getInputClass(hasError: boolean): string {
  return `${INPUT_BASE} ${
    hasError
      ? "border-[var(--color-rust)] bg-[color:rgba(217,107,94,0.05)]"
      : "border-[var(--color-rule)]"
  }`;
}

function asString(val: unknown): string {
  return typeof val === "string" ? val : "";
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [""];
  const mapped = val.map((item) => (typeof item === "string" ? item : ""));
  return mapped.length > 0 ? mapped : [""];
}

function asObjectArray(val: unknown): Record<string, unknown>[] {
  if (!Array.isArray(val)) return [];
  return val.map((item) =>
    item && typeof item === "object" ? (item as Record<string, unknown>) : {}
  );
}

interface FieldShellProps {
  id: string;
  path: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
}

function FieldShell({
  id,
  path,
  label,
  required,
  hint,
  error,
  rightSlot,
  children,
}: FieldShellProps) {
  return (
    <div className="space-y-1.5" data-field-path={path}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="font-mono text-[11px] tracking-[0.12em] text-[var(--color-ivory-muted)] uppercase"
        >
          {label}
          {required ? (
            <span className="ml-1 text-[var(--color-brass)]" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
        {rightSlot}
      </div>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="text-xs text-[var(--color-rust)]"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-[11px] text-[var(--color-ivory-subtle)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface StringListEditorProps {
  baseId: string;
  path: string;
  label: string;
  placeholder: string;
  addLabel: string;
  hint?: string;
  required?: boolean;
  values: string[];
  errors: Record<string, string>;
  shouldShowError: (path: string) => boolean;
  onChange: (next: string[]) => void;
  onTouch: (path: string) => void;
  multiline?: boolean;
}

function StringListEditor({
  baseId,
  path,
  label,
  placeholder,
  addLabel,
  hint,
  required,
  values,
  errors,
  shouldShowError,
  onChange,
  onTouch,
  multiline,
}: StringListEditorProps) {
  const listError = shouldShowError(path) ? errors[path] : undefined;

  return (
    <div className="space-y-2" data-field-path={path}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[11px] tracking-[0.12em] text-[var(--color-ivory-muted)] uppercase">
          {label}
          {required ? (
            <span className="ml-1 text-[var(--color-brass)]" aria-hidden="true">
              *
            </span>
          ) : null}
        </span>
        <button
          type="button"
          onClick={() => onChange([...values, ""])}
          className="inline-flex items-center gap-1 border border-[var(--color-rule-strong)] px-2.5 py-1 font-mono text-[10px] text-[var(--color-ivory-muted)] uppercase transition-colors hover:border-[var(--color-brass)] hover:text-[var(--color-ivory)]"
        >
          <Plus className="h-3 w-3" aria-hidden="true" />
          <span>{addLabel}</span>
        </button>
      </div>

      <div className="space-y-2">
        {values.map((entry, idx) => {
          const itemPath = `${path}.${idx}`;
          const itemErr = shouldShowError(itemPath) ? errors[itemPath] : undefined;
          const fieldId = `${baseId}-${idx}`;
          return (
            <div key={fieldId} className="space-y-1" data-field-path={itemPath}>
              <div className="flex items-start gap-2">
                {multiline ? (
                  <textarea
                    id={fieldId}
                    rows={2}
                    value={entry}
                    placeholder={placeholder}
                    aria-label={`${label} ${idx + 1}`}
                    aria-invalid={Boolean(itemErr)}
                    aria-describedby={itemErr ? `${fieldId}-error` : undefined}
                    onBlur={() => onTouch(itemPath)}
                    onChange={(e) => {
                      const next = [...values];
                      next[idx] = e.target.value;
                      onChange(next);
                    }}
                    className={getInputClass(Boolean(itemErr))}
                  />
                ) : (
                  <input
                    id={fieldId}
                    type="text"
                    value={entry}
                    placeholder={placeholder}
                    aria-label={`${label} ${idx + 1}`}
                    aria-invalid={Boolean(itemErr)}
                    aria-describedby={itemErr ? `${fieldId}-error` : undefined}
                    onBlur={() => onTouch(itemPath)}
                    onChange={(e) => {
                      const next = [...values];
                      next[idx] = e.target.value;
                      onChange(next);
                    }}
                    className={getInputClass(Boolean(itemErr))}
                  />
                )}
                {values.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => onChange(values.filter((_, i) => i !== idx))}
                    aria-label={`Remove ${label} ${idx + 1}`}
                    className="mt-1 inline-flex shrink-0 items-center justify-center border border-[var(--color-rule)] p-2 text-[var(--color-ivory-subtle)] transition-colors hover:border-[var(--color-rust)] hover:text-[var(--color-rust)]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              {itemErr ? (
                <p
                  id={`${fieldId}-error`}
                  role="alert"
                  className="text-xs text-[var(--color-rust)]"
                >
                  {itemErr}
                </p>
              ) : null}
            </div>
          );
        })}
      </div>

      {listError ? (
        <p role="alert" className="text-xs text-[var(--color-rust)]">
          {listError}
        </p>
      ) : hint ? (
        <p className="text-[11px] text-[var(--color-ivory-subtle)]">{hint}</p>
      ) : null}
    </div>
  );
}

interface SectionGroupProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

function SectionGroup({ title, subtitle, children }: SectionGroupProps) {
  return (
    <fieldset className="space-y-4 border border-[var(--color-rule)] bg-[var(--color-surface)] p-4 sm:p-5">
      <legend className="px-1.5 font-mono text-[11px] tracking-[0.16em] text-[var(--color-brass)] uppercase">
        {title}
      </legend>
      {subtitle ? (
        <p className="-mt-2 text-xs text-[var(--color-ivory-subtle)]">{subtitle}</p>
      ) : null}
      {children}
    </fieldset>
  );
}

export function StudioFormFields({
  collection,
  record,
  isNew,
  slugLockedToAuto,
  errors,
  touched,
  showAllErrors,
  primaryTitleRef,
  onChange,
  onManualSlugChange,
  onResyncSlug,
  onTouch,
}: StudioFormFieldsProps) {
  const showErr = (path: string) => Boolean(errors[path] && (showAllErrors || touched[path]));
  const errMsg = (path: string) => (showErr(path) ? errors[path] : undefined);

  const patch = (updates: Record<string, unknown>) => {
    onChange({ ...record, ...updates });
  };

  const renderSlugField = (idKey: "slug" | "id", label: string, previewPrefix: string) => {
    const val = asString(record[idKey]);
    const fieldErr = errMsg(idKey);
    return (
      <FieldShell
        id={`studio-field-${idKey}`}
        path={idKey}
        label={label}
        required
        error={fieldErr}
        hint={
          isNew
            ? `Auto-generated from title (editable). Preview path: ${previewPrefix}${val || "your-slug"}`
            : "Identifier is locked on saved records to preserve revision history and URLs."
        }
        rightSlot={
          isNew ? (
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)] uppercase">
                {slugLockedToAuto ? "Auto-syncing" : "Custom"}
              </span>
              {!slugLockedToAuto ? (
                <button
                  type="button"
                  onClick={onResyncSlug}
                  className="inline-flex items-center gap-1 border border-[var(--color-rule-strong)] px-2 py-0.5 font-mono text-[10px] text-[var(--color-brass)] uppercase hover:border-[var(--color-brass)]"
                >
                  <RefreshCw className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>Sync from title</span>
                </button>
              ) : null}
            </div>
          ) : (
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--color-ivory-subtle)] uppercase">
              <Lock className="h-2.5 w-2.5" aria-hidden="true" />
              <span>Locked</span>
            </span>
          )
        }
      >
        <input
          id={`studio-field-${idKey}`}
          type="text"
          value={val}
          readOnly={!isNew}
          aria-invalid={Boolean(fieldErr)}
          aria-describedby={fieldErr ? `studio-field-${idKey}-error` : `studio-field-${idKey}-hint`}
          placeholder={idKey === "id" ? "2026-12-05-milestone-slug" : "lowercase-url-slug"}
          onBlur={() => onTouch(idKey)}
          onChange={(e) => {
            if (!isNew) return;
            onManualSlugChange();
            patch({ [idKey]: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") });
          }}
          className={`${getInputClass(Boolean(fieldErr))} font-mono text-xs ${
            !isNew ? "cursor-not-allowed opacity-70" : ""
          }`}
        />
      </FieldShell>
    );
  };

  if (collection === "experiments") {
    const title = asString(record.title);
    const summary = asString(record.summary);
    const hypothesis = asString(record.hypothesis);
    const honestStatusNote = asString(record.honestStatusNote);
    const whatWorks = asStringArray(record.whatWorks);
    const technologies = asStringArray(record.technologies);

    return (
      <div className="space-y-5">
        <SectionGroup
          title="1. Experiment Identity"
          subtitle="Define the experiment name, URL slug, classification, and lifecycle status."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FieldShell
                id="studio-field-title"
                path="title"
                label="Experiment Title"
                required
                error={errMsg("title")}
                hint="4–140 characters. Typing here automatically generates the URL slug below."
                rightSlot={
                  <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)] tabular-nums-clean">
                    {title.length}/140
                  </span>
                }
              >
                <input
                  ref={primaryTitleRef}
                  id="studio-field-title"
                  type="text"
                  value={title}
                  maxLength={140}
                  placeholder="e.g. Deterministic Policy Rule Compiler"
                  aria-invalid={Boolean(errMsg("title"))}
                  aria-describedby={errMsg("title") ? "studio-field-title-error" : "studio-field-title-hint"}
                  onBlur={() => onTouch("title")}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    const updates: Record<string, unknown> = { title: nextTitle };
                    if (isNew && slugLockedToAuto) {
                      updates.slug = slugifyTitle(nextTitle);
                    }
                    patch(updates);
                  }}
                  className={getInputClass(Boolean(errMsg("title")))}
                />
              </FieldShell>
            </div>

            <div className="sm:col-span-2">
              {renderSlugField("slug", "URL Slug", "/experiments#")}
            </div>

            <FieldShell
              id="studio-field-category"
              path="category"
              label="Category"
              required
              error={errMsg("category")}
            >
              <select
                id="studio-field-category"
                value={asString(record.category) || "AI"}
                onChange={(e) => patch({ category: e.target.value })}
                className={getInputClass(Boolean(errMsg("category")))}
              >
                {PROJECT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </FieldShell>

            <FieldShell
              id="studio-field-status"
              path="status"
              label="Experiment Status"
              required
              error={errMsg("status")}
            >
              <select
                id="studio-field-status"
                value={asString(record.status) || "Active Concept"}
                onChange={(e) => patch({ status: e.target.value })}
                className={getInputClass(Boolean(errMsg("status")))}
              >
                {EXPERIMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </FieldShell>

            <FieldShell
              id="studio-field-date"
              path="date"
              label="Date"
              required
              error={errMsg("date")}
            >
              <input
                id="studio-field-date"
                type="date"
                value={asString(record.date)}
                onBlur={() => onTouch("date")}
                onChange={(e) => patch({ date: e.target.value })}
                className={getInputClass(Boolean(errMsg("date")))}
              />
            </FieldShell>

            <FieldShell
              id="studio-field-visibility"
              path="publicationStatus"
              label="Publication Visibility"
              required
              error={errMsg("publicationStatus")}
            >
              <select
                id="studio-field-visibility"
                value={asString(record.publicationStatus) || "draft"}
                onChange={(e) => patch({ publicationStatus: e.target.value })}
                className={getInputClass(Boolean(errMsg("publicationStatus")))}
              >
                {PUBLICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st === "draft" ? "Draft (Private — hidden from public)" : "Published (Live on site)"}
                  </option>
                ))}
              </select>
            </FieldShell>
          </div>
        </SectionGroup>

        <SectionGroup
          title="2. Technical Framing & Evidence"
          subtitle="Document the hypothesis, observed working behavior, and explicit scope boundaries."
        >
          <FieldShell
            id="studio-field-summary"
            path="summary"
            label="Summary"
            required
            error={errMsg("summary")}
            hint="20–360 characters describing what this prototype tests."
            rightSlot={
              <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)] tabular-nums-clean">
                {summary.length}/360
              </span>
            }
          >
            <textarea
              id="studio-field-summary"
              rows={3}
              maxLength={360}
              value={summary}
              placeholder="Concise description of the prototype or technical spike."
              aria-invalid={Boolean(errMsg("summary"))}
              onBlur={() => onTouch("summary")}
              onChange={(e) => patch({ summary: e.target.value })}
              className={getInputClass(Boolean(errMsg("summary")))}
            />
          </FieldShell>

          <FieldShell
            id="studio-field-hypothesis"
            path="hypothesis"
            label="Hypothesis"
            required
            error={errMsg("hypothesis")}
            hint="Minimum 15 characters stating the engineering claim being tested."
          >
            <textarea
              id="studio-field-hypothesis"
              rows={2}
              value={hypothesis}
              placeholder="State the concrete technical hypothesis being evaluated."
              aria-invalid={Boolean(errMsg("hypothesis"))}
              onBlur={() => onTouch("hypothesis")}
              onChange={(e) => patch({ hypothesis: e.target.value })}
              className={getInputClass(Boolean(errMsg("hypothesis")))}
            />
          </FieldShell>

          <StringListEditor
            baseId="studio-what-works"
            path="whatWorks"
            label="What Works (Verified Observations)"
            placeholder="e.g. Passes deterministic replay tests across 500 synthetic traces."
            addLabel="Add Observation"
            hint="At least one verified item (minimum 8 characters each)."
            required
            values={whatWorks}
            errors={errors}
            shouldShowError={showErr}
            onChange={(next) => patch({ whatWorks: next })}
            onTouch={onTouch}
          />

          <FieldShell
            id="studio-field-honest-note"
            path="honestStatusNote"
            label="Honest Status Note"
            required
            error={errMsg("honestStatusNote")}
            hint="Minimum 15 characters stating what is simulated, incomplete, or out of scope."
          >
            <textarea
              id="studio-field-honest-note"
              rows={2}
              value={honestStatusNote}
              placeholder="Clearly document current boundaries, limitations, or simulation scope."
              aria-invalid={Boolean(errMsg("honestStatusNote"))}
              onBlur={() => onTouch("honestStatusNote")}
              onChange={(e) => patch({ honestStatusNote: e.target.value })}
              className={getInputClass(Boolean(errMsg("honestStatusNote")))}
            />
          </FieldShell>

          <StringListEditor
            baseId="studio-tech"
            path="technologies"
            label="Technologies"
            placeholder="e.g. TypeScript"
            addLabel="Add Technology"
            hint="At least one technology or runtime used."
            required
            values={technologies}
            errors={errors}
            shouldShowError={showErr}
            onChange={(next) => patch({ technologies: next })}
            onTouch={onTouch}
          />
        </SectionGroup>

        <SectionGroup
          title="3. Optional Links & Relationships"
          subtitle="Leave blank if not publicly available yet."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldShell
              id="studio-field-demoUrl"
              path="demoUrl"
              label="Demo URL (Optional)"
              error={errMsg("demoUrl")}
            >
              <input
                id="studio-field-demoUrl"
                type="url"
                value={asString(record.demoUrl)}
                placeholder="https://..."
                aria-invalid={Boolean(errMsg("demoUrl"))}
                onBlur={() => onTouch("demoUrl")}
                onChange={(e) => patch({ demoUrl: e.target.value })}
                className={getInputClass(Boolean(errMsg("demoUrl")))}
              />
            </FieldShell>

            <FieldShell
              id="studio-field-repoUrl"
              path="repoUrl"
              label="Repository URL (Optional)"
              error={errMsg("repoUrl")}
            >
              <input
                id="studio-field-repoUrl"
                type="url"
                value={asString(record.repoUrl)}
                placeholder="https://github.com/..."
                aria-invalid={Boolean(errMsg("repoUrl"))}
                onBlur={() => onTouch("repoUrl")}
                onChange={(e) => patch({ repoUrl: e.target.value })}
                className={getInputClass(Boolean(errMsg("repoUrl")))}
              />
            </FieldShell>

            <div className="sm:col-span-2">
              <FieldShell
                id="studio-field-relatedProjectSlug"
                path="relatedProjectSlug"
                label="Related Project Slug (Optional)"
                hint="e.g. treasury-guard or velo"
              >
                <input
                  id="studio-field-relatedProjectSlug"
                  type="text"
                  value={asString(record.relatedProjectSlug)}
                  placeholder="Optional project slug"
                  onChange={(e) => patch({ relatedProjectSlug: e.target.value })}
                  className={getInputClass(false)}
                />
              </FieldShell>
            </div>
          </div>
        </SectionGroup>
      </div>
    );
  }

  if (collection === "journal") {
    const title = asString(record.title);
    const date = asString(record.date);
    const summary = asString(record.summary);
    const highlights = asStringArray(record.highlights);
    const links = asObjectArray(record.links);

    return (
      <div className="space-y-5">
        <SectionGroup
          title="1. Journal Milestone"
          subtitle="Record a dated engineering, research, or infrastructure milestone."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FieldShell
                id="studio-field-title"
                path="title"
                label="Milestone Title"
                required
                error={errMsg("title")}
                hint="5–160 characters. Automatically updates the dated Entry ID below."
                rightSlot={
                  <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)] tabular-nums-clean">
                    {title.length}/160
                  </span>
                }
              >
                <input
                  ref={primaryTitleRef}
                  id="studio-field-title"
                  type="text"
                  maxLength={160}
                  value={title}
                  placeholder="e.g. Neon Versioned Editorial Persistence Verified"
                  aria-invalid={Boolean(errMsg("title"))}
                  onBlur={() => onTouch("title")}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    const updates: Record<string, unknown> = { title: nextTitle };
                    if (isNew && slugLockedToAuto) {
                      updates.id = generateJournalId(nextTitle, date);
                    }
                    patch(updates);
                  }}
                  className={getInputClass(Boolean(errMsg("title")))}
                />
              </FieldShell>
            </div>

            <div className="sm:col-span-2">
              {renderSlugField("id", "Entry ID", "/journal#")}
            </div>

            <FieldShell
              id="studio-field-date"
              path="date"
              label="Milestone Date"
              required
              error={errMsg("date")}
            >
              <input
                id="studio-field-date"
                type="date"
                value={date}
                onBlur={() => onTouch("date")}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  const updates: Record<string, unknown> = { date: nextDate };
                  if (isNew && slugLockedToAuto && title.trim().length > 0) {
                    updates.id = generateJournalId(title, nextDate);
                  }
                  patch(updates);
                }}
                className={getInputClass(Boolean(errMsg("date")))}
              />
            </FieldShell>

            <FieldShell
              id="studio-field-type"
              path="type"
              label="Milestone Type"
              required
              error={errMsg("type")}
            >
              <select
                id="studio-field-type"
                value={asString(record.type) || "Development Update"}
                onChange={(e) => patch({ type: e.target.value })}
                className={getInputClass(Boolean(errMsg("type")))}
              >
                {JOURNAL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FieldShell>

            <div className="sm:col-span-2">
              <FieldShell
                id="studio-field-visibility"
                path="publicationStatus"
                label="Publication Visibility"
                required
                error={errMsg("publicationStatus")}
              >
                <select
                  id="studio-field-visibility"
                  value={asString(record.publicationStatus) || "draft"}
                  onChange={(e) => patch({ publicationStatus: e.target.value })}
                  className={getInputClass(Boolean(errMsg("publicationStatus")))}
                >
                  {PUBLICATION_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st === "draft" ? "Draft (Private — hidden from public)" : "Published (Live on site)"}
                    </option>
                  ))}
                </select>
              </FieldShell>
            </div>
          </div>
        </SectionGroup>

        <SectionGroup title="2. Summary & Highlights">
          <FieldShell
            id="studio-field-summary"
            path="summary"
            label="Summary"
            required
            error={errMsg("summary")}
            hint="Minimum 20 characters summarizing the verified outcome."
          >
            <textarea
              id="studio-field-summary"
              rows={3}
              value={summary}
              placeholder="Summarize what shipped or was verified in this milestone."
              aria-invalid={Boolean(errMsg("summary"))}
              onBlur={() => onTouch("summary")}
              onChange={(e) => patch({ summary: e.target.value })}
              className={getInputClass(Boolean(errMsg("summary")))}
            />
          </FieldShell>

          <StringListEditor
            baseId="studio-highlights"
            path="highlights"
            label="Key Highlights"
            placeholder="e.g. Zero regression across 35 unit and integration checks."
            addLabel="Add Highlight"
            hint="At least one concrete deliverable (minimum 5 characters each)."
            required
            values={highlights}
            errors={errors}
            shouldShowError={showErr}
            onChange={(next) => patch({ highlights: next })}
            onTouch={onTouch}
          />
        </SectionGroup>

        <SectionGroup
          title="3. Reference Links (Optional)"
          subtitle="Link to internal pages (e.g. /projects/velo) or external documentation."
        >
          <div className="space-y-3">
            {links.map((link, idx) => (
              <div
                key={`journal-link-${idx}`}
                className="grid gap-3 border border-[var(--color-rule)] bg-[var(--color-canvas)] p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-5">
                  <FieldShell
                    id={`studio-j-link-label-${idx}`}
                    path={`links.${idx}.label`}
                    label="Label"
                    error={errMsg(`links.${idx}.label`)}
                  >
                    <input
                      id={`studio-j-link-label-${idx}`}
                      type="text"
                      value={asString(link.label)}
                      placeholder="e.g. View VELO Case Study"
                      onBlur={() => onTouch(`links.${idx}.label`)}
                      onChange={(e) => {
                        const next = [...links];
                        next[idx] = { ...link, label: e.target.value };
                        patch({ links: next });
                      }}
                      className={getInputClass(Boolean(errMsg(`links.${idx}.label`)))}
                    />
                  </FieldShell>
                </div>
                <div className="sm:col-span-6">
                  <FieldShell
                    id={`studio-j-link-url-${idx}`}
                    path={`links.${idx}.url`}
                    label="URL or Path"
                    error={errMsg(`links.${idx}.url`)}
                  >
                    <input
                      id={`studio-j-link-url-${idx}`}
                      type="text"
                      value={asString(link.url)}
                      placeholder="/projects/velo or https://..."
                      onBlur={() => onTouch(`links.${idx}.url`)}
                      onChange={(e) => {
                        const next = [...links];
                        next[idx] = { ...link, url: e.target.value };
                        patch({ links: next });
                      }}
                      className={getInputClass(Boolean(errMsg(`links.${idx}.url`)))}
                    />
                  </FieldShell>
                </div>
                <div className="flex items-end justify-end sm:col-span-1">
                  <button
                    type="button"
                    aria-label={`Remove link ${idx + 1}`}
                    onClick={() => patch({ links: links.filter((_, i) => i !== idx) })}
                    className="inline-flex border border-[var(--color-rule)] p-2 text-[var(--color-ivory-subtle)] hover:border-[var(--color-rust)] hover:text-[var(--color-rust)]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() => patch({ links: [...links, { label: "", url: "" }] })}
              className="inline-flex items-center gap-1.5 border border-[var(--color-rule-strong)] px-3 py-1.5 font-mono text-[11px] text-[var(--color-ivory-muted)] uppercase hover:border-[var(--color-brass)] hover:text-[var(--color-ivory)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Link</span>
            </button>
          </div>
        </SectionGroup>
      </div>
    );
  }

  if (collection === "research") {
    const title = asString(record.title);
    const subtitle = asString(record.subtitle);
    const abstract = asString(record.abstract);
    const sections = asObjectArray(record.sections);
    const references = asObjectArray(record.references);

    return (
      <div className="space-y-5">
        <SectionGroup
          title="1. Article Metadata"
          subtitle="Configure title, URL slug, classification, reading time, and publication status."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <FieldShell
                id="studio-field-title"
                path="title"
                label="Article Title"
                required
                error={errMsg("title")}
                hint="5–180 characters. Automatically populates the URL slug."
                rightSlot={
                  <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)] tabular-nums-clean">
                    {title.length}/180
                  </span>
                }
              >
                <input
                  ref={primaryTitleRef}
                  id="studio-field-title"
                  type="text"
                  maxLength={180}
                  value={title}
                  placeholder="e.g. Deterministic State Verification in Financial Agent Workflows"
                  aria-invalid={Boolean(errMsg("title"))}
                  onBlur={() => onTouch("title")}
                  onChange={(e) => {
                    const nextTitle = e.target.value;
                    const updates: Record<string, unknown> = { title: nextTitle };
                    if (isNew && slugLockedToAuto) {
                      updates.slug = slugifyTitle(nextTitle);
                    }
                    patch(updates);
                  }}
                  className={getInputClass(Boolean(errMsg("title")))}
                />
              </FieldShell>
            </div>

            <div className="sm:col-span-2">
              {renderSlugField("slug", "URL Slug", "/research/")}
            </div>

            <div className="sm:col-span-2">
              <FieldShell
                id="studio-field-subtitle"
                path="subtitle"
                label="Subtitle"
                required
                error={errMsg("subtitle")}
                hint="10–260 characters summarizing the core question."
                rightSlot={
                  <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)] tabular-nums-clean">
                    {subtitle.length}/260
                  </span>
                }
              >
                <input
                  id="studio-field-subtitle"
                  type="text"
                  maxLength={260}
                  value={subtitle}
                  placeholder="Concise framing of the investigation or market analysis."
                  aria-invalid={Boolean(errMsg("subtitle"))}
                  onBlur={() => onTouch("subtitle")}
                  onChange={(e) => patch({ subtitle: e.target.value })}
                  className={getInputClass(Boolean(errMsg("subtitle")))}
                />
              </FieldShell>
            </div>

            <FieldShell id="studio-field-type" path="type" label="Article Type" required error={errMsg("type")}>
              <select
                id="studio-field-type"
                value={asString(record.type) || "Technical Investigation"}
                onChange={(e) => patch({ type: e.target.value })}
                className={getInputClass(Boolean(errMsg("type")))}
              >
                {RESEARCH_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </FieldShell>

            <FieldShell id="studio-field-category" path="category" label="Category" required error={errMsg("category")}>
              <select
                id="studio-field-category"
                value={asString(record.category) || "Research"}
                onChange={(e) => patch({ category: e.target.value })}
                className={getInputClass(Boolean(errMsg("category")))}
              >
                {PROJECT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </FieldShell>

            <FieldShell id="studio-field-publishedAt" path="publishedAt" label="Publication Date" required error={errMsg("publishedAt")}>
              <input
                id="studio-field-publishedAt"
                type="date"
                value={asString(record.publishedAt)}
                onBlur={() => onTouch("publishedAt")}
                onChange={(e) => patch({ publishedAt: e.target.value })}
                className={getInputClass(Boolean(errMsg("publishedAt")))}
              />
            </FieldShell>

            <FieldShell
              id="studio-field-readingTimeMinutes"
              path="readingTimeMinutes"
              label="Reading Time (Minutes)"
              required
              error={errMsg("readingTimeMinutes")}
            >
              <input
                id="studio-field-readingTimeMinutes"
                type="number"
                min={1}
                max={60}
                value={Number(record.readingTimeMinutes ?? 5)}
                onBlur={() => onTouch("readingTimeMinutes")}
                onChange={(e) => patch({ readingTimeMinutes: Number(e.target.value) })}
                className={getInputClass(Boolean(errMsg("readingTimeMinutes")))}
              />
            </FieldShell>

            <FieldShell id="studio-field-visibility" path="publicationStatus" label="Publication Visibility" required error={errMsg("publicationStatus")}>
              <select
                id="studio-field-visibility"
                value={asString(record.publicationStatus) || "draft"}
                onChange={(e) => patch({ publicationStatus: e.target.value })}
                className={getInputClass(Boolean(errMsg("publicationStatus")))}
              >
                {PUBLICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st === "draft" ? "Draft (Private — hidden from public)" : "Published (Live on site)"}
                  </option>
                ))}
              </select>
            </FieldShell>

            <FieldShell
              id="studio-field-relatedProjectSlug"
              path="relatedProjectSlug"
              label="Related Project Slug (Optional)"
            >
              <input
                id="studio-field-relatedProjectSlug"
                type="text"
                value={asString(record.relatedProjectSlug)}
                placeholder="e.g. treasury-guard"
                onChange={(e) => patch({ relatedProjectSlug: e.target.value })}
                className={getInputClass(false)}
              />
            </FieldShell>
          </div>
        </SectionGroup>

        <SectionGroup title="2. Abstract & Body Sections">
          <FieldShell
            id="studio-field-abstract"
            path="abstract"
            label="Abstract"
            required
            error={errMsg("abstract")}
            hint="Minimum 30 characters summarizing findings and methodology."
          >
            <textarea
              id="studio-field-abstract"
              rows={3}
              value={abstract}
              placeholder="Provide a grounded, concise abstract of the technical investigation."
              aria-invalid={Boolean(errMsg("abstract"))}
              onBlur={() => onTouch("abstract")}
              onChange={(e) => patch({ abstract: e.target.value })}
              className={getInputClass(Boolean(errMsg("abstract")))}
            />
          </FieldShell>

          <div className="space-y-4" data-field-path="sections">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] tracking-[0.12em] text-[var(--color-ivory-muted)] uppercase">
                Article Sections <span className="text-[var(--color-brass)]">*</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  patch({
                    sections: [...sections, { heading: "", paragraphs: [""] }],
                  })
                }
                className="inline-flex items-center gap-1 border border-[var(--color-rule-strong)] px-2.5 py-1 font-mono text-[10px] text-[var(--color-ivory-muted)] uppercase hover:border-[var(--color-brass)] hover:text-[var(--color-ivory)]"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Add Section</span>
              </button>
            </div>

            {sections.map((sec, sIdx) => (
              <div
                key={`research-section-${sIdx}`}
                className="space-y-3 border border-[var(--color-rule)] bg-[var(--color-canvas)] p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] text-[var(--color-brass)] uppercase">
                    Section {sIdx + 1}
                  </span>
                  {sections.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        patch({ sections: sections.filter((_, i) => i !== sIdx) })
                      }
                      className="font-mono text-[10px] text-[var(--color-rust)] uppercase hover:underline"
                    >
                      Remove Section
                    </button>
                  ) : null}
                </div>

                <FieldShell
                  id={`studio-sec-heading-${sIdx}`}
                  path={`sections.${sIdx}.heading`}
                  label="Section Heading"
                  required
                  error={errMsg(`sections.${sIdx}.heading`)}
                >
                  <input
                    id={`studio-sec-heading-${sIdx}`}
                    type="text"
                    value={asString(sec.heading)}
                    placeholder="e.g. Methodology & Threat Model"
                    onBlur={() => onTouch(`sections.${sIdx}.heading`)}
                    onChange={(e) => {
                      const next = [...sections];
                      next[sIdx] = { ...sec, heading: e.target.value };
                      patch({ sections: next });
                    }}
                    className={getInputClass(Boolean(errMsg(`sections.${sIdx}.heading`)))}
                  />
                </FieldShell>

                <StringListEditor
                  baseId={`studio-sec-${sIdx}-para`}
                  path={`sections.${sIdx}.paragraphs`}
                  label="Paragraphs"
                  placeholder="Write a grounded technical paragraph (minimum 20 characters)."
                  addLabel="Add Paragraph"
                  required
                  multiline
                  values={asStringArray(sec.paragraphs)}
                  errors={errors}
                  shouldShowError={showErr}
                  onChange={(nextParas) => {
                    const next = [...sections];
                    next[sIdx] = { ...sec, paragraphs: nextParas };
                    patch({ sections: next });
                  }}
                  onTouch={onTouch}
                />
              </div>
            ))}
          </div>
        </SectionGroup>

        <SectionGroup
          title="3. Primary References"
          subtitle="At least one verifiable http:// or https:// reference is required."
        >
          <div className="space-y-3" data-field-path="references">
            {references.map((ref, rIdx) => (
              <div
                key={`research-ref-${rIdx}`}
                className="space-y-3 border border-[var(--color-rule)] bg-[var(--color-canvas)] p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] text-[var(--color-brass)] uppercase">
                    Reference {rIdx + 1}
                  </span>
                  {references.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        patch({ references: references.filter((_, i) => i !== rIdx) })
                      }
                      className="font-mono text-[10px] text-[var(--color-rust)] uppercase hover:underline"
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FieldShell
                    id={`studio-ref-label-${rIdx}`}
                    path={`references.${rIdx}.label`}
                    label="Reference Label"
                    required
                    error={errMsg(`references.${rIdx}.label`)}
                  >
                    <input
                      id={`studio-ref-label-${rIdx}`}
                      type="text"
                      value={asString(ref.label)}
                      placeholder="e.g. RFC 6749 OAuth 2.0 Specification"
                      onBlur={() => onTouch(`references.${rIdx}.label`)}
                      onChange={(e) => {
                        const next = [...references];
                        next[rIdx] = { ...ref, label: e.target.value };
                        patch({ references: next });
                      }}
                      className={getInputClass(Boolean(errMsg(`references.${rIdx}.label`)))}
                    />
                  </FieldShell>

                  <FieldShell
                    id={`studio-ref-url-${rIdx}`}
                    path={`references.${rIdx}.url`}
                    label="Reference URL"
                    required
                    error={errMsg(`references.${rIdx}.url`)}
                  >
                    <input
                      id={`studio-ref-url-${rIdx}`}
                      type="url"
                      value={asString(ref.url)}
                      placeholder="https://..."
                      onBlur={() => onTouch(`references.${rIdx}.url`)}
                      onChange={(e) => {
                        const next = [...references];
                        next[rIdx] = { ...ref, url: e.target.value };
                        patch({ references: next });
                      }}
                      className={getInputClass(Boolean(errMsg(`references.${rIdx}.url`)))}
                    />
                  </FieldShell>

                  <div className="sm:col-span-2">
                    <FieldShell
                      id={`studio-ref-note-${rIdx}`}
                      path={`references.${rIdx}.note`}
                      label="Relevance Note"
                      required
                      error={errMsg(`references.${rIdx}.note`)}
                    >
                      <input
                        id={`studio-ref-note-${rIdx}`}
                        type="text"
                        value={asString(ref.note)}
                        placeholder="Describe how this primary source supports the investigation."
                        onBlur={() => onTouch(`references.${rIdx}.note`)}
                        onChange={(e) => {
                          const next = [...references];
                          next[rIdx] = { ...ref, note: e.target.value };
                          patch({ references: next });
                        }}
                        className={getInputClass(Boolean(errMsg(`references.${rIdx}.note`)))}
                      />
                    </FieldShell>
                  </div>
                </div>
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                patch({
                  references: [...references, { label: "", url: "", note: "" }],
                })
              }
              className="inline-flex items-center gap-1.5 border border-[var(--color-rule-strong)] px-3 py-1.5 font-mono text-[11px] text-[var(--color-ivory-muted)] uppercase hover:border-[var(--color-brass)] hover:text-[var(--color-ivory)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Reference</span>
            </button>
          </div>
        </SectionGroup>
      </div>
    );
  }

  // PROJECTS STRUCTURED FORM
  const name = asString(record.name);
  const tagline = asString(record.tagline);
  const summary = asString(record.summary);
  const selectedCategories = Array.isArray(record.categories)
    ? (record.categories as string[])
    : [];
  const architecture =
    record.architecture && typeof record.architecture === "object"
      ? (record.architecture as Record<string, unknown>)
      : { overview: "", layers: [] };
  const archLayers = asObjectArray(architecture.layers);
  const technologies = asObjectArray(record.technologies);
  const timeline = asObjectArray(record.timeline);
  const verification =
    record.verification && typeof record.verification === "object"
      ? (record.verification as Record<string, unknown>)
      : { summary: "", items: [] };
  const verificationItems = asObjectArray(verification.items);
  const links =
    record.links && typeof record.links === "object"
      ? (record.links as Record<string, unknown>)
      : {};
  const competition =
    record.competition && typeof record.competition === "object"
      ? (record.competition as Record<string, unknown>)
      : {};

  return (
    <div className="space-y-5">
      <SectionGroup
        title="1. Project Identity & Status"
        subtitle="Core portfolio listing details, slug, categories, and publication state."
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <FieldShell
              id="studio-field-name"
              path="name"
              label="Project Name"
              required
              error={errMsg("name")}
              hint="2–120 characters. Automatically generates the URL slug below."
              rightSlot={
                <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)] tabular-nums-clean">
                  {name.length}/120
                </span>
              }
            >
              <input
                ref={primaryTitleRef}
                id="studio-field-name"
                type="text"
                maxLength={120}
                value={name}
                placeholder="e.g. VELO"
                aria-invalid={Boolean(errMsg("name"))}
                onBlur={() => onTouch("name")}
                onChange={(e) => {
                  const nextName = e.target.value;
                  const updates: Record<string, unknown> = { name: nextName };
                  if (isNew && slugLockedToAuto) {
                    updates.slug = slugifyTitle(nextName);
                  }
                  patch(updates);
                }}
                className={getInputClass(Boolean(errMsg("name")))}
              />
            </FieldShell>
          </div>

          <div className="sm:col-span-2">
            {renderSlugField("slug", "URL Slug", "/projects/")}
          </div>

          <div className="sm:col-span-2">
            <FieldShell
              id="studio-field-tagline"
              path="tagline"
              label="Tagline"
              required
              error={errMsg("tagline")}
              rightSlot={
                <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)] tabular-nums-clean">
                  {tagline.length}/160
                </span>
              }
            >
              <input
                id="studio-field-tagline"
                type="text"
                maxLength={160}
                value={tagline}
                placeholder="Clear, verifiable one-line positioning statement."
                aria-invalid={Boolean(errMsg("tagline"))}
                onBlur={() => onTouch("tagline")}
                onChange={(e) => patch({ tagline: e.target.value })}
                className={getInputClass(Boolean(errMsg("tagline")))}
              />
            </FieldShell>
          </div>

          <div className="sm:col-span-2">
            <FieldShell
              id="studio-field-summary"
              path="summary"
              label="Summary"
              required
              error={errMsg("summary")}
              hint="20–420 characters shown on portfolio cards and case-study intro."
              rightSlot={
                <span className="font-mono text-[10px] text-[var(--color-ivory-subtle)] tabular-nums-clean">
                  {summary.length}/420
                </span>
              }
            >
              <textarea
                id="studio-field-summary"
                rows={3}
                maxLength={420}
                value={summary}
                placeholder="Concise, factual summary of what this product actually builds and verifies."
                aria-invalid={Boolean(errMsg("summary"))}
                onBlur={() => onTouch("summary")}
                onChange={(e) => patch({ summary: e.target.value })}
                className={getInputClass(Boolean(errMsg("summary")))}
              />
            </FieldShell>
          </div>

          <div className="sm:col-span-2" data-field-path="categories">
            <span className="block font-mono text-[11px] tracking-[0.12em] text-[var(--color-ivory-muted)] uppercase">
              Categories <span className="text-[var(--color-brass)]">*</span>
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {PROJECT_CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      onTouch("categories");
                      const next = active
                        ? selectedCategories.filter((c) => c !== cat)
                        : [...selectedCategories, cat];
                      patch({ categories: next });
                    }}
                    className={`border px-3 py-1.5 font-mono text-xs transition-colors ${
                      active
                        ? "border-[var(--color-brass)] bg-[color:rgba(212,163,106,0.16)] text-[var(--color-ivory)]"
                        : "border-[var(--color-rule)] text-[var(--color-ivory-muted)] hover:border-[var(--color-rule-strong)]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
            {errMsg("categories") ? (
              <p role="alert" className="mt-1.5 text-xs text-[var(--color-rust)]">
                {errMsg("categories")}
              </p>
            ) : null}
          </div>

          <FieldShell id="studio-field-status" path="status" label="Project Status" required error={errMsg("status")}>
            <select
              id="studio-field-status"
              value={asString(record.status) || "In Development"}
              onChange={(e) => patch({ status: e.target.value })}
              className={getInputClass(Boolean(errMsg("status")))}
            >
              {PROJECT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </FieldShell>

          <FieldShell
            id="studio-field-statusDetail"
            path="statusDetail"
            label="Status Detail"
            required
            error={errMsg("statusDetail")}
          >
            <input
              id="studio-field-statusDetail"
              type="text"
              maxLength={120}
              value={asString(record.statusDetail)}
              placeholder="e.g. Sandbox MVP verified (Milestones 0–5)"
              onBlur={() => onTouch("statusDetail")}
              onChange={(e) => patch({ statusDetail: e.target.value })}
              className={getInputClass(Boolean(errMsg("statusDetail")))}
            />
          </FieldShell>

          <FieldShell id="studio-field-classification" path="classification" label="Classification (Optional)">
            <select
              id="studio-field-classification"
              value={asString(record.classification)}
              onChange={(e) => patch({ classification: e.target.value })}
              className={getInputClass(false)}
            >
              <option value="">None</option>
              {PROJECT_CLASSIFICATIONS.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </FieldShell>

          <FieldShell id="studio-field-releaseDate" path="releaseDate" label="Release / Milestone Date" required error={errMsg("releaseDate")}>
            <input
              id="studio-field-releaseDate"
              type="date"
              value={asString(record.releaseDate)}
              onBlur={() => onTouch("releaseDate")}
              onChange={(e) => patch({ releaseDate: e.target.value })}
              className={getInputClass(Boolean(errMsg("releaseDate")))}
            />
          </FieldShell>

          <FieldShell id="studio-field-visibility" path="publicationStatus" label="Publication Visibility" required error={errMsg("publicationStatus")}>
            <select
              id="studio-field-visibility"
              value={asString(record.publicationStatus) || "draft"}
              onChange={(e) => patch({ publicationStatus: e.target.value })}
              className={getInputClass(Boolean(errMsg("publicationStatus")))}
            >
              {PUBLICATION_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st === "draft" ? "Draft (Private — hidden from public)" : "Published (Live on site)"}
                </option>
              ))}
            </select>
          </FieldShell>

          <div className="flex items-center pt-5">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[var(--color-ivory)]">
              <input
                type="checkbox"
                checked={Boolean(record.featured)}
                onChange={(e) => patch({ featured: e.target.checked })}
                className="h-4 w-4 accent-[var(--color-brass)]"
              />
              <span>Featured on homepage & top of portfolio</span>
            </label>
          </div>
        </div>
      </SectionGroup>

      <SectionGroup title="2. Problem, Users & Scope Boundary">
        <FieldShell
          id="studio-field-problem"
          path="problem"
          label="Problem Statement"
          required
          error={errMsg("problem")}
          hint="Minimum 30 characters describing the concrete problem."
        >
          <textarea
            id="studio-field-problem"
            rows={3}
            value={asString(record.problem)}
            placeholder="Describe the concrete operational or engineering problem."
            onBlur={() => onTouch("problem")}
            onChange={(e) => patch({ problem: e.target.value })}
            className={getInputClass(Boolean(errMsg("problem")))}
          />
        </FieldShell>

        <StringListEditor
          baseId="studio-target-users"
          path="targetUsers"
          label="Target Users"
          placeholder="e.g. Independent treasury operators managing multi-entity cashflows"
          addLabel="Add User Group"
          required
          values={asStringArray(record.targetUsers)}
          errors={errors}
          shouldShowError={showErr}
          onChange={(next) => patch({ targetUsers: next })}
          onTouch={onTouch}
        />

        <StringListEditor
          baseId="studio-solution"
          path="solution"
          label="Solution Mechanisms"
          placeholder="Describe a concrete architectural or product mechanism (min 15 chars)."
          addLabel="Add Mechanism"
          required
          multiline
          values={asStringArray(record.solution)}
          errors={errors}
          shouldShowError={showErr}
          onChange={(next) => patch({ solution: next })}
          onTouch={onTouch}
        />

        <FieldShell
          id="studio-field-sim-notice"
          path="simulationBoundaryNotice"
          label="Simulation / Scope Boundary Notice"
          required
          error={errMsg("simulationBoundaryNotice")}
          hint="Minimum 20 characters clarifying what is verified live vs. simulated."
        >
          <textarea
            id="studio-field-sim-notice"
            rows={2}
            value={asString(record.simulationBoundaryNotice)}
            placeholder="State explicitly what is verified vs. sandboxed or simulated."
            onBlur={() => onTouch("simulationBoundaryNotice")}
            onChange={(e) => patch({ simulationBoundaryNotice: e.target.value })}
            className={getInputClass(Boolean(errMsg("simulationBoundaryNotice")))}
          />
        </FieldShell>
      </SectionGroup>

      <SectionGroup title="3. Architecture & Technologies">
        <FieldShell
          id="studio-field-arch-overview"
          path="architecture.overview"
          label="Architecture Overview"
          required
          error={errMsg("architecture.overview")}
          hint="Minimum 20 characters summarizing system layers and trust boundaries."
        >
          <textarea
            id="studio-field-arch-overview"
            rows={2}
            value={asString(architecture.overview)}
            placeholder="Summarize the system architecture and isolation boundaries."
            onBlur={() => onTouch("architecture.overview")}
            onChange={(e) =>
              patch({ architecture: { ...architecture, overview: e.target.value } })
            }
            className={getInputClass(Boolean(errMsg("architecture.overview")))}
          />
        </FieldShell>

        <div className="space-y-3" data-field-path="architecture.layers">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] tracking-[0.12em] text-[var(--color-ivory-muted)] uppercase">
              Architecture Layers <span className="text-[var(--color-brass)]">*</span>
            </span>
            <button
              type="button"
              onClick={() =>
                patch({
                  architecture: {
                    ...architecture,
                    layers: [
                      ...archLayers,
                      {
                        layer: `${archLayers.length + 1}. Layer Name`,
                        components: [""],
                        boundaryNote: "",
                      },
                    ],
                  },
                })
              }
              className="inline-flex items-center gap-1 border border-[var(--color-rule-strong)] px-2.5 py-1 font-mono text-[10px] text-[var(--color-ivory-muted)] uppercase hover:border-[var(--color-brass)] hover:text-[var(--color-ivory)]"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              <span>Add Layer</span>
            </button>
          </div>

          {archLayers.map((layer, lIdx) => (
            <div
              key={`arch-layer-${lIdx}`}
              className="space-y-3 border border-[var(--color-rule)] bg-[var(--color-canvas)] p-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] text-[var(--color-brass)] uppercase">
                  Layer {lIdx + 1}
                </span>
                {archLayers.length > 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      patch({
                        architecture: {
                          ...architecture,
                          layers: archLayers.filter((_, i) => i !== lIdx),
                        },
                      })
                    }
                    className="font-mono text-[10px] text-[var(--color-rust)] uppercase hover:underline"
                  >
                    Remove
                  </button>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <FieldShell
                  id={`studio-layer-name-${lIdx}`}
                  path={`architecture.layers.${lIdx}.layer`}
                  label="Layer Name"
                  required
                  error={errMsg(`architecture.layers.${lIdx}.layer`)}
                >
                  <input
                    id={`studio-layer-name-${lIdx}`}
                    type="text"
                    value={asString(layer.layer)}
                    placeholder="e.g. 1. API & Auth Boundary"
                    onBlur={() => onTouch(`architecture.layers.${lIdx}.layer`)}
                    onChange={(e) => {
                      const next = [...archLayers];
                      next[lIdx] = { ...layer, layer: e.target.value };
                      patch({ architecture: { ...architecture, layers: next } });
                    }}
                    className={getInputClass(Boolean(errMsg(`architecture.layers.${lIdx}.layer`)))}
                  />
                </FieldShell>

                <FieldShell
                  id={`studio-layer-note-${lIdx}`}
                  path={`architecture.layers.${lIdx}.boundaryNote`}
                  label="Trust / Boundary Note"
                  required
                  error={errMsg(`architecture.layers.${lIdx}.boundaryNote`)}
                >
                  <input
                    id={`studio-layer-note-${lIdx}`}
                    type="text"
                    value={asString(layer.boundaryNote)}
                    placeholder="Document security or data isolation guarantees."
                    onBlur={() => onTouch(`architecture.layers.${lIdx}.boundaryNote`)}
                    onChange={(e) => {
                      const next = [...archLayers];
                      next[lIdx] = { ...layer, boundaryNote: e.target.value };
                      patch({ architecture: { ...architecture, layers: next } });
                    }}
                    className={getInputClass(
                      Boolean(errMsg(`architecture.layers.${lIdx}.boundaryNote`))
                    )}
                  />
                </FieldShell>
              </div>

              <StringListEditor
                baseId={`studio-layer-comp-${lIdx}`}
                path={`architecture.layers.${lIdx}.components`}
                label="Components"
                placeholder="e.g. Request validator & rate limiter"
                addLabel="Add Component"
                required
                values={asStringArray(layer.components)}
                errors={errors}
                shouldShowError={showErr}
                onChange={(nextComps) => {
                  const next = [...archLayers];
                  next[lIdx] = { ...layer, components: nextComps };
                  patch({ architecture: { ...architecture, layers: next } });
                }}
                onTouch={onTouch}
              />
            </div>
          ))}
        </div>

        <div className="space-y-3" data-field-path="technologies">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] tracking-[0.12em] text-[var(--color-ivory-muted)] uppercase">
              Technologies <span className="text-[var(--color-brass)]">*</span>
            </span>
            <button
              type="button"
              onClick={() =>
                patch({ technologies: [...technologies, { name: "", role: "" }] })
              }
              className="inline-flex items-center gap-1 border border-[var(--color-rule-strong)] px-2.5 py-1 font-mono text-[10px] text-[var(--color-ivory-muted)] uppercase hover:border-[var(--color-brass)] hover:text-[var(--color-ivory)]"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              <span>Add Technology</span>
            </button>
          </div>
          {technologies.map((tech, idx) => (
            <div
              key={`proj-tech-${idx}`}
              className="grid gap-3 border border-[var(--color-rule)] bg-[var(--color-canvas)] p-3 sm:grid-cols-12"
            >
              <div className="sm:col-span-4">
                <FieldShell
                  id={`studio-tech-name-${idx}`}
                  path={`technologies.${idx}.name`}
                  label="Name"
                  required
                  error={errMsg(`technologies.${idx}.name`)}
                >
                  <input
                    id={`studio-tech-name-${idx}`}
                    type="text"
                    value={asString(tech.name)}
                    placeholder="e.g. PostgreSQL"
                    onBlur={() => onTouch(`technologies.${idx}.name`)}
                    onChange={(e) => {
                      const next = [...technologies];
                      next[idx] = { ...tech, name: e.target.value };
                      patch({ technologies: next });
                    }}
                    className={getInputClass(Boolean(errMsg(`technologies.${idx}.name`)))}
                  />
                </FieldShell>
              </div>
              <div className="sm:col-span-7">
                <FieldShell
                  id={`studio-tech-role-${idx}`}
                  path={`technologies.${idx}.role`}
                  label="Role"
                  required
                  error={errMsg(`technologies.${idx}.role`)}
                >
                  <input
                    id={`studio-tech-role-${idx}`}
                    type="text"
                    value={asString(tech.role)}
                    placeholder="e.g. Transactional ledger and audit storage"
                    onBlur={() => onTouch(`technologies.${idx}.role`)}
                    onChange={(e) => {
                      const next = [...technologies];
                      next[idx] = { ...tech, role: e.target.value };
                      patch({ technologies: next });
                    }}
                    className={getInputClass(Boolean(errMsg(`technologies.${idx}.role`)))}
                  />
                </FieldShell>
              </div>
              <div className="flex items-end justify-end sm:col-span-1">
                {technologies.length > 1 ? (
                  <button
                    type="button"
                    aria-label={`Remove technology ${idx + 1}`}
                    onClick={() =>
                      patch({ technologies: technologies.filter((_, i) => i !== idx) })
                    }
                    className="inline-flex border border-[var(--color-rule)] p-2 text-[var(--color-ivory-subtle)] hover:border-[var(--color-rust)] hover:text-[var(--color-rust)]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </SectionGroup>

      <SectionGroup title="4. Timeline & Verification">
        <div className="space-y-3" data-field-path="timeline">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] tracking-[0.12em] text-[var(--color-ivory-muted)] uppercase">
              Milestones Timeline <span className="text-[var(--color-brass)]">*</span>
            </span>
            <button
              type="button"
              onClick={() =>
                patch({
                  timeline: [
                    ...timeline,
                    { date: asString(record.releaseDate), milestone: "", details: "" },
                  ],
                })
              }
              className="inline-flex items-center gap-1 border border-[var(--color-rule-strong)] px-2.5 py-1 font-mono text-[10px] text-[var(--color-ivory-muted)] uppercase hover:border-[var(--color-brass)] hover:text-[var(--color-ivory)]"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              <span>Add Milestone</span>
            </button>
          </div>
          {timeline.map((item, idx) => (
            <div
              key={`proj-time-${idx}`}
              className="space-y-3 border border-[var(--color-rule)] bg-[var(--color-canvas)] p-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] text-[var(--color-brass)] uppercase">
                  Milestone {idx + 1}
                </span>
                {timeline.length > 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      patch({ timeline: timeline.filter((_, i) => i !== idx) })
                    }
                    className="font-mono text-[10px] text-[var(--color-rust)] uppercase hover:underline"
                  >
                    Remove
                  </button>
                ) : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <FieldShell
                  id={`studio-tl-date-${idx}`}
                  path={`timeline.${idx}.date`}
                  label="Date"
                  required
                  error={errMsg(`timeline.${idx}.date`)}
                >
                  <input
                    id={`studio-tl-date-${idx}`}
                    type="text"
                    value={asString(item.date)}
                    placeholder="2026-12-05"
                    onBlur={() => onTouch(`timeline.${idx}.date`)}
                    onChange={(e) => {
                      const next = [...timeline];
                      next[idx] = { ...item, date: e.target.value };
                      patch({ timeline: next });
                    }}
                    className={getInputClass(Boolean(errMsg(`timeline.${idx}.date`)))}
                  />
                </FieldShell>
                <div className="sm:col-span-2">
                  <FieldShell
                    id={`studio-tl-ms-${idx}`}
                    path={`timeline.${idx}.milestone`}
                    label="Milestone"
                    required
                    error={errMsg(`timeline.${idx}.milestone`)}
                  >
                    <input
                      id={`studio-tl-ms-${idx}`}
                      type="text"
                      value={asString(item.milestone)}
                      placeholder="e.g. Core Sandbox Verification Complete"
                      onBlur={() => onTouch(`timeline.${idx}.milestone`)}
                      onChange={(e) => {
                        const next = [...timeline];
                        next[idx] = { ...item, milestone: e.target.value };
                        patch({ timeline: next });
                      }}
                      className={getInputClass(Boolean(errMsg(`timeline.${idx}.milestone`)))}
                    />
                  </FieldShell>
                </div>
              </div>
              <FieldShell
                id={`studio-tl-details-${idx}`}
                path={`timeline.${idx}.details`}
                label="Details"
                required
                error={errMsg(`timeline.${idx}.details`)}
              >
                <textarea
                  id={`studio-tl-details-${idx}`}
                  rows={2}
                  value={asString(item.details)}
                  placeholder="Describe verified deliverables completed at this milestone (min 10 chars)."
                  onBlur={() => onTouch(`timeline.${idx}.details`)}
                  onChange={(e) => {
                    const next = [...timeline];
                    next[idx] = { ...item, details: e.target.value };
                    patch({ timeline: next });
                  }}
                  className={getInputClass(Boolean(errMsg(`timeline.${idx}.details`)))}
                />
              </FieldShell>
            </div>
          ))}
        </div>

        <FieldShell
          id="studio-field-ver-summary"
          path="verification.summary"
          label="Verification Summary"
          required
          error={errMsg("verification.summary")}
        >
          <textarea
            id="studio-field-ver-summary"
            rows={2}
            value={asString(verification.summary)}
            placeholder="Summarize automated test suites and live verification boundaries (min 15 chars)."
            onBlur={() => onTouch("verification.summary")}
            onChange={(e) =>
              patch({ verification: { ...verification, summary: e.target.value } })
            }
            className={getInputClass(Boolean(errMsg("verification.summary")))}
          />
        </FieldShell>

        <div className="space-y-3" data-field-path="verification.items">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[11px] tracking-[0.12em] text-[var(--color-ivory-muted)] uppercase">
              Verification Items <span className="text-[var(--color-brass)]">*</span>
            </span>
            <button
              type="button"
              onClick={() =>
                patch({
                  verification: {
                    ...verification,
                    items: [
                      ...verificationItems,
                      { boundary: "", evidence: "", status: "pending" },
                    ],
                  },
                })
              }
              className="inline-flex items-center gap-1 border border-[var(--color-rule-strong)] px-2.5 py-1 font-mono text-[10px] text-[var(--color-ivory-muted)] uppercase hover:border-[var(--color-brass)] hover:text-[var(--color-ivory)]"
            >
              <Plus className="h-3 w-3" aria-hidden="true" />
              <span>Add Check</span>
            </button>
          </div>
          {verificationItems.map((item, idx) => (
            <div
              key={`proj-ver-${idx}`}
              className="space-y-3 border border-[var(--color-rule)] bg-[var(--color-canvas)] p-3.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] text-[var(--color-brass)] uppercase">
                  Check {idx + 1}
                </span>
                {verificationItems.length > 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      patch({
                        verification: {
                          ...verification,
                          items: verificationItems.filter((_, i) => i !== idx),
                        },
                      })
                    }
                    className="font-mono text-[10px] text-[var(--color-rust)] uppercase hover:underline"
                  >
                    Remove
                  </button>
                ) : null}
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <FieldShell
                  id={`studio-ver-boundary-${idx}`}
                  path={`verification.items.${idx}.boundary`}
                  label="Boundary"
                  required
                  error={errMsg(`verification.items.${idx}.boundary`)}
                >
                  <input
                    id={`studio-ver-boundary-${idx}`}
                    type="text"
                    value={asString(item.boundary)}
                    placeholder="e.g. Unit & integration suite"
                    onBlur={() => onTouch(`verification.items.${idx}.boundary`)}
                    onChange={(e) => {
                      const next = [...verificationItems];
                      next[idx] = { ...item, boundary: e.target.value };
                      patch({ verification: { ...verification, items: next } });
                    }}
                    className={getInputClass(
                      Boolean(errMsg(`verification.items.${idx}.boundary`))
                    )}
                  />
                </FieldShell>
                <FieldShell
                  id={`studio-ver-status-${idx}`}
                  path={`verification.items.${idx}.status`}
                  label="Status"
                  required
                  error={errMsg(`verification.items.${idx}.status`)}
                >
                  <select
                    id={`studio-ver-status-${idx}`}
                    value={asString(item.status) || "pending"}
                    onChange={(e) => {
                      const next = [...verificationItems];
                      next[idx] = { ...item, status: e.target.value };
                      patch({ verification: { ...verification, items: next } });
                    }}
                    className={getInputClass(
                      Boolean(errMsg(`verification.items.${idx}.status`))
                    )}
                  >
                    {VERIFICATION_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </FieldShell>
                <FieldShell
                  id={`studio-ver-url-${idx}`}
                  path={`verification.items.${idx}.evidenceUrl`}
                  label="Evidence URL (Opt.)"
                  error={errMsg(`verification.items.${idx}.evidenceUrl`)}
                >
                  <input
                    id={`studio-ver-url-${idx}`}
                    type="url"
                    value={asString(item.evidenceUrl)}
                    placeholder="https://..."
                    onBlur={() => onTouch(`verification.items.${idx}.evidenceUrl`)}
                    onChange={(e) => {
                      const next = [...verificationItems];
                      next[idx] = { ...item, evidenceUrl: e.target.value };
                      patch({ verification: { ...verification, items: next } });
                    }}
                    className={getInputClass(
                      Boolean(errMsg(`verification.items.${idx}.evidenceUrl`))
                    )}
                  />
                </FieldShell>
              </div>
              <FieldShell
                id={`studio-ver-evidence-${idx}`}
                path={`verification.items.${idx}.evidence`}
                label="Evidence"
                required
                error={errMsg(`verification.items.${idx}.evidence`)}
              >
                <input
                  id={`studio-ver-evidence-${idx}`}
                  type="text"
                  value={asString(item.evidence)}
                  placeholder="Exact test counts, commit evidence, or measured metrics."
                  onBlur={() => onTouch(`verification.items.${idx}.evidence`)}
                  onChange={(e) => {
                    const next = [...verificationItems];
                    next[idx] = { ...item, evidence: e.target.value };
                    patch({ verification: { ...verification, items: next } });
                  }}
                  className={getInputClass(
                    Boolean(errMsg(`verification.items.${idx}.evidence`))
                  )}
                />
              </FieldShell>
            </div>
          ))}
        </div>
      </SectionGroup>

      <SectionGroup title="5. Limitations, Non-Claims & Roadmap">
        <StringListEditor
          baseId="studio-limitations"
          path="limitations"
          label="Technical Limitations"
          placeholder="Document an honest limitation (min 10 chars)."
          addLabel="Add Limitation"
          required
          values={asStringArray(record.limitations)}
          errors={errors}
          shouldShowError={showErr}
          onChange={(next) => patch({ limitations: next })}
          onTouch={onTouch}
        />

        <StringListEditor
          baseId="studio-non-claims"
          path="nonClaims"
          label="Explicit Non-Claims"
          placeholder="State what this product explicitly does NOT claim (min 10 chars)."
          addLabel="Add Non-Claim"
          required
          values={asStringArray(record.nonClaims)}
          errors={errors}
          shouldShowError={showErr}
          onChange={(next) => patch({ nonClaims: next })}
          onTouch={onTouch}
        />

        <StringListEditor
          baseId="studio-future-plans"
          path="futurePlans"
          label="Future Engineering Plans"
          placeholder="Next concrete engineering milestone (min 10 chars)."
          addLabel="Add Plan"
          required
          values={asStringArray(record.futurePlans)}
          errors={errors}
          shouldShowError={showErr}
          onChange={(next) => patch({ futurePlans: next })}
          onTouch={onTouch}
        />
      </SectionGroup>

      <details className="group border border-[var(--color-rule)] bg-[var(--color-surface)] p-4 sm:p-5">
        <summary className="flex cursor-pointer list-none items-center justify-between font-mono text-[11px] tracking-[0.16em] text-[var(--color-ivory-muted)] uppercase hover:text-[var(--color-ivory)]">
          <span>6. Optional Links, Competition & Media Metadata</span>
          <ChevronDown
            className="h-4 w-4 transition-transform group-open:rotate-180"
            aria-hidden="true"
          />
        </summary>
        <div className="mt-4 space-y-5 border-t border-[var(--color-rule)] pt-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["liveApp", "Live App URL"],
                ["github", "GitHub URL"],
                ["demoVideo", "Demo Video URL"],
                ["announcement", "Announcement URL"],
                ["verificationDoc", "Verification Doc URL"],
              ] as const
            ).map(([key, label]) => (
              <FieldShell
                key={key}
                id={`studio-link-${key}`}
                path={`links.${key}`}
                label={label}
                error={errMsg(`links.${key}`)}
              >
                <input
                  id={`studio-link-${key}`}
                  type="url"
                  value={asString(links[key])}
                  placeholder="https://..."
                  onBlur={() => onTouch(`links.${key}`)}
                  onChange={(e) =>
                    patch({ links: { ...links, [key]: e.target.value } })
                  }
                  className={getInputClass(Boolean(errMsg(`links.${key}`)))}
                />
              </FieldShell>
            ))}

            <FieldShell
              id="studio-link-youtube"
              path="links.youtubeEmbedId"
              label="YouTube Embed ID (11 chars)"
              error={errMsg("links.youtubeEmbedId")}
            >
              <input
                id="studio-link-youtube"
                type="text"
                maxLength={11}
                value={asString(links.youtubeEmbedId)}
                placeholder="dQw4w9WgXcQ"
                onBlur={() => onTouch("links.youtubeEmbedId")}
                onChange={(e) =>
                  patch({ links: { ...links, youtubeEmbedId: e.target.value } })
                }
                className={getInputClass(Boolean(errMsg("links.youtubeEmbedId")))}
              />
            </FieldShell>
          </div>

          <div className="grid gap-4 border-t border-[var(--color-rule)] pt-4 sm:grid-cols-2">
            <FieldShell
              id="studio-comp-name"
              path="competition.name"
              label="Competition / Program Name"
              error={errMsg("competition.name")}
            >
              <input
                id="studio-comp-name"
                type="text"
                value={asString(competition.name)}
                placeholder="Optional hackathon or grant program"
                onBlur={() => onTouch("competition.name")}
                onChange={(e) =>
                  patch({ competition: { ...competition, name: e.target.value } })
                }
                className={getInputClass(Boolean(errMsg("competition.name")))}
              />
            </FieldShell>

            <FieldShell
              id="studio-comp-track"
              path="competition.track"
              label="Competition Track"
              error={errMsg("competition.track")}
            >
              <input
                id="studio-comp-track"
                type="text"
                value={asString(competition.track)}
                placeholder="e.g. Track C — Animation"
                onBlur={() => onTouch("competition.track")}
                onChange={(e) =>
                  patch({ competition: { ...competition, track: e.target.value } })
                }
                className={getInputClass(Boolean(errMsg("competition.track")))}
              />
            </FieldShell>

            <FieldShell
              id="studio-comp-org"
              path="competition.organizer"
              label="Organizer"
              error={errMsg("competition.organizer")}
            >
              <input
                id="studio-comp-org"
                type="text"
                value={asString(competition.organizer)}
                placeholder="Optional organizer"
                onBlur={() => onTouch("competition.organizer")}
                onChange={(e) =>
                  patch({ competition: { ...competition, organizer: e.target.value } })
                }
                className={getInputClass(Boolean(errMsg("competition.organizer")))}
              />
            </FieldShell>

            <FieldShell
              id="studio-comp-result"
              path="competition.resultStatus"
              label="Result / Submission Status"
              error={errMsg("competition.resultStatus")}
            >
              <input
                id="studio-comp-result"
                type="text"
                value={asString(competition.resultStatus)}
                placeholder="e.g. Submission pack ready"
                onBlur={() => onTouch("competition.resultStatus")}
                onChange={(e) =>
                  patch({
                    competition: { ...competition, resultStatus: e.target.value },
                  })
                }
                className={getInputClass(Boolean(errMsg("competition.resultStatus")))}
              />
            </FieldShell>
          </div>

          <p className="text-[11px] text-[var(--color-ivory-subtle)]">
            Screenshots, detailed engineering decision records, and outcome metrics remain fully
            preserved when editing here and can also be edited directly in the{" "}
            <span className="font-mono text-[var(--color-ivory)]">Advanced JSON</span> tab.
          </p>
        </div>
      </details>
    </div>
  );
}

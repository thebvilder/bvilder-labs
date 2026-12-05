import {
  PROJECT_CATEGORIES,
  PROJECT_CLASSIFICATIONS,
  PROJECT_STATUSES,
  PUBLICATION_STATUSES,
} from "./constants";
import type { ContentCollection } from "./content";

export const RESEARCH_TYPES = [
  "Research Article",
  "Technical Investigation",
  "Market Intelligence",
  "Product Discovery",
] as const;

export const EXPERIMENT_STATUSES = [
  "Shipped Prototype",
  "Active Concept",
  "Technical Spike",
  "Archived",
] as const;

export const JOURNAL_TYPES = [
  "Product Launch",
  "Hackathon Submission",
  "Development Update",
  "Research Milestone",
  "Infrastructure",
] as const;

export const VERIFICATION_STATUSES = ["verified", "partial", "pending"] as const;

export const SCREENSHOT_DATA_MODES = [
  "simulated-demo",
  "live-verified",
  "interface-capture",
] as const;

export const COLLECTION_META: Record<
  ContentCollection,
  {
    plural: string;
    singular: string;
    newButtonLabel: string;
    idField: "slug" | "id";
    idLabel: string;
    titleField: "name" | "title";
    titleLabel: string;
  }
> = {
  projects: {
    plural: "Projects",
    singular: "Project",
    newButtonLabel: "New Project",
    idField: "slug",
    idLabel: "URL Slug",
    titleField: "name",
    titleLabel: "Project Name",
  },
  research: {
    plural: "Research",
    singular: "Research Article",
    newButtonLabel: "New Research Article",
    idField: "slug",
    idLabel: "URL Slug",
    titleField: "title",
    titleLabel: "Article Title",
  },
  experiments: {
    plural: "Experiments",
    singular: "Experiment",
    newButtonLabel: "New Experiment",
    idField: "slug",
    idLabel: "URL Slug",
    titleField: "title",
    titleLabel: "Experiment Title",
  },
  journal: {
    plural: "Journal",
    singular: "Journal Entry",
    newButtonLabel: "New Journal Entry",
    idField: "id",
    idLabel: "Entry ID",
    titleField: "title",
    titleLabel: "Milestone Title",
  },
};

export interface ValidationIssue {
  path: string;
  label: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  issues: ValidationIssue[];
}

export interface FieldDiffRow {
  field: string;
  status: "changed" | "added" | "removed";
  previousValue: string;
  currentValue: string;
}

const SLUG_REGEX = /^[a-z0-9-]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;
const SAFE_ASSET_REGEX = /\.(jpg|jpeg|png|webp|avif)$/i;

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Generates a clean, URL-safe lowercase slug from any title or name.
 */
export function slugifyTitle(input: string, maxLength = 72): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, maxLength)
    .replace(/-+$/g, "");
}

/**
 * Generates a chronological journal entry ID (`YYYY-MM-DD-slug`).
 */
export function generateJournalId(title: string, date: string): string {
  const cleanDate = DATE_REGEX.test(date) ? date : getTodayIsoDate();
  const slug = slugifyTitle(title, 56);
  return slug ? `${cleanDate}-${slug}` : cleanDate;
}

export function createDraftTemplate(
  collection: ContentCollection,
  today = getTodayIsoDate()
): Record<string, unknown> {
  if (collection === "projects") {
    return {
      slug: "",
      name: "",
      tagline: "",
      summary: "",
      categories: ["Software"],
      status: "In Development",
      statusDetail: "Active internal build",
      publicationStatus: "draft",
      featured: false,
      releaseDate: today,
      links: {},
      problem: "",
      targetUsers: [""],
      solution: [""],
      simulationBoundaryNotice: "",
      screenshots: [],
      architecture: {
        overview: "",
        layers: [
          {
            layer: "1. Core Layer",
            components: [""],
            boundaryNote: "",
          },
        ],
      },
      technologies: [{ name: "", role: "" }],
      timeline: [
        {
          date: today,
          milestone: "",
          details: "",
        },
      ],
      verification: {
        summary: "",
        items: [
          {
            boundary: "",
            evidence: "",
            status: "pending",
          },
        ],
      },
      limitations: [""],
      nonClaims: [""],
      futurePlans: [""],
    };
  }

  if (collection === "research") {
    return {
      slug: "",
      title: "",
      subtitle: "",
      type: "Technical Investigation",
      category: "Research",
      publishedAt: today,
      readingTimeMinutes: 5,
      publicationStatus: "draft",
      abstract: "",
      sections: [
        {
          heading: "Context",
          paragraphs: [""],
        },
      ],
      references: [
        {
          label: "",
          url: "",
          note: "",
        },
      ],
    };
  }

  if (collection === "experiments") {
    return {
      slug: "",
      title: "",
      summary: "",
      category: "AI",
      status: "Active Concept",
      publicationStatus: "draft",
      date: today,
      hypothesis: "",
      whatWorks: [""],
      honestStatusNote: "",
      technologies: [""],
    };
  }

  return {
    id: "",
    date: today,
    title: "",
    type: "Development Update",
    publicationStatus: "draft",
    summary: "",
    highlights: [""],
    links: [],
  };
}

export function cloneRecord<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function cleanOptionalString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function cleanStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === "string" ? item.trim() : "")).filter(Boolean);
}

/**
 * Strips blank optional strings/objects so server-side Zod validation receives
 * clean payloads without false URL/regex failures on untouched optional fields.
 */
export function normalizeRecordForSave(
  collection: ContentCollection,
  raw: Record<string, unknown>
): Record<string, unknown> {
  const copy = cloneRecord(raw);

  if (collection === "experiments") {
    const demoUrl = cleanOptionalString(copy.demoUrl);
    const repoUrl = cleanOptionalString(copy.repoUrl);
    const relatedProjectSlug = cleanOptionalString(copy.relatedProjectSlug);
    if (demoUrl) copy.demoUrl = demoUrl;
    else delete copy.demoUrl;
    if (repoUrl) copy.repoUrl = repoUrl;
    else delete copy.repoUrl;
    if (relatedProjectSlug) copy.relatedProjectSlug = relatedProjectSlug;
    else delete copy.relatedProjectSlug;

    copy.slug = typeof copy.slug === "string" ? copy.slug.trim() : "";
    copy.title = typeof copy.title === "string" ? copy.title.trim() : "";
    copy.summary = typeof copy.summary === "string" ? copy.summary.trim() : "";
    copy.hypothesis = typeof copy.hypothesis === "string" ? copy.hypothesis.trim() : "";
    copy.honestStatusNote =
      typeof copy.honestStatusNote === "string" ? copy.honestStatusNote.trim() : "";
    copy.whatWorks = cleanStringList(copy.whatWorks);
    copy.technologies = cleanStringList(copy.technologies);
    return copy;
  }

  if (collection === "journal") {
    copy.id = typeof copy.id === "string" ? copy.id.trim() : "";
    copy.title = typeof copy.title === "string" ? copy.title.trim() : "";
    copy.summary = typeof copy.summary === "string" ? copy.summary.trim() : "";
    copy.highlights = cleanStringList(copy.highlights);
    if (Array.isArray(copy.links)) {
      copy.links = copy.links
        .map((link) => {
          const l = (link && typeof link === "object" ? link : {}) as Record<string, unknown>;
          return {
            label: typeof l.label === "string" ? l.label.trim() : "",
            url: typeof l.url === "string" ? l.url.trim() : "",
          };
        })
        .filter((l) => l.label.length > 0 || l.url.length > 0);
    } else {
      copy.links = [];
    }
    return copy;
  }

  if (collection === "research") {
    copy.slug = typeof copy.slug === "string" ? copy.slug.trim() : "";
    copy.title = typeof copy.title === "string" ? copy.title.trim() : "";
    copy.subtitle = typeof copy.subtitle === "string" ? copy.subtitle.trim() : "";
    copy.abstract = typeof copy.abstract === "string" ? copy.abstract.trim() : "";
    copy.readingTimeMinutes = Number(copy.readingTimeMinutes);
    const related = cleanOptionalString(copy.relatedProjectSlug);
    if (related) copy.relatedProjectSlug = related;
    else delete copy.relatedProjectSlug;

    if (Array.isArray(copy.sections)) {
      copy.sections = copy.sections.map((sec) => {
        const s = (sec && typeof sec === "object" ? sec : {}) as Record<string, unknown>;
        return {
          heading: typeof s.heading === "string" ? s.heading.trim() : "",
          paragraphs: cleanStringList(s.paragraphs),
        };
      });
    }
    if (Array.isArray(copy.references)) {
      copy.references = copy.references.map((ref) => {
        const r = (ref && typeof ref === "object" ? ref : {}) as Record<string, unknown>;
        return {
          label: typeof r.label === "string" ? r.label.trim() : "",
          url: typeof r.url === "string" ? r.url.trim() : "",
          note: typeof r.note === "string" ? r.note.trim() : "",
        };
      });
    }
    return copy;
  }

  // projects
  copy.slug = typeof copy.slug === "string" ? copy.slug.trim() : "";
  copy.name = typeof copy.name === "string" ? copy.name.trim() : "";
  copy.tagline = typeof copy.tagline === "string" ? copy.tagline.trim() : "";
  copy.summary = typeof copy.summary === "string" ? copy.summary.trim() : "";
  copy.statusDetail = typeof copy.statusDetail === "string" ? copy.statusDetail.trim() : "";
  copy.problem = typeof copy.problem === "string" ? copy.problem.trim() : "";
  copy.simulationBoundaryNotice =
    typeof copy.simulationBoundaryNotice === "string"
      ? copy.simulationBoundaryNotice.trim()
      : "";
  copy.featured = Boolean(copy.featured);

  const classification = cleanOptionalString(copy.classification);
  if (classification) copy.classification = classification;
  else delete copy.classification;

  const distributionStrategy = cleanOptionalString(copy.distributionStrategy);
  if (distributionStrategy) copy.distributionStrategy = distributionStrategy;
  else delete copy.distributionStrategy;

  const linksObj =
    copy.links && typeof copy.links === "object"
      ? (copy.links as Record<string, unknown>)
      : {};
  const cleanedLinks: Record<string, string> = {};
  for (const key of [
    "liveApp",
    "github",
    "demoVideo",
    "youtubeEmbedId",
    "announcement",
    "verificationDoc",
  ]) {
    const val = cleanOptionalString(linksObj[key]);
    if (val) cleanedLinks[key] = val;
  }
  copy.links = cleanedLinks;

  if (copy.competition && typeof copy.competition === "object") {
    const comp = copy.competition as Record<string, unknown>;
    const name = cleanOptionalString(comp.name);
    const organizer = cleanOptionalString(comp.organizer);
    const track = cleanOptionalString(comp.track);
    const submissionDate = cleanOptionalString(comp.submissionDate);
    const resultStatus = cleanOptionalString(comp.resultStatus);
    if (!name && !organizer && !track && !submissionDate && !resultStatus) {
      delete copy.competition;
    } else {
      const nextComp: Record<string, string> = {};
      if (name) nextComp.name = name;
      if (organizer) nextComp.organizer = organizer;
      if (track) nextComp.track = track;
      if (submissionDate) nextComp.submissionDate = submissionDate;
      if (resultStatus) nextComp.resultStatus = resultStatus;
      copy.competition = nextComp;
    }
  }

  copy.targetUsers = cleanStringList(copy.targetUsers);
  copy.solution = cleanStringList(copy.solution);
  copy.limitations = cleanStringList(copy.limitations);
  copy.nonClaims = cleanStringList(copy.nonClaims);
  copy.futurePlans = cleanStringList(copy.futurePlans);

  if (Array.isArray(copy.challengesAndLessons)) {
    const cleaned = cleanStringList(copy.challengesAndLessons);
    if (cleaned.length > 0) copy.challengesAndLessons = cleaned;
    else delete copy.challengesAndLessons;
  }

  if (copy.architecture && typeof copy.architecture === "object") {
    const arch = copy.architecture as Record<string, unknown>;
    copy.architecture = {
      overview: typeof arch.overview === "string" ? arch.overview.trim() : "",
      layers: Array.isArray(arch.layers)
        ? arch.layers.map((layer) => {
            const l = (layer && typeof layer === "object" ? layer : {}) as Record<
              string,
              unknown
            >;
            return {
              layer: typeof l.layer === "string" ? l.layer.trim() : "",
              components: cleanStringList(l.components),
              boundaryNote: typeof l.boundaryNote === "string" ? l.boundaryNote.trim() : "",
            };
          })
        : [],
    };
  }

  if (Array.isArray(copy.technologies)) {
    copy.technologies = copy.technologies.map((tech) => {
      const t = (tech && typeof tech === "object" ? tech : {}) as Record<string, unknown>;
      return {
        name: typeof t.name === "string" ? t.name.trim() : "",
        role: typeof t.role === "string" ? t.role.trim() : "",
      };
    });
  }

  if (Array.isArray(copy.timeline)) {
    copy.timeline = copy.timeline.map((item) => {
      const t = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
      return {
        date: typeof t.date === "string" ? t.date.trim() : "",
        milestone: typeof t.milestone === "string" ? t.milestone.trim() : "",
        details: typeof t.details === "string" ? t.details.trim() : "",
      };
    });
  }

  if (copy.verification && typeof copy.verification === "object") {
    const ver = copy.verification as Record<string, unknown>;
    copy.verification = {
      summary: typeof ver.summary === "string" ? ver.summary.trim() : "",
      items: Array.isArray(ver.items)
        ? ver.items.map((item) => {
            const v = (item && typeof item === "object" ? item : {}) as Record<
              string,
              unknown
            >;
            const evidenceUrl = cleanOptionalString(v.evidenceUrl);
            const normalizedItem: Record<string, unknown> = {
              boundary: typeof v.boundary === "string" ? v.boundary.trim() : "",
              evidence: typeof v.evidence === "string" ? v.evidence.trim() : "",
              status: typeof v.status === "string" ? v.status : "pending",
            };
            if (evidenceUrl) normalizedItem.evidenceUrl = evidenceUrl;
            return normalizedItem;
          })
        : [],
    };
  }

  if (!Array.isArray(copy.screenshots)) {
    copy.screenshots = [];
  }

  if (Array.isArray(copy.engineeringDecisions)) {
    const cleaned = copy.engineeringDecisions
      .map((item) => {
        const d = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
        return {
          decision: typeof d.decision === "string" ? d.decision.trim() : "",
          rationale: typeof d.rationale === "string" ? d.rationale.trim() : "",
        };
      })
      .filter((d) => d.decision.length > 0 || d.rationale.length > 0);
    if (cleaned.length > 0) copy.engineeringDecisions = cleaned;
    else delete copy.engineeringDecisions;
  }

  if (Array.isArray(copy.outcomesAndMetrics)) {
    const cleaned = copy.outcomesAndMetrics
      .map((item) => {
        const m = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
        return {
          label: typeof m.label === "string" ? m.label.trim() : "",
          value: typeof m.value === "string" ? m.value.trim() : "",
          note: typeof m.note === "string" ? m.note.trim() : "",
        };
      })
      .filter((m) => m.label.length > 0 || m.value.length > 0 || m.note.length > 0);
    if (cleaned.length > 0) copy.outcomesAndMetrics = cleaned;
    else delete copy.outcomesAndMetrics;
  }

  return copy;
}

function isSafeHttpUrl(value: unknown): boolean {
  if (typeof value !== "string" || value.trim().length === 0) return false;
  if (!value.startsWith("https://") && !value.startsWith("http://")) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isSafeAssetPath(value: unknown): boolean {
  return (
    typeof value === "string" &&
    value.startsWith("/images/") &&
    !value.includes("..") &&
    SAFE_ASSET_REGEX.test(value)
  );
}

/**
 * Pure zero-dependency client-side validation mirroring `src/lib/content-schema.ts`.
 * Keeps Zod strictly out of browser bundles while providing immediate inline feedback.
 */
export function validateContentRecord(
  collection: ContentCollection,
  raw: Record<string, unknown>
): ValidationResult {
  const item = normalizeRecordForSave(collection, raw);
  const errors: Record<string, string> = {};
  const issues: ValidationIssue[] = [];

  const fail = (path: string, label: string, message: string) => {
    if (!errors[path]) {
      errors[path] = message;
    }
    issues.push({ path, label, message });
  };

  const checkString = (
    path: string,
    label: string,
    val: unknown,
    min: number,
    max?: number
  ) => {
    if (typeof val !== "string" || val.trim().length < min) {
      fail(
        path,
        label,
        min === 1
          ? `${label} is required.`
          : `${label} must be at least ${min} characters.`
      );
      return;
    }
    if (max !== undefined && val.trim().length > max) {
      fail(path, label, `${label} must be ${max} characters or fewer.`);
    }
  };

  const checkEnum = (
    path: string,
    label: string,
    val: unknown,
    allowed: readonly string[]
  ) => {
    if (typeof val !== "string" || !allowed.includes(val)) {
      fail(path, label, `${label} must be one of: ${allowed.join(", ")}.`);
    }
  };

  const checkDate = (path: string, label: string, val: unknown) => {
    if (typeof val !== "string" || !DATE_REGEX.test(val)) {
      fail(path, label, `${label} must use YYYY-MM-DD format.`);
    }
  };

  const checkSlug = (path: string, label: string, val: unknown) => {
    if (typeof val !== "string" || val.trim().length === 0) {
      fail(path, label, `${label} is required.`);
    } else if (!SLUG_REGEX.test(val)) {
      fail(
        path,
        label,
        `${label} may only contain lowercase letters, numbers, and hyphens.`
      );
    }
  };

  const checkStringList = (
    path: string,
    label: string,
    val: unknown,
    minItemLen: number
  ) => {
    if (!Array.isArray(val) || val.length === 0) {
      fail(path, label, `Add at least one ${label.toLowerCase()} entry.`);
      return;
    }
    val.forEach((entry, idx) => {
      if (typeof entry !== "string" || entry.trim().length < minItemLen) {
        fail(
          `${path}.${idx}`,
          `${label} #${idx + 1}`,
          `Entry #${idx + 1} must be at least ${minItemLen} characters.`
        );
        if (!errors[path]) {
          errors[path] = `Each entry must be at least ${minItemLen} characters.`;
        }
      }
    });
  };

  checkEnum("publicationStatus", "Visibility", item.publicationStatus, PUBLICATION_STATUSES);

  if (collection === "experiments") {
    checkSlug("slug", "URL Slug", item.slug);
    checkString("title", "Experiment Title", item.title, 4, 140);
    checkString("summary", "Summary", item.summary, 20, 360);
    checkEnum("category", "Category", item.category, PROJECT_CATEGORIES);
    checkEnum("status", "Experiment Status", item.status, EXPERIMENT_STATUSES);
    checkDate("date", "Date", item.date);
    checkString("hypothesis", "Hypothesis", item.hypothesis, 15);
    checkStringList("whatWorks", "What Works", item.whatWorks, 8);
    checkString("honestStatusNote", "Honest Status Note", item.honestStatusNote, 15);
    checkStringList("technologies", "Technologies", item.technologies, 1);
    if (item.demoUrl !== undefined && !isSafeHttpUrl(item.demoUrl)) {
      fail("demoUrl", "Demo URL", "Demo URL must be a valid http:// or https:// URL.");
    }
    if (item.repoUrl !== undefined && !isSafeHttpUrl(item.repoUrl)) {
      fail(
        "repoUrl",
        "Repository URL",
        "Repository URL must be a valid http:// or https:// URL."
      );
    }
  } else if (collection === "journal") {
    checkSlug("id", "Entry ID", item.id);
    checkDate("date", "Date", item.date);
    checkString("title", "Milestone Title", item.title, 5, 160);
    checkEnum("type", "Entry Type", item.type, JOURNAL_TYPES);
    checkString("summary", "Summary", item.summary, 20);
    checkStringList("highlights", "Highlights", item.highlights, 5);
    if (Array.isArray(item.links)) {
      item.links.forEach((link, idx) => {
        const l = (link && typeof link === "object" ? link : {}) as Record<string, unknown>;
        checkString(`links.${idx}.label`, `Link #${idx + 1} Label`, l.label, 2);
        checkString(`links.${idx}.url`, `Link #${idx + 1} URL`, l.url, 1);
      });
    }
  } else if (collection === "research") {
    checkSlug("slug", "URL Slug", item.slug);
    checkString("title", "Article Title", item.title, 5, 180);
    checkString("subtitle", "Subtitle", item.subtitle, 10, 260);
    checkEnum("type", "Article Type", item.type, RESEARCH_TYPES);
    checkEnum("category", "Category", item.category, PROJECT_CATEGORIES);
    checkDate("publishedAt", "Published Date", item.publishedAt);
    const rt = Number(item.readingTimeMinutes);
    if (!Number.isInteger(rt) || rt < 1 || rt > 60) {
      fail(
        "readingTimeMinutes",
        "Reading Time",
        "Reading time must be a whole number between 1 and 60 minutes."
      );
    }
    checkString("abstract", "Abstract", item.abstract, 30);

    if (!Array.isArray(item.sections) || item.sections.length === 0) {
      fail("sections", "Article Sections", "Add at least one section.");
    } else {
      item.sections.forEach((sec, idx) => {
        const s = (sec && typeof sec === "object" ? sec : {}) as Record<string, unknown>;
        checkString(`sections.${idx}.heading`, `Section #${idx + 1} Heading`, s.heading, 3);
        checkStringList(
          `sections.${idx}.paragraphs`,
          `Section #${idx + 1} Paragraphs`,
          s.paragraphs,
          20
        );
      });
    }

    if (!Array.isArray(item.references) || item.references.length === 0) {
      fail("references", "References", "Add at least one primary reference.");
    } else {
      item.references.forEach((ref, idx) => {
        const r = (ref && typeof ref === "object" ? ref : {}) as Record<string, unknown>;
        checkString(`references.${idx}.label`, `Reference #${idx + 1} Label`, r.label, 3);
        if (!isSafeHttpUrl(r.url)) {
          fail(
            `references.${idx}.url`,
            `Reference #${idx + 1} URL`,
            "Reference URL must be a valid http:// or https:// URL."
          );
        }
        checkString(`references.${idx}.note`, `Reference #${idx + 1} Note`, r.note, 3);
      });
    }
  } else {
    // projects
    checkSlug("slug", "URL Slug", item.slug);
    checkString("name", "Project Name", item.name, 2, 120);
    checkString("tagline", "Tagline", item.tagline, 4, 160);
    checkString("summary", "Summary", item.summary, 20, 420);
    if (
      !Array.isArray(item.categories) ||
      item.categories.length === 0 ||
      item.categories.some(
        (c) => typeof c !== "string" || !(PROJECT_CATEGORIES as readonly string[]).includes(c)
      )
    ) {
      fail("categories", "Categories", "Select at least one valid category.");
    }
    if (item.classification !== undefined) {
      checkEnum(
        "classification",
        "Classification",
        item.classification,
        PROJECT_CLASSIFICATIONS
      );
    }
    checkEnum("status", "Project Status", item.status, PROJECT_STATUSES);
    checkString("statusDetail", "Status Detail", item.statusDetail, 3, 120);
    checkDate("releaseDate", "Release Date", item.releaseDate);
    checkString("problem", "Problem Statement", item.problem, 30);
    checkStringList("targetUsers", "Target Users", item.targetUsers, 5);
    checkStringList("solution", "Solution", item.solution, 15);
    checkString(
      "simulationBoundaryNotice",
      "Simulation / Scope Boundary Notice",
      item.simulationBoundaryNotice,
      20
    );

    const links =
      item.links && typeof item.links === "object"
        ? (item.links as Record<string, unknown>)
        : {};
    for (const [key, label] of [
      ["liveApp", "Live App URL"],
      ["github", "GitHub URL"],
      ["demoVideo", "Demo Video URL"],
      ["announcement", "Announcement URL"],
      ["verificationDoc", "Verification Doc URL"],
    ] as const) {
      if (links[key] !== undefined && !isSafeHttpUrl(links[key])) {
        fail(`links.${key}`, label, `${label} must be a valid http:// or https:// URL.`);
      }
    }
    if (
      links.youtubeEmbedId !== undefined &&
      (typeof links.youtubeEmbedId !== "string" ||
        !YOUTUBE_ID_REGEX.test(links.youtubeEmbedId))
    ) {
      fail(
        "links.youtubeEmbedId",
        "YouTube Embed ID",
        "YouTube Embed ID must be exactly 11 characters (letters, numbers, _, -)."
      );
    }

    if (item.competition && typeof item.competition === "object") {
      const comp = item.competition as Record<string, unknown>;
      checkString("competition.name", "Competition Name", comp.name, 2);
      checkString("competition.track", "Competition Track", comp.track, 2);
      if (comp.organizer !== undefined) {
        checkString("competition.organizer", "Competition Organizer", comp.organizer, 2);
      }
      if (comp.submissionDate !== undefined) {
        checkDate("competition.submissionDate", "Submission Date", comp.submissionDate);
      }
      if (comp.resultStatus !== undefined) {
        checkString("competition.resultStatus", "Result Status", comp.resultStatus, 3);
      }
    }

    const arch =
      item.architecture && typeof item.architecture === "object"
        ? (item.architecture as Record<string, unknown>)
        : {};
    checkString("architecture.overview", "Architecture Overview", arch.overview, 20);
    if (!Array.isArray(arch.layers) || arch.layers.length === 0) {
      fail("architecture.layers", "Architecture Layers", "Add at least one layer.");
    } else {
      arch.layers.forEach((layer, idx) => {
        const l = (layer && typeof layer === "object" ? layer : {}) as Record<
          string,
          unknown
        >;
        checkString(
          `architecture.layers.${idx}.layer`,
          `Layer #${idx + 1} Name`,
          l.layer,
          1
        );
        checkStringList(
          `architecture.layers.${idx}.components`,
          `Layer #${idx + 1} Components`,
          l.components,
          1
        );
        checkString(
          `architecture.layers.${idx}.boundaryNote`,
          `Layer #${idx + 1} Boundary Note`,
          l.boundaryNote,
          5
        );
      });
    }

    if (!Array.isArray(item.technologies) || item.technologies.length === 0) {
      fail("technologies", "Technologies", "Add at least one technology.");
    } else {
      item.technologies.forEach((tech, idx) => {
        const t = (tech && typeof tech === "object" ? tech : {}) as Record<string, unknown>;
        checkString(`technologies.${idx}.name`, `Technology #${idx + 1} Name`, t.name, 1);
        checkString(`technologies.${idx}.role`, `Technology #${idx + 1} Role`, t.role, 4);
      });
    }

    if (!Array.isArray(item.timeline) || item.timeline.length === 0) {
      fail("timeline", "Timeline", "Add at least one milestone.");
    } else {
      item.timeline.forEach((entry, idx) => {
        const t = (entry && typeof entry === "object" ? entry : {}) as Record<
          string,
          unknown
        >;
        checkString(`timeline.${idx}.date`, `Timeline #${idx + 1} Date`, t.date, 4);
        checkString(
          `timeline.${idx}.milestone`,
          `Timeline #${idx + 1} Milestone`,
          t.milestone,
          3
        );
        checkString(
          `timeline.${idx}.details`,
          `Timeline #${idx + 1} Details`,
          t.details,
          10
        );
      });
    }

    const ver =
      item.verification && typeof item.verification === "object"
        ? (item.verification as Record<string, unknown>)
        : {};
    checkString("verification.summary", "Verification Summary", ver.summary, 15);
    if (!Array.isArray(ver.items) || ver.items.length === 0) {
      fail("verification.items", "Verification Items", "Add at least one verification item.");
    } else {
      ver.items.forEach((entry, idx) => {
        const v = (entry && typeof entry === "object" ? entry : {}) as Record<
          string,
          unknown
        >;
        checkString(
          `verification.items.${idx}.boundary`,
          `Verification #${idx + 1} Boundary`,
          v.boundary,
          2
        );
        checkString(
          `verification.items.${idx}.evidence`,
          `Verification #${idx + 1} Evidence`,
          v.evidence,
          5
        );
        checkEnum(
          `verification.items.${idx}.status`,
          `Verification #${idx + 1} Status`,
          v.status,
          VERIFICATION_STATUSES
        );
        if (v.evidenceUrl !== undefined && !isSafeHttpUrl(v.evidenceUrl)) {
          fail(
            `verification.items.${idx}.evidenceUrl`,
            `Verification #${idx + 1} Evidence URL`,
            "Evidence URL must be a valid http:// or https:// URL."
          );
        }
      });
    }

    if (Array.isArray(item.screenshots)) {
      item.screenshots.forEach((shot, idx) => {
        const s = (shot && typeof shot === "object" ? shot : {}) as Record<string, unknown>;
        checkString(`screenshots.${idx}.id`, `Screenshot #${idx + 1} ID`, s.id, 1);
        if (!isSafeAssetPath(s.src)) {
          fail(
            `screenshots.${idx}.src`,
            `Screenshot #${idx + 1} Path`,
            "Asset path must start with /images/ and end in .jpg, .png, .webp, or .avif."
          );
        }
        checkString(`screenshots.${idx}.alt`, `Screenshot #${idx + 1} Alt`, s.alt, 10);
        checkString(
          `screenshots.${idx}.stageLabel`,
          `Screenshot #${idx + 1} Stage`,
          s.stageLabel,
          1
        );
        checkString(
          `screenshots.${idx}.caption`,
          `Screenshot #${idx + 1} Caption`,
          s.caption,
          10
        );
        checkEnum(
          `screenshots.${idx}.dataMode`,
          `Screenshot #${idx + 1} Data Mode`,
          s.dataMode,
          SCREENSHOT_DATA_MODES
        );
      });
    }

    checkStringList("limitations", "Limitations", item.limitations, 10);
    checkStringList("nonClaims", "Non-Claims", item.nonClaims, 10);
    checkStringList("futurePlans", "Future Plans", item.futurePlans, 10);

    if (item.distributionStrategy !== undefined) {
      checkString(
        "distributionStrategy",
        "Distribution Strategy",
        item.distributionStrategy,
        15
      );
    }
    if (Array.isArray(item.challengesAndLessons)) {
      checkStringList(
        "challengesAndLessons",
        "Challenges & Lessons",
        item.challengesAndLessons,
        10
      );
    }
    if (Array.isArray(item.engineeringDecisions)) {
      item.engineeringDecisions.forEach((entry, idx) => {
        const d = (entry && typeof entry === "object" ? entry : {}) as Record<
          string,
          unknown
        >;
        checkString(
          `engineeringDecisions.${idx}.decision`,
          `Decision #${idx + 1}`,
          d.decision,
          5
        );
        checkString(
          `engineeringDecisions.${idx}.rationale`,
          `Decision #${idx + 1} Rationale`,
          d.rationale,
          10
        );
      });
    }
    if (Array.isArray(item.outcomesAndMetrics)) {
      item.outcomesAndMetrics.forEach((entry, idx) => {
        const m = (entry && typeof entry === "object" ? entry : {}) as Record<
          string,
          unknown
        >;
        checkString(`outcomesAndMetrics.${idx}.label`, `Metric #${idx + 1} Label`, m.label, 2);
        checkString(`outcomesAndMetrics.${idx}.value`, `Metric #${idx + 1} Value`, m.value, 1);
        checkString(`outcomesAndMetrics.${idx}.note`, `Metric #${idx + 1} Note`, m.note, 5);
      });
    }
  }

  return {
    valid: issues.length === 0,
    errors,
    issues,
  };
}

export function computeTopLevelFieldDiff(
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

import { z } from "zod";
import {
  INQUIRY_TYPES,
  PROJECT_CATEGORIES,
  PROJECT_CLASSIFICATIONS,
  PROJECT_STATUSES,
  PUBLICATION_STATUSES,
} from "./constants";

export {
  INQUIRY_TYPES,
  PROJECT_CATEGORIES,
  PROJECT_CLASSIFICATIONS,
  PROJECT_STATUSES,
  PUBLICATION_STATUSES,
};

const safeUrlSchema = z
  .string()
  .url()
  .refine((value) => value.startsWith("https://") || value.startsWith("http://"), {
    message: "URL must use http or https",
  });

const safeAssetPathSchema = z
  .string()
  .min(1)
  .refine(
    (value) =>
      value.startsWith("/images/") &&
      !value.includes("..") &&
      /\.(jpg|jpeg|png|webp|avif)$/i.test(value),
    { message: "Asset path must be a relative image path under /images/" }
  );

export const projectScreenshotSchema = z.object({
  id: z.string().min(1),
  src: safeAssetPathSchema,
  alt: z.string().min(10),
  stageLabel: z.string().min(1),
  caption: z.string().min(10),
  dataMode: z.enum(["simulated-demo", "live-verified", "interface-capture"]),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});

export const architectureLayerSchema = z.object({
  layer: z.string().min(1),
  components: z.array(z.string().min(1)).min(1),
  boundaryNote: z.string().min(5),
});

export const timelineItemSchema = z.object({
  date: z.string().min(4),
  milestone: z.string().min(3),
  details: z.string().min(10),
});

export const verificationItemSchema = z.object({
  boundary: z.string().min(2),
  evidence: z.string().min(5),
  status: z.enum(["verified", "partial", "pending"]),
  evidenceUrl: safeUrlSchema.optional(),
});

export const engineeringDecisionSchema = z.object({
  decision: z.string().min(5),
  rationale: z.string().min(10),
});

export const outcomeMetricSchema = z.object({
  label: z.string().min(2),
  value: z.string().min(1),
  note: z.string().min(5),
});

export const projectSchema = z.object({
  slug: z
    .string()
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens"),
  name: z.string().min(2).max(120),
  tagline: z.string().min(4).max(160),
  summary: z.string().min(20).max(420),
  categories: z.array(z.enum(PROJECT_CATEGORIES)).min(1),
  classification: z.enum(PROJECT_CLASSIFICATIONS).optional(),
  status: z.enum(PROJECT_STATUSES),
  statusDetail: z.string().min(3).max(120),
  publicationStatus: z.enum(PUBLICATION_STATUSES),
  featured: z.boolean().default(false),
  releaseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  competition: z
    .object({
      name: z.string().min(2),
      organizer: z.string().min(2).optional(),
      track: z.string().min(2),
      submissionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      resultStatus: z.string().min(3).optional(),
    })
    .optional(),
  links: z.object({
    liveApp: safeUrlSchema.optional(),
    github: safeUrlSchema.optional(),
    demoVideo: safeUrlSchema.optional(),
    youtubeEmbedId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{11}$/)
      .optional(),
    announcement: safeUrlSchema.optional(),
    verificationDoc: safeUrlSchema.optional(),
  }),
  problem: z.string().min(30),
  targetUsers: z.array(z.string().min(5)).min(1),
  solution: z.array(z.string().min(15)).min(1),
  simulationBoundaryNotice: z.string().min(20),
  screenshots: z.array(projectScreenshotSchema),
  architecture: z.object({
    overview: z.string().min(20),
    layers: z.array(architectureLayerSchema).min(1),
  }),
  technologies: z
    .array(
      z.object({
        name: z.string().min(1),
        role: z.string().min(4),
      })
    )
    .min(1),
  engineeringDecisions: z.array(engineeringDecisionSchema).optional(),
  challengesAndLessons: z.array(z.string().min(10)).optional(),
  outcomesAndMetrics: z.array(outcomeMetricSchema).optional(),
  distributionStrategy: z.string().min(15).optional(),
  timeline: z.array(timelineItemSchema).min(1),
  verification: z.object({
    summary: z.string().min(15),
    items: z.array(verificationItemSchema).min(1),
  }),
  limitations: z.array(z.string().min(10)).min(1),
  nonClaims: z.array(z.string().min(10)).min(1),
  futurePlans: z.array(z.string().min(10)).min(1),
});

export type Project = z.infer<typeof projectSchema>;

export const researchArticleSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(5).max(180),
  subtitle: z.string().min(10).max(260),
  type: z.enum([
    "Research Article",
    "Technical Investigation",
    "Market Intelligence",
    "Product Discovery",
  ]),
  category: z.enum(PROJECT_CATEGORIES),
  publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  readingTimeMinutes: z.number().int().min(1).max(60),
  publicationStatus: z.enum(PUBLICATION_STATUSES),
  abstract: z.string().min(30),
  sections: z
    .array(
      z.object({
        heading: z.string().min(3),
        paragraphs: z.array(z.string().min(20)).min(1),
      })
    )
    .min(1),
  references: z
    .array(
      z.object({
        label: z.string().min(3),
        url: safeUrlSchema,
        note: z.string().min(3),
      })
    )
    .min(1),
  relatedProjectSlug: z.string().optional(),
});

export type ResearchArticle = z.infer<typeof researchArticleSchema>;

export const experimentSchema = z.object({
  slug: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string().min(4).max(140),
  summary: z.string().min(20).max(360),
  category: z.enum(PROJECT_CATEGORIES),
  status: z.enum(["Shipped Prototype", "Active Concept", "Technical Spike", "Archived"]),
  publicationStatus: z.enum(PUBLICATION_STATUSES),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  hypothesis: z.string().min(15),
  whatWorks: z.array(z.string().min(8)).min(1),
  honestStatusNote: z.string().min(15),
  technologies: z.array(z.string().min(1)).min(1),
  demoUrl: safeUrlSchema.optional(),
  repoUrl: safeUrlSchema.optional(),
  relatedProjectSlug: z.string().optional(),
});

export type Experiment = z.infer<typeof experimentSchema>;

export const journalEntrySchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  title: z.string().min(5).max(160),
  type: z.enum([
    "Product Launch",
    "Hackathon Submission",
    "Development Update",
    "Research Milestone",
    "Infrastructure",
  ]),
  publicationStatus: z.enum(PUBLICATION_STATUSES),
  summary: z.string().min(20),
  highlights: z.array(z.string().min(5)).min(1),
  links: z
    .array(
      z.object({
        label: z.string().min(2),
        url: z.string().min(1),
      })
    )
    .default([]),
});

export type JournalEntry = z.infer<typeof journalEntrySchema>;

export const contactSubmissionSchema = z.object({
  name: z.string().trim().min(2, "Please provide your name.").max(100),
  email: z.string().trim().email("Please provide a valid email address.").max(160),
  organization: z.string().trim().max(120).optional().default(""),
  inquiryType: z.enum(INQUIRY_TYPES),
  message: z
    .string()
    .trim()
    .min(20, "Please share at least 20 characters of context.")
    .max(3000, "Message must be 3,000 characters or fewer."),
  website: z.string().max(0).optional().default(""),
  formRenderedAt: z.number().int().positive(),
});

export type ContactSubmission = z.infer<typeof contactSubmissionSchema>;

// ============================================================================
// High-throughput schema-equivalent validators for Cloudflare Workers read paths
// ============================================================================
// Enforces 100% of the constraints and defaults of the Zod schemas above without
// Zod v4 combinator allocation overhead on hot read paths (e.g., GET /api/studio/content).
// All write/mutation endpoints continue to execute full strict Zod `.parse()` so
// structured `ZodError` issue lists remain unchanged.

const SLUG_RE = /^[a-z0-9-]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const YOUTUBE_EMBED_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const SAFE_ASSET_EXT_RE = /\.(jpg|jpeg|png|webp|avif)$/i;

const PROJECT_CATEGORY_SET = new Set<string>(PROJECT_CATEGORIES);
const PROJECT_CLASSIFICATION_SET = new Set<string>(PROJECT_CLASSIFICATIONS);
const PROJECT_STATUS_SET = new Set<string>(PROJECT_STATUSES);
const PUBLICATION_STATUS_SET = new Set<string>(PUBLICATION_STATUSES);
const SCREENSHOT_DATA_MODE_SET = new Set<string>([
  "simulated-demo",
  "live-verified",
  "interface-capture",
]);
const VERIFICATION_STATUS_SET = new Set<string>(["verified", "partial", "pending"]);
const RESEARCH_TYPE_SET = new Set<string>([
  "Research Article",
  "Technical Investigation",
  "Market Intelligence",
  "Product Discovery",
]);
const EXPERIMENT_STATUS_SET = new Set<string>([
  "Shipped Prototype",
  "Active Concept",
  "Technical Spike",
  "Archived",
]);
const JOURNAL_TYPE_SET = new Set<string>([
  "Product Launch",
  "Hackathon Submission",
  "Development Update",
  "Research Milestone",
  "Infrastructure",
]);

function failValidation(message: string): never {
  throw new Error(message);
}

function asRecord(input: unknown, label: string): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    failValidation(`${label} must be an object`);
  }
  return input as Record<string, unknown>;
}

function assertString(
  val: unknown,
  label: string,
  min?: number,
  max?: number,
  re?: RegExp
): string {
  if (typeof val !== "string") failValidation(`${label} must be a string`);
  if (min !== undefined && val.length < min) failValidation(`${label} too short`);
  if (max !== undefined && val.length > max) failValidation(`${label} too long`);
  if (re && !re.test(val)) failValidation(`${label} failed pattern check`);
  return val;
}

function assertSafeUrl(val: unknown, label: string): string {
  const s = assertString(val, label, 8);
  if (!s.startsWith("https://") && !s.startsWith("http://")) {
    failValidation(`${label} must use http or https`);
  }
  try {
    // Matches Zod's URL validity check
    new URL(s);
  } catch {
    failValidation(`${label} must be a valid URL`);
  }
  return s;
}

function assertSafeAssetPath(val: unknown, label: string): string {
  const s = assertString(val, label, 1);
  if (!s.startsWith("/images/") || s.includes("..") || !SAFE_ASSET_EXT_RE.test(s)) {
    failValidation(`${label} must be a relative image path under /images/`);
  }
  return s;
}

function assertEnum<T extends string>(val: unknown, allowed: Set<string>, label: string): T {
  if (typeof val !== "string" || !allowed.has(val)) {
    failValidation(`${label} invalid enum value`);
  }
  return val as T;
}

function assertInt(val: unknown, label: string, min?: number, max?: number): number {
  if (typeof val !== "number" || !Number.isInteger(val)) {
    failValidation(`${label} must be an integer`);
  }
  if (min !== undefined && val < min) failValidation(`${label} below minimum`);
  if (max !== undefined && val > max) failValidation(`${label} above maximum`);
  return val;
}

function assertStringArray(
  val: unknown,
  label: string,
  minItems: number,
  minLen: number
): string[] {
  if (!Array.isArray(val) || val.length < minItems) {
    failValidation(`${label} must be an array with at least ${minItems} item(s)`);
  }
  const out = new Array<string>(val.length);
  for (let i = 0; i < val.length; i += 1) {
    out[i] = assertString(val[i], `${label}[${i}]`, minLen);
  }
  return out;
}

export function parseProjectFast(input: unknown): Project {
  const obj = asRecord(input, "project");
  const slug = assertString(obj.slug, "project.slug", 1, undefined, SLUG_RE);
  const name = assertString(obj.name, "project.name", 2, 120);
  const tagline = assertString(obj.tagline, "project.tagline", 4, 160);
  const summary = assertString(obj.summary, "project.summary", 20, 420);

  if (!Array.isArray(obj.categories) || obj.categories.length < 1) {
    failValidation("project.categories must be a non-empty array");
  }
  const categories = obj.categories.map((c, idx) =>
    assertEnum<Project["categories"][number]>(c, PROJECT_CATEGORY_SET, `project.categories[${idx}]`)
  );

  const classification =
    obj.classification === undefined
      ? undefined
      : assertEnum<NonNullable<Project["classification"]>>(
          obj.classification,
          PROJECT_CLASSIFICATION_SET,
          "project.classification"
        );

  const status = assertEnum<Project["status"]>(obj.status, PROJECT_STATUS_SET, "project.status");
  const statusDetail = assertString(obj.statusDetail, "project.statusDetail", 3, 120);
  const publicationStatus = assertEnum<Project["publicationStatus"]>(
    obj.publicationStatus,
    PUBLICATION_STATUS_SET,
    "project.publicationStatus"
  );

  let featured = false;
  if (obj.featured !== undefined) {
    if (typeof obj.featured !== "boolean") failValidation("project.featured must be a boolean");
    featured = obj.featured;
  }

  const releaseDate = assertString(obj.releaseDate, "project.releaseDate", 10, 10, DATE_RE);

  let competition: Project["competition"];
  if (obj.competition !== undefined) {
    const c = asRecord(obj.competition, "project.competition");
    competition = {
      name: assertString(c.name, "project.competition.name", 2),
      track: assertString(c.track, "project.competition.track", 2),
      ...(c.organizer !== undefined
        ? { organizer: assertString(c.organizer, "project.competition.organizer", 2) }
        : {}),
      ...(c.submissionDate !== undefined
        ? {
            submissionDate: assertString(
              c.submissionDate,
              "project.competition.submissionDate",
              10,
              10,
              DATE_RE
            ),
          }
        : {}),
      ...(c.resultStatus !== undefined
        ? { resultStatus: assertString(c.resultStatus, "project.competition.resultStatus", 3) }
        : {}),
    };
  }

  const rawLinks = asRecord(obj.links, "project.links");
  const links: Project["links"] = {
    ...(rawLinks.liveApp !== undefined
      ? { liveApp: assertSafeUrl(rawLinks.liveApp, "project.links.liveApp") }
      : {}),
    ...(rawLinks.github !== undefined
      ? { github: assertSafeUrl(rawLinks.github, "project.links.github") }
      : {}),
    ...(rawLinks.demoVideo !== undefined
      ? { demoVideo: assertSafeUrl(rawLinks.demoVideo, "project.links.demoVideo") }
      : {}),
    ...(rawLinks.youtubeEmbedId !== undefined
      ? {
          youtubeEmbedId: assertString(
            rawLinks.youtubeEmbedId,
            "project.links.youtubeEmbedId",
            11,
            11,
            YOUTUBE_EMBED_ID_RE
          ),
        }
      : {}),
    ...(rawLinks.announcement !== undefined
      ? { announcement: assertSafeUrl(rawLinks.announcement, "project.links.announcement") }
      : {}),
    ...(rawLinks.verificationDoc !== undefined
      ? { verificationDoc: assertSafeUrl(rawLinks.verificationDoc, "project.links.verificationDoc") }
      : {}),
  };

  const problem = assertString(obj.problem, "project.problem", 30);
  const targetUsers = assertStringArray(obj.targetUsers, "project.targetUsers", 1, 5);
  const solution = assertStringArray(obj.solution, "project.solution", 1, 15);
  const simulationBoundaryNotice = assertString(
    obj.simulationBoundaryNotice,
    "project.simulationBoundaryNotice",
    20
  );

  if (!Array.isArray(obj.screenshots)) {
    failValidation("project.screenshots must be an array");
  }
  const screenshots: Project["screenshots"] = obj.screenshots.map((s, idx) => {
    const rec = asRecord(s, `project.screenshots[${idx}]`);
    return {
      id: assertString(rec.id, `project.screenshots[${idx}].id`, 1),
      src: assertSafeAssetPath(rec.src, `project.screenshots[${idx}].src`),
      alt: assertString(rec.alt, `project.screenshots[${idx}].alt`, 10),
      stageLabel: assertString(rec.stageLabel, `project.screenshots[${idx}].stageLabel`, 1),
      caption: assertString(rec.caption, `project.screenshots[${idx}].caption`, 10),
      dataMode: assertEnum<Project["screenshots"][number]["dataMode"]>(
        rec.dataMode,
        SCREENSHOT_DATA_MODE_SET,
        `project.screenshots[${idx}].dataMode`
      ),
      width: assertInt(rec.width, `project.screenshots[${idx}].width`, 1),
      height: assertInt(rec.height, `project.screenshots[${idx}].height`, 1),
    };
  });

  const rawArch = asRecord(obj.architecture, "project.architecture");
  if (!Array.isArray(rawArch.layers) || rawArch.layers.length < 1) {
    failValidation("project.architecture.layers must be a non-empty array");
  }
  const architecture: Project["architecture"] = {
    overview: assertString(rawArch.overview, "project.architecture.overview", 20),
    layers: rawArch.layers.map((layer, idx) => {
      const rec = asRecord(layer, `project.architecture.layers[${idx}]`);
      return {
        layer: assertString(rec.layer, `project.architecture.layers[${idx}].layer`, 1),
        components: assertStringArray(
          rec.components,
          `project.architecture.layers[${idx}].components`,
          1,
          1
        ),
        boundaryNote: assertString(
          rec.boundaryNote,
          `project.architecture.layers[${idx}].boundaryNote`,
          5
        ),
      };
    }),
  };

  if (!Array.isArray(obj.technologies) || obj.technologies.length < 1) {
    failValidation("project.technologies must be a non-empty array");
  }
  const technologies: Project["technologies"] = obj.technologies.map((tech, idx) => {
    const rec = asRecord(tech, `project.technologies[${idx}]`);
    return {
      name: assertString(rec.name, `project.technologies[${idx}].name`, 1),
      role: assertString(rec.role, `project.technologies[${idx}].role`, 4),
    };
  });

  let engineeringDecisions: Project["engineeringDecisions"];
  if (obj.engineeringDecisions !== undefined) {
    if (!Array.isArray(obj.engineeringDecisions)) {
      failValidation("project.engineeringDecisions must be an array");
    }
    engineeringDecisions = obj.engineeringDecisions.map((d, idx) => {
      const rec = asRecord(d, `project.engineeringDecisions[${idx}]`);
      return {
        decision: assertString(rec.decision, `project.engineeringDecisions[${idx}].decision`, 5),
        rationale: assertString(rec.rationale, `project.engineeringDecisions[${idx}].rationale`, 10),
      };
    });
  }

  let challengesAndLessons: Project["challengesAndLessons"];
  if (obj.challengesAndLessons !== undefined) {
    challengesAndLessons = assertStringArray(
      obj.challengesAndLessons,
      "project.challengesAndLessons",
      0,
      10
    );
  }

  let outcomesAndMetrics: Project["outcomesAndMetrics"];
  if (obj.outcomesAndMetrics !== undefined) {
    if (!Array.isArray(obj.outcomesAndMetrics)) {
      failValidation("project.outcomesAndMetrics must be an array");
    }
    outcomesAndMetrics = obj.outcomesAndMetrics.map((m, idx) => {
      const rec = asRecord(m, `project.outcomesAndMetrics[${idx}]`);
      return {
        label: assertString(rec.label, `project.outcomesAndMetrics[${idx}].label`, 2),
        value: assertString(rec.value, `project.outcomesAndMetrics[${idx}].value`, 1),
        note: assertString(rec.note, `project.outcomesAndMetrics[${idx}].note`, 5),
      };
    });
  }

  const distributionStrategy =
    obj.distributionStrategy !== undefined
      ? assertString(obj.distributionStrategy, "project.distributionStrategy", 15)
      : undefined;

  if (!Array.isArray(obj.timeline) || obj.timeline.length < 1) {
    failValidation("project.timeline must be a non-empty array");
  }
  const timeline: Project["timeline"] = obj.timeline.map((item, idx) => {
    const rec = asRecord(item, `project.timeline[${idx}]`);
    return {
      date: assertString(rec.date, `project.timeline[${idx}].date`, 4),
      milestone: assertString(rec.milestone, `project.timeline[${idx}].milestone`, 3),
      details: assertString(rec.details, `project.timeline[${idx}].details`, 10),
    };
  });

  const rawVerif = asRecord(obj.verification, "project.verification");
  if (!Array.isArray(rawVerif.items) || rawVerif.items.length < 1) {
    failValidation("project.verification.items must be a non-empty array");
  }
  const verification: Project["verification"] = {
    summary: assertString(rawVerif.summary, "project.verification.summary", 15),
    items: rawVerif.items.map((item, idx) => {
      const rec = asRecord(item, `project.verification.items[${idx}]`);
      return {
        boundary: assertString(rec.boundary, `project.verification.items[${idx}].boundary`, 2),
        evidence: assertString(rec.evidence, `project.verification.items[${idx}].evidence`, 5),
        status: assertEnum<Project["verification"]["items"][number]["status"]>(
          rec.status,
          VERIFICATION_STATUS_SET,
          `project.verification.items[${idx}].status`
        ),
        ...(rec.evidenceUrl !== undefined
          ? {
              evidenceUrl: assertSafeUrl(
                rec.evidenceUrl,
                `project.verification.items[${idx}].evidenceUrl`
              ),
            }
          : {}),
      };
    }),
  };

  const limitations = assertStringArray(obj.limitations, "project.limitations", 1, 10);
  const nonClaims = assertStringArray(obj.nonClaims, "project.nonClaims", 1, 10);
  const futurePlans = assertStringArray(obj.futurePlans, "project.futurePlans", 1, 10);

  return {
    slug,
    name,
    tagline,
    summary,
    categories,
    ...(classification !== undefined ? { classification } : {}),
    status,
    statusDetail,
    publicationStatus,
    featured,
    releaseDate,
    ...(competition !== undefined ? { competition } : {}),
    links,
    problem,
    targetUsers,
    solution,
    simulationBoundaryNotice,
    screenshots,
    architecture,
    technologies,
    ...(engineeringDecisions !== undefined ? { engineeringDecisions } : {}),
    ...(challengesAndLessons !== undefined ? { challengesAndLessons } : {}),
    ...(outcomesAndMetrics !== undefined ? { outcomesAndMetrics } : {}),
    ...(distributionStrategy !== undefined ? { distributionStrategy } : {}),
    timeline,
    verification,
    limitations,
    nonClaims,
    futurePlans,
  };
}

export function parseResearchArticleFast(input: unknown): ResearchArticle {
  const obj = asRecord(input, "research");
  const slug = assertString(obj.slug, "research.slug", 1, undefined, SLUG_RE);
  const title = assertString(obj.title, "research.title", 5, 180);
  const subtitle = assertString(obj.subtitle, "research.subtitle", 10, 260);
  const type = assertEnum<ResearchArticle["type"]>(
    obj.type,
    RESEARCH_TYPE_SET,
    "research.type"
  );
  const category = assertEnum<ResearchArticle["category"]>(
    obj.category,
    PROJECT_CATEGORY_SET,
    "research.category"
  );
  const publishedAt = assertString(obj.publishedAt, "research.publishedAt", 10, 10, DATE_RE);
  const readingTimeMinutes = assertInt(
    obj.readingTimeMinutes,
    "research.readingTimeMinutes",
    1,
    60
  );
  const publicationStatus = assertEnum<ResearchArticle["publicationStatus"]>(
    obj.publicationStatus,
    PUBLICATION_STATUS_SET,
    "research.publicationStatus"
  );
  const abstract = assertString(obj.abstract, "research.abstract", 30);

  if (!Array.isArray(obj.sections) || obj.sections.length < 1) {
    failValidation("research.sections must be a non-empty array");
  }
  const sections: ResearchArticle["sections"] = obj.sections.map((sec, idx) => {
    const rec = asRecord(sec, `research.sections[${idx}]`);
    return {
      heading: assertString(rec.heading, `research.sections[${idx}].heading`, 3),
      paragraphs: assertStringArray(
        rec.paragraphs,
        `research.sections[${idx}].paragraphs`,
        1,
        20
      ),
    };
  });

  if (!Array.isArray(obj.references) || obj.references.length < 1) {
    failValidation("research.references must be a non-empty array");
  }
  const references: ResearchArticle["references"] = obj.references.map((ref, idx) => {
    const rec = asRecord(ref, `research.references[${idx}]`);
    return {
      label: assertString(rec.label, `research.references[${idx}].label`, 3),
      url: assertSafeUrl(rec.url, `research.references[${idx}].url`),
      note: assertString(rec.note, `research.references[${idx}].note`, 3),
    };
  });

  const relatedProjectSlug =
    obj.relatedProjectSlug !== undefined
      ? assertString(obj.relatedProjectSlug, "research.relatedProjectSlug")
      : undefined;

  return {
    slug,
    title,
    subtitle,
    type,
    category,
    publishedAt,
    readingTimeMinutes,
    publicationStatus,
    abstract,
    sections,
    references,
    ...(relatedProjectSlug !== undefined ? { relatedProjectSlug } : {}),
  };
}

export function parseExperimentFast(input: unknown): Experiment {
  const obj = asRecord(input, "experiment");
  const slug = assertString(obj.slug, "experiment.slug", 1, undefined, SLUG_RE);
  const title = assertString(obj.title, "experiment.title", 4, 140);
  const summary = assertString(obj.summary, "experiment.summary", 20, 360);
  const category = assertEnum<Experiment["category"]>(
    obj.category,
    PROJECT_CATEGORY_SET,
    "experiment.category"
  );
  const status = assertEnum<Experiment["status"]>(
    obj.status,
    EXPERIMENT_STATUS_SET,
    "experiment.status"
  );
  const publicationStatus = assertEnum<Experiment["publicationStatus"]>(
    obj.publicationStatus,
    PUBLICATION_STATUS_SET,
    "experiment.publicationStatus"
  );
  const date = assertString(obj.date, "experiment.date", 10, 10, DATE_RE);
  const hypothesis = assertString(obj.hypothesis, "experiment.hypothesis", 15);
  const whatWorks = assertStringArray(obj.whatWorks, "experiment.whatWorks", 1, 8);
  const honestStatusNote = assertString(obj.honestStatusNote, "experiment.honestStatusNote", 15);
  const technologies = assertStringArray(obj.technologies, "experiment.technologies", 1, 1);

  const demoUrl =
    obj.demoUrl !== undefined ? assertSafeUrl(obj.demoUrl, "experiment.demoUrl") : undefined;
  const repoUrl =
    obj.repoUrl !== undefined ? assertSafeUrl(obj.repoUrl, "experiment.repoUrl") : undefined;
  const relatedProjectSlug =
    obj.relatedProjectSlug !== undefined
      ? assertString(obj.relatedProjectSlug, "experiment.relatedProjectSlug")
      : undefined;

  return {
    slug,
    title,
    summary,
    category,
    status,
    publicationStatus,
    date,
    hypothesis,
    whatWorks,
    honestStatusNote,
    technologies,
    ...(demoUrl !== undefined ? { demoUrl } : {}),
    ...(repoUrl !== undefined ? { repoUrl } : {}),
    ...(relatedProjectSlug !== undefined ? { relatedProjectSlug } : {}),
  };
}

export function parseJournalEntryFast(input: unknown): JournalEntry {
  const obj = asRecord(input, "journal");
  const id = assertString(obj.id, "journal.id", 1, undefined, SLUG_RE);
  const date = assertString(obj.date, "journal.date", 10, 10, DATE_RE);
  const title = assertString(obj.title, "journal.title", 5, 160);
  const type = assertEnum<JournalEntry["type"]>(obj.type, JOURNAL_TYPE_SET, "journal.type");
  const publicationStatus = assertEnum<JournalEntry["publicationStatus"]>(
    obj.publicationStatus,
    PUBLICATION_STATUS_SET,
    "journal.publicationStatus"
  );
  const summary = assertString(obj.summary, "journal.summary", 20);
  const highlights = assertStringArray(obj.highlights, "journal.highlights", 1, 5);

  let links: JournalEntry["links"] = [];
  if (obj.links !== undefined) {
    if (!Array.isArray(obj.links)) {
      failValidation("journal.links must be an array");
    }
    links = obj.links.map((link, idx) => {
      const rec = asRecord(link, `journal.links[${idx}]`);
      return {
        label: assertString(rec.label, `journal.links[${idx}].label`, 2),
        url: assertString(rec.url, `journal.links[${idx}].url`, 1),
      };
    });
  }

  return {
    id,
    date,
    title,
    type,
    publicationStatus,
    summary,
    highlights,
    links,
  };
}

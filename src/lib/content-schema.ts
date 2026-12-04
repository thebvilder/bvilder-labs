import { z } from "zod";

export const PROJECT_CATEGORIES = [
  "AI",
  "Fintech",
  "Cybersecurity",
  "Software",
  "Research",
  "Creative Technology",
] as const;

export const PROJECT_STATUSES = [
  "Research",
  "In Development",
  "Shipped",
  "Archived",
] as const;

export const PROJECT_CLASSIFICATIONS = [
  "Live Product",
  "In Development",
  "Research",
  "Experiment",
  "Hackathon Project",
  "Open-Source",
] as const;

export const PUBLICATION_STATUSES = ["draft", "published"] as const;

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

export const INQUIRY_TYPES = [
  "Product Collaboration",
  "Research Inquiry",
  "Technical Advisory",
  "Business Inquiry",
  "General",
] as const;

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

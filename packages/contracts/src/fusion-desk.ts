import { FusionShelfSchema } from "./fusion-cases";
import { z } from "zod";
import { FusionFindingSchema } from "./fusion-progress";

// Only an explicitly built local editorial client binds this method. Never
// accept manuscript paths, remote destinations or publication rights over IPC.
export const FUSION_DESK_CHANNEL = "maomao:fusion-library:editorial-queue";
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const ordinal = z.number().int().min(0).max(29);
const nonempty = z.string().trim().min(1).max(240);
const signal = FusionFindingSchema.extend({
  setup: nonempty,
  payoff: nonempty,
  follow: z.string().trim().max(240)
}).strict();
export type DeskSignal = z.infer<typeof signal>;
const verdict = z.enum(["pending", "keep", "reject"]);
const finding = signal
  .extend({ ordinal, origin: z.enum(["note", "model"]), verdict })
  .strict();
export type DeskFinding = z.infer<typeof finding>;
const page = z
  .object({
    order: z.number().int().positive(),
    chapter: z.string().min(1).max(520),
    offset: z.number().int().min(0).max(10000000),
    length: z.number().int().min(8).max(1200)
  })
  .strict();
const book = z
  .object({
    id: digest,
    name: z
      .string()
      .min(1)
      .max(1024)
      .regex(/^[^/\\\0]+\.txt$/iu),
    chapters: z.number().int().positive(),
    total: z.number().int().positive(),
    pages: z.array(page).min(1).max(30),
    completed: z.number().int().min(0).max(30),
    deep: z.boolean(),
    findings: z.array(finding).max(31)
  })
  .strict()
  .refine(
    (b) =>
      b.completed <= b.pages.length &&
      b.pages.length <= b.total &&
      new Set(b.pages.map((p) => `${p.order}:${p.offset}`)).size ===
        b.pages.length &&
      new Set(b.findings.map((f) => `${f.origin}:${f.ordinal}`)).size ===
        b.findings.length &&
      b.findings.every(
        (f) =>
          f.ordinal < b.pages.length &&
          (f.origin === "note" ? f.ordinal === 0 : f.ordinal < b.completed) &&
          f.start + f.length <= b.pages[f.ordinal]!.length
      )
  );
export type DeskBook = z.infer<typeof book>;
export const DeskQueueSchema = z
  .object({
    version: z.literal(1),
    head: z.string().uuid(),
    books: z.array(book).min(1).max(200)
  })
  .strict()
  .refine(
    (q) =>
      new Set(q.books.map((b) => b.id)).size === q.books.length &&
      new Set(q.books.map((b) => b.name)).size === q.books.length
  );
export type DeskQueue = z.infer<typeof DeskQueueSchema>;
// A public plan is deliberately disjoint from the private grounding anchors.
const line = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine(
      (value) =>
        !/(?:https?:|file:|[\\/]|[\w.-]+@|\d{9,}|[a-f0-9]{40}|\.txt\b)/iu.test(
          value
        )
    );
const strand = z
  .object({ motive: line(6, 120), pivot: line(6, 140), adapt: line(6, 140) })
  .strict();
const triplet = z
  .array(line(10, 220))
  .length(3)
  .refine((rows) => new Set(rows).size === 3);
const route = z
  .object({
    volumes: triplet,
    growth: line(10, 220),
    plant: line(10, 220),
    payoff: line(10, 220),
    ending: line(10, 240),
    moves: triplet
  })
  .strict()
  .refine((r) => r.plant !== r.payoff && r.ending !== r.growth);
export const FusionStorySchema = z
  .object({
    title: line(3, 60),
    genre: z.enum(["历史权谋", "年代文", "古风言情"]),
    hook: line(35, 480),
    synopsis: line(24, 480),
    emotion: line(6, 120),
    route: route.optional(),
    chapters: z
      .array(line(8, 240))
      .length(3)
      .refine((rows) => new Set(rows).size === 3),
    strands: z
      .array(strand)
      .length(3)
      .refine((rows) => new Set(rows.map((r) => r.adapt)).size === 3)
  })
  .strict();
export type FusionStory = z.infer<typeof FusionStorySchema>;
const anchors = z
  .object({ first: z.string().min(8).max(42), last: z.string().min(8).max(42) })
  .strict();
export const StoryRecordSchema = z
  .object({
    story: FusionStorySchema,
    sources: z
      .array(anchors.extend({ digest, evidence: digest.optional() }))
      .length(3)
      .refine((rows) => new Set(rows.map((r) => r.digest)).size === 3)
  })
  .strict();
export type StoryRecord = z.infer<typeof StoryRecordSchema>;
export const StoryReplySchema = z
  .object({ story: FusionStorySchema, sources: z.array(anchors).length(3) })
  .strict();
const aiTask = { version: z.string().max(64), shelfKey: digest };
export const FactoryRequestSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("storyNext"), ...aiTask }).strict(),
  z
    .object({
      action: z.literal("storySubmit"),
      ...aiTask,
      task: z.string().uuid(),
      result: StoryReplySchema.nullable()
    })
    .strict(),
  z.object({ action: z.literal("produce") }).strict(),
  z.object({ action: z.literal("status") }).strict(),
  z
    .object({
      action: z.literal("proof"),
      card: z
        .string()
        .regex(
          /^(?:src-[a-f0-9]{20}-(?:[0-3]|unit[0-9]{1,7}|c[0-9]{1,7}-[01])|auto-b[0-9]+-d[0-9]+-t[0-9]+|story-\d{1,2}-[012](?:-(?:middle|late|prior|tail))?)$/u
        ),
      version: z.string().max(64)
    })
    .strict()
]);
export type FactoryRequest = z.infer<typeof FactoryRequestSchema>;
const count = z.number().int().nonnegative();
export const FactoryResponseSchema = z.discriminatedUnion("type", [
  z
    .object({
      type: z.literal("storyTask"),
      task: z.string().uuid(),
      genre: z.enum(["历史权谋", "年代文", "古风言情"]),
      stages: z
        .array(
          z
            .object({
              middle: z.string().max(576),
              late: z.string().max(576),
              prior: z.string().max(576),
              tail: z.string().max(576)
            })
            .strict()
        )
        .length(3)
        .optional(),
      excerpts: z.array(z.string().min(100).max(2400)).length(3)
    })
    .strict(),
  z.object({ type: z.literal("working"), done: count, total: count }).strict(),
  z
    .object({
      type: z.literal("ready"),
      version: z.string().min(1).max(64),
      scanned: count,
      covered: count,
      chapters: count,
      duplicates: count,
      failed: count,
      index: z
        .object({
          books: count,
          windows: count,
          characters: count,
          links: count,
          routes: count,
          failed: count
        })
        .strict()
        .optional(),
      aiLimit: count.max(30).optional(),
      excluded: count.optional(),
      shelf: FusionShelfSchema.optional(),
      catalogJson: z.string().max(262144)
    })
    .strict(),
  z
    .object({
      type: z.literal("proof"),
      name: z.string().max(1024),
      chapter: z.string().max(520),
      before: z.string().max(200),
      hit: z.string().min(1).max(2400),
      after: z.string().max(320)
    })
    .strict()
]);
export type FactoryResponse = z.infer<typeof FactoryResponseSchema>;
const key = { head: z.string().uuid(), id: digest };
export const DeskRequestSchema = z.discriminatedUnion("action", [
  ...FactoryRequestSchema.options,
  z.object({ action: z.literal("list") }).strict(),
  z.object({ action: z.literal("page"), ...key, ordinal }).strict(),
  z
    .object({ action: z.literal("deep"), ...key, enabled: z.boolean() })
    .strict(),
  z
    .object({
      action: z.literal("append"),
      ...key,
      ordinal,
      shelfKey: digest,
      signal: signal.nullable()
    })
    .strict(),
  z
    .object({
      action: z.literal("verdict"),
      ...key,
      ordinal,
      origin: z.enum(["model", "note"]),
      verdict
    })
    .strict(),
  z.object({ action: z.literal("export"), head: key.head }).strict()
]);
export const DeskResponseSchema = z.discriminatedUnion("type", [
  ...FactoryResponseSchema.options,
  z.object({ type: z.literal("queue"), queue: DeskQueueSchema }).strict(),
  z
    .object({ type: z.literal("page"), content: z.string().min(8).max(2400) })
    .strict(),
  z
    .object({
      type: z.literal("export"),
      name: z.string().regex(/^review-[a-f0-9-]+\.json$/u),
      count: z.number().int().positive().max(200)
    })
    .strict()
]);
export type DeskRequest = z.infer<typeof DeskRequestSchema>;
export type DeskResponse = z.infer<typeof DeskResponseSchema>;

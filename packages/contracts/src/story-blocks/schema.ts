import { z } from "zod";

const id = z.string().trim().min(1).max(160);
const title = z.string().trim().min(1).max(300);
export const STORY_BLOCK_TEXT_MAX_LENGTH = 2_000_000;
const text = z.string().max(STORY_BLOCK_TEXT_MAX_LENGTH);
const sha256 = z.string().regex(/^[a-f0-9]{64}$/u);
const codePoint = z.number().int().nonnegative();
const positive = z.number().int().positive();

export const StoryBlockPackIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/u);

export const StoryBlockCoverageSchema = z.enum([
  "full_chapter",
  "verified_event",
  "excerpt"
]);
export type StoryBlockCoverage = z.infer<typeof StoryBlockCoverageSchema>;
export const StoryBlockScopeKindSchema = z.enum([
  "cross_chapter_full",
  "single_chapter_segment",
  "single_chapter_full",
  "excerpt"
]);
export type StoryBlockScopeKind = z.infer<typeof StoryBlockScopeKindSchema>;
export const StoryBlockOriginSchema = z.enum([
  "decomposition",
  "manual",
  "merged",
  "split"
]);
export type StoryBlockOrigin = z.infer<typeof StoryBlockOriginSchema>;

export const StoryBlockRangeSchema = z
  .object({
    chapterId: id,
    chapterOrder: positive,
    startCodePoint: codePoint,
    endCodePoint: positive,
    sha256,
    coverage: StoryBlockCoverageSchema
  })
  .strict()
  .refine((value) => value.endCodePoint > value.startCodePoint, {
    message: "剧情块范围结束位置必须大于开始位置。",
    path: ["endCodePoint"]
  });
export type StoryBlockRange = z.infer<typeof StoryBlockRangeSchema>;

export const StoryBlockMetaSchema = z
  .object({
    characters: z.array(z.string().trim().min(1).max(120)).max(500).default([]),
    conflict: z.string().trim().max(2_000).optional(),
    hookOrPayoff: z.string().trim().max(2_000).optional(),
    turnSummary: z.string().trim().max(2_000).optional(),
    tags: z.array(z.string().trim().min(1).max(80)).max(200).default([])
  })
  .strict();
export type StoryBlockMeta = z.infer<typeof StoryBlockMetaSchema>;

export const StoryBlockSchema = z
  .object({
    blockId: id,
    revision: positive,
    order: positive,
    title,
    summary: z.string().trim().min(1).max(4_000),
    scopeKind: StoryBlockScopeKindSchema,
    chapterLabel: title,
    ranges: z.array(StoryBlockRangeSchema).min(1).max(1_000),
    charCount: z.number().int().nonnegative(),
    estimatedTokens: z.number().int().nonnegative(),
    meta: StoryBlockMetaSchema,
    origin: StoryBlockOriginSchema,
    derivedFromBlockIds: z.array(id).max(1_000).optional(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime()
  })
  .strict();
export type StoryBlock = z.infer<typeof StoryBlockSchema>;

export const StoryBlockPackSourceSchema = z
  .object({
    kind: z.enum(["analysis_source", "long_book"]),
    sourceId: id.optional(),
    sourceRevision: positive.optional(),
    bookId: id.optional(),
    fingerprint: sha256,
    range: z.object({ start: positive, end: positive }).strict(),
    chapterCount: positive,
    decompositionJobId: id.optional(),
    outputDigest: sha256.optional(),
    decompositionPackRevision: positive.optional(),
    supplementaryLongBookId: id.optional()
  })
  .strict();
export type StoryBlockPackSource = z.infer<typeof StoryBlockPackSourceSchema>;

export const StoryBlockPackChapterSchema = z
  .object({
    chapterId: id,
    order: positive,
    volume: z.string().trim().max(256).optional(),
    title,
    charCount: z.number().int().nonnegative(),
    codePointLength: z.number().int().nonnegative(),
    textSha256: sha256
  })
  .strict();
export type StoryBlockPackChapter = z.infer<typeof StoryBlockPackChapterSchema>;
export const StoryBlockPackChapterSnapshotSchema =
  StoryBlockPackChapterSchema.extend({
    text
  }).strict();
export type StoryBlockPackChapterSnapshot = z.infer<
  typeof StoryBlockPackChapterSnapshotSchema
>;
export const StoryBlockPackChapterSnapshotFileSchema = z
  .object({
    schemaVersion: z.literal(1),
    packId: StoryBlockPackIdSchema,
    chapters: z.array(StoryBlockPackChapterSnapshotSchema).min(1).max(100_000)
  })
  .strict();

export const StoryBlockPackSchema = z
  .object({
    schemaVersion: z.literal(1),
    packId: StoryBlockPackIdSchema,
    revision: positive,
    title,
    author: z.string().trim().max(300).optional(),
    genre: z.string().trim().max(200).optional(),
    tags: z.array(z.string().trim().min(1).max(80)).max(200).default([]),
    source: StoryBlockPackSourceSchema,
    chapters: z.array(StoryBlockPackChapterSchema).min(1).max(100_000),
    blocks: z.array(StoryBlockSchema).max(100_000),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime()
  })
  .strict();
export type StoryBlockPack = z.infer<typeof StoryBlockPackSchema>;

export const StoryBlockPackSummarySchema = z
  .object({
    packId: StoryBlockPackIdSchema,
    revision: positive,
    title,
    author: z.string().trim().max(300).optional(),
    genre: z.string().trim().max(200).optional(),
    tags: z.array(z.string().trim().min(1).max(80)).max(200).default([]),
    blockCount: z.number().int().nonnegative(),
    chapterCount: z.number().int().nonnegative(),
    totalChars: z.number().int().nonnegative(),
    sourceKind: z.enum(["analysis_source", "long_book"]),
    sourceId: StoryBlockPackSourceSchema.shape.sourceId,
    sourceRevision: StoryBlockPackSourceSchema.shape.sourceRevision,
    fingerprint: StoryBlockPackSourceSchema.shape.fingerprint.optional(),
    range: StoryBlockPackSourceSchema.shape.range.optional(),
    decompositionJobId: id.optional(),
    supplementaryLongBookId: id.optional(),
    updatedAt: z.string().datetime()
  })
  .strict();
export type StoryBlockPackSummary = z.infer<typeof StoryBlockPackSummarySchema>;

export const StoryBlockTextSegmentSchema = z
  .object({
    chapterId: id,
    chapterOrder: positive,
    chapterTitle: title,
    startCodePoint: codePoint,
    endCodePoint: positive,
    chapterCodePointLength: z.number().int().nonnegative(),
    coverage: StoryBlockCoverageSchema,
    sha256,
    text
  })
  .strict();
export type StoryBlockTextSegment = z.infer<typeof StoryBlockTextSegmentSchema>;

export const StoryBlockReadResultSchema = z
  .object({
    packId: id,
    packRevision: positive,
    block: StoryBlockSchema,
    text,
    contentHash: sha256,
    segments: z.array(StoryBlockTextSegmentSchema).min(1).max(1_000),
    chapterContext: z
      .object({
        chapterId: id,
        chapterOrder: positive,
        chapterTitle: title,
        fullText: text,
        startCodePoint: codePoint,
        endCodePoint: positive
      })
      .strict()
      .optional()
  })
  .strict();
export type StoryBlockReadResult = z.infer<typeof StoryBlockReadResultSchema>;

export const StoryBlockPackChapterReadResultSchema = z
  .object({
    packId: id,
    packRevision: positive,
    chapter: StoryBlockPackChapterSchema,
    text
  })
  .strict();
export type StoryBlockPackChapterReadResult = z.infer<
  typeof StoryBlockPackChapterReadResultSchema
>;
export const StoryBlockDeletePackResultSchema = z
  .object({ deleted: z.literal(true) })
  .strict();
export type StoryBlockDeletePackResult = z.infer<
  typeof StoryBlockDeletePackResultSchema
>;

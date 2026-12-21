import { z } from "zod";

const id = z.string().trim().min(1).max(256);
const title = z.string().trim().min(1).max(1024);
const count = z.number().int().nonnegative();
const hash = z.string().regex(/^[a-f0-9]{64}$/u);
const timestamp = z.string().datetime();

export const PlotFusionReferenceRangeSchema = z
  .strictObject({
    chapterId: id,
    startCodePoint: count,
    endCodePoint: count,
    sha256: hash
  })
  .refine((range) => range.startCodePoint < range.endCodePoint);
export type PlotFusionReferenceRange = z.infer<
  typeof PlotFusionReferenceRangeSchema
>;

export const PlotFusionReferenceManifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  releaseSeq: count,
  version: z.string().trim().min(1).max(120),
  publishedAt: timestamp,
  catalogKey: z.string().min(1).max(2048),
  catalogSha256: hash,
  catalogUncompressedSha256: hash,
  catalogBytes: count,
  bookCount: count
});
export type PlotFusionReferenceManifest = z.infer<
  typeof PlotFusionReferenceManifestSchema
>;

export const PlotFusionReferenceCatalogBookSchema = z.strictObject({
  catalogBookId: id,
  legacyWorkIds: z.array(id).max(100),
  editionId: id,
  title,
  author: z.string().trim().min(1).max(512),
  genre: z.string().trim().min(1).max(256),
  chapterCount: count,
  totalChars: count,
  cardCount: count,
  // Added by the official reference publisher for full-chapter coverage
  // metrics. Keep optional so older schemaVersion 1 catalogs remain readable.
  fullChapterCardCount: count.optional(),
  fullChapterRangeCount: count.optional(),
  indexKey: z.string().min(1).max(2048),
  indexSha256: hash,
  indexBytes: count
});
export type PlotFusionReferenceCatalogBook = z.infer<
  typeof PlotFusionReferenceCatalogBookSchema
>;

export const PlotFusionReferenceCatalogSchema = z.strictObject({
  schemaVersion: z.literal(1),
  releaseSeq: count,
  version: z.string().trim().min(1).max(120),
  publishedAt: timestamp,
  books: z.array(PlotFusionReferenceCatalogBookSchema).max(10000)
});
export type PlotFusionReferenceCatalog = z.infer<
  typeof PlotFusionReferenceCatalogSchema
>;

export const PlotFusionReferenceChapterSchema = z.strictObject({
  chapterId: id,
  order: z.number().int().positive(),
  volume: title.optional(),
  title,
  charCount: count,
  codePointLength: count,
  blobKey: z.string().min(1).max(2048),
  blobSha256: hash,
  textSha256: hash,
  blobBytes: count
});
export type PlotFusionReferenceChapter = z.infer<
  typeof PlotFusionReferenceChapterSchema
>;

export const PlotFusionReferenceCardSchema = z.strictObject({
  blockId: id,
  blockRevision: count,
  title,
  summary: z.string().max(32000),
  kind: z.string().trim().min(1).max(120),
  chapterLabel: title,
  ranges: z.array(PlotFusionReferenceRangeSchema).min(1).max(1000),
  charCount: count
});
export type PlotFusionReferenceCard = z.infer<
  typeof PlotFusionReferenceCardSchema
>;

export const PlotFusionReferenceBookIndexSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    catalogBookId: id,
    editionId: id,
    title,
    author: z.string().trim().min(1).max(512),
    genre: z.string().trim().min(1).max(256),
    chapters: z.array(PlotFusionReferenceChapterSchema).max(20000),
    cards: z.array(PlotFusionReferenceCardSchema).max(50000)
  })
  .superRefine((index, context) => {
    const seenOrders = new Set<number>();
    index.chapters.forEach((chapter, chapterIndex) => {
      if (seenOrders.has(chapter.order))
        context.addIssue({
          code: "custom",
          path: ["chapters", chapterIndex, "order"],
          message: "参考书章节序号不能重复。"
        });
      seenOrders.add(chapter.order);
    });
  });
export type PlotFusionReferenceBookIndex = z.infer<
  typeof PlotFusionReferenceBookIndexSchema
>;

export const PlotFusionPrefetchStatusSchema = z.strictObject({
  readyChapters: count,
  totalChapters: count,
  missingChapters: z.array(
    z.strictObject({
      catalogBookId: id,
      editionId: id,
      chapterId: id,
      title,
      reason: z.string().max(1000)
    })
  )
});
export type PlotFusionPrefetchStatus = z.infer<
  typeof PlotFusionPrefetchStatusSchema
>;

export const PlotFusionReferenceCatalogLoadSchema = z
  .strictObject({
    ready: z.boolean(),
    manifest: PlotFusionReferenceManifestSchema.optional(),
    catalog: PlotFusionReferenceCatalogSchema.optional(),
    message: z.string().max(1000).optional()
  })
  .refine((value) => !value.ready || (!!value.manifest && !!value.catalog));
export type PlotFusionReferenceCatalogLoad = z.infer<
  typeof PlotFusionReferenceCatalogLoadSchema
>;

import { z } from "zod";
import { EnvelopeBaseSchema } from "../envelope";
import { StoryBlockPackIdSchema } from "./schema";

const id = z.string().trim().min(1).max(160);
const revision = z.number().int().positive();
const range = z
  .object({ start: revision, end: revision })
  .strict()
  .refine((value) => value.end >= value.start, "结束章号不能小于起始章号");
const packRef = z.object({ packId: StoryBlockPackIdSchema }).strict();

export const StoryBlockMetaPatchSchema = z
  .object({
    characters: z.array(z.string().trim().min(1).max(120)).max(500).optional(),
    conflict: z.string().trim().max(2_000).optional(),
    hookOrPayoff: z.string().trim().max(2_000).optional(),
    turnSummary: z.string().trim().max(2_000).optional(),
    tags: z.array(z.string().trim().min(1).max(80)).max(200).optional()
  })
  .strict();
export type StoryBlockMetaPatch = z.infer<typeof StoryBlockMetaPatchSchema>;

export const StoryBlockListPacksInputSchema = z.object({}).strict();
export const StoryBlockGetPackInputSchema = packRef;
export const StoryBlockReadBlockTextInputSchema = z
  .object({ packId: StoryBlockPackIdSchema, blockId: id })
  .strict();
export const StoryBlockReadPackChapterInputSchema = z
  .object({ packId: StoryBlockPackIdSchema, chapterId: id })
  .strict();
export const StoryBlockCreatePackFromSourceInputSchema = z
  .object({
    source: z.discriminatedUnion("kind", [
      z
        .object({
          kind: z.literal("analysis_source"),
          sourceId: id,
          sourceRevision: revision.optional(),
          range: range.optional()
        })
        .strict(),
      z.object({ kind: z.literal("long_book"), bookId: id }).strict(),
      z.object({ kind: z.literal("decomposition"), jobId: id }).strict()
    ]),
    title: z.string().trim().max(300).optional(),
    author: z.string().trim().max(300).optional(),
    genre: z.string().trim().max(200).optional(),
    tags: z.array(z.string().trim().min(1).max(80)).max(200).optional()
  })
  .strict();
export const StoryBlockUpdatePackMetaInputSchema = packRef
  .extend({
    expectedRevision: revision,
    title: z.string().trim().max(300).optional(),
    author: z.string().trim().max(300).optional(),
    genre: z.string().trim().max(200).optional(),
    tags: z.array(z.string().trim().min(1).max(80)).max(200).optional()
  })
  .strict();
export const StoryBlockDeletePackInputSchema = packRef
  .extend({ expectedRevision: revision })
  .strict();
export const StoryBlockUpdateBlockInputSchema = packRef
  .extend({
    expectedRevision: revision,
    blockId: id,
    title: z.string().trim().max(300).optional(),
    summary: z.string().trim().max(4_000).optional(),
    meta: StoryBlockMetaPatchSchema.optional(),
    expandToFullChapter: z.boolean().optional()
  })
  .strict();
export const StoryBlockReorderBlocksInputSchema = packRef
  .extend({
    expectedRevision: revision,
    blockIds: z.array(id).min(1).max(100_000)
  })
  .strict();
export const StoryBlockDeleteBlockInputSchema = packRef
  .extend({ expectedRevision: revision, blockId: id })
  .strict();
export const StoryBlockMergeBlocksInputSchema = packRef
  .extend({
    expectedRevision: revision,
    blockIds: z.array(id).min(2).max(1_000),
    title: z.string().trim().max(300).optional(),
    summary: z.string().trim().max(4_000).optional(),
    meta: StoryBlockMetaPatchSchema.optional()
  })
  .strict();
export const StoryBlockSplitBlockInputSchema = packRef
  .extend({
    expectedRevision: revision,
    blockId: id,
    split: z.discriminatedUnion("mode", [
      z
        .object({ mode: z.literal("by_chapter"), afterChapterOrder: revision })
        .strict(),
      z
        .object({
          mode: z.literal("within_chapter"),
          chapterId: id,
          splitCodePoint: z.number().int().positive()
        })
        .strict()
    ]),
    firstTitle: z.string().trim().max(300).optional(),
    secondTitle: z.string().trim().max(300).optional(),
    firstSummary: z.string().trim().max(4_000).optional(),
    secondSummary: z.string().trim().max(4_000).optional()
  })
  .strict();
export const StoryBlockCreateManualBlockInputSchema = packRef
  .extend({
    expectedRevision: revision,
    title: z.string().trim().min(1).max(300),
    summary: z.string().trim().min(1).max(4_000),
    meta: StoryBlockMetaPatchSchema.optional(),
    selection: z.discriminatedUnion("mode", [
      z
        .object({
          mode: z.literal("chapters"),
          chapterIds: z.array(id).min(1).max(1_000)
        })
        .strict(),
      z
        .object({
          mode: z.literal("segment"),
          chapterId: id,
          startCodePoint: z.number().int().nonnegative(),
          endCodePoint: z.number().int().positive()
        })
        .strict()
    ]),
    insertAfterBlockId: id.optional()
  })
  .strict();
export type StoryBlockCreatePackFromSourceInput = z.infer<
  typeof StoryBlockCreatePackFromSourceInputSchema
>;
export type StoryBlockUpdatePackMetaInput = z.infer<
  typeof StoryBlockUpdatePackMetaInputSchema
>;
export type StoryBlockUpdateBlockInput = z.infer<
  typeof StoryBlockUpdateBlockInputSchema
>;
export type StoryBlockReorderBlocksInput = z.infer<
  typeof StoryBlockReorderBlocksInputSchema
>;
export type StoryBlockDeleteBlockInput = z.infer<
  typeof StoryBlockDeleteBlockInputSchema
>;
export type StoryBlockMergeBlocksInput = z.infer<
  typeof StoryBlockMergeBlocksInputSchema
>;
export type StoryBlockSplitBlockInput = z.infer<
  typeof StoryBlockSplitBlockInputSchema
>;
export type StoryBlockCreateManualBlockInput = z.infer<
  typeof StoryBlockCreateManualBlockInputSchema
>;

export const StoryBlockLibraryCoreOperationSchema = z.discriminatedUnion(
  "operation",
  [
    StoryBlockListPacksInputSchema.extend({
      operation: z.literal("listPacks")
    }),
    StoryBlockGetPackInputSchema.extend({ operation: z.literal("getPack") }),
    StoryBlockReadBlockTextInputSchema.extend({
      operation: z.literal("readBlockText")
    }),
    StoryBlockReadPackChapterInputSchema.extend({
      operation: z.literal("readPackChapter")
    }),
    StoryBlockCreatePackFromSourceInputSchema.extend({
      operation: z.literal("createPackFromSource")
    }),
    StoryBlockUpdatePackMetaInputSchema.extend({
      operation: z.literal("updatePackMeta")
    }),
    StoryBlockDeletePackInputSchema.extend({
      operation: z.literal("deletePack")
    }),
    StoryBlockUpdateBlockInputSchema.extend({
      operation: z.literal("updateBlock")
    }),
    StoryBlockReorderBlocksInputSchema.extend({
      operation: z.literal("reorderBlocks")
    }),
    StoryBlockDeleteBlockInputSchema.extend({
      operation: z.literal("deleteBlock")
    }),
    StoryBlockMergeBlocksInputSchema.extend({
      operation: z.literal("mergeBlocks")
    }),
    StoryBlockSplitBlockInputSchema.extend({
      operation: z.literal("splitBlock")
    }),
    StoryBlockCreateManualBlockInputSchema.extend({
      operation: z.literal("createManualBlock")
    })
  ]
);
export type StoryBlockLibraryCoreOperation = z.infer<
  typeof StoryBlockLibraryCoreOperationSchema
>;
export const StoryBlockLibraryCoreInputSchema = z
  .object({
    workspaceDirectory: z.string().min(1).max(4096),
    request: StoryBlockLibraryCoreOperationSchema
  })
  .strict();
export type StoryBlockLibraryCoreInput = z.infer<
  typeof StoryBlockLibraryCoreInputSchema
>;
const envelope = <T extends string, S extends z.ZodType>(type: T, payload: S) =>
  EnvelopeBaseSchema.extend({ type: z.literal(type), payload });
export const StoryBlockLibraryPublicCommandSchemas = [
  envelope("storyBlockLibrary.listPacks", StoryBlockListPacksInputSchema),
  envelope("storyBlockLibrary.getPack", StoryBlockGetPackInputSchema),
  envelope(
    "storyBlockLibrary.readBlockText",
    StoryBlockReadBlockTextInputSchema
  ),
  envelope(
    "storyBlockLibrary.readPackChapter",
    StoryBlockReadPackChapterInputSchema
  ),
  envelope(
    "storyBlockLibrary.createPackFromSource",
    StoryBlockCreatePackFromSourceInputSchema
  ),
  envelope(
    "storyBlockLibrary.updatePackMeta",
    StoryBlockUpdatePackMetaInputSchema
  ),
  envelope("storyBlockLibrary.deletePack", StoryBlockDeletePackInputSchema),
  envelope("storyBlockLibrary.updateBlock", StoryBlockUpdateBlockInputSchema),
  envelope(
    "storyBlockLibrary.reorderBlocks",
    StoryBlockReorderBlocksInputSchema
  ),
  envelope("storyBlockLibrary.deleteBlock", StoryBlockDeleteBlockInputSchema),
  envelope("storyBlockLibrary.mergeBlocks", StoryBlockMergeBlocksInputSchema),
  envelope("storyBlockLibrary.splitBlock", StoryBlockSplitBlockInputSchema),
  envelope(
    "storyBlockLibrary.createManualBlock",
    StoryBlockCreateManualBlockInputSchema
  )
] as const;
export const StoryBlockLibraryCommandSchemas = [
  ...StoryBlockLibraryPublicCommandSchemas,
  envelope("storyBlockLibrary.core", StoryBlockLibraryCoreInputSchema)
] as const;

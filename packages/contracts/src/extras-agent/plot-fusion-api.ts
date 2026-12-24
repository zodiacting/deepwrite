import { z } from "zod";
import { commandEnvelopeSchema } from "../envelope";
import {
  PlotFusionBlockSchema,
  PlotFusionSourceRefSchema,
  PlotFusionSessionSummarySchema,
  PlotFusionSessionSchema,
  PlotFusionKeySchema,
  PlotFusionPatchSchema,
  PlotFusionSliceCatalogSchema,
  PlotFusionSliceKeySchema,
  PlotFusionReferenceSourceRefSchema
} from "./plot-fusion";
import {
  PlotFusionPrefetchStatusSchema,
  PlotFusionReferenceCatalogLoadSchema
} from "./plot-fusion-reference";
import { StoryBlockPackIdSchema } from "../story-blocks/schema";

const session = z.strictObject({ sessionId: PlotFusionKeySchema });
const empty = z.strictObject({});
const id = z.string().min(1).max(256);
const chapter = z.object({
  id,
  index: z.number().int().nonnegative(),
  title: z.string(),
  charCount: z.number().nonnegative(),
  codePointLength: z.number().int().nonnegative().optional(),
  textSha256: z
    .string()
    .regex(/^[a-f0-9]{64}$/u)
    .optional()
});
const chapterRequest = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("saved"),
    sourceId: PlotFusionKeySchema,
    revision: z.number().int().positive().optional()
  }),
  z.strictObject({ kind: z.literal("long"), bookId: id }),
  z.strictObject({ kind: z.literal("shelf"), workId: id })
]);
export const PlotFusionRequests = {
  listSessions: empty,
  getSession: session,
  createSession: PlotFusionPatchSchema,
  updateSession: session.extend({ patch: PlotFusionPatchSchema }),
  deleteSession: session,
  rebuildContext: session.extend({
    draftSummary: z.string().max(32000).optional()
  }),
  listSources: z.strictObject({ excludeLongBookId: id.optional() }),
  refreshReferenceCatalog: z.strictObject({ force: z.boolean().optional() }),
  prefetchReferenceBlocks: z.strictObject({
    blocks: z.array(PlotFusionReferenceSourceRefSchema).max(256)
  }),
  listChapters: z.discriminatedUnion("kind", [
    ...chapterRequest.options,
    z.strictObject({
      kind: z.literal("story_block_pack"),
      packId: StoryBlockPackIdSchema
    }),
    z.strictObject({
      kind: z.literal("reference"),
      catalogBookId: id,
      editionId: id
    })
  ]),
  listDecompositionBlocks: z.strictObject({ jobId: id }),
  previewBlock: z.strictObject({
    sourceRef: PlotFusionSourceRefSchema,
    title: z.string().max(1024).optional(),
    summary: z.string().max(32000).optional()
  }),
  getSlices: PlotFusionSliceKeySchema,
  saveSlices: PlotFusionSliceCatalogSchema
};
export const PlotFusionSourceSummarySchema = z.object({
  kind: z.enum([
    "saved",
    "decomposition",
    "long",
    "shelf",
    "reference",
    "story_block_pack"
  ]),
  id,
  title: z.string(),
  chapterCount: z.number().int().nonnegative().optional(),
  catalogBookId: id.optional(),
  editionId: id.optional()
});
export const PlotFusionResponses = {
  listSessions: z.array(PlotFusionSessionSummarySchema),
  getSession: PlotFusionSessionSchema,
  createSession: PlotFusionSessionSchema,
  updateSession: PlotFusionSessionSchema,
  deleteSession: z.boolean(),
  rebuildContext: PlotFusionSessionSchema,
  listSources: PlotFusionSourceSummarySchema.array(),
  refreshReferenceCatalog: PlotFusionReferenceCatalogLoadSchema,
  prefetchReferenceBlocks: PlotFusionPrefetchStatusSchema,
  listChapters: z.object({
    chapters: z.array(chapter),
    revision: z.number().int().positive().optional(),
    fingerprint: z.string().optional(),
    bookUpdatedAt: z.string().datetime().optional(),
    editionId: id.optional(),
    catalogBookId: id.optional(),
    blocks: z.array(PlotFusionBlockSchema).optional()
  }),
  listDecompositionBlocks: z.array(PlotFusionBlockSchema),
  previewBlock: z.object({
    block: PlotFusionBlockSchema,
    text: z.string(),
    contentHash: z.string(),
    segments: z
      .array(
        z
          .object({
            chapterId: id,
            startCodePoint: z.number().int().nonnegative(),
            endCodePoint: z.number().int().positive(),
            text: z.string()
          })
          .refine((segment) => segment.endCodePoint > segment.startCodePoint)
      )
      .optional()
  }),
  getSlices: PlotFusionSliceCatalogSchema.nullable(),
  saveSlices: PlotFusionSliceCatalogSchema
};
export type PlotFusionMethod = keyof typeof PlotFusionRequests;
export type PlotFusionRequest<K extends PlotFusionMethod> = z.infer<
  (typeof PlotFusionRequests)[K]
>;
export type PlotFusionResponse<K extends PlotFusionMethod> = z.infer<
  (typeof PlotFusionResponses)[K]
>;
function command<K extends PlotFusionMethod>(key: K) {
  return commandEnvelopeSchema(`plotFusion.${key}` as const).extend({
    payload: PlotFusionRequests[key]
  });
}
export const PlotFusionCommandSchemas = [
  command("listSessions"),
  command("getSession"),
  command("createSession"),
  command("updateSession"),
  command("deleteSession"),
  command("rebuildContext"),
  command("listSources"),
  command("refreshReferenceCatalog"),
  command("prefetchReferenceBlocks"),
  command("listChapters"),
  command("listDecompositionBlocks"),
  command("previewBlock"),
  command("getSlices"),
  command("saveSlices")
] as const;

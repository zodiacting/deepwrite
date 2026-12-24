import { z } from "zod";

import { EnvelopeBaseSchema } from "../envelope";
import {
  PlotFusionBlockSchema,
  PlotFusionCacheRetentionSchema,
  PlotFusionSessionSchema,
  PlotFusionSessionSummarySchema
} from "../extras-agent/plot-fusion";
import type { PlotFusionApi } from "../extras-agent/api";
import {
  BookPlotFusionBookRefSchema,
  BookPlotFusionStateSchema,
  BookPlotFusionTargetLinkSchema
} from "./state";

export const BookPlotFusionStatePatchSchema = z
  .strictObject({
    includeRawText: z.boolean().optional(),
    blockedNames: BookPlotFusionStateSchema.shape.blockedNames.optional(),
    mainSourceId: BookPlotFusionStateSchema.shape.mainSourceId.optional(),
    mainSourceOverrides:
      BookPlotFusionStateSchema.shape.mainSourceOverrides.optional(),
    cacheRetention: PlotFusionCacheRetentionSchema.optional(),
    blocks: BookPlotFusionStateSchema.shape.blocks.optional(),
    tree: BookPlotFusionStateSchema.shape.tree.optional(),
    legacyDrafts: BookPlotFusionStateSchema.shape.legacyDrafts.optional(),
    activeLegacyDraftId:
      BookPlotFusionStateSchema.shape.activeLegacyDraftId.optional(),
    legacySourceSessionId: z
      .string()
      .trim()
      .min(1)
      .max(256)
      .nullable()
      .optional(),
    migratedFromRewriteSourceAt: z.string().datetime().nullable().optional()
  })
  .refine((patch) => Object.keys(patch).length > 0, {
    message: "融梗状态变更不能为空。"
  });
export type BookPlotFusionStatePatch = z.infer<
  typeof BookPlotFusionStatePatchSchema
>;

export const BookPlotFusionGetStateInputSchema = z.strictObject({
  book: BookPlotFusionBookRefSchema
});
export type BookPlotFusionGetStateInput = z.infer<
  typeof BookPlotFusionGetStateInputSchema
>;

export const BookPlotFusionUpdateStateInputSchema = z.strictObject({
  book: BookPlotFusionBookRefSchema,
  expectedRevision: z.number().int().nonnegative(),
  patch: BookPlotFusionStatePatchSchema
});
export type BookPlotFusionUpdateStateInput = z.infer<
  typeof BookPlotFusionUpdateStateInputSchema
>;

export const BookPlotFusionLinkTargetsInputSchema = z.strictObject({
  book: BookPlotFusionBookRefSchema,
  expectedRevision: z.number().int().nonnegative(),
  nodeId: z.string().trim().min(1).max(256),
  links: z.array(BookPlotFusionTargetLinkSchema).max(256)
});
export type BookPlotFusionLinkTargetsInput = z.infer<
  typeof BookPlotFusionLinkTargetsInputSchema
>;

export const BookPlotFusionMigrateLegacySessionInputSchema = z.strictObject({
  sessionId: z.string().trim().min(1).max(256),
  projectType: z.enum(["short", "script", "long"]),
  title: z.string().trim().min(1).max(256),
  genre: z.string().trim().min(1).max(128)
});
export type BookPlotFusionMigrateLegacySessionInput = z.infer<
  typeof BookPlotFusionMigrateLegacySessionInputSchema
>;

/** Main-to-Core snapshot; Main replaces untrusted Renderer data with its account-authorized read. */
export const BookPlotFusionMigrateLegacySessionAtCoreInputSchema =
  BookPlotFusionMigrateLegacySessionInputSchema.extend({
    legacySession: PlotFusionSessionSchema
  });
export type BookPlotFusionMigrateLegacySessionAtCoreInput = z.infer<
  typeof BookPlotFusionMigrateLegacySessionAtCoreInputSchema
>;

export const BookPlotFusionMigratedBookResultSchema = z.strictObject({
  book: BookPlotFusionBookRefSchema,
  title: z.string().trim().min(1).max(256),
  state: BookPlotFusionStateSchema
});
export type BookPlotFusionMigratedBookResult = z.infer<
  typeof BookPlotFusionMigratedBookResultSchema
>;

export const BookPlotFusionListLegacySessionsResultSchema = z.object({
  sessions: z.array(PlotFusionSessionSummarySchema)
});
export type BookPlotFusionListLegacySessionsResult = z.infer<
  typeof BookPlotFusionListLegacySessionsResultSchema
>;

export const BookPlotFusionReadSourceBlockInputSchema = z.strictObject({
  book: BookPlotFusionBookRefSchema,
  blockId: z.string().trim().min(1).max(120),
  startCodePoint: z.number().int().nonnegative().default(0),
  limitCodePoints: z.number().int().positive().max(12_000).default(12_000)
});
export type BookPlotFusionReadSourceBlockInput = z.input<
  typeof BookPlotFusionReadSourceBlockInputSchema
>;

export const BookPlotFusionSourceBlockPageSchema = z
  .strictObject({
    block: PlotFusionBlockSchema.pick({
      blockId: true,
      title: true,
      summary: true,
      charCount: true,
      estimatedTokens: true
    }),
    text: z.string(),
    contentHash: z.string().regex(/^[a-f0-9]{64}$/u),
    startCodePoint: z.number().int().nonnegative(),
    endCodePoint: z.number().int().nonnegative(),
    totalCodePoints: z.number().int().nonnegative(),
    hasMore: z.boolean()
  })
  .superRefine((page, context) => {
    if (page.endCodePoint < page.startCodePoint) {
      context.addIssue({
        code: "custom",
        path: ["endCodePoint"],
        message: "原文分页结束位置不能早于起始位置。"
      });
    }
    if (page.endCodePoint > page.totalCodePoints) {
      context.addIssue({
        code: "custom",
        path: ["endCodePoint"],
        message: "原文分页结束位置不能超过全文长度。"
      });
    }
    if (
      Array.from(page.text).length !==
      page.endCodePoint - page.startCodePoint
    ) {
      context.addIssue({
        code: "custom",
        path: ["text"],
        message: "原文分页文本与码点范围不一致。"
      });
    }
    if (page.hasMore !== page.endCodePoint < page.totalCodePoints) {
      context.addIssue({
        code: "custom",
        path: ["hasMore"],
        message: "原文分页是否续读与全文范围不一致。"
      });
    }
  });
export type BookPlotFusionSourceBlockPage = z.infer<
  typeof BookPlotFusionSourceBlockPageSchema
>;

export const BookPlotFusionRunSourceReadInputSchema = z.strictObject({
  blockId: z.string().trim().min(1).max(120),
  startCodePoint: z.number().int().nonnegative().default(0),
  limitCodePoints: z.number().int().positive().max(12_000).default(12_000)
});
export type BookPlotFusionRunSourceReadInput = z.input<
  typeof BookPlotFusionRunSourceReadInputSchema
>;

export const BookPlotFusionGetStateCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("bookPlotFusion.getState"),
    payload: BookPlotFusionGetStateInputSchema
  });
export const BookPlotFusionUpdateStateCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("bookPlotFusion.updateState"),
    payload: BookPlotFusionUpdateStateInputSchema
  });
export const BookPlotFusionLinkTargetsCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("bookPlotFusion.linkTargets"),
    payload: BookPlotFusionLinkTargetsInputSchema
  });
export const BookPlotFusionMigrateLegacySessionCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("bookPlotFusion.migrateLegacySession"),
    payload: BookPlotFusionMigrateLegacySessionInputSchema
  });
export const BookPlotFusionMigrateLegacySessionAtCoreCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("bookPlotFusion.migrateLegacySessionAtCore"),
    payload: BookPlotFusionMigrateLegacySessionAtCoreInputSchema
  });
export const BookPlotFusionListLegacySessionsCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("bookPlotFusion.listLegacySessions"),
    payload: z.object({}).strict()
  });

export const BookPlotFusionReadRunSourceBlockCommandEnvelopeSchema =
  EnvelopeBaseSchema.extend({
    type: z.literal("bookPlotFusion.readRunSourceBlock"),
    payload: BookPlotFusionRunSourceReadInputSchema
  });

export const BookPlotFusionCommandEnvelopeSchema = z.discriminatedUnion(
  "type",
  [
    BookPlotFusionGetStateCommandEnvelopeSchema,
    BookPlotFusionUpdateStateCommandEnvelopeSchema,
    BookPlotFusionLinkTargetsCommandEnvelopeSchema,
    BookPlotFusionMigrateLegacySessionCommandEnvelopeSchema,
    BookPlotFusionMigrateLegacySessionAtCoreCommandEnvelopeSchema,
    BookPlotFusionListLegacySessionsCommandEnvelopeSchema,
    BookPlotFusionReadRunSourceBlockCommandEnvelopeSchema
  ]
);
export type BookPlotFusionCommandEnvelope = z.infer<
  typeof BookPlotFusionCommandEnvelopeSchema
>;

export interface BookPlotFusionApi extends Pick<
  PlotFusionApi,
  | "listSources"
  | "refreshReferenceCatalog"
  | "prefetchReferenceBlocks"
  | "listChapters"
  | "listDecompositionBlocks"
  | "previewBlock"
  | "getSlices"
  | "saveSlices"
> {
  getState(
    input: BookPlotFusionGetStateInput
  ): Promise<import("./state").BookPlotFusionState>;
  updateState(
    input: BookPlotFusionUpdateStateInput
  ): Promise<import("./state").BookPlotFusionState>;
  linkTargets(
    input: BookPlotFusionLinkTargetsInput
  ): Promise<import("./state").BookPlotFusionState>;
  migrateLegacySession(
    input: BookPlotFusionMigrateLegacySessionInput
  ): Promise<BookPlotFusionMigratedBookResult>;
  listLegacySessions(): Promise<BookPlotFusionListLegacySessionsResult>;
  readSourceBlock(
    input: BookPlotFusionReadSourceBlockInput
  ): Promise<BookPlotFusionSourceBlockPage>;
}

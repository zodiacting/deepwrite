import { z } from "zod";
import { BookPlotFusionBookRefSchema } from "./state";
import { PlotFusionCacheRetentionSchema } from "../extras-agent/plot-fusion";

export const BookPlotFusionFocusSchema = z.strictObject({
  view: z.enum(["workspace", "fusion"]),
  expectedRevision: z.number().int().nonnegative().optional(),
  focusedNodeIds: z
    .array(z.string().trim().min(1).max(256))
    .max(2048)
    .optional(),
  targetIds: z.array(z.string().trim().min(1).max(256)).max(2048).optional()
});
export type BookPlotFusionFocus = z.infer<typeof BookPlotFusionFocusSchema>;

/** Only identifiers are saved with an unsent prompt; never duplicate source text. */
export const FusionDraftScopeSchema = z.strictObject({
  book: BookPlotFusionBookRefSchema,
  nodeIds: BookPlotFusionFocusSchema.shape.focusedNodeIds.unwrap().min(1),
  revision: z.number().int().nonnegative(),
  fullTree: z.boolean()
});
export type FusionDraftScope = z.infer<typeof FusionDraftScopeSchema>;

/** Main-only, prompt-time prefix material; never accepted by session.prompt. */
export const BookPlotFusionRunPayloadSchema = z.strictObject({
  book: BookPlotFusionBookRefSchema,
  generation: z.number().int().nonnegative(),
  scopeKey: z.string().trim().min(1).max(256),
  activeNodeIds: z.array(z.string().trim().min(1).max(256)).max(2048),
  // Context can include neighboring events and style examples. Only the direct
  // working set is eligible for links after the author accepts a proposal.
  linkNodeIds: z.array(z.string().trim().min(1).max(256)).max(2048).optional(),
  corpusRootHash: z.string().regex(/^[a-f0-9]{64}$/u),
  corpusMode: z.enum(["base", "append", "none"]),
  corpusMessage: z.string().max(8_000_000).optional(),
  // A fresh agent cannot use the originating agent's incremental prefix.
  handoffPrefix: z
    .strictObject({
      corpusMessage: z.string().max(8_000_000),
      treeMessage: z.string().max(512_000)
    })
    .optional(),
  treeHash: z.string().regex(/^[a-f0-9]{64}$/u),
  treeMessage: z.string().max(512_000).optional(),
  warning: z.string().max(2_000).optional(),
  cacheRetention: PlotFusionCacheRetentionSchema
});
export type BookPlotFusionRunPayload = z.infer<
  typeof BookPlotFusionRunPayloadSchema
>;

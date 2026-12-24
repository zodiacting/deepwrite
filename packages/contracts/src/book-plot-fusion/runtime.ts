import { z } from "zod";
import { BookPlotFusionBookRefSchema } from "./state";
import { PlotFusionCacheRetentionSchema } from "../extras-agent/plot-fusion";

export const BookPlotFusionFocusSchema = z.strictObject({
  view: z.enum(["workspace", "fusion"]),
  focusedNodeIds: z
    .array(z.string().trim().min(1).max(256))
    .max(2048)
    .optional(),
  targetIds: z.array(z.string().trim().min(1).max(256)).max(2048).optional()
});
export type BookPlotFusionFocus = z.infer<typeof BookPlotFusionFocusSchema>;

/** Main-only, prompt-time prefix material; never accepted by session.prompt. */
export const BookPlotFusionRunPayloadSchema = z.strictObject({
  book: BookPlotFusionBookRefSchema,
  generation: z.number().int().nonnegative(),
  scopeKey: z.string().trim().min(1).max(256),
  activeNodeIds: z.array(z.string().trim().min(1).max(256)).max(2048),
  corpusRootHash: z.string().regex(/^[a-f0-9]{64}$/u),
  corpusMode: z.enum(["base", "append", "none"]),
  corpusMessage: z.string().max(8_000_000).optional(),
  treeHash: z.string().regex(/^[a-f0-9]{64}$/u),
  treeMessage: z.string().max(512_000).optional(),
  warning: z.string().max(2_000).optional(),
  cacheRetention: PlotFusionCacheRetentionSchema
});
export type BookPlotFusionRunPayload = z.infer<
  typeof BookPlotFusionRunPayloadSchema
>;

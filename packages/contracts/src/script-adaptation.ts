import { z } from "zod";

/** A screenplay reads its source novel without sharing its manuscript. */
export const ScriptAdaptationSourceSchema = z
  .object({
    bookId: z.string().trim().min(1).max(512),
    title: z.string().trim().min(1).max(256),
    sessionId: z.string().min(1).max(512).optional(),
    /** Prior planning sessions remain readable when the author starts another chat. */
    sessionIds: z.array(z.string().min(1).max(512)).optional()
  })
  .strict();
export type ScriptAdaptationSource = z.infer<
  typeof ScriptAdaptationSourceSchema
>;

export const ScriptAdaptationInputSchema = z
  .object({
    source: ScriptAdaptationSourceSchema,
    /** Full handoff, never a silently truncated summary of a confirmed plan. */
    planningNotes: z.string().max(2_000_000)
  })
  .strict();

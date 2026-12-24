import { z } from "zod";

const ContinuityForeshadowingInputSchema = z.object({
  beatId: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(256),
  note: z.string().max(4_000)
});

export const ContinuityStateTaskInputSchema = z
  .object({
    jobId: z.string().trim().min(1).max(120),
    workspaceType: z.enum(["long", "script"]),
    workspaceId: z.string().trim().min(1).max(160),
    sectionId: z.string().trim().min(1).max(160),
    sectionTitle: z.string().trim().min(1).max(256),
    /** Only the saved body snapshot is sent; callers discard stale results. */
    sourceRevision: z.string().trim().min(1).max(256),
    body: z.string().trim().min(1).max(200_000),
    foreshadowing: z.array(ContinuityForeshadowingInputSchema).max(200)
  })
  .strict();
export type ContinuityStateTaskInput = z.infer<
  typeof ContinuityStateTaskInputSchema
>;

export const ContinuityStateTouchpointSchema = z
  .object({
    beatId: z.string().trim().min(1).max(160),
    status: z.enum(["committed", "missed"]),
    note: z.string().trim().min(1).max(4_000),
    /** Must be an exact substring of the saved body before it is trusted. */
    quote: z.string().trim().max(1_000)
  })
  .strict();

export const ContinuityStateDraftSchema = z
  .object({
    workspaceType: z.enum(["long", "script"]),
    workspaceId: z.string().trim().min(1).max(160),
    sectionId: z.string().trim().min(1).max(160),
    sectionTitle: z.string().trim().min(1).max(256),
    sourceRevision: z.string().trim().min(1).max(256),
    chapterEndState: z.string().trim().min(1).max(20_000),
    handoff: z.string().trim().min(1).max(20_000),
    characterState: z.string().trim().min(1).max(20_000),
    foreshadowing: z.array(ContinuityStateTouchpointSchema).max(200)
  })
  .strict();
export type ContinuityStateDraft = z.infer<typeof ContinuityStateDraftSchema>;

export const ContinuityStateProfileSchema = z.object({
  id: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(500),
  systemPrompt: z.string().trim().min(1).max(12_000),
  builtin: z.boolean().optional()
});
export type ContinuityStateProfile = z.infer<
  typeof ContinuityStateProfileSchema
>;

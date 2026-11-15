import { z } from "zod";

export const TeamOutputDetailSchema = z.enum([
  "standard",
  "detailed",
  "complete"
]);
export type TeamOutputDetail = z.infer<typeof TeamOutputDetailSchema>;
export const TeamOutputSettingsSchema = z.object({
  writing: TeamOutputDetailSchema.default("complete"),
  review: TeamOutputDetailSchema.default("detailed")
});
export type TeamOutputSettings = z.infer<typeof TeamOutputSettingsSchema>;
export const createDefaultTeamOutputSettings = (): TeamOutputSettings => ({
  writing: "complete",
  review: "detailed"
});

export const TEAM_RESULT_MAX_CHARACTERS = 2_000_000;
export const TEAM_RESULT_PAGE_CHARACTERS = 8_000;
export const TeamResultMetadataSchema = z.object({
  continuedFrom: z.string().min(1).max(200).optional(),
  characterCount: z.number().int().nonnegative(),
  complete: z.boolean(),
  completedSections: z.array(z.string().min(1).max(120)).default([]),
  missingSections: z.array(z.string().min(1).max(120)).default([])
});
export type TeamResultMetadata = z.infer<typeof TeamResultMetadataSchema>;

export const TeamResultReadQuerySchema = z.object({
  sessionId: z.string().min(1).max(200),
  resultId: z.string().min(1).max(200),
  offset: z.number().int().min(0).max(TEAM_RESULT_MAX_CHARACTERS).default(0),
  limit: z
    .number()
    .int()
    .min(1)
    .max(12_000)
    .default(TEAM_RESULT_PAGE_CHARACTERS)
});
export type TeamResultReadQuery = z.infer<typeof TeamResultReadQuerySchema>;
export const TeamResultReadPageSchema = z.object({
  resultId: z.string().min(1),
  continuedFrom: z.string().min(1).max(200).optional(),
  content: z.string().max(12_000),
  totalCharacters: z.number().int().nonnegative(),
  nextOffset: z.number().int().nonnegative().nullable(),
  complete: z.boolean(),
  completedSections: z.array(z.string()),
  missingSections: z.array(z.string())
});
export const TeamResultReadResultSchema = TeamResultReadPageSchema.nullable();
export type TeamResultReadResult = z.infer<typeof TeamResultReadResultSchema>;

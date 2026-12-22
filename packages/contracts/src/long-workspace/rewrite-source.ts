import { z } from "zod";
import { StoryBlockPackIdSchema } from "../story-blocks/schema";

export const LongRewriteBlockStatusSchema = z.enum([
  "pending",
  "used",
  "skipped"
]);
export type LongRewriteBlockStatus = z.infer<
  typeof LongRewriteBlockStatusSchema
>;

export const LongRewriteSourceSchema = z.strictObject({
  packId: StoryBlockPackIdSchema,
  packTitle: z.string().trim().min(1).max(300),
  linkedAt: z.string().datetime(),
  blockStatuses: z.record(
    z.string().min(1).max(256),
    LongRewriteBlockStatusSchema
  ),
  blockNotes: z.record(z.string().min(1).max(256), z.string().max(1000))
});
export type LongRewriteSource = z.infer<typeof LongRewriteSourceSchema>;

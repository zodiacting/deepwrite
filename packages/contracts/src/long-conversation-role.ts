import { z } from "zod";

/** Explicit long-form conversation function; absent metadata keeps legacy routing. */
export const LongConversationRoleSchema = z.enum([
  "auto",
  "planning",
  "drafting",
  "review"
]);
export type LongConversationRole = z.infer<typeof LongConversationRoleSchema>;

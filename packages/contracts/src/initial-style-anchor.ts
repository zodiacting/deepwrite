import { z } from "zod";

/** Only the chosen prose passage is public; the skill and other samples stay private. */
export const InitialStyleAnchorSchema = z.strictObject({
  id: z.string().min(1).max(100),
  title: z.string().min(1).max(200),
  author: z.string().min(1).max(100),
  chapter: z.string().min(1).max(200),
  sourceId: z.string().min(1).max(100),
  sha256: z.string().regex(/^[a-f0-9]{64}$/u),
  excerpt: z.string().min(500).max(1500)
});
export type InitialStyleAnchor = z.infer<typeof InitialStyleAnchorSchema>;

export const InitialStyleAnchorCardSchema = InitialStyleAnchorSchema.extend({
  keywords: z.array(z.string().min(2).max(80)).min(1).max(80),
  sourceSha256: z.string().regex(/^[a-f0-9]{64}$/u)
});

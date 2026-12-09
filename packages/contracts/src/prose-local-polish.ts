import { z } from "zod";

export const ProseLocalPolishRequestSchema = z.strictObject({
  targets: z
    .array(
      z.strictObject({
        paragraph: z.number().int().positive(),
        before: z.string().min(1),
        reasons: z.array(z.string()).min(1),
        position: z.enum(["any", "ending"]),
        immutableTokens: z.array(z.string())
      })
    )
    .min(1)
});

export const ProseLocalPolishPatchSchema = z.strictObject({
  edits: z
    .array(
      z.strictObject({
        paragraph: z.number().int().positive(),
        before: z.string().min(1),
        after: z.string().min(1)
      })
    )
    .min(1)
});

export const ProseLocalPolishResultSchema = z.discriminatedUnion("ok", [
  z.strictObject({ ok: z.literal(true), text: z.string() }),
  z.strictObject({ ok: z.literal(false), reason: z.string() })
]);

export type ProseLocalPolishRequest = z.infer<
  typeof ProseLocalPolishRequestSchema
>;
export type ProseLocalPolishResult = z.infer<
  typeof ProseLocalPolishResultSchema
>;

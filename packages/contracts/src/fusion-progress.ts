import { z } from "zod";
import { LongBookAnalysisSavedSourceIdSchema } from "./long-book-analysis-sources";

const hash = z.string().regex(/^[a-f0-9]{64}$/);
const head = z.string().uuid().nullable();
const text = z.string().trim().min(1).max(240);
const index = z.number().int().min(0).max(100_000);
// Positions are relative to the normalized, immutable edition. Never persist
// page text, the quotation, a local path, prompts or the user's consent.
export const FusionFindingSchema = z
  .object({
    start: z.number().int().min(0).max(1199),
    length: z.number().int().min(8).max(100),
    kind: z.enum(["stakes", "reversal", "bond", "growth", "mystery"]),
    event: text,
    appeal: text,
    focus: text
  })
  .strict();
const Finding = FusionFindingSchema;
export type FusionFinding = z.infer<typeof Finding>;
const identity = {
  shelfKey: hash,
  sourceId: LongBookAnalysisSavedSourceIdSchema,
  fingerprint: hash,
  revision: z.string().regex(/^V[1-9]\d{0,15}$/)
};
export const FusionProgressRequestSchema = z.discriminatedUnion("action", [
  z.object({ ...identity, action: z.literal("read") }).strict(),
  z
    .object({
      ...identity,
      action: z.literal("append"),
      expectedHead: head,
      ordinal: index,
      finding: Finding.refine((f) => f.start + f.length <= 1200).nullable()
    })
    .strict(),
  z
    .object({ ...identity, action: z.literal("clear"), expectedHead: head })
    .strict()
]);
export type FusionProgressRequest = z.infer<typeof FusionProgressRequestSchema>;
export const FusionProgressSchema = z
  .object({
    version: z.literal(1),
    head,
    completed: index,
    findings: z.array(Finding.extend({ ordinal: index })).max(2000)
  })
  .strict()
  .refine(
    (s) =>
      s.findings.every(
        (f, i) =>
          f.start + f.length <= 1200 &&
          f.ordinal < s.completed &&
          (i === 0 || s.findings[i - 1]!.ordinal < f.ordinal)
      ),
    "Unexpected reading order"
  );
export type FusionProgress = z.infer<typeof FusionProgressSchema>;

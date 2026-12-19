import { z } from "zod";

const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/);
const text = (limit: number) => z.string().trim().min(1).max(limit);
/** Public projection only. No files, reviewer identity, rights records or account fields. */
export const FusionCaseSchema = z
  .object({
    id,
    workId: id,
    title: text(160),
    author: text(120),
    genre: text(120),
    chapter: text(256),
    // Zero-based code-point offset in the normalized chapter, not the entire manuscript.
    start: z.number().int().min(0).max(10_000_000),
    excerpt: text(1200),
    quote: text(160),
    event: text(240),
    appeal: text(240),
    setup: text(240),
    payoff: text(240),
    origin: z
      .strictObject({
        stage: z.enum(["early", "middle", "late"]),
        kind: text(30),
        chapterIndex: z.number().int().nonnegative(),
        chapters: z.number().int().positive(),
        automatic: z.boolean(),
        // Editorial and inferred motif labels, never a source quotation.
        keep: text(48).optional(),
        premise: text(48).optional(),
        echo: z.strictObject({ prior: id, anchor: text(12) }).optional()
      })
      .optional(),
    focus: text(240)
  })
  .strict()
  .superRefine(({ excerpt, quote, focus }, ctx) => {
    if (
      [...quote].length < 8 ||
      excerpt.indexOf(quote) < 0 ||
      excerpt.indexOf(quote) !== excerpt.lastIndexOf(quote)
    )
      ctx.addIssue({
        code: "custom",
        path: ["quote"],
        message: "Evidence must match one continuous passage exactly once."
      });
    if (focus.includes(quote))
      ctx.addIssue({
        code: "custom",
        path: ["focus"],
        message: "Use an abstraction, not the quotation."
      });
  });
export type FusionCase = z.infer<typeof FusionCaseSchema>;
function catalog(limit: number, local: boolean) {
  return z
    .object({
      schemaVersion: z.literal(1),
      version: z.string().regex(/^\d+\.\d+\.\d+$/),
      cases: z.array(FusionCaseSchema).max(limit)
    })
    .strict()
    .superRefine(({ cases }, ctx) => {
      const ids = new Set<string>(),
        works = new Map<string, string>(),
        labels = new Map<string, string>();
      const byId = new Map(cases.map((c) => [c.id, c]));
      for (const [i, row] of cases.entries()) {
        const link = row.origin?.echo;
        if (link) {
          const prior = byId.get(link.prior);
          if (
            !local ||
            !prior?.origin ||
            prior.workId !== row.workId ||
            prior.origin.chapterIndex >= row.origin!.chapterIndex ||
            link.anchor.length < 2 ||
            !prior.quote.includes(link.anchor) ||
            !row.quote.includes(link.anchor)
          )
            ctx.addIssue({
              code: "custom",
              path: ["cases", i, "origin"],
              message: "Invalid earlier evidence."
            });
        }
        if (
          local &&
          (!row.origin ||
            row.quote !== row.excerpt ||
            !row.id.startsWith(row.workId + "-"))
        )
          ctx.addIssue({
            code: "custom",
            path: ["cases", i],
            message: "Missing local evidence."
          });
        const label = JSON.stringify([row.author, row.title]);
        if (
          ids.has(row.id) ||
          (works.has(row.workId) && works.get(row.workId) !== label) ||
          (labels.has(label) && labels.get(label) !== row.workId)
        )
          ctx.addIssue({
            code: "custom",
            path: ["cases", i],
            message: "Duplicate case or inconsistent book identity."
          });
        ids.add(row.id);
        works.set(row.workId, label);
        labels.set(label, row.workId);
      }
    });
}
export const FusionCaseCatalogSchema = catalog(200, false);
// This envelope is never accepted by the remote catalog endpoint.
export const FusionShelfSchema = catalog(60000, true);
export type FusionCaseCatalog = z.infer<typeof FusionCaseCatalogSchema>;

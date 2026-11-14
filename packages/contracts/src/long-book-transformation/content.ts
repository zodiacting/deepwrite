import { z } from "zod";

export const TransformationIdSchema = z
  .string()
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9_:-]{0,119}$/u);
export const TransformationKindSchema = z.enum([
  "screenplay_adaptation",
  "condensation"
]);
export type TransformationKind = z.infer<typeof TransformationKindSchema>;
export const TransformationWorkPhaseSchema = z.enum([
  "diagnose",
  "structure",
  "plan",
  "draft",
  "review"
]);
export type TransformationWorkPhase = z.infer<
  typeof TransformationWorkPhaseSchema
>;
const text = (max = 8000) => z.string().trim().min(1).max(max);
export const TransformationOrdersSchema = z
  .array(z.number().int().min(1).max(10_000))
  .min(1)
  .max(10_000);
export const TransformationSourceSchema = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("decomposition"), jobId: TransformationIdSchema })
    .strict(),
  z
    .object({ kind: z.literal("long"), bookId: TransformationIdSchema })
    .strict(),
  z
    .object({
      kind: z.literal("imported"),
      sourceId: TransformationIdSchema,
      confirmationId: TransformationIdSchema,
      sourceRevision: z.number().int().positive()
    })
    .strict()
]);
export type TransformationSource = z.infer<typeof TransformationSourceSchema>;
export const TransformationOptionsSchema = z
  .object({
    targetTitle: text(256),
    brief: z.string().trim().max(8000).default(""),
    screenplayFormat: z.enum(["short_drama", "television", "film"]).optional(),
    fidelity: z.enum(["faithful", "balanced", "free"]).default("balanced"),
    targetCharacters: z.number().int().positive().max(50_000_000).optional(),
    targetUnits: z.number().int().positive().max(10_000).optional(),
    episodeMinutes: z.number().positive().max(180).optional(),
    preserveCharacters: z.array(text(256)).max(100).default([]),
    preservePlotLines: z.array(text(1000)).max(100).default([])
  })
  .strict();
export type TransformationOptions = z.infer<typeof TransformationOptionsSchema>;
export const TransformationDecisionSchema = z
  .object({
    chapterOrder: z.number().int().min(1).max(10_000),
    action: z.enum(["keep", "compress", "merge", "delete", "move"]),
    functions: z
      .array(
        z.enum([
          "main_plot",
          "character",
          "foreshadowing",
          "world",
          "emotion",
          "repetition",
          "atmosphere"
        ])
      )
      .min(1)
      .max(7),
    reason: text(2000),
    preservedInformation: z.string().max(4000).default(""),
    mergeIntoOrder: z.number().int().min(1).max(10_000).optional(),
    risk: z.string().max(2000).default("")
  })
  .strict()
  .superRefine((decision, context) => {
    if (decision.action === "merge") {
      if (decision.mergeIntoOrder === undefined) {
        context.addIssue({
          code: "custom",
          path: ["mergeIntoOrder"],
          message: "合并决定必须指定目标章节。"
        });
      } else if (decision.mergeIntoOrder === decision.chapterOrder) {
        context.addIssue({
          code: "custom",
          path: ["mergeIntoOrder"],
          message: "章节不能合并到自身。"
        });
      }
    } else if (decision.mergeIntoOrder !== undefined) {
      context.addIssue({
        code: "custom",
        path: ["mergeIntoOrder"],
        message: "只有合并决定可以指定合并目标。"
      });
    }
  });
export type TransformationDecision = z.infer<
  typeof TransformationDecisionSchema
>;
export const TransformationStrategySchema = z
  .object({
    premise: text(4000),
    theme: text(2000),
    protagonistArc: text(4000),
    ending: text(4000),
    rules: text(8000),
    characterMerges: z
      .array(
        z
          .object({
            sourceNames: z.array(text(256)).min(1).max(20),
            targetName: text(256),
            reason: text(2000)
          })
          .strict()
      )
      .max(10_000),
    arcs: z
      .array(
        z
          .object({
            title: text(256),
            summary: text(2000),
            sourceOrders: TransformationOrdersSchema
          })
          .strict()
      )
      .max(10_000)
  })
  .strict();
export type TransformationStrategy = z.infer<
  typeof TransformationStrategySchema
>;
export const TransformationSectionSchema = z
  .object({
    id: TransformationIdSchema,
    title: text(256),
    sourceOrders: TransformationOrdersSchema,
    summary: text(4000),
    goal: text(2000),
    conflict: text(2000),
    turn: text(2000),
    hook: z.string().max(2000).default(""),
    scene: z.string().max(4000).default(""),
    targetCharacters: z.number().int().positive().max(100_000).optional()
  })
  .strict();
export type TransformationSection = z.infer<typeof TransformationSectionSchema>;
export const TransformationPlanningSlotSchema = z
  .object({
    id: TransformationIdSchema,
    sourceOrders: TransformationOrdersSchema
  })
  .strict();
export type TransformationPlanningSlot = z.infer<
  typeof TransformationPlanningSlotSchema
>;
export const TransformationPlanSchema = z
  .object({
    strategy: TransformationStrategySchema,
    decisions: z.array(TransformationDecisionSchema).min(1).max(10_000),
    sections: z.array(TransformationSectionSchema).min(1).max(10_000)
  })
  .strict()
  .superRefine((value, context) => {
    if (
      new Set(value.decisions.map(({ chapterOrder }) => chapterOrder)).size !==
      value.decisions.length
    )
      context.addIssue({
        code: "custom",
        path: ["decisions"],
        message: "每个来源章节只能有一项裁剪决定。"
      });
    if (
      new Set(value.sections.map(({ id }) => id)).size !== value.sections.length
    )
      context.addIssue({
        code: "custom",
        path: ["sections"],
        message: "目标单元标识不能重复。"
      });

    const decisions = new Map(
      value.decisions.map((decision) => [decision.chapterOrder, decision])
    );
    for (const [index, decision] of value.decisions.entries()) {
      if (decision.action !== "merge") continue;
      const target = decisions.get(decision.mergeIntoOrder!);
      if (!target) {
        context.addIssue({
          code: "custom",
          path: ["decisions", index, "mergeIntoOrder"],
          message: "合并目标必须是本方案中的来源章节。"
        });
      } else if (target.action === "delete") {
        context.addIssue({
          code: "custom",
          path: ["decisions", index, "mergeIntoOrder"],
          message: "不能合并到已删除的章节。"
        });
      }

      if (
        target &&
        !value.sections.some(
          ({ sourceOrders }) =>
            sourceOrders.includes(decision.chapterOrder) &&
            sourceOrders.includes(decision.mergeIntoOrder!)
        )
      )
        context.addIssue({
          code: "custom",
          path: ["sections"],
          message: "合并章节与目标章节必须映射到同一目标单元。"
        });
    }
  });
export type TransformationPlan = z.infer<typeof TransformationPlanSchema>;
export const TransformationIssueSchema = z
  .object({
    severity: z.enum(["error", "warning", "note"]),
    sectionId: TransformationIdSchema.optional(),
    sourceOrders: z.array(z.number().int().min(1).max(10_000)).max(100),
    description: text(3000),
    suggestion: text(3000)
  })
  .strict();
export const TransformationDiagnosisResultSchema = z
  .object({
    kind: z.literal("diagnosis"),
    summary: text(4000),
    chapters: z.array(TransformationDecisionSchema).min(1).max(40)
  })
  .strict();
export const TransformationStrategyResultSchema = z
  .object({
    kind: z.literal("strategy"),
    strategy: TransformationStrategySchema
  })
  .strict();
export const TransformationPlanResultSchema = z
  .object({
    kind: z.literal("plan"),
    sections: z.array(TransformationSectionSchema).max(40)
  })
  .strict();
export const TransformationDraftResultSchema = z
  .object({
    kind: z.literal("draft"),
    sectionId: TransformationIdSchema,
    body: text(100_000),
    endState: text(8000)
  })
  .strict();
export const TransformationReviewResultSchema = z
  .object({
    kind: z.literal("review"),
    summary: text(4000),
    issues: z.array(TransformationIssueSchema).max(100)
  })
  .strict();
export const TransformationResultSchema = z.discriminatedUnion("kind", [
  TransformationDiagnosisResultSchema,
  TransformationStrategyResultSchema,
  TransformationPlanResultSchema,
  TransformationDraftResultSchema,
  TransformationReviewResultSchema
]);
export type TransformationResult = z.infer<typeof TransformationResultSchema>;
export const TRANSFORMATION_RESULT_KIND_BY_PHASE = {
  diagnose: "diagnosis",
  structure: "strategy",
  plan: "plan",
  draft: "draft",
  review: "review"
} as const;

function toolJsonSchema(schema: z.ZodType) {
  return z.toJSONSchema(schema, {
    override: ({ jsonSchema }) => {
      if ("const" in jsonSchema) {
        jsonSchema.enum = [jsonSchema.const];
        delete jsonSchema.const;
      }
    }
  });
}

export const TransformationToolJsonSchemas = {
  diagnosis: toolJsonSchema(TransformationDiagnosisResultSchema),
  strategy: toolJsonSchema(TransformationStrategyResultSchema),
  plan: toolJsonSchema(TransformationPlanResultSchema),
  draft: toolJsonSchema(TransformationDraftResultSchema),
  review: toolJsonSchema(TransformationReviewResultSchema)
};

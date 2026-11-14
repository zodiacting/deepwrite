import { z } from "zod";
import { ThinkingLevelSchema } from "../models";
import {
  TransformationIdSchema,
  TransformationKindSchema,
  TransformationOptionsSchema,
  TransformationPlanSchema,
  TransformationPlanningSlotSchema,
  TransformationStrategySchema,
  TransformationSourceSchema,
  TransformationWorkPhaseSchema,
  TransformationResultSchema
} from "./content";

export const TransformationUnitSchema = z
  .object({
    id: TransformationIdSchema,
    phase: TransformationWorkPhaseSchema,
    status: z.enum(["pending", "running", "done", "failed", "conflict"]),
    sourceOrders: z.array(z.number().int().min(1).max(10_000)).max(10_000),
    sectionId: TransformationIdSchema.optional(),
    attempts: z.number().int().nonnegative().default(0),
    inputRevision: z.string().min(1).max(256),
    attemptId: TransformationIdSchema.optional(),
    error: z.string().max(4000).optional(),
    outputHash: z.string().min(1).max(256).optional(),
    updatedAt: z.string().datetime()
  })
  .strict()
  .superRefine((unit, context) => {
    if (new Set(unit.sourceOrders).size !== unit.sourceOrders.length)
      context.addIssue({
        code: "custom",
        path: ["sourceOrders"],
        message: "工作单元的来源章节不能重复。"
      });
    if ((unit.phase === "draft" || unit.phase === "review") && !unit.sectionId)
      context.addIssue({
        code: "custom",
        path: ["sectionId"],
        message: "正文与终审单元必须绑定目标方案单元。"
      });
    if (unit.phase !== "draft" && unit.phase !== "review" && unit.sectionId)
      context.addIssue({
        code: "custom",
        path: ["sectionId"],
        message: "只有正文与终审单元可以绑定目标方案单元。"
      });

    if (unit.status === "running") {
      if (!unit.attemptId)
        context.addIssue({
          code: "custom",
          path: ["attemptId"],
          message: "运行中的单元必须绑定当前尝试。"
        });
      if (unit.attempts < 1)
        context.addIssue({
          code: "custom",
          path: ["attempts"],
          message: "运行中的单元必须已有运行次数。"
        });
      return;
    }

    if (unit.status !== "conflict" && unit.attemptId !== undefined)
      context.addIssue({
        code: "custom",
        path: ["attemptId"],
        message: "非运行单元不能保留活动尝试标识。"
      });
    if (unit.status === "done") {
      if (unit.error !== undefined)
        context.addIssue({
          code: "custom",
          path: ["error"],
          message: "已完成单元不能保留错误。"
        });
      if (unit.attempts < 1)
        context.addIssue({
          code: "custom",
          path: ["attempts"],
          message: "已完成单元必须有已完成的运行记录。"
        });
      return;
    }
    if (unit.status === "failed" || unit.status === "conflict") {
      if (unit.error === undefined)
        context.addIssue({
          code: "custom",
          path: ["error"],
          message: "失败或冲突单元必须保留错误说明。"
        });
      if (unit.attempts < 1)
        context.addIssue({
          code: "custom",
          path: ["attempts"],
          message: "失败或冲突单元必须有已启动的运行记录。"
        });
    }
  });
export type TransformationUnit = z.infer<typeof TransformationUnitSchema>;
export const TransformationTargetSchema = z
  .object({
    kind: z.enum(["script", "long"]),
    bookId: TransformationIdSchema,
    title: z.string().min(1).max(256)
  })
  .strict();
export type TransformationTarget = z.infer<typeof TransformationTargetSchema>;
export const TransformationJobSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: TransformationIdSchema,
    revision: z.number().int().positive(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    source: TransformationSourceSchema,
    sourceTitle: z.string().min(1).max(1024),
    sourceFingerprint: z.string().min(1).max(256),
    sourceChapterCount: z.number().int().positive().max(10_000),
    sourceCharacters: z.number().int().positive().max(50_000_000),
    kind: TransformationKindSchema,
    options: TransformationOptionsSchema,
    modelId: z.string().min(1).max(120),
    thinkingLevel: ThinkingLevelSchema,
    profileId: TransformationIdSchema,
    phase: z.enum([
      "diagnose",
      "structure",
      "plan",
      "plan_review",
      "draft",
      "review",
      "completed"
    ]),
    status: z.enum(["idle", "running", "stopped", "failed", "completed"]),
    units: z.array(TransformationUnitSchema).max(50_000),
    plan: TransformationPlanSchema.optional(),
    planningSlots: z
      .array(TransformationPlanningSlotSchema)
      .max(10_000)
      .optional(),
    structureStrategy: TransformationStrategySchema.optional(),
    planVersion: z.number().int().nonnegative(),
    approvedPlanVersion: z.number().int().positive().optional(),
    target: TransformationTargetSchema.optional(),
    nextUnitId: TransformationIdSchema.optional(),
    lastError: z.string().max(4000).optional(),
    usageTokens: z.number().nonnegative().optional()
  })
  .strict()
  .superRefine((job, context) => {
    const unitIds = job.units.map(({ id }) => id);
    if (new Set(unitIds).size !== unitIds.length)
      context.addIssue({
        code: "custom",
        path: ["units"],
        message: "工作单元标识不能重复。"
      });

    if (job.planningSlots) {
      const slotIds = job.planningSlots.map(({ id }) => id);
      const slotOrders = job.planningSlots.flatMap(
        ({ sourceOrders }) => sourceOrders
      );
      if (new Set(slotIds).size !== slotIds.length)
        context.addIssue({
          code: "custom",
          path: ["planningSlots"],
          message: "方案分节槽标识不能重复。"
        });
      if (new Set(slotOrders).size !== slotOrders.length)
        context.addIssue({
          code: "custom",
          path: ["planningSlots"],
          message: "方案分节槽不能重复映射来源章节。"
        });
      if (job.plan) {
        const retained = job.plan.decisions
          .filter(({ action }) => action !== "delete")
          .map(({ chapterOrder }) => chapterOrder)
          .sort((a, b) => a - b);
        if (
          slotOrders
            .slice()
            .sort((a, b) => a - b)
            .join(",") !== retained.join(",")
        )
          context.addIssue({
            code: "custom",
            path: ["planningSlots"],
            message: "方案分节槽必须唯一覆盖所有保留来源章节。"
          });
      }
    }

    const runningUnits = job.units.filter(({ status }) => status === "running");
    if ((job.status === "running") !== runningUnits.length > 0)
      context.addIssue({
        code: "custom",
        path: ["status"],
        message: "任务运行状态必须与工作单元状态一致。"
      });
    if (runningUnits.some(({ phase }) => phase !== job.phase))
      context.addIssue({
        code: "custom",
        path: ["units"],
        message: "只有当前阶段的工作单元可以运行。"
      });

    const diagnoseUnits = job.units.filter(({ phase }) => phase === "diagnose");
    const sourceOrders = diagnoseUnits.flatMap(
      ({ sourceOrders }) => sourceOrders
    );
    const sourceOrderSet = new Set(sourceOrders);
    if (job.phase !== "diagnose" && diagnoseUnits.length === 0)
      context.addIssue({
        code: "custom",
        path: ["units"],
        message: "改编任务必须先建立有来源范围的工作单元。"
      });
    if (
      job.phase !== "diagnose" &&
      (sourceOrderSet.size !== sourceOrders.length ||
        sourceOrderSet.size !== job.sourceChapterCount)
    )
      context.addIssue({
        code: "custom",
        path: ["units"],
        message: "诊断工作单元必须唯一覆盖全部来源章节。"
      });
    if (job.phase !== "diagnose")
      for (const [index, unit] of job.units.entries())
        if (unit.sourceOrders.some((order) => !sourceOrderSet.has(order)))
          context.addIssue({
            code: "custom",
            path: ["units", index, "sourceOrders"],
            message: "工作单元不能引用来源范围之外的章节。"
          });

    if (job.nextUnitId) {
      const nextUnit = job.units.find(({ id }) => id === job.nextUnitId);
      if (
        !nextUnit ||
        nextUnit.phase !== job.phase ||
        nextUnit.status !== "pending"
      )
        context.addIssue({
          code: "custom",
          path: ["nextUnitId"],
          message: "下一工作单元必须是当前阶段待处理的单元。"
        });
    }
    if (
      ["plan_review", "draft", "review", "completed"].includes(job.phase) &&
      (!job.plan || job.planVersion < 1)
    )
      context.addIssue({
        code: "custom",
        path: ["plan"],
        message: "方案阶段之后必须保存完整的重构方案。"
      });
    if (
      ["draft", "review", "completed"].includes(job.phase) &&
      (!job.plan || job.approvedPlanVersion !== job.planVersion)
    )
      context.addIssue({
        code: "custom",
        path: ["approvedPlanVersion"],
        message: "生成正文前必须确认当前版本的重构方案。"
      });
    if (["draft", "review", "completed"].includes(job.phase) && !job.target)
      context.addIssue({
        code: "custom",
        path: ["target"],
        message: "正文生成前必须准备新的输出作品。"
      });
    if ((job.phase === "completed") !== (job.status === "completed"))
      context.addIssue({
        code: "custom",
        path: ["status"],
        message: "任务阶段与完成状态不一致。"
      });
    if (job.plan && job.phase !== "diagnose") {
      const decisionOrders = job.plan.decisions.map(
        ({ chapterOrder }) => chapterOrder
      );
      if (
        new Set(decisionOrders).size !== sourceOrderSet.size ||
        decisionOrders.some((order) => !sourceOrderSet.has(order))
      )
        context.addIssue({
          code: "custom",
          path: ["plan", "decisions"],
          message: "方案必须为来源范围内的每个章节提供处理决定。"
        });

      const decisions = new Map(
        job.plan.decisions.map((decision) => [decision.chapterOrder, decision])
      );
      for (const [index, arc] of job.plan.strategy.arcs.entries())
        if (
          arc.sourceOrders.some(
            (order) =>
              !sourceOrderSet.has(order) ||
              decisions.get(order)?.action === "delete"
          )
        )
          context.addIssue({
            code: "custom",
            path: ["plan", "strategy", "arcs", index, "sourceOrders"],
            message: "剧情弧不能引用来源范围之外或已删除的章节。"
          });

      const mappings = new Map<number, string[]>();
      for (const [index, section] of job.plan.sections.entries()) {
        if (
          section.sourceOrders.some(
            (order) =>
              !sourceOrderSet.has(order) ||
              decisions.get(order)?.action === "delete"
          )
        )
          context.addIssue({
            code: "custom",
            path: ["plan", "sections", index, "sourceOrders"],
            message: "目标单元不能引用来源范围之外或已删除的章节。"
          });
        for (const order of section.sourceOrders)
          mappings.set(order, [...(mappings.get(order) ?? []), section.id]);
      }
      for (const [index, decision] of job.plan.decisions.entries()) {
        const mappedSections = mappings.get(decision.chapterOrder) ?? [];
        if (decision.action === "delete" && mappedSections.length > 0)
          context.addIssue({
            code: "custom",
            path: ["plan", "decisions", index],
            message: "标记删除的章节不能映射到目标单元。"
          });
        else if (decision.action !== "delete" && mappedSections.length === 0)
          context.addIssue({
            code: "custom",
            path: ["plan", "decisions", index],
            message: "未删除的来源章节必须映射到目标单元。"
          });
      }
    }
    if (job.phase === "completed") {
      if (job.units.some(({ status }) => status !== "done"))
        context.addIssue({
          code: "custom",
          path: ["units"],
          message: "完成任务的全部工作单元都必须已完成。"
        });
      if (job.nextUnitId !== undefined)
        context.addIssue({
          code: "custom",
          path: ["nextUnitId"],
          message: "完成任务不能保留下一工作单元。"
        });
    }
  });
export type TransformationJob = z.infer<typeof TransformationJobSchema>;
export const TransformationSourceViewSchema = z
  .object({
    source: TransformationSourceSchema,
    title: z.string().min(1).max(1024),
    chapterCount: z.number().int().nonnegative(),
    characterCount: z.number().int().nonnegative(),
    updatedAt: z.string().optional()
  })
  .strict();
export type TransformationSourceView = z.infer<
  typeof TransformationSourceViewSchema
>;
export const TransformationUnitRecordSchema = z
  .object({
    unit: TransformationUnitSchema,
    result: TransformationResultSchema.optional()
  })
  .strict();
export type TransformationUnitRecord = z.infer<
  typeof TransformationUnitRecordSchema
>;
export const TransformationTaskInputSchema = z
  .object({ jobId: TransformationIdSchema, unitId: TransformationIdSchema })
  .strict();
export type TransformationTaskInput = z.infer<
  typeof TransformationTaskInputSchema
>;
export const TransformationResolvedInputSchema =
  TransformationTaskInputSchema.extend({
    attemptId: TransformationIdSchema,
    inputRevision: z.string().min(1).max(256),
    planVersion: z.number().int().nonnegative(),
    phase: TransformationWorkPhaseSchema,
    kind: TransformationKindSchema,
    sourceTitle: z.string().min(1).max(1024),
    sourceOrders: z.array(z.number().int().min(1).max(10_000)).max(10_000),
    options: TransformationOptionsSchema,
    evidence: z.string().min(1).max(2_000_000),
    outputCharacters: z.number().int().positive().max(100_000),
    itemLimit: z.number().int().positive().max(100),
    sectionId: TransformationIdSchema.optional()
  }).strict();
export type TransformationResolvedInput = z.infer<
  typeof TransformationResolvedInputSchema
>;
export const TransformationReceiptSchema = z
  .object({
    jobId: TransformationIdSchema,
    unitId: TransformationIdSchema,
    attemptId: TransformationIdSchema,
    inputRevision: z.string().min(1).max(256),
    planVersion: z.number().int().nonnegative(),
    savedAt: z.string().datetime()
  })
  .strict();
export type TransformationReceipt = z.infer<typeof TransformationReceiptSchema>;
export const TransformationProfileSchema = z.object({
  id: TransformationIdSchema,
  name: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(500),
  builtin: z.boolean().optional(),
  systemPrompt: z.string().trim().max(8000)
});
export type TransformationProfile = z.infer<typeof TransformationProfileSchema>;
export const DEFAULT_TRANSFORMATION_PROFILE: TransformationProfile = {
  id: "transformation-general",
  name: "通用改编与精编",
  description: "依据原作诊断、重构、审阅方案并分单元生成完整作品。",
  builtin: true,
  systemPrompt:
    "你负责把完整长篇改编为剧本，或精编为更凝练、仍可独立阅读的作品。先依据来源证据逐章判断叙事功能，再确定主线、人物弧、结局承诺和取舍原则；规划时让每个来源章节都有明确去向，合并章节须进入同一目标单元，删除内容不得在正文中复现。剧本应以可见行动、冲突、调度和对白推进；精编正文须保留小说叙事与情绪层次，不能退化成梗概。每个阶段只提交当前任务要求的结构化结果；区分原作事实与改编建议，证据不足时标明，不编造来源事实。"
};

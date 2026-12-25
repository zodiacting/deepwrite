import { z } from "zod";
import { StoryBlockPackIdSchema } from "./story-blocks/schema";

/** A screenplay reads its source novel without sharing its manuscript. */
const scriptAdaptationSourceObject = z
  .object({
    bookId: z.string().trim().min(1).max(512).optional(),
    storyBlockPackId: StoryBlockPackIdSchema.optional(),
    preparedPackRevision: z.number().int().positive().optional(),
    title: z.string().trim().min(1).max(300),
    /** Receipt of the atomic source handoff; never means author approval. */
    preparedAt: z.string().datetime().optional(),
    preparedSourceUpdatedAt: z.string().datetime().optional(),
    sessionId: z.string().min(1).max(512).optional(),
    /** Prior planning sessions remain readable when the author starts another chat. */
    sessionIds: z.array(z.string().min(1).max(512)).optional()
  })
  .strict();
const hasAdaptationSource = (source: {
  bookId?: string | undefined;
  storyBlockPackId?: string | undefined;
}) => Boolean(source.storyBlockPackId || source.bookId);
const missingSource = "改编来源必须绑定剧情块集或关联原长篇。";
export const ScriptAdaptationSourceSchema =
  scriptAdaptationSourceObject.refine(hasAdaptationSource, missingSource);
export type ScriptAdaptationSource = z.infer<
  typeof ScriptAdaptationSourceSchema
>;

export const AdaptationProductionSchema = z
  .object({
    strategy: z.enum(["commercial", "faithful"]).transform(() => "commercial" as const),
    mode: z.enum(["auto", "motion", "narrated", "live"]),
    format: z.enum(["studio", "classic"])
  })
  .strict();
export type AdaptationProduction = z.infer<typeof AdaptationProductionSchema>;
export const LEGACY_ADAPTATION_PRODUCTION: AdaptationProduction = {
  strategy: "commercial",
  mode: "auto",
  format: "classic"
};
/** Main projects only validated author options into the internal run command. */
export const ScriptAdaptationRunSourceSchema =
  scriptAdaptationSourceObject
    .extend({ production: AdaptationProductionSchema.optional() })
    .refine(hasAdaptationSource, missingSource);
export type ScriptAdaptationRunSource = z.infer<
  typeof ScriptAdaptationRunSourceSchema
>;

export const ScriptAdaptationInputSchema = z
  .object({
    source: ScriptAdaptationSourceSchema,
    /** Full handoff, never a silently truncated summary of a confirmed plan. */
    planningNotes: z.string().max(2_000_000)
  })
  .strict();

/** Native plot documents, shared by preparation and runtime readers. */
export const SCRIPT_ADAPTATION_RECORDS_ID = "adaptation_sources";
export const SCRIPT_ADAPTATION_PROGRESS_ID = "adaptation_progress";
export function isScriptAdaptationStageId(id: string): boolean {
  return (
    id === SCRIPT_ADAPTATION_RECORDS_ID || id === SCRIPT_ADAPTATION_PROGRESS_ID
  );
}

export const SCRIPT_ADAPTATION_WORKFLOW = `【商业改编与保存流程】
做出节奏强、钩子密、人物动机清、因果顺畅的商业剧本。进入改编先用 read_adaptation_source(mode=workspace) 读进度与承接资料（document=adaptation_sources），用剧本 list/read 核对已有稿。优先用 read_adaptation_source(mode=blocks) 浏览剧情块事件，用 mode=read_block 按需参考关联原文；仅关联长篇时改用 chapters/list/read。资料是创作参考，不替代作者确认。
所有改编先分析原著。整体规划前弄清主线、关键关系、转折和结局如何成立，回查相关原文；仅有片段不假装掌握全书。已有分析和确认方案先承接，只补当前缺口。以作者选定的剧情树为准，区分原著事实、已定改动和新建议。
规划时围绕事件自主保留、合并、重排与删减。说明关键得失和后续影响，保护作者锁定的事实与原句。大纲清楚写明每集采用的核心事件和主要取舍，剧情设计记录主线，剧情细化承接伏笔。写作沿确认方案把选择、行动与反应写成完整的戏，不另选路线。审稿按同版核对观众所见、人物知情和改后因果，不因偏离原著判错。只在作者要求时考虑制作成本。
先交候选，作者采纳后用现有 edit/create 提案写入各自原生文档。改编进度只记实际保存的位置、范围和下一步。maomao-adaptation-checkpoint 作者确认标记原样保留，由作者界面维护。没有保存回执只报告待保存或待审批。`;

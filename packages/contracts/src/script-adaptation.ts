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
做出节奏强、钩子密、人物动机清、因果顺畅的商业剧本。进入改编先用 read_adaptation_source(mode=workspace) 读进度与承接资料（document=adaptation_sources），用剧本 list/read 核对已有稿。优先用 read_adaptation_source(mode=blocks) 浏览剧情块事件，用 mode=read_block 按需参考关联原文；仅关联长篇时改用 chapters/list/read。资料是创作参考，不替代作者确认。已有规划先承接，只补当前任务缺口。
围绕事件自主保留、合并、重排与删减。允许为节奏、张力和视听可演性调整因果衔接、合并功能重叠配角、重写更精炼的对白和过渡。交代人物在新编排中何时得知什么、如何选择、付出什么代价；保留作者明确要求的设定，超出其授权的变更交作者决定。
剧情设计保存商业主线与取舍，剧情细化保存伏笔铺收安排。大纲清楚写明每集采用的核心事件和主要合并、重排与删减取舍，方便作者拍板。用现有 edit/create 提案把确认的人物、剧情、大纲、分集正文和人物状态写入各自原生文档。改编进度记录实际保存的位置、范围和下一步，候选与待确认另标。maomao-adaptation-checkpoint 作者确认标记原样保留，由作者界面维护。没有保存回执只报告待保存或待审批。

【整书改漫剧】仅在整书规划或相应阶段使用。按作品当前制作方式、范围和正文格式执行。样稿只参考排版、动作与对白的穿插。未指定受众、视角或时长时推荐一项并说明理由。按主角目标变化分单元，讲清阻力、代价与阶段兑现；功能相同的支线可并入主线。保留明确的视角交接与铺垫回收。
大纲按因果分集。远处先定单元与收束，近处细排前三集或当前单元。每集写清视角、目标与阻力、选择及可见后果、当集兑现和下一集接点。首场让观众从行动看清人物与麻烦。前三集用主角的主动选择、反制与具体回报或代价串成完整小故事。结尾留下具体问题，下一集承接已有动作或问题，终集兑现核心承诺。

【逐场写作与同版复核】默认让观众跟主角经历冲突。离开主角的场要说得清多给观众什么、哪场反过来影响主线。分清观众已知、角色亲见亲闻、角色猜测和隐藏真相，切回后不能让主角凭空知情。每场明确谁想从谁那里得到什么，受阻后采取什么行动，结束时什么发生了变化。保留安静的反应和有用的铺垫。
漫剧优先选择能画出来的关键动作、前后反差和听者反应。把内心戏转成具体的手势、视线、距离、选择或声响，只有画面传不出的必要信息才用短OS/VO。说话要有对象和意图，避免角色互讲已知设定。核对人物进出、空间方位、服饰伤势、道具所在、屏幕信息可读时间与动作用时。按台词试读、停顿和动作估时，标出群演、频繁换景、复杂变形等制作难点及保留情绪的替代候选，不为省成本擅改。估时与制作提示留在正文外。
交稿前用同一版逐场反查：摘掉解说还能看懂选择吗？拿掉这场会丢什么？上一集的承诺是否有推进？观众看见的证据够吗？指出具体集场、问题、影响与最小修法，修后复查。集末状态记录谁从何处知道什么、关系变化、实物去向、未付代价、下集接点。分集用完一个单元后回查主线与伏笔再滚动细排。自检不冒充独立审稿或作者连读。`;

import { z } from "zod";

/** A screenplay reads its source novel without sharing its manuscript. */
export const ScriptAdaptationSourceSchema = z
  .object({
    bookId: z.string().trim().min(1).max(512),
    title: z.string().trim().min(1).max(256),
    /** Receipt of the atomic source handoff; never means author approval. */
    preparedAt: z.string().datetime().optional(),
    preparedSourceUpdatedAt: z.string().datetime().optional(),
    sessionId: z.string().min(1).max(512).optional(),
    /** Prior planning sessions remain readable when the author starts another chat. */
    sessionIds: z.array(z.string().min(1).max(512)).optional()
  })
  .strict();
export type ScriptAdaptationSource = z.infer<
  typeof ScriptAdaptationSourceSchema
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

export const SCRIPT_ADAPTATION_WORKFLOW = `【改编资料与保存流程】
进入改编先用 read_adaptation_source(mode=workspace) 读取剧本的改编进度，并用现有 list/read 核对剧本人设、剧情及分集文档。客户端承接的人物卡、原著情节点/伏笔/章卡是来源副本，不代表用户已确认剧本方案，更不代表读过逐字原文。已有规划先承接，仅补当前任务缺口，不要求重新规划或转素材库。
人物卡保存原著来源与剧本工作设定；总编通过现有 edit/create 提案把已确认的人物调整保存到人物条目（文本样式则保存人物概览）。剧情设计保存改编主线及人物/情节点处理决定，剧情细化保存伏笔铺设/回收的集场安排，大纲保存原著章节/情节点→目标集场的映射与已确认规划，分集正文及人物状态保存到各剧集原生文件。改编进度只记录这些实际已保存的文档位置、范围、确认依据及下一步，候选和待确认明确标注，不把团队返回或待审批提案算作落盘完成。
改编进度中的 maomao-adaptation-checkpoint 作者确认标记只由作者界面操作维护；进度提案原样保留该标记，不自行生成、更改或把模型审稿当作作者已连读。作者在界面确认当前保存版本只覆盖当前范围，不代表全季完成；已有确认与实际文件一致时直接承接，不重复要求完整规划。
团队模式按当前缺口派工：15梳理来源与改编映射，04处理人物关系，06/08处理主线和分集，14处理悬念伏笔；不为走流程强制召集全部成员。09负责成稿，17是唯一独立审稿；16只按指派整理事实，10仅在用户明确要求专项对白处理时介入。pure-read成员回交完整结果和目标保存位置，由总编使用现有提案工具保存。
开写目标集前核对所需人物、情节点、伏笔与来源范围，缺项先补当前集所需资料，已确认且已保存则直接写；不能因全书其他集尚未规划而阻止当前集。源文变更或后续改稿时，回源比较，按用户确认同步受影响的人设、剧情、映射、分集状态及进度，不能用旧副本覆盖手改或把新来源静默当作新剧本事实。没有保存成功证据时只能说待保存/待审批，不说任务完成。`;

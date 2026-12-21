import {
  resolveEffectivePlotNodeIds,
  type PlotFusionSession
} from "@maomaoxiezuo/contracts/renderer";
import { describeBlockChapters, treeRows } from "./plotFusionTree";

export type FusionPromptId =
  | "deep"
  | "same_scene"
  | "retarget"
  | "audit"
  | "style_sample"
  | "local_rewrite";
export interface FusionPrompt {
  id: FusionPromptId;
  title: string;
  when: string;
  titleKey:
    | "promptDeepTitle"
    | "promptSameSceneTitle"
    | "promptRetargetTitle"
    | "promptAuditTitle"
    | "promptStyleSampleTitle"
    | "promptLocalRewriteTitle";
  whenKey:
    | "promptDeepWhen"
    | "promptSameSceneWhen"
    | "promptRetargetWhen"
    | "promptAuditWhen"
    | "promptStyleSampleWhen"
    | "promptLocalRewriteWhen";
  build: (session: PlotFusionSession) => string;
}
const enabledOutline = (session: PlotFusionSession) => {
  const effective = resolveEffectivePlotNodeIds(session.tree);
  return (
    treeRows(session.tree)
      .filter(({ node }) => effective.has(node.nodeId))
      .map(({ node, number, depth }) => {
        const block = session.blocks[node.blockId];
        return `${number}（L${depth + 1}；${node.relation}；${block ? `${block.sourceRef.kind}《${block.title}》·${describeBlockChapters(block).badge}` : "来源缺失"}）${block?.summary ? `：${block.summary}` : ""}${node.instruction ? `；改写备注：${node.instruction}` : ""}`;
      })
      .join("\n") || "（当前没有启用的剧情树节点）"
  );
};
const anchor = (session: PlotFusionSession) => {
  const effective = resolveEffectivePlotNodeIds(session.tree);
  return session.tree.find(
    (node) => effective.has(node.nodeId) && node.styleAnchor
  )?.blockId;
};
const anchorName = (session: PlotFusionSession) => {
  const id = anchor(session);
  return id
    ? (session.blocks[id]?.title ?? "已选文风基准")
    : "未设置（请先选择文风基准）";
};
export const plotFusionPrompts: readonly FusionPrompt[] = [
  {
    id: "deep",
    titleKey: "promptDeepTitle",
    whenKey: "promptDeepWhen",
    title: "融合多个剧情块并改写（推荐）",
    when: "把已选剧情块揉成一条新故事，而不是逐块拼接",
    build: (s) =>
      `请把下面“已启用的剧情树”中的多个剧情块融合成一条新故事并完成改写。不要按来源逐块复述，不要把 A 段、B 段机械拼接。请严格按以下顺序工作：
1）融合决策：说明每个剧情块保留的冲突机制/情绪价值、被重构的外壳，以及它在新故事中的用途；发现冲突时优先服从剧情树层级与前后因果。
2）统一账本：统一主角目标、对手、筹码、信息差和代价；让前一个节点的行动或代价成为后一个节点的触发，不允许人物凭空知道信息或凭空获得资源。
3）层级落地：L1 是主线推进；L2/L3 子层必须嵌入父节点正在发生的场景，至少一次改变父线的选择、筹码或结果，不得另起一段互不相干的戏。
4）改写输出：先给“融合关系表”和“逐场因果链”，再给可直接使用的改写稿/章节细纲。改写稿去除原作人物、地点、专名和句式外壳，只保留经过重建的冲突机制；关键反转必须写清触发、揭示与代价兑现。
如果信息不足，先列出待确认项，不要擅自删掉剧情块。
文风基准：${anchorName(s)}
剧情树：
${enabledOutline(s)}`
  },
  {
    id: "same_scene",
    titleKey: "promptSameSceneTitle",
    whenKey: "promptSameSceneWhen",
    title: "同场多线揉合",
    when: "树里存在嵌套子层/融合组，想避免写成两段独立戏时",
    build: (s) =>
      `把下列融合组与子层揉进同一场核心戏，不得写成前后两段互不影响的戏。明确三方各自掌握的信息、各自遮掩的事实、当场行动如何改变筹码，并以可见行动完成反转。\n${enabledOutline(s)}`
  },
  {
    id: "retarget",
    titleKey: "promptRetargetTitle",
    whenKey: "promptRetargetWhen",
    title: "换题材换身份重构",
    when: "想保留冲突爽点，但整体更换时代、行业和人物身份时",
    build: (s) =>
      `保留冲突机制与爽点节奏，不照搬人物、场景、专有名词。先列“旧机制→新机制”对照表，再重构时代背景、行业、道具与人物身份。新题材与主角身份：【在此填写你的新题材与主角身份】\n当前剧情树：\n${enabledOutline(s)}`
  },
  {
    id: "audit",
    titleKey: "promptAuditTitle",
    whenKey: "promptAuditWhen",
    title: "因果与爽点体检",
    when: "融合稿读起来像拼贴，或担心动机/资源/节奏漏洞时",
    build: (s) =>
      `请以资深网文责编视角逐节点体检：拼贴割裂感、动机漏洞、资源来得太易、信息差穿帮、因果跳跃与节奏塌陷。每项引用对应节点，解释读者会如何感知，并给出可以直接落地的改法；区分事实、推测与待补证据。\n${enabledOutline(s)}`
  },
  {
    id: "style_sample",
    titleKey: "promptStyleSampleTitle",
    whenKey: "promptStyleSampleWhen",
    title: "按基准文风试写正文",
    when: "材料已定，想直接检验开篇正文的阅读质感时",
    build: (s) =>
      `不要写提纲或分析，直接写约 2500–3000 字的开篇正文。文风基准为“${anchorName(s)}”；用其叙述节奏与语言质感，但不要复制原文句子或人物。以具体行动开场，并把剧情树中的冲突自然落地。\n${enabledOutline(s)}`
  },
  {
    id: "local_rewrite",
    titleKey: "promptLocalRewriteTitle",
    whenKey: "promptLocalRewriteWhen",
    title: "局部重写与加码反转",
    when: "只想改一个目标场次/段落而不扰动全篇账本时",
    build: (s) =>
      `仅重写输入中标出的目标场次/段落，保持前后文、人物既有认知与资源账本不变；不得顺手改写其他部分。加码一个由现有伏笔支撑的反转，单独列出它对上文伏笔的影响；若证据不足先指出缺口。\n${enabledOutline(s)}`
  }
];
export function buildPlotFusionPrompt(
  id: FusionPromptId,
  session: PlotFusionSession
) {
  return plotFusionPrompts.find((prompt) => prompt.id === id)!.build(session);
}

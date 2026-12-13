import {
  createDefaultTeamOutputSettings,
  SUBAGENT_TASK_BATCH_MAX_COUNT
} from "@maomaoxiezuo/contracts";
import type {
  BuildSpawnSubagentToolInput,
  SubagentTaskRequest
} from "./subagent-types";
import { resolveSubagentModel } from "./subagent-model";
import { MAX_TEAM_RESULT_CHAIN_DEPTH } from "./team-result-resolve";

export function teamSubmissionCharacters(
  input: BuildSpawnSubagentToolInput,
  task: SubagentTaskRequest
): number {
  const runtime = resolveSubagentModel(
    input,
    task.definition,
    task.definition.name
  );
  // Landing runs on a fixed low/off fast tier; conservative planning allowance otherwise.
  const fraction =
    task.outputKind === "landing"
      ? 0.5
      : ["high", "xhigh"].includes(runtime.thinkingLevel)
        ? 0.25
        : 0.5;
  return Math.max(
    256,
    Math.min(12_000, Math.floor(runtime.model.maxTokens * fraction))
  );
}

/**
 * Maximum characters accepted in a single `submit_team_result` call.
 * Kept higher than the auto-batching target (`teamSubmissionCharacters`) so a
 * thorough single-section deliverable (e.g. a two-stage review report) does not
 * fail schema validation and waste a full regeneration turn.
 */
export function teamSubmitMaxCharacters(
  input: BuildSpawnSubagentToolInput,
  task: SubagentTaskRequest
): number {
  const runtime = resolveSubagentModel(
    input,
    task.definition,
    task.definition.name
  );
  const fraction =
    task.outputKind === "landing"
      ? 0.5
      : ["high", "xhigh"].includes(runtime.thinkingLevel)
        ? 0.25
        : 0.5;
  return Math.max(
    256,
    Math.min(24_000, Math.floor(runtime.model.maxTokens * fraction))
  );
}
export function teamOutputInstruction(
  input: BuildSpawnSubagentToolInput,
  task: SubagentTaskRequest,
  canSubmit = true
): string {
  const kind =
    task.outputKind ??
    (/审|校|评|检查|review|editor/i.test(task.definition.name)
      ? "review"
      : "writing");
  const settingsKind = kind === "review" ? "review" : "writing";
  const detail = (input.teamOutputSettings ??
    createDefaultTeamOutputSettings())[settingsKind];
  const instruction =
    kind === "landing" || kind === "planning"
      ? "结构化归档交付：忠实保留已确认方案的核心事实、人物反差、规则约束与因果关系，按指定单元直接拆写为干净可落盘的纯文本卡片，不扩写无关铺垫。"
      : detail === "complete"
        ? "完整交付：保留用户要求的所有单元、具体行动、逐字内容、必要证据与前后衔接，不能用提纲或一句话替代成品。"
        : detail === "detailed"
          ? "详细交付：逐项展开关键内容、具体依据、因果与可执行细节，不只给结论标签。"
          : "标准交付：说明必要信息并避免空泛重复；用户明确要求的完整正文、条目和证据仍须齐全。";
  const isRevision =
    kind === "writing" &&
    /返修|微修|(?<!需)精修|润色|微调|修改单|审稿单|按审稿|依审稿|\brev(?:ise|ision)\b|\bpolish\b/iu.test(
      `${task.key} ${task.task}`
    );
  const fastReviewNote = !canSubmit
    ? ""
    : kind === "review"
      ? "\n【极速审稿纪律】严禁代写示范句或书面腔改稿；只报段号、原句问题与局部修订要求。若前置交接已直传完整正文，直接审稿严禁重复调用 read_team_result；【程序实测排版几何】只核对字数与段数，不据此裁定文风；阅读正文确认具体问题，并核对【样本挪用机检】回执。上下文已预载章卡、前章尾段与核心去AI味/毒点参考卡，严禁逐个翻读全书设定、过往章节或遍历技能库（最多按需精准读 1–2 个缺失对象即可）。无 P0 硬伤时按快审纪律用 120 字内放行；第三道门禁仅有 P1 告警时，只在放行备注附 1–2 处段号提示供作者按需微调，不因纯 P1 阻塞整轮自动返修。仅命中 P0 时走自动返修 1 轮，并列具体段落、根因、最小修法与返修路由。旁白全知引导提前泄底时，仅对相关正文做最小段落重写；章纲或剧情结构先剧透底牌再假蓄压时，回到章纲/节拍规划阶段拆章或重排节拍。无机检计数的叙事问题直接引用正文段号与原句。"
      : kind === "landing"
        ? "\n【极速归档纪律】本任务为已定稿方案的结构化拆卡归档：禁止重复调用 load_skill 或盲目 search；若任务已给出源成果 ID 或背景，一次性读取源成果后，在同轮连续调用 submit_team_result 交齐本批全部单元即可，系统交齐后会自动结束。"
        : isRevision
          ? "\n【极速返修纪律】本任务是按审稿单定向精修：初稿原文、审稿意见、章卡与文风参考卡已直接提供在上下文中，禁止重新遍查全书设定、前序章节或重复 load_skill；直接按 P0 清单精准修订并调用 submit_team_result 提交完整定稿，交齐后系统会自动结束。"
          : "\n【直写提速纪律】本章章卡、前章尾段、现场状态与核心工艺/标杆卡已自动预载在上下文中；不要重复 list/read 已提供的章卡、前文或遍历技能库，确有单个关键细节缺失时精准 read 1–2 次后立即动笔并用 submit_team_result 提交。";
  return `【本轮团队交付要求】${instruction}\n篇幅超出时分段提交或拆小范围，保持原信息密度，绝不能因超时、截断或批量汇总而改成极简版。${canSubmit ? "每个单元完成后用 submit_team_result 保存；该工具只保存会话成果，不是写入作品。" : "当前无工具，直接输出完整正文；达到单次上限时从断点续写，不重复开头。"}\n${task.sections?.length ? `本批只交这些单元：${task.sections.map((section) => section.id).join("、")}。逐项提交；未列入本批的范围仅作背景，不要生成。` : "长成品按集、章、场或明确条目分段交付，不把全部成品塞在最后一次回复里。"}${fastReviewNote}`;
}

/** Split explicit deliverable units, never guess episode boundaries from private prose. */
export function batchTeamTasks(
  tasks: SubagentTaskRequest[],
  input: BuildSpawnSubagentToolInput
): SubagentTaskRequest[] {
  const groups = new Map<string, SubagentTaskRequest[]>();
  const usedKeys = new Set(tasks.map((task) => task.key));
  for (const task of tasks) {
    if (
      !task.sections?.length ||
      task.draw ||
      task.exclusive ||
      task.definition.agentMode === "pure-bare"
    ) {
      groups.set(task.key, [task]);
      continue;
    }
    const settingsKind = task.outputKind === "review" ? "review" : "writing";
    const detail = (input.teamOutputSettings ??
      createDefaultTeamOutputSettings())[settingsKind];
    const estimated =
      task.outputKind === "landing" || task.outputKind === "planning"
        ? 1_200
        : detail === "complete"
          ? 6_000
          : detail === "detailed"
            ? 3_000
            : 1_500;
    const count = Math.max(
      1,
      Math.floor(teamSubmissionCharacters(input, task) / estimated)
    );
    const children: SubagentTaskRequest[] = [];
    for (let start = 0; start < task.sections.length; start += count) {
      const sections = task.sections.slice(start, start + count);
      let key = task.key;
      if (task.sections.length > count) {
        key = `${task.key.slice(0, 27)}_batch${children.length + 1}`;
        if (usedKeys.has(key))
          throw new Error(
            `自动拆批 key 冲突：${key}，请更换原任务 key。未执行任务。`
          );
        usedKeys.add(key);
      }
      const sectionText = sections
        .map((section) => `${section.id}：${section.task}`)
        .join("\n");
      const sectionIds = sections.map((section) => section.id).join("、");
      const taskText =
        task.sections.length > count
          ? `【本批交付单元：${sectionIds}】\n${task.task}\n\n【系统拆批范围，优先于上述整体范围】本次只完成以下单元，保持完整度；其他单元由后续批次完成：\n${sectionText}`
          : `${task.task}\n\n【系统拆批范围，优先于上述整体范围】本次只完成以下单元，保持完整度；其他单元由后续批次完成：\n${sectionText}`;
      if (taskText.length > 20_000)
        throw new Error(
          "拆批后的派工说明超过上限，请减少共同背景或单元说明，未执行任务。"
        );
      children.push({
        ...task,
        key,
        sections,
        task: taskText,
        dependsOn: [...task.dependsOn]
      });
    }
    groups.set(task.key, children);
  }
  const result = tasks.flatMap((task) => groups.get(task.key)!);
  if (result.length > SUBAGENT_TASK_BATCH_MAX_COUNT)
    throw new Error(
      `按模型输出额度拆成 ${result.length} 批，超过单次 ${SUBAGENT_TASK_BATCH_MAX_COUNT} 批。请把交付单元分成多次调用，保持详细度，不压缩成极简版；未执行任务。`
    );
  for (const task of tasks) {
    const children = groups.get(task.key)!;
    children.forEach((child, index) => {
      child.dependsOn = task.dependsOn.flatMap((key) =>
        groups.get(key)!.map((parent) => parent.key)
      );
      if (
        index &&
        task.outputKind !== "review" &&
        task.outputKind !== "landing"
      )
        child.dependsOn.push(children[index - 1]!.key);
    });
  }
  return result.map((task, index) => ({ ...task, index }));
}

export async function resumeTeamTasks(
  tasks: SubagentTaskRequest[],
  input: BuildSpawnSubagentToolInput,
  signal?: AbortSignal
): Promise<SubagentTaskRequest[]> {
  const resumed: SubagentTaskRequest[] = [];
  for (const task of tasks) {
    if (!task.resumeResultId) {
      resumed.push(task);
      continue;
    }
    if (!input.resultStore || !task.sections?.length)
      throw new Error(
        "续补必须提供已有成果 ID 和明确的 sections；已交部分不重写。"
      );
    const previous = await input.resultStore.read(
      task.resumeResultId,
      0,
      128,
      signal
    );
    if (!previous)
      throw new Error(
        `找不到已有成果 ${task.resumeResultId}，未启动新任务。请先核对会话与成果 ID。`
      );
    const completed = new Set(previous.completedSections);
    const visited = new Set([task.resumeResultId]);
    let ancestorId = previous.continuedFrom;
    while (ancestorId) {
      if (
        visited.has(ancestorId) ||
        visited.size >= MAX_TEAM_RESULT_CHAIN_DEPTH - 1
      )
        throw new Error(
          "续补成果引用异常或层数过多；请读取已有成果后缩小范围，未启动任务。"
        );
      visited.add(ancestorId);
      const ancestor = await input.resultStore.read(ancestorId, 0, 128, signal);
      if (!ancestor)
        throw new Error(`续补前文 ${ancestorId} 不可用，未启动新任务。`);
      ancestor.completedSections.forEach((id) => completed.add(id));
      ancestorId = ancestor.continuedFrom;
    }
    const sections = task.sections.filter(
      (section) => !completed.has(section.id)
    );
    if (!sections.length)
      throw new Error(
        `成果 ${task.resumeResultId} 的这些单元已经交齐，无需重派；请用 read_team_result 读取。未启动新任务。`
      );
    resumed.push({
      ...task,
      sections,
      priorSections: [...completed],
      task: `${task.task}\n【续补】已有成果 ID：${task.resumeResultId}。已交单元：${[...completed].join("、") || "尚无完整单元"}。先用 read_team_result 核对前文（含 continuedFrom 引用）；只补本批未交单元，不覆盖原成果。若单元已有 /part 分段，只从该单元的最后断点续交剩余内容，不重复前文；本次分段编号从 part1 重新开始。本次成果是续补内容，总编须沿引用合并。`
    });
  }
  return resumed;
}

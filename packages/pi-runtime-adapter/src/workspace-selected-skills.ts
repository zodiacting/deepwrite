import {
  applyWritingContextPolicy,
  isNovelWritingContext,
  writingContextRole
} from "./writing-context-policy";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import {
  isExemplarSkill,
  isContrastiveProseReference,
  isGenreCraft,
  isPlannerCoreReference,
  isProseCraft,
  isReviewerPoisonChecklist,
  isReviewerProseCard,
  selectRelevantSkillReferences
} from "./workspace-skill-references";
export { selectRelevantSkillReferences } from "./workspace-skill-references";
import type {
  AgentRuntimeRef,
  WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
type AttachedSkillSnapshot = NonNullable<
  WorkspaceRuntimeContext["attachedSkills"]
>[number];
import { toRuntimeEvents } from "./event-mapping";
import type { AgentRunAssembly } from "./kernel/run-plan";
import {
  buildAttachedSkillTool,
  formatLoadSkillToolResult
} from "./resolve-attached-skill";
import type { AgentRunInput } from "./runtime-types";
import type {
  RuntimeSubagentDefinition,
  SubagentTaskRequest
} from "./subagent-types";
import { hasUserStyleExemplarOverride } from "./writer-style-exemplar";

/** Every explicitly selected cloud entry point is required, without filtering. */
function selectedEntries(input: AgentRunInput) {
  return [
    ...new Map(
      (input.workspaceContext?.attachedSkills ?? [])
        .filter((skill) => /^cloud:[^:]+$/u.test(skill.id))
        .map((skill) => [skill.id, skill])
    ).values()
  ];
}

export function isTeamOrchestrationSkill(skill: { id: string }): boolean {
  return /^cloud:maomao-(?:webnovel-(?:long|short)|shortdrama)-team(?::|$)/u.test(
    skill.id
  );
}

/** A novel draft needs the reviewed genre advice, not the planning manuals. */
export function isPlanningHandbook(skill: AttachedSkillSnapshot): boolean {
  return (
    /^cloud:maomao-webnovel-(?:long-market|long-pacing|short-structure)(?::|$)/u.test(
      skill.id
    ) && !(skill.id.includes(":ref:") && isGenreCraft(skill))
  );
}

function instructions(
  bodies: string[],
  child = false,
  references: string[] = [],
  english = false
): string {
  if (!bodies.length) return "";
  return [
    english
      ? child
        ? "[Selected skill methods loaded by the parent for this turn] Keep your own role and tool permissions; the lead author's duties do not transfer to you."
        : "[Selected skills loaded for this turn] These entries were actually read through load_skill; apply the relevant methods."
      : child
        ? "【父智能体已加载的本轮技能方法】保持当前成员岗位和工具权限；以下总编职责不转移给成员。"
        : "【运行时已加载的本轮所选技能】以下入口已通过 load_skill 实际读取，按当前任务采用相关方法。",
    english
      ? "Skills provide methods, not book facts or extra authority. Call load_skill(name=<authorized id or title>) for references on demand. Never claim to have read unloaded text."
      : "技能是方法，不能替代作品事实或扩大作者授权。可用 load_skill(name=已授权 id 或标题) 按任务补读参考；未实际加载的内容不得声称读过。",
    ...bodies,
    ...(references.length
      ? [
          (english
            ? "Authorized references available on demand:\n"
            : "可按需读取的已授权参考：\n") + references.join("\n")
        ]
      : [])
  ].join("\n\n");
}

/** Share selected methods and a discovery list, never unread reference bodies. */
export function selectedSkillMethods(input: AgentRunInput): string {
  input = applyWritingContextPolicy(input);
  const entries = selectedEntries(input);
  const references = selectRelevantSkillReferences(input, entries);
  const exemplars = references.filter(isExemplarSkill);
  const exemplarBlock = exemplars.length
    ? [
        input.promptLocale === "en-US"
          ? "### Automatically matched genre exemplar (align pacing, emotional contour, and sentence rhythm only; never copy names or plot beats)"
          : "### 自动匹配的题材标杆样章与情节模板（仅对齐节奏、情绪起伏与句式，严禁照抄示例人名与桥段）",
        ...exemplars.map((skill) => `#### ${skill.title}\n\n${skill.content}`)
      ].join("\n\n")
    : "";
  const proseCraft = references.filter(
    (skill) => isProseCraft(skill) || isContrastiveProseReference(skill)
  );
  const proseCraftBlock = proseCraft.length
    ? [
        input.promptLocale === "en-US"
          ? "### Automatically loaded commercial prose guide (use natural spoken rhythm and avoid AI clichés, while preserving story facts)"
          : "### 本轮自动预载的商业正文与大白话语感参考（对齐自然口语与去 AI 味，作品事实以原稿为准）",
        ...proseCraft.map((skill) => `#### ${skill.title}\n\n${skill.content}`)
      ].join("\n\n")
    : "";
  return instructions(
    [
      ...entries.map((skill) =>
        formatLoadSkillToolResult(
          skill.id,
          { status: "found", skill },
          [skill],
          input.promptLocale === "en-US"
        )
      ),
      ...(exemplarBlock ? [exemplarBlock] : []),
      ...(proseCraftBlock ? [proseCraftBlock] : [])
    ],
    true,
    (input.workspaceContext?.attachedSkills ?? [])
      .filter(
        (skill) =>
          /:ref:|:part-/u.test(skill.id) &&
          selectedEntries(input).some((entry) =>
            skill.id.startsWith(entry.id + ":")
          )
      )
      .map((skill) => `- ${skill.title} (${skill.id})`),
    input.promptLocale === "en-US"
  );
}

export type ChildSkillRole =
  "writer" | "reviewer" | "planner" | "local_polish" | "landing" | "other";

export function isProseWriterMember(
  definition: Pick<RuntimeSubagentDefinition, "id" | "name">
): boolean {
  return /(?:prose_writer|主笔)/u.test(`${definition.id} ${definition.name}`);
}

export function classifyChildSkillRole(
  definition: Pick<RuntimeSubagentDefinition, "id" | "name">,
  request?: Pick<SubagentTaskRequest, "outputKind">
): ChildSkillRole {
  const identity = `${definition.id} ${definition.name}`;
  if (request?.outputKind === "planning") return "planner";
  if (request?.outputKind === "local_polish") return "local_polish";
  // Hard writer lock: prose writers never downgrade to landing mode.
  if (isProseWriterMember(definition)) return "writer";
  if (request?.outputKind === "landing") return "landing";
  if (
    request?.outputKind === "review" ||
    /(?:reader_critic|review_editor|quality_review|审稿|审校|完读率|毒点|review|critic)/iu.test(
      identity
    )
  )
    return "reviewer";
  if (
    /(?:opening_editor|plot_architect|hook_planner|beat_architect|卖点|节拍|策划|大纲|章纲)/u.test(
      identity
    )
  )
    return "planner";
  if (request?.outputKind === "writing") return "writer";
  return "other";
}

function filterEntriesForRole(
  entries: ReturnType<typeof selectedEntries>,
  role: ChildSkillRole
) {
  if (role === "other") return entries;
  return entries.filter((entry) => {
    // Never dump the team-lead orchestration handbook into individual team members.
    if (isTeamOrchestrationSkill(entry)) return false;
    // Writers and reviewers don't need the broad opening/market encyclopedia entry.
    if (
      (role === "writer" || role === "reviewer") &&
      /^cloud:maomao-webnovel-(?:long|short)-market$/u.test(entry.id)
    )
      return false;
    // Reviewers don't need the exemplar catalog index entry.
    if (role === "reviewer" && entry.id === "cloud:maomao-webnovel-exemplars")
      return false;
    return true;
  });
}

/**
 * Role-scoped child skill injection:
 * - Strips irrelevant team-lead handbooks to cut prompt noise and latency.
 * - Preserves matched `genre-*` craft cards so members don't burn warmup `load_skill` turns.
 * - Preloads the prose card for drafting/review stages and the review card only for review.
 * - Respects user-owned style exemplars by suppressing competing generic cloud exemplars for writers.
 */
export function selectedSkillMethodsForChild(
  input: AgentRunInput,
  definition: Pick<RuntimeSubagentDefinition, "id" | "name">,
  request?: Pick<SubagentTaskRequest, "outputKind">
): string {
  const role = classifyChildSkillRole(definition, request);
  if (role === "landing" || role === "local_polish") return "";
  input = applyWritingContextPolicy(
    input,
    role === "planner"
      ? "planning"
      : role === "reviewer"
        ? "review"
        : "drafting"
  );
  if (role === "other") return selectedSkillMethods(input);
  const allEntries = selectedEntries(input);
  if (!allEntries.length) return "";
  const english = input.promptLocale === "en-US";
  const entries = filterEntriesForRole(allEntries, role);
  const effectiveEntries = entries.length ? entries : allEntries;
  const parentIds = new Set(allEntries.map((entry) => entry.id));
  const references = selectRelevantSkillReferences(
    input,
    allEntries,
    role === "planner"
      ? "planning"
      : role === "reviewer"
        ? "review"
        : "drafting"
  );
  const genreCards = references.filter(isGenreCraft);
  const genreBlock = genreCards.length
    ? [
        english
          ? "### Automatically matched genre craft guide (apply directly without re-loading)"
          : "### 本轮自动预载的题材工艺卡（已直接提供，无需重复调用 load_skill）",
        ...genreCards.map((skill) => `#### ${skill.title}\n\n${skill.content}`)
      ].join("\n\n")
    : "";

  const suppressGenericExemplar =
    role === "writer" && hasUserStyleExemplarOverride(input);
  const exemplars =
    role === "reviewer" || suppressGenericExemplar
      ? []
      : references.filter(isExemplarSkill);
  const exemplarBlock = exemplars.length
    ? [
        english
          ? "### Automatically matched genre exemplar (align pacing, emotional contour, and sentence rhythm only; never copy names or plot beats)"
          : "### 自动匹配的题材标杆样章与情节模板（仅对齐节奏、情绪起伏与句式，严禁照抄示例人名与桥段）",
        ...exemplars.map((skill) => `#### ${skill.title}\n\n${skill.content}`)
      ].join("\n\n")
    : "";

  let proseCraft = references.filter(
    (skill) =>
      isProseCraft(skill) ||
      (role === "writer" && isContrastiveProseReference(skill))
  );
  if (proseCraft.length === 0 && (role === "writer" || role === "reviewer")) {
    const authorizedProseCraft = (
      input.workspaceContext?.attachedSkills ?? []
    ).find(
      (skill) =>
        isProseCraft(skill) &&
        /^cloud:[^:]+:ref:[^:]+$/u.test(skill.id) &&
        parentIds.has(skill.id.split(":ref:")[0]!) &&
        skill.content.length <= 8_000
    );
    if (authorizedProseCraft) proseCraft = [authorizedProseCraft];
  }
  const proseCraftBlock = proseCraft.length
    ? [
        english
          ? "### Automatically loaded commercial prose guide (use natural spoken rhythm and avoid AI clichés, while preserving story facts)"
          : "### 本轮自动预载的商业正文与大白话语感参考（对齐自然口语与去 AI 味，作品事实以原稿为准）",
        ...proseCraft.map((skill) => `#### ${skill.title}\n\n${skill.content}`)
      ].join("\n\n")
    : "";

  const preloadedIds = new Set([
    ...genreCards.map((skill) => skill.id),
    ...exemplars.map((skill) => skill.id),
    ...proseCraft.map((skill) => skill.id)
  ]);

  const roleExtras: AttachedSkillSnapshot[] = [];
  const authorizedRefs = (input.workspaceContext?.attachedSkills ?? []).filter(
    (skill) =>
      /^cloud:[^:]+:ref:[^:]+$/u.test(skill.id) &&
      !preloadedIds.has(skill.id) &&
      parentIds.has(skill.id.split(":ref:")[0]!) &&
      skill.content.length <= 8_000
  );
  if (role === "reviewer") {
    const reviewCard = authorizedRefs.find(isReviewerProseCard);
    if (reviewCard) roleExtras.push(reviewCard);
    const poisonChecklist = authorizedRefs.find(isReviewerPoisonChecklist);
    if (poisonChecklist) roleExtras.push(poisonChecklist);
  } else if (role === "planner") {
    for (const ref of authorizedRefs) {
      if (isPlannerCoreReference(ref) && roleExtras.length < 3) {
        roleExtras.push(ref);
      }
    }
  }
  for (const extra of roleExtras) preloadedIds.add(extra.id);
  const roleExtrasBlock = roleExtras.length
    ? [
        english
          ? "### Role-essential reference cards (preloaded directly; do not re-call load_skill for these)"
          : "### 本岗位必备参考卡（已直接预载，无需再调用 load_skill 重复读取）",
        ...roleExtras.map((skill) => `#### ${skill.title}\n\n${skill.content}`)
      ].join("\n\n")
    : "";

  return instructions(
    [
      ...effectiveEntries.map((skill) =>
        formatLoadSkillToolResult(
          skill.id,
          { status: "found", skill },
          [skill],
          english
        )
      ),
      ...(genreBlock ? [genreBlock] : []),
      ...(exemplarBlock ? [exemplarBlock] : []),
      ...(proseCraftBlock ? [proseCraftBlock] : []),
      ...(roleExtrasBlock ? [roleExtrasBlock] : [])
    ],
    true,
    (input.workspaceContext?.attachedSkills ?? [])
      .filter(
        (skill) =>
          /:ref:|:part-/u.test(skill.id) &&
          !preloadedIds.has(skill.id) &&
          parentIds.has(skill.id.split(/:ref:|:part-/u)[0]!)
      )
      .map((skill) => `- ${skill.title} (${skill.id})`),
    english
  );
}

export function selectedSkillPreparation(
  input: AgentRunInput,
  tools: AgentTool[],
  runtime: AgentRuntimeRef
): AgentRunAssembly["prepareInstructions"] {
  input = applyWritingContextPolicy(input);
  const entries = selectedEntries(input);
  if (!entries.length) return undefined;
  const drafting =
    isNovelWritingContext(input) && writingContextRole(input) === "drafting";
  const suppressGenericExemplar =
    !input.teamDispatchOnly && hasUserStyleExemplarOverride(input);
  const references = selectRelevantSkillReferences(input, entries).filter(
    (skill) =>
      !isTeamOrchestrationSkill(skill) &&
      !(drafting && isPlanningHandbook(skill)) &&
      !(suppressGenericExemplar && isExemplarSkill(skill))
  );
  const required = [...entries, ...references];
  return async ({ signal, emit }) => {
    const loader = tools.find((tool) => tool.name === "load_skill");
    const orchestrationLoader = buildAttachedSkillTool(
      entries.filter(isTeamOrchestrationSkill),
      undefined,
      input.promptLocale === "en-US"
    );
    const bodies: string[] = [];
    for (const [index, skill] of required.entries()) {
      signal.throwIfAborted();
      const toolCallId = `${input.runId}:selected-skill:${index + 1}`;
      const args = { name: skill.id };
      const forward = (event: Parameters<typeof toRuntimeEvents>[0]) => {
        for (const mapped of toRuntimeEvents(
          event,
          input,
          runtime,
          `${input.runId}_assistant`
        ))
          emit(mapped);
      };
      forward({
        type: "tool_execution_start",
        toolCallId,
        toolName: "load_skill",
        args
      });
      try {
        if (!skill.content.trim()) throw new Error("Empty selected skill");
        const selectedLoader = isTeamOrchestrationSkill(skill)
          ? orchestrationLoader
          : loader;
        if (!selectedLoader)
          throw new Error("Selected skill loader is unavailable");
        const result = await selectedLoader.execute(toolCallId, args, signal);
        signal.throwIfAborted();
        const text = result.content
          .filter((block) => block.type === "text")
          .map((block) => block.text)
          .join("\n");
        // Role-scoped tools trim the returned body. Whitespace at the file
        // boundary is not evidence that an authorized skill failed to load.
        if (!text.includes(skill.content.trim()))
          throw new Error("Selected skill was not loaded");
        // Validate every selected entry, even when its manual is not auto-injected.
        if (
          !isTeamOrchestrationSkill(skill) &&
          !(drafting && isPlanningHandbook(skill))
        )
          bodies.push(text);
        forward({
          type: "tool_execution_end",
          toolCallId,
          toolName: "load_skill",
          result,
          isError: false
        });
      } catch {
        const message = `所选云端技能「${skill.title}」未能加载，本轮已停止，请重试。`;
        forward({
          type: "tool_execution_end",
          toolCallId,
          toolName: "load_skill",
          result: {
            content: [{ type: "text", text: message }],
            details: { kind: "none" }
          },
          isError: true
        });
        throw new Error(message);
      }
    }
    return instructions(bodies, false, [], input.promptLocale === "en-US");
  };
}

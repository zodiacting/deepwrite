import type { AgentTool } from "@earendil-works/pi-agent-core";
import { selectRelevantSkillReferences } from "./workspace-skill-references";
export { selectRelevantSkillReferences } from "./workspace-skill-references";
import type { AgentRuntimeRef } from "@maomaoxiezuo/contracts";
import { toRuntimeEvents } from "./event-mapping";
import type { AgentRunAssembly } from "./kernel/run-plan";
import { formatLoadSkillToolResult } from "./resolve-attached-skill";
import type { AgentRunInput } from "./runtime-types";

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
      ? "Skills provide methods, not book facts or extra authority. Standard and pure-read members may call load_skill(name=<authorized id or title>) for references on demand. Never claim to have read unloaded text. Pure-bare receives no skill context."
      : "技能是方法，不能替代作品事实或扩大作者授权。standard 与 pure-read 成员可用 load_skill(name=已授权 id 或标题) 按任务补读参考；未实际加载的内容不得声称读过。pure-bare 不接收此上下文。",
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
  const entries = selectedEntries(input);
  const exemplars = selectRelevantSkillReferences(input, entries).filter(
    (skill) =>
      skill.id.includes(":ref:exemplar-") ||
      skill.id.startsWith("cloud:maomao-webnovel-exemplars:ref:")
  );
  const exemplarBlock = exemplars.length
    ? [
        input.promptLocale === "en-US"
          ? "### Automatically matched genre exemplar (align pacing, emotional contour, and sentence rhythm only; never copy names or plot beats)"
          : "### 自动匹配的题材标杆样章与情节模板（仅对齐节奏、情绪起伏与句式，严禁照抄示例人名与桥段）",
        ...exemplars.map((skill) => `#### ${skill.title}\n\n${skill.content}`)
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
      ...(exemplarBlock ? [exemplarBlock] : [])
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

export function selectedSkillPreparation(
  input: AgentRunInput,
  tools: AgentTool[],
  runtime: AgentRuntimeRef
): AgentRunAssembly["prepareInstructions"] {
  const entries = selectedEntries(input);
  if (!entries.length) return undefined;
  const required = [
    ...entries,
    ...selectRelevantSkillReferences(input, entries)
  ];
  return async ({ signal, emit }) => {
    const loader = tools.find((tool) => tool.name === "load_skill");
    if (!loader) throw new Error("所选云端技能的加载工具不可用，本轮已停止。");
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
        const result = await loader.execute(toolCallId, args, signal);
        signal.throwIfAborted();
        const text = result.content
          .filter((block) => block.type === "text")
          .map((block) => block.text)
          .join("\n");
        if (!text.includes(skill.content))
          throw new Error("Selected skill was not loaded");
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

import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { AgentRuntimeRef } from "@maomaoxiezuo/contracts";
import { toRuntimeEvents } from "./event-mapping";
import type { AgentRunAssembly } from "./kernel/run-plan";
import { formatLoadSkillToolResult } from "./resolve-attached-skill";
import type { AgentRunInput } from "./runtime-types";

/** References remain lazy; only explicitly selected cloud entry points are required. */
function selectedEntries(input: AgentRunInput) {
  return [
    ...new Map(
      (input.workspaceContext?.attachedSkills ?? [])
        .filter((skill) => /^cloud:[^:]+$/u.test(skill.id))
        .map((skill) => [skill.id, skill])
    ).values()
  ];
}

function instructions(bodies: string[], child = false): string {
  if (!bodies.length) return "";
  return [
    child
      ? "【父智能体已加载的本轮技能方法】保持当前成员岗位和工具权限；以下总编职责不转移给成员。"
      : "【运行时已加载的本轮所选技能】以下入口已通过 load_skill 实际读取，按当前任务采用相关方法。",
    "技能是方法，不能替代作品事实或扩大作者授权。参考文件仍需按任务补读；成员只使用总编实际提供的参考，不声称读过未提供的内容。",
    ...bodies
  ].join("\n\n");
}

/** Children have no skill loader, so share the same authorized entry methods explicitly. */
export function selectedSkillMethods(input: AgentRunInput): string {
  return instructions(
    selectedEntries(input).map((skill) =>
      formatLoadSkillToolResult(skill.id, { status: "found", skill }, [skill])
    ),
    true
  );
}

export function selectedSkillPreparation(
  input: AgentRunInput,
  tools: AgentTool[],
  runtime: AgentRuntimeRef
): AgentRunAssembly["prepareInstructions"] {
  const entries = selectedEntries(input);
  if (!entries.length) return undefined;
  return async ({ signal, emit }) => {
    const loader = tools.find((tool) => tool.name === "load_skill");
    if (!loader) throw new Error("所选云端技能的加载工具不可用，本轮已停止。");
    const bodies: string[] = [];
    for (const [index, skill] of entries.entries()) {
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
    return instructions(bodies);
  };
}

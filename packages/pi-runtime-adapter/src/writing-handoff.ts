import type { AgentMessage, AgentTool } from "@earendil-works/pi-agent-core";
import { Type } from "@earendil-works/pi-ai";
import { piStrictToolSampling } from "./pi-tool-schema";
import type { AgentRunInput } from "./runtime-types";
import { writingContextRole } from "./writing-context-policy";

export type WritingRole = "planning" | "drafting";
export interface WritingTransfer {
  role: WritingRole;
  task: string;
  callId: string;
  continuePrevious: boolean;
}

export function otherWritingRole(
  input: AgentRunInput
): WritingRole | undefined {
  const context = input.workspaceContext;
  const role = input.conversationRole;
  if (
    !context ||
    context.libraryWorkspace ||
    context.subagentAuthoring ||
    (role !== "planning" && role !== "drafting") ||
    writingContextRole(input) !== role
  )
    return;
  if (
    !(context.longWorkspace && input.longAgentProfile) &&
    !(context.scriptWorkspace && input.scriptAgentProfile) &&
    !(context.shortWorkspace && input.agentProfile)
  )
    return;
  return role === "planning" ? "drafting" : "planning";
}

export function writingTransferTool(
  role: WritingRole,
  messages: () => readonly AgentMessage[],
  request: (transfer: WritingTransfer) => void
): AgentTool {
  const parameters = Type.Object(
    {
      task: Type.String({ minLength: 1, maxLength: 6000 }),
      continue_previous: Type.Optional(
        Type.Boolean({
          description:
            "Only when the author explicitly continues the previous transferred result. 仅续改上次交接的试写或讨论时开启，新任务不带旧稿。"
        })
      )
    },
    { additionalProperties: false }
  );
  const tool: AgentTool<typeof parameters> = {
    name: `handoff_to_${role}`,
    label: role === "drafting" ? "交给正文执笔" : "交给规划梳理",
    description:
      (role === "drafting"
        ? "作者要实际写作、试写、续写或修改本作品的正文、剧集、分场或对白时，先交正文执笔。Draft or revise the manuscript here."
        : "作者要梳理人物动机、结构、剧情、大纲或改编方案而不是执笔时，先交规划。Plan or discuss the story here.") +
      " 单独调用。task 仅写本次范围、已定事实和必要要求，作者原话另附。不会切换界面或直接保存。",
    parameters,
    ...piStrictToolSampling(parameters),
    executionMode: "sequential",
    execute: async (callId, { task, continue_previous }, signal) => {
      const last = messages().at(-1);
      const calls =
        last?.role === "assistant"
          ? last.content.filter((part) => part.type === "toolCall")
          : [];
      if (
        signal?.aborted ||
        !task.trim() ||
        calls.length !== 1 ||
        calls[0]?.id !== callId
      )
        throw new Error("交接必须单独调用并说明任务，不能与其他工具混用。");
      request({
        role,
        task: task.trim(),
        callId,
        continuePrevious: continue_previous === true
      });
      return {
        content: [
          {
            type: "text",
            text:
              role === "drafting"
                ? "交给正文执笔，尚未保存。"
                : "交给规划梳理，尚未保存。"
          }
        ],
        details: { kind: "none" },
        terminate: true
      };
    }
  };
  return tool;
}

export function writingTransferRules(
  role: WritingRole,
  english: boolean
): string {
  const goal =
    role === "drafting"
      ? english
        ? "actual prose or screenplay, including a sample, requested episodes or dialogue"
        : "实际成稿（包括试写、写三集、改台词），而不是分集大纲"
      : english
        ? "planning, character motivation, an outline or adaptation strategy"
        : "讨论人物动机、梳理结构、分集大纲、融梗或改编方案，而不是写出正文";
  return english
    ? `If the author wants ${goal}, call handoff_to_${role} alone before writing anything. Include only scope, settled facts and necessary constraints. No transcript, rejected ideas or analysis. No transfer for review only. Opening an adaptation from the original book takes precedence. Never ask the author to switch tabs.`
    : `【同一作品分工】按作者本轮真正要的交付物判断。要${goal}时，先单独调用 handoff_to_${role}，不要自己先写或让作者切栏。只交本次目标、已定事实和必要约束，不搬讨论、分析或否决方案。只审不交接。从原著进入关联剧本优先用 open_adaptation_workspace。`;
}

/** The editor's unified tools can otherwise bypass the role by omitting edit.kind. */
export function restrictWritingMutations(
  input: AgentRunInput,
  tools: AgentTool[]
): AgentTool[] {
  if (
    !input.workspaceContext?.shortWorkspace &&
    !input.workspaceContext?.scriptWorkspace
  )
    return tools;
  const role = input.conversationRole;
  if (role !== "planning" && role !== "drafting" && role !== "review")
    return tools;
  const review = writingContextRole(input) === "review";
  return tools.flatMap((tool): AgentTool[] => {
    if (["create_plot_card", "update_plot_card"].includes(tool.name))
      return !review && role === "planning" ? [tool] : [];
    if (!["create", "edit", "delete"].includes(tool.name)) return [tool];
    if (review) return [];
    return [
      {
        ...tool,
        execute: async (...args) => {
          const { kind } = args[1] as { kind?: string };
          const manuscript =
            kind === "draft_section" || (tool.name === "edit" && !kind);
          if (manuscript !== (role === "drafting"))
            throw new Error(
              manuscript
                ? "规划不能直接修改稿件。请用可用的 handoff_to_drafting 交接。"
                : "正文不能直接修改规划。请用可用的 handoff_to_planning 交接。"
            );
          return tool.execute(...args);
        }
      }
    ];
  });
}

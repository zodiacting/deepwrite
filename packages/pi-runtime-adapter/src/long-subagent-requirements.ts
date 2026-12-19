import {
  stripStyleAnchorContext,
  type WritingContextRole
} from "./writing-context-policy";
import { scriptScreenplayFormatRequirements } from "@maomaoxiezuo/contracts";
import { adaptationSourceRequirements } from "./script-adaptation-tools";
import { createLongWorkspaceNavigationSnapshot } from "@maomaoxiezuo/contracts";
import { createLongToolContext } from "./long-agent-tools/context";
import type { LongWorkspaceToolSharedState } from "./long-agent-tools";
import { promptLocaleOf } from "./prompt-locale";
import { buildLongFollowUpContextLines } from "./prompts-long";
import {
  buildLongReadOnlyWorkspaceRules,
  buildLongWorkspaceRules
} from "./prompts-long-rules";
import type { AgentRunInput } from "./runtime-types";
import type { BuildSpawnSubagentToolInput } from "./subagent-types";
import { longWriteApprovalBoundary } from "./write-approval";

/** Non-editable requirements of a team member delegated by the long-form agent. */
export function longScreenplayRequirements(input: AgentRunInput): string {
  return input.subagentDefinitions?.some((member) =>
    /剧本|短剧|漫剧/.test(member.name + member.description)
  )
    ? `\n【原著改编交接】续写模式拆书已保留原文与拆书成果，改编不要求素材库。作者明确要求进入独立剧本时，由主智能体调用 open_adaptation_workspace，客户端在当前回合结束后承接规划和团队成果；子智能体仅交付成果，不负责切换工作区，不要让作者手动找菜单或复制成稿。在关联剧本里继续规划、分集写作与对话修改。原长篇正文是原著，不得为存放改编稿而覆盖。\n【仅用于本轮要求的剧本正文，普通小说正文不套用】\n${scriptScreenplayFormatRequirements(promptLocaleOf(input))}`
    : "";
}

export function longSubagentContext(
  input: AgentRunInput,
  state: LongWorkspaceToolSharedState | undefined
): Pick<
  BuildSpawnSubagentToolInput,
  "systemPromptRequirements" | "pureReadSystemPromptRequirements"
> {
  const locale = promptLocaleOf(input);
  const workspace = input.workspaceContext?.longWorkspace;
  const context =
    workspace && input.longAgentProfile && input.longCommandExecutor
      ? createLongToolContext({
          workspace,
          profile: input.longAgentProfile,
          sessionId: input.sessionId,
          runId: input.runId,
          executor: input.longCommandExecutor,
          ...(state ? { sharedState: state } : {})
        })
      : undefined;
  const directory = async (role?: WritingContextRole): Promise<string> => {
    if (!workspace) return "";
    const navigation = context
      ? createLongWorkspaceNavigationSnapshot(
          await context.reloadIndex(input.signal)
        )
      : workspace.navigation;
    return buildLongFollowUpContextLines({
      ...workspace,
      navigation,
      agentsMd:
        role === "planning" || role === "review"
          ? stripStyleAnchorContext(workspace.agentsMd ?? "")
          : workspace.agentsMd
    })
      .filter(Boolean)
      .join("\n");
  };
  const delegated =
    locale === "en-US"
      ? "This is a single-level task delegated by the long-form main agent. Use only the inherited tools for this book. When handing back, list the changes you submitted."
      : "这是长篇主智能体委派的单层子任务。只能使用本书继承的工具，交回结果时列出已提交的修改。";
  const readOnly =
    locale === "en-US"
      ? "This is a single-level read-only task delegated by the long-form main agent. Use only the inherited query tools for this book. There are no write tools: never claim to have changed the work or committed to the continuity ledger."
      : "这是长篇主智能体委派的单层只读子任务。只能使用本书继承的查询工具；没有写入工具，不得声称已修改作品或已提交连续性账本。";
  return {
    systemPromptRequirements: async (toolNames, role) =>
      [
        buildLongWorkspaceRules(locale, toolNames),
        longWriteApprovalBoundary(input.writeApprovalMode, locale),
        await directory(role),
        adaptationSourceRequirements(input),
        longScreenplayRequirements(input),
        delegated
      ].join("\n\n"),
    pureReadSystemPromptRequirements: async (toolNames, role) =>
      [
        buildLongReadOnlyWorkspaceRules(locale, toolNames),
        await directory(role),
        adaptationSourceRequirements(input),
        longScreenplayRequirements(input),
        readOnly
      ].join("\n\n")
  };
}

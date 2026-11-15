import { scriptScreenplayFormatRequirements } from "@maomaoxiezuo/contracts";
import { promptLocaleOf } from "./prompt-locale";
import type { AgentRunInput } from "./runtime-types";
import { writeApprovalBoundary } from "./write-approval";

/** Non-editable requirements of a team member delegated by the long-form agent. */
export function longScreenplayRequirements(input: AgentRunInput): string {
  return input.subagentDefinitions?.some((member) =>
    /剧本|短剧|漫剧/.test(member.name + member.description)
  )
    ? `\n【原著改编交接】续写模式拆书已保留原文与拆书成果，改编不要求素材库。作者明确要求进入独立剧本时，由主智能体调用 open_adaptation_workspace，客户端在当前回合结束后承接规划和团队成果；子智能体仅交付成果，不负责切换工作区，不要让作者手动找菜单或复制成稿。在关联剧本里继续规划、分集写作与对话修改。原长篇正文是原著，不得为存放改编稿而覆盖。\n【仅用于本轮要求的剧本正文，普通小说正文不套用】\n${scriptScreenplayFormatRequirements(promptLocaleOf(input))}`
    : "";
}

export function longSubagentRequirements(input: AgentRunInput): {
  systemPromptRequirements: string;
  pureReadSystemPromptRequirements: string;
} {
  const locale = promptLocaleOf(input);
  const screenplay = longScreenplayRequirements(input);
  const webTools = input.webSearchEnabled === true ? "web_search" : undefined;
  if (locale === "en-US") {
    return {
      systemPromptRequirements:
        [
          "This is a single-level task delegated by the long-form main agent. Use only the inherited long-form query and proposal tools and the current bookId. When handing back, list the changes you submitted.",
          writeApprovalBoundary(input.writeApprovalMode, locale)
        ].join("\n") + screenplay,
      pureReadSystemPromptRequirements: `This is a single-level read-only task delegated by the long-form main agent. Use only read and list on the current bookId and query_linked_material_entries for materials${
        webTools
          ? `; when web_search is in the tool list, you may also verify public facts with ${webTools}`
          : ""
      }. There are no write tools: you cannot change the work and must never claim to have changed it or committed to the continuity ledger.${screenplay}`
    };
  }
  return {
    systemPromptRequirements:
      [
        "这是长篇主智能体委派的单层子任务。只能使用继承的长篇查询/提案工具和当前 bookId。交回结果时列出已提交的修改。",
        writeApprovalBoundary(input.writeApprovalMode, locale)
      ].join("\n") + screenplay,
    pureReadSystemPromptRequirements: `这是长篇主智能体委派的单层只读子任务。只能使用 read、list 读取当前 bookId 的作品，以及 query_linked_material_entries 读取素材${
      webTools
        ? `；工具清单列有 web_search 时，也可用 ${webTools} 查证公开资料`
        : ""
    }；没有任何写入工具，不能修改作品，也不得声称已修改或已提交连续性账本。${screenplay}`
  };
}

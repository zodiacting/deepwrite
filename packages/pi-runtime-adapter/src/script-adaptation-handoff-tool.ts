import type { AgentTool } from "@earendil-works/pi-agent-core";
import { Type } from "@earendil-works/pi-ai";
import type { AgentRunInput } from "./runtime-types";
import { piStrictToolSampling } from "./pi-tool-schema";

/** Parent-only workspace handoff; the existing client coordinator owns creation. */
export function buildScriptAdaptationHandoffTools(
  input: AgentRunInput
): AgentTool[] {
  if (!input.longAgentProfile || !input.workspaceContext?.longWorkspace)
    return [];
  const parameters = Type.Object(
    {
      reason: Type.String({ minLength: 1, maxLength: 1000 }),
      writing_task: Type.Optional(
        Type.String({ minLength: 1, maxLength: 12000 })
      )
    },
    { additionalProperties: false }
  );
  const tool: AgentTool<typeof parameters> = {
    name: "open_adaptation_workspace",
    label: "进入关联剧本",
    description:
      "用户明确要求将当前原书改编为剧本、开始写改编稿或进入关联剧本时调用。客户端将在本回合结束后创建或打开原书下面的独立剧本空间，并携带当前规划和团队成果，不需要素材库或用户手动点菜单。仅续写小说、只讨论方案而尚未要求进入剧本时不调用。writing_task 只在用户本次已明确要求开写或继续写时填写，忠实携带该写作指令与范围；仅进入或要求等待时必须省略，不得替用户决定开写。工具提交交接请求，不代表剧本正文已经落盘；不要声称已写入。本次调用后结束原书回合，客户端在剧本中接续 writing_task 或等待。",
    parameters,
    ...piStrictToolSampling(parameters),
    executionMode: "sequential",
    execute: async (_id, params, signal) => {
      if (signal?.aborted) throw new Error("关联剧本交接已取消。");
      return {
        content: [
          {
            type: "text",
            text: `已请求客户端在本回合结束后创建或打开当前原书下的关联剧本，并保留规划和团队成果。尚未写入剧本正文；请结束当前原书回合，${params.writing_task ? "客户端将在剧本中接续用户已经明确要求的写作任务，沿用提案审批。" : "进入后等待作者命令。"}`
          }
        ],
        details: { kind: "none" },
        terminate: true
      };
    }
  };
  return [tool];
}

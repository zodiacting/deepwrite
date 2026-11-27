import type { AgentTool, StreamFn } from "@earendil-works/pi-agent-core";
import {
  createModels,
  fauxAssistantMessage,
  fauxProvider,
  fauxToolCall,
  type Api,
  type Context,
  type Model,
  type FauxResponseStep,
  type UserMessage
} from "@earendil-works/pi-ai";
import { Type } from "typebox";
import { describe, expect, it } from "vitest";
import { WRITE_APPROVAL_QUESTION_ID } from "@maomaoxiezuo/contracts";
import { buildSpawnSubagentTool } from "./subagent-runtime";
import { AgentRunKernel } from "./kernel/run-kernel";
import { ConversationAgentCache } from "./kernel/run-agent";
import { AgentUserInputBroker } from "./user-input-broker";
import { planWorkspaceRun } from "./workspace-run-plan";
import {
  writingInput,
  lastToolText
} from "./subagent-workspace-handoff.test-support";
import type { AgentRuntimeEvent } from "./runtime-types";
import type { AgentUserInputRequest } from "./runtime-types";
import { WRITE_APPROVAL_RESULTS_HEADING } from "./write-approval";

const write: AgentTool = {
  name: "write",
  label: "写入",
  description: "测试写入工具。",
  parameters: Type.Object({}),
  execute: async () => ({
    content: [{ type: "text", text: "已形成修改，等待用户审阅。" }],
    details: {
      kind: "workspace-editor-mutation",
      workspaceId: "book",
      stageId: "character_design",
      text: "林岚，二十七岁。",
      baseRevision: "revision",
      summary: "补充人物年龄"
    }
  })
};

function userTexts(context: Context): string[] {
  return context.messages.flatMap((message) => {
    const user = message as UserMessage;
    return user.role === "user" && typeof user.content === "string"
      ? [user.content]
      : [];
  });
}

function harness(pausesForWriteApproval: boolean) {
  const seen: string[][] = [];
  const faux = fauxProvider({
    api: `child-approval-${Math.random()}`,
    provider: `child-approval-${Math.random()}`,
    tokensPerSecond: 0,
    models: [{ id: "child-model", name: "Child", reasoning: true }]
  });
  faux.setResponses([
    fauxAssistantMessage(fauxToolCall("write", {}), { stopReason: "toolUse" }),
    (context) => {
      seen.push(userTexts(context));
      return fauxAssistantMessage("人物年龄已补充。");
    }
  ]);
  const models = createModels();
  models.setProvider(faux.provider);
  const requests: AgentUserInputRequest[] = [];
  const spawn = buildSpawnSubagentTool({
    parentSessionId: "child-approval-parent",
    model: faux.getModel("child-model") as Model<Api>,
    streamFn: models.streamSimple.bind(models) as StreamFn,
    thinkingLevel: "off",
    definitions: [
      {
        id: "writer",
        name: "writer",
        description: "完成指定子任务。",
        systemPrompt: "完成指定子任务。",
        enabled: true,
        modelMode: "inherit" as const
      }
    ],
    buildChildTools: () => [write],
    pausesForWriteApproval,
    requestUserInput: async (request) => {
      requests.push(request);
      return {
        sessionId: "child-approval-parent",
        runId: "run",
        requestId: "approval",
        answers: [{ id: WRITE_APPROVAL_QUESTION_ID, text: "settled" }],
        writeApproval: { items: [{ title: "人物设计", status: "rejected" }] }
      };
    },
    retryPolicy: { delaysMs: [], sleep: async () => {} }
  })!;
  return {
    run: () =>
      spawn.execute("spawn-writer", {
        subagent_id: "writer",
        task: "补充林岚的年龄。"
      } as never),
    requests,
    seen
  };
}

describe("subagent writes in user-review mode", () => {
  it("pause the child until the user settled its proposals", async () => {
    const child = harness(true);
    await child.run();
    expect(child.requests).toHaveLength(1);
    expect(child.requests[0]).toMatchObject({
      source: "write_approval",
      writeApproval: {
        toolCallIds: [expect.stringMatching(/^subrun_.+:tool:/)]
      }
    });
    const outcome = child.seen[0]!.find((text) =>
      text.startsWith(WRITE_APPROVAL_RESULTS_HEADING)
    );
    expect(outcome).toContain("用户已拒绝，未写入");
  });

  it("keep running in auto-save mode", async () => {
    const child = harness(false);
    await child.run();
    expect(child.requests).toHaveLength(0);
    expect(
      child.seen[0]!.some((text) =>
        text.startsWith(WRITE_APPROVAL_RESULTS_HEADING)
      )
    ).toBe(false);
  });
});

it("settles a child proposal once and exposes the rejected baseline to both agents", async () => {
  const input = {
    ...writingInput("short"),
    writeApprovalMode: "request-approval" as const,
    thinkingLevel: "off" as const
  };
  const broker = new AgentUserInputBroker();
  const runtime = {
    provider: "approval-test",
    model: "fixture",
    mode: "local-faux" as const
  };
  const kernel = new AgentRunKernel({
    agents: new ConversationAgentCache(new Map(), {}),
    userInputBroker: broker,
    idleTimeoutMs: 0,
    tokensPerSecond: 0,
    evaluationMode: false,
    retryPolicy: { delaysMs: [] },
    describe: () => runtime
  });
  const target = { kind: "plot_stage", id: "plot_design" };
  const rereads: string[] = [];
  const responses: FauxResponseStep[] = [
    fauxAssistantMessage(
      fauxToolCall("spawn_subagent", {
        tasks: [{ subagent_id: "creator", task: "修改剧情" }]
      })
    ),
    fauxAssistantMessage(fauxToolCall("read", target)),
    fauxAssistantMessage(
      fauxToolCall("edit", {
        ...target,
        content: "REJECTED_CHILD_TEXT",
        overwrite_mode: "replace_all"
      })
    ),
    fauxAssistantMessage(fauxToolCall("read", target)),
    (context) => {
      rereads.push(lastToolText(context));
      return fauxAssistantMessage("已按审批结果交回。");
    },
    fauxAssistantMessage(fauxToolCall("read", target)),
    (context) => {
      rereads.push(lastToolText(context));
      return fauxAssistantMessage("保留原稿。");
    }
  ];
  const plan = {
    ...planWorkspaceRun(input, { toolExecutionHooks: {} }),
    fauxResponses: () => responses
  };
  const events: AgentRuntimeEvent[] = [];
  for await (const event of kernel.run(plan)) {
    events.push(event);
    if (event.type === "agent.user_input_requested") {
      broker.resolve({
        sessionId: input.sessionId,
        runId: input.runId,
        requestId: event.payload.requestId,
        answers: [{ id: WRITE_APPROVAL_QUESTION_ID, text: "settled" }],
        writeApproval: {
          items: [
            {
              title: "剧情",
              status: "rejected",
              toolCallIds: event.payload.writeApproval!.toolCallIds
            }
          ]
        }
      });
    }
  }
  expect(
    events.filter(({ type }) => type === "agent.user_input_requested")
  ).toHaveLength(1);
  expect(events.filter(({ type }) => type === "agent.error")).toEqual([]);
  expect(rereads).toHaveLength(2);
  for (const text of rereads) {
    expect(text).toContain("旧剧情的唯一片段");
    expect(text).not.toContain("REJECTED_CHILD_TEXT");
  }
});

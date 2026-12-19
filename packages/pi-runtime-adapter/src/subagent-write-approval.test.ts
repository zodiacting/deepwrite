import type { AgentTool, StreamFn } from "@earendil-works/pi-agent-core";
import {
  createModels,
  getCurrentTools,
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

it("settles a single writer proposal once and reads the rejected baseline", async () => {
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
    fauxAssistantMessage(fauxToolCall("read", target)),
    fauxAssistantMessage(
      fauxToolCall("edit", {
        ...target,
        content: "REJECTED_WRITER_TEXT",
        overwrite_mode: "replace_all"
      })
    ),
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
  expect(rereads).toHaveLength(1);
  for (const text of rereads) {
    expect(text).toContain("旧剧情的唯一片段");
    expect(text).not.toContain("REJECTED_WRITER_TEXT");
  }
});

it.each(["saved", "failed", "rejected", "conflict", "unrelated"] as const)(
  "reads Core after a %s automatic long chapter-card write",
  async (status) => {
    const { documentExecutor, fixtureIndex, profile, workspace } =
      await import("./long-agent-tools.test-support");
    const index = fixtureIndex();
    const contents: Record<string, string> = {};
    const input = {
      sessionId: "session_auto",
      runId: "run_auto",
      prompt: "把第一章章卡写完",
      longAgentProfile: profile("long"),
      workspaceContext: {
        longWorkspace: workspace("long", "plot_design", "chapter_one")
      },
      writeApprovalMode: "auto-approve" as const,
      conversationRole: "planning" as const,
      longCommandExecutor: documentExecutor(index, contents)
    };
    const broker = new AgentUserInputBroker();
    const kernel = new AgentRunKernel({
      agents: new ConversationAgentCache(new Map(), {}),
      userInputBroker: broker,
      idleTimeoutMs: 0,
      tokensPerSecond: 0,
      evaluationMode: false,
      retryPolicy: { delaysMs: [] },
      describe: () => ({
        provider: "approval-test",
        model: "fixture",
        mode: "local-faux"
      })
    });
    const target = { id: "chapter_one", document: "card" };
    const content =
      "## 当前场景\n旧渡口\n## 主角当下目标\n取回旧信\n## 主角主动动作\n拆开信封\n## 具体阻滞\n船家不愿靠岸\n## 本章可见变化\n信封里掉出钥匙\n## 结尾动作或台词\n船家停了船\n## 读者体验\n读者认出钥匙，担心船家会抢走它。";
    let outcome: string[] = [];
    let reread = "";
    let names: string[] = [];
    const responses: FauxResponseStep[] = [
      (context) => {
        names = getCurrentTools(context.messages).map((tool) => tool.name);
        return fauxAssistantMessage(
          "没有加载本地工具，请自行复制章卡。" + content
        );
      },
      fauxAssistantMessage(
        fauxToolCall("edit", { ...target, content, summary: "写入章卡" })
      ),
      (context) => {
        outcome = userTexts(context);
        return fauxAssistantMessage(fauxToolCall("read", target));
      },
      (context) => {
        reread = lastToolText(context);
        return fauxAssistantMessage("核对完毕。");
      }
    ];
    const events: AgentRuntimeEvent[] = [];
    for await (const event of kernel.run({
      ...planWorkspaceRun(input, { toolExecutionHooks: {} }),
      fauxResponses: () => responses
    })) {
      events.push(event);
      if (event.type === "agent.user_input_requested") {
        expect(event.payload.source).toBe("write_approval");
        if (status === "saved") contents[index.chapters[0]!.card.id] = content;
        broker.resolve({
          sessionId: input.sessionId,
          runId: input.runId,
          requestId: event.payload.requestId,
          answers: [{ id: WRITE_APPROVAL_QUESTION_ID, text: "settled" }],
          writeApproval: {
            items: [
              {
                title: "章卡",
                status: status === "unrelated" ? "saved" : status,
                toolCallIds:
                  status === "unrelated"
                    ? ["different-call"]
                    : event.payload.writeApproval!.toolCallIds
              }
            ]
          }
        });
      }
    }
    expect(names).toEqual(
      expect.arrayContaining(["read", "list", "edit", "create"])
    );
    expect(events.at(-1)).toMatchObject(
      status === "saved"
        ? { type: "agent.completed" }
        : {
            type: "agent.error",
            payload: { code: "pi_agent.write_unconfirmed" }
          }
    );
    expect(events.filter((e) => e.type === "agent.completed")).toHaveLength(
      status === "saved" ? 1 : 0
    );
    expect(
      events.filter((e) => e.type === "agent.user_input_requested")
    ).toHaveLength(1);
    expect(
      outcome.find((text) => text.startsWith(WRITE_APPROVAL_RESULTS_HEADING))
    ).toContain(
      {
        saved: "已保存",
        failed: "保存失败",
        unrelated: "已保存",
        conflict: "版本冲突",
        rejected: "用户已拒绝"
      }[status]
    );
    expect(reread).toContain(status === "saved" ? content : "正文为空");
    expect(reread).not.toContain("提案预览");
  }
);

it.each(["chat", "read", "invalid", "unavailable"])(
  "does not complete a %s-only chapter-card request",
  async (mode) => {
    const { documentExecutor, fixtureIndex, profile, workspace } =
      await import("./long-agent-tools.test-support");
    const input = {
      sessionId: "session-missing",
      runId: "run-missing",
      prompt: "把第一章章卡写完",
      conversationRole: "planning" as const,
      writeApprovalMode: "auto-approve" as const,
      longAgentProfile: profile("long"),
      workspaceContext: {
        longWorkspace: workspace("long", "draft", "chapter_one")
      },
      ...(mode === "unavailable"
        ? {}
        : { longCommandExecutor: documentExecutor(fixtureIndex()) })
    };
    const kernel = new AgentRunKernel({
      agents: new ConversationAgentCache(new Map(), {}),
      userInputBroker: new AgentUserInputBroker(),
      idleTimeoutMs: 0,
      tokensPerSecond: 0,
      evaluationMode: false,
      retryPolicy: { delaysMs: [] },
      describe: () => ({
        provider: "fixture",
        model: "fixture",
        mode: "local-faux"
      })
    });
    let answers = 0;
    const noWrite = () => {
      answers++;
      return fauxAssistantMessage("已经保存了。");
    };
    const target = { id: "chapter_one", document: "card" };
    const steps: FauxResponseStep[] = [noWrite, noWrite, noWrite];
    if (mode === "read")
      steps.unshift(fauxAssistantMessage(fauxToolCall("read", target)));
    if (mode === "invalid")
      steps.unshift(
        fauxAssistantMessage(
          fauxToolCall("edit", {
            ...target,
            content: "不完整的章卡",
            summary: "修改"
          })
        )
      );
    const events: AgentRuntimeEvent[] = [];
    for await (const event of kernel.run({
      ...planWorkspaceRun(input, { toolExecutionHooks: {} }),
      fauxResponses: () => steps
    })) {
      events.push(event);
      expect(event.type).not.toBe("agent.user_input_requested");
    }
    expect(answers).toBe(mode === "unavailable" ? 0 : 3);
    expect(events.some((e) => e.type === "agent.completed")).toBe(false);
    expect(events.at(-1)).toMatchObject({
      type: "agent.error",
      payload: {
        code:
          mode === "unavailable"
            ? "pi_agent.preparation_failed"
            : "pi_agent.output_missing",
        message: expect.stringContaining("未写入")
      }
    });
  }
);

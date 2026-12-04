import type { AgentToolResult, StreamFn } from "@earendil-works/pi-agent-core";
import {
  createModels,
  fauxProvider,
  fauxAssistantMessage,
  fauxText,
  fauxToolCall,
  type Api,
  type Model
} from "@earendil-works/pi-ai";
import { describe, expect, it } from "vitest";
import {
  buildSpawnSubagentTool,
  isSubagentToolProgressDetails,
  type SubagentToolDetails,
  type SubagentToolProgress
} from "./subagent-runtime";
import { createTeamResultStore } from "./team-result-store";

type Responses = Parameters<ReturnType<typeof fauxProvider>["setResponses"]>[0];
function harness(responses: Responses) {
  const faux = fauxProvider({
    api: `team-results-${Math.random()}`,
    provider: `team-results-${Math.random()}`,
    tokensPerSecond: 0,
    models: [{ id: "writer", name: "Writer", reasoning: true }]
  });
  faux.setResponses(responses);
  const models = createModels();
  models.setProvider(faux.provider);
  const store = createTeamResultStore("session");
  const contexts: string[] = [],
    progress: SubagentToolProgress[] = [];
  let id = 0;
  const spawn = buildSpawnSubagentTool({
    parentSessionId: "session",
    model: { ...faux.getModel("writer"), maxTokens: 100_000 } as Model<Api>,
    thinkingLevel: "medium",
    streamFn: ((model, context, options) => {
      contexts.push(JSON.stringify(context));
      return models.streamSimple(model, context, options);
    }) as StreamFn,
    definitions: [
      {
        id: "writer",
        name: "写手",
        description: "完整正文",
        systemPrompt: "完整写作",
        modelMode: "inherit",
        agentMode: "pure-read",
        enabled: true
      },
      {
        id: "critic",
        name: "Reader critic",
        description: "Review the draft",
        systemPrompt: "Review the draft",
        modelMode: "inherit",
        agentMode: "pure-read",
        enabled: true
      }
    ],
    buildChildTools: () => [store.tool()],
    resultStore: store,
    createRunId: () => `result-${++id}`
  });
  if (!spawn) throw new Error("missing spawn");
  const update = (r: AgentToolResult<SubagentToolDetails>) => {
    if (isSubagentToolProgressDetails(r.details))
      progress.push(r.details.progress);
  };
  return { spawn, store, progress, contexts, update };
}
const submit = (id: string, content: string) =>
  fauxAssistantMessage(
    fauxToolCall("submit_team_result", { section_id: id, content }),
    { stopReason: "toolUse" }
  );
const textOf = (result: AgentToolResult<unknown>) =>
  result.content
    .filter((c) => c.type === "text")
    .map((c) => c.text)
    .join("\n");

describe("team delivery through the real child lifecycle", () => {
  it.each([
    ["writer", "她望着屏幕上的 error，第三次尝试还是失败了。", false],
    ["writer", "返修失败。", false],
    ["critic", "P0：因果断裂，退回 03。", true]
  ] as const)("classifies %s output using task outcomes", async (subagent_id, prose, hasReviewFinding) => {
    const h = harness([fauxAssistantMessage(fauxText(prose))]);
    const result = await h.spawn.execute("call", {
      tasks: [{ subagent_id, task: "Complete the assigned work" }]
    });
    expect(result.details).toEqual({
      kind: "subagent-batch-result",
      hasFailure: false,
      hasIncompleteResult: false,
      hasReviewFinding
    });
  });
  it("keeps three long plain replies intact instead of applying 20k/40k handoff clipping", async () => {
    const outputs = [1, 2, 3].map((n) =>
      `第${n}集：完整动作和对白。`.repeat(2400)
    );
    const h = harness(
      outputs.map((text) => fauxAssistantMessage(fauxText(text)))
    );
    const result = await h.spawn.execute(
      "call",
      {
        tasks: outputs.map((_, i) => ({
          key: `ep${i}`,
          subagent_id: "writer",
          task: `完成第${i}集`
        }))
      },
      undefined,
      h.update
    );
    for (const [i, original] of outputs.entries()) {
      expect(h.store.get(`result-${i + 1}`)?.text).toBe(original);
      expect(textOf(result)).toContain(`成果 ID：result-${i + 1}`);
    }
    expect(
      h.progress
        .filter((p) => p.type === "completed")
        .every((p) => p.type === "completed" && p.result?.complete)
    ).toBe(true);
  });

  it("continues cut plain prose from the end and saves all received fragments", async () => {
    const h = harness([
      fauxAssistantMessage(fauxText("第一场完整前半。"), {
        stopReason: "length"
      }),
      fauxAssistantMessage(fauxText("承接的后半。"), { stopReason: "length" }),
      fauxAssistantMessage(fauxText("完整结尾。"))
    ]);
    await h.spawn.execute(
      "call",
      { tasks: [{ subagent_id: "writer", task: "写完整正文" }] },
      undefined,
      h.update
    );
    expect(h.store.get("result-1")?.text).toBe(
      "第一场完整前半。承接的后半。完整结尾。"
    );
    expect(h.contexts[1]).toContain("结束位置直接续写");
    expect(h.contexts[1]).toContain("不得改成极简版");
  });

  it("keeps accepted checkpoints across a truncated tool call and does not execute that cut call", async () => {
    const h = harness([
      submit("ep1", "第一集完整正文"),
      fauxAssistantMessage(
        fauxToolCall("submit_team_result", {
          section_id: "ep2",
          content: "被截断的参数"
        }),
        { stopReason: "length" }
      ),
      submit("ep2", "第二集完整正文"),
      fauxAssistantMessage("已交齐。")
    ]);
    await h.spawn.execute(
      "call",
      {
        tasks: [
          {
            subagent_id: "writer",
            task: "交两集",
            sections: [
              { id: "ep1", task: "第一集" },
              { id: "ep2", task: "第二集" }
            ]
          }
        ]
      },
      undefined,
      h.update
    );
    const text = h.progress.filter(
      (p) => p.type === "activity" && p.activity.type === "result_checkpoint"
    );
    expect(text).toHaveLength(2);
    expect(h.store.get("result-1")?.text).toBe(
      "第一集完整正文\n\n第二集完整正文"
    );
    expect(h.store.get("result-1")?.metadata.complete).toBe(true);
  });

  it("reports a partial result when a child finishes without submitting declared units", async () => {
    const h = harness([
      submit("ep1", "第一集完整正文"),
      fauxAssistantMessage("全部完成"),
      fauxAssistantMessage("全部完成"),
      fauxAssistantMessage("全部完成")
    ]);
    const result = await h.spawn.execute(
      "call",
      {
        tasks: [
          {
            subagent_id: "writer",
            task: "交两集",
            sections: [
              { id: "ep1", task: "第一集" },
              { id: "ep2", task: "第二集" }
            ]
          }
        ]
      },
      undefined,
      h.update
    );
    expect(h.store.get("result-1")?.metadata).toMatchObject({
      complete: false,
      missingSections: ["ep2"]
    });
    expect(result.details).toMatchObject({
      hasFailure: true,
      hasIncompleteResult: true
    });
    expect(textOf(result)).toContain("尚缺单元");
    expect(h.progress.at(-1)).toMatchObject({
      type: "completed",
      status: "error",
      output: "第一集完整正文"
    });
  });

  it("preserves the accepted checkpoint on cancellation", async () => {
    const h = harness([
      submit("ep1", "第一集完整正文"),
      fauxAssistantMessage("后续交接")
    ]);
    const controller = new AbortController();
    await h.spawn.execute(
      "call",
      {
        tasks: [
          {
            subagent_id: "writer",
            task: "交两集",
            sections: [
              { id: "ep1", task: "第一集" },
              { id: "ep2", task: "第二集" }
            ]
          }
        ]
      },
      controller.signal,
      (update) => {
        h.update(update);
        if (
          isSubagentToolProgressDetails(update.details) &&
          update.details.progress.type === "activity" &&
          update.details.progress.activity.type === "result_checkpoint"
        )
          controller.abort();
      }
    );
    expect(h.store.get("result-1")?.text).toBe("第一集完整正文");
    expect(h.store.get("result-1")?.metadata.complete).toBe(false);
    expect(h.progress.find((p) => p.type === "completed")).toMatchObject({
      type: "completed",
      status: "aborted"
    });
  });

  it("attaches deterministic prose geometry telemetry to writing handoffs without altering stored manuscript text", async () => {
    const chapter = Array.from(
      { length: 20 },
      (_, idx) => `第${idx + 1}段短句推进，“对白交锋有力！”`
    ).join("\n\n");
    const h = harness([
      submit("ch1", chapter),
      fauxAssistantMessage("正文已交。")
    ]);
    const result = await h.spawn.execute(
      "call",
      {
        tasks: [
          {
            subagent_id: "writer",
            task: "撰写第1章正文",
            output_kind: "writing",
            sections: [{ id: "ch1", task: "第1章" }]
          }
        ]
      },
      undefined,
      h.update
    );
    expect(h.store.get("result-1")?.text).toBe(chapter);
    const handoff = textOf(result);
    expect(handoff).toContain("【程序实测排版几何】");
    expect(handoff).toContain("20 段（段间空行：是）");
    expect(handoff).toContain("≤40字 100%");
    expect(handoff).toContain("≥100字 0 段");
  });
});

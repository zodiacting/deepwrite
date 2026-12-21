import { finalOutputEvents } from "../final-output";
import { it, expect } from "vitest";
import { planExtrasRun, resolveExtrasAgent } from "../run-plan";
import { parseFusionSlices } from "./plot-fusion-slice";
import { PiAgentRuntimeAdapter } from "../../index";
import type {
  ExtrasAgentRunSpec,
  ExtrasAgentResolvedTaskOf
} from "@maomaoxiezuo/contracts";
const profile = {
  id: "default",
  name: "融梗",
  description: "测试",
  systemPrompt: "协助作者。"
};
const sessionId = "fusion";
const task: ExtrasAgentResolvedTaskOf<"plot-fusion"> = {
  agentId: "plot-fusion",
  profile,
  input: {
    sessionId,
    contextGeneration: 0,
    historyMode: "append",
    profilePromptChanged: false,
    cacheRetention: "long",
    corpusRootHash: "a".repeat(64),
    wireHistory: [],
    userWireBlocks: [
      '<fusion_source_corpus pack_hash="test">材料</fusion_source_corpus>',
      "<user_instruction>试写</user_instruction>"
    ]
  }
};
const spec: ExtrasAgentRunSpec = {
  task,
  sessionId,
  conversation: { message: "试写" },
  contextCompactionSettings: { enabled: true, budgetTokens: 64000 }
};
const slice: ExtrasAgentResolvedTaskOf<"plot-fusion-slice"> = {
  agentId: "plot-fusion-slice",
  profile,
  input: {
    sourceId: "text",
    revision: 3,
    jobId: "job",
    startChapterIndex: 3,
    endChapterIndex: 4,
    chapters: [3, 4].map((index) => ({
      index,
      title: `章${index}`,
      charCount: 123,
      sample: "样本"
    }))
  }
};
it("pins real corpus messages, composes static rules and registers no tools", async () => {
  const plan = planExtrasRun({ spec, runId: "r" });
  expect(plan.contextPolicy).toMatchObject({
    task: "plot-fusion",
    pinnedPrefixMessages: 1
  });
  expect(plan.target.cacheSessionKey).toBe("pf:fusion:g0:aaaaaaaa");
  const empty = { ...task, input: { ...task.input, userWireBlocks: ["无块"] } };
  expect(
    planExtrasRun({ spec: { ...spec, task: empty }, runId: "s" }).contextPolicy
      ?.pinnedPrefixMessages
  ).toBe(0);
  const bound = resolveExtrasAgent(task);
  expect(bound.systemPrompt).toEqual(resolveExtrasAgent(empty).systemPrompt);
  expect(bound.tools({ runId: "r", sessionId })).toEqual([]);
  expect(bound.systemPrompt).toContain("统一人物关系与时间／筹码／代价账本");
  expect(bound.systemPrompt).toContain("同一核心冲突中交错互咬");
  expect(bound.systemPrompt).toContain("拒绝按来源分段拼接");
  expect(bound.systemPrompt).toContain("不照抄原句");
});
it("isolates both agent and provider keys by generation and resolved profile hash", () => {
  const plan = (contextGeneration: number, hash: string) =>
    planExtrasRun({
      runId: "run",
      spec: {
        ...spec,
        task: {
          ...task,
          input: {
            ...task.input,
            contextGeneration,
            profilePromptHash: hash.repeat(64)
          }
        }
      }
    });
  const initial = plan(0, "b");
  for (const changed of [plan(1, "b"), plan(0, "c")]) {
    expect(changed.agentKey).not.toBe(initial.agentKey);
    expect(changed.target.cacheSessionKey).not.toBe(
      initial.target.cacheSessionKey
    );
  }
});
it("accepts non-contiguous slice candidates and preserves JSON or prose output", () => {
  const prose = "第7章到第10章构成第一次反转；第13–14章收束后果。";
  const parsed = parseFusionSlices(prose, {
    sourceId: slice.input.sourceId,
    revision: slice.input.revision,
    jobId: slice.input.jobId,
    startChapterIndex: 6,
    endChapterIndex: 13,
    chapters: Array.from({ length: 8 }, (_, offset) => ({
      index: offset + 6,
      title: `章${offset + 7}`,
      charCount: 100 + offset,
      sample: "样本"
    }))
  });
  expect(parsed.rawText).toBe(prose);
  expect(
    parsed.items.map(({ startChapterIndex, endChapterIndex }) => [
      startChapterIndex,
      endChapterIndex
    ])
  ).toEqual([
    [6, 9],
    [12, 13]
  ]);
  expect(parsed.items[0]?.charCount).toBe(406);

  const jsonText = JSON.stringify([
    {
      title: "前段",
      summary: "出发",
      startChapterIndex: 3,
      endChapterIndex: 3
    },
    { title: "后段", summary: "回收", startChapterIndex: 5, endChapterIndex: 5 }
  ]);
  const wideInput = {
    ...slice.input,
    startChapterIndex: 3,
    endChapterIndex: 6,
    chapters: Array.from({ length: 4 }, (_, offset) => ({
      index: offset + 3,
      title: `章${offset + 4}`,
      charCount: 20,
      sample: "样本"
    }))
  };
  expect(parseFusionSlices(jsonText, wideInput)).toMatchObject({
    rawText: jsonText,
    items: [{ startChapterIndex: 3 }, { startChapterIndex: 5 }]
  });
  const commentary = "这里只是自然语言分析，没有可识别章节范围。";
  expect(parseFusionSlices(commentary, wideInput)).toMatchObject({
    rawText: commentary,
    items: []
  });
});
it("executes faux conversation and structured slice events in the shared runtime", async () => {
  const runtime = new PiAgentRuntimeAdapter({ evaluationMode: true });
  for (const run of [spec, { sessionId, task: slice }]) {
    const events = [];
    for await (const event of runtime.startExtras({
      spec: run,
      runId: `r-${run.task.agentId}`
    }))
      events.push(event);
    expect(events.filter((e) => e.type === "agent.error")).toEqual([]);
    expect(events.some((e) => e.type === "agent.completed")).toBe(true);
    if (run.task.agentId === "plot-fusion-slice")
      expect(
        events.find((e) => e.type === "extras_agent.output_updated")?.payload
      ).toMatchObject({
        jobId: "job",
        output: {
          kind: "plot-fusion-slice",
          catalog: {
            sourceId: "text",
            revision: 3,
            items: [{ charCount: 246 }]
          }
        }
      });
  }
}, 15000);
it("emits the original unfinished answer instead of an error on a length-limited slice", () => {
  const agent = resolveExtrasAgent(slice);
  if (agent.interaction !== "task") throw new Error("not a task");
  const content = '[{"title":"未完成';
  const completed = {
    type: "agent.completed" as const,
    sessionId,
    runId: "run",
    payload: {
      messageId: "m",
      content,
      stopReason: "length",
      runtime: {
        mode: "local-faux" as const,
        provider: "fixture",
        model: "fixture"
      }
    }
  };
  expect(finalOutputEvents(agent, completed)).toMatchObject([
    {
      type: "extras_agent.output_updated",
      payload: {
        output: {
          kind: "plot-fusion-slice",
          truncated: true,
          catalog: { truncated: true, rawText: content, items: [] }
        }
      }
    }
  ]);
  expect(
    finalOutputEvents(agent, {
      ...completed,
      payload: { ...completed.payload, content: " " }
    })
  ).toMatchObject([{ type: "agent.error" }]);
});

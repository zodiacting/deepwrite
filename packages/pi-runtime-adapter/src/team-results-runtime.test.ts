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
import { describe, expect, it, vi } from "vitest";
import {
  createLocalPolishRunner,
  type LocalPolishRunner
} from "./prose-local-polish-runner";
import {
  buildSpawnSubagentTool,
  isSubagentToolProgressDetails,
  type SubagentToolDetails,
  type SubagentToolProgress
} from "./subagent-runtime";
import {
  createTeamResultStore,
  resolveTeamResultProseGeometryReceipt,
  teamResultProseGeometryReceipt,
  teamResultHandoff
} from "./team-result-store";
import { formatProseGeometryReceipt } from "./prose-geometry";

type Responses = Parameters<ReturnType<typeof fauxProvider>["setResponses"]>[0];
function harness(
  responses: Responses,
  maxTokens = 100_000,
  polish?: LocalPolishRunner
) {
  const faux = fauxProvider({
    api: `team-results-${Math.random()}`,
    provider: `team-results-${Math.random()}`,
    tokensPerSecond: 0,
    models: [{ id: "writer", name: "Writer", reasoning: true }]
  });
  faux.setResponses(responses);
  const models = createModels();
  models.setProvider(faux.provider);
  const store = createTeamResultStore(
    "session",
    undefined,
    polish ? { mode: "fix", workspaceType: "short" } : undefined
  );
  const contexts: string[] = [],
    progress: SubagentToolProgress[] = [];
  let id = 0;
  const spawn = buildSpawnSubagentTool({
    parentSessionId: "session",
    ...(polish ? { localPolishRunner: polish } : {}),
    model: { ...faux.getModel("writer"), maxTokens } as Model<Api>,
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
  ] as const)(
    "classifies %s output using task outcomes",
    async (subagent_id, prose, hasReviewFinding) => {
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
    }
  );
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

  it("adds sample reuse receipts only for same-section multi-feature overlap", async () => {
    const padding = Array.from(
      { length: 12 },
      (_, index) =>
        `雨声落在屋檐上，他把刚才的话又想了一遍，仍没有找到合适的回答。${index + 1}`
    ).join("\n\n");
    const text = `第1章 雨夜\n\n她先等了一会儿。\n\n沈清梨坐在树荫下看着凉快。\n\n许肆没有回答。\n\n${padding}`;
    const result = {
      text,
      metadata: {
        characterCount: text.length,
        complete: true,
        completedSections: [],
        missingSections: []
      },
      includeProseGeometry: true
    };
    const receipt = teamResultProseGeometryReceipt(result, false, undefined, {
      workspaceType: "long"
    });
    expect(receipt).toContain("【程序实测排版几何】");
    expect(receipt).toContain("【样本挪用机检】");
    expect(receipt).toContain("沈清梨(P2)、许肆(P3)、树荫下看着凉快(P2)");
    const cleanText = Array.from(
      { length: 12 },
      (_, index) =>
        `她推开门，雨水落在肩头，抬眼看见街灯映在积水里，便沿着墙根慢慢走回家。${index + 1}`
    ).join("\n\n");
    const clean = teamResultProseGeometryReceipt(
      {
        ...result,
        text: cleanText,
        metadata: { ...result.metadata, characterCount: cleanText.length }
      },
      false,
      undefined,
      { workspaceType: "long" }
    );
    expect(clean).toContain("【程序实测排版几何】");
    expect(clean).not.toContain("【样本挪用机检】");
    for (const workspaceType of [undefined, "short", "script"] as const) {
      const scopedReceipt = teamResultProseGeometryReceipt(
        result,
        false,
        undefined,
        workspaceType ? { workspaceType } : undefined
      );
      expect(scopedReceipt).toContain("【程序实测排版几何】");
      expect(scopedReceipt).not.toContain("【样本挪用机检】");
    }
  });

  it("keeps a complete geometry and AI-signal receipt on paginated prose handoffs", async () => {
    const chapter = Array.from({ length: 450 }, (_, index) =>
      index === 0
        ? "殊不知，第一批货已经放到门边，验货单还压在木箱底下。"
        : `第${index + 1}段把木料送到工作台，先核对数量再继续。`
    ).join("\n\n");
    expect(chapter.length).toBeGreaterThan(10_000);
    const store = createTeamResultStore("session");
    store.put({
      id: "long-draft",
      name: "写手",
      text: chapter,
      metadata: {
        characterCount: chapter.length,
        complete: true,
        completedSections: ["chapter-1"],
        missingSections: []
      },
      includeProseGeometry: true
    });
    const handoff = await teamResultHandoff(
      store.get("long-draft")!,
      8_000,
      false,
      store
    );
    expect(handoff).toContain("【程序实测排版几何】");
    expect(handoff).toContain("【AI句式告警】AI味机检（只显示）：需精修");
    expect(handoff).toContain("S21 全知引导");
    expect(handoff).toContain("以上仅为预览，全文已保留");
    expect(handoff).toContain("read_team_result");
  });

  it("rejects a continuation chain missing a section declared by its ancestor", async () => {
    const store = createTeamResultStore("session");
    store.put({
      id: "original",
      name: "写手",
      text: "A",
      sections: { a: "A" },
      metadata: {
        expectedSections: ["a", "b", "c"],
        sectionLengths: [1],
        characterCount: 1,
        complete: false,
        completedSections: ["a"],
        missingSections: ["b", "c"]
      }
    });
    store.put({
      id: "continued",
      name: "写手",
      text: "B",
      sections: { b: "B" },
      metadata: {
        expectedSections: ["b"],
        sectionLengths: [1],
        continuedFrom: "original",
        characterCount: 1,
        complete: true,
        completedSections: ["b"],
        missingSections: []
      },
      includeProseGeometry: true
    });

    await expect(store.resolveFullText("continued")).rejects.toThrow(
      "续补链尚缺交付单元：c"
    );
    await expect(
      resolveTeamResultProseGeometryReceipt(store.get("continued")!, store)
    ).resolves.toBeNull();
    const handoff = await teamResultHandoff(
      store.get("continued")!,
      undefined,
      false,
      store
    );
    expect(handoff).toContain("部分成果，尚未完成");
    expect(handoff).toContain("续补链未完整");
    expect(handoff).not.toContain("提交齐全");
    expect(handoff).not.toContain("【程序实测排版几何】");
    expect(textOf(await store.tool().execute("list", {}))).toContain(
      "continued｜写手｜1 字符｜部分成果"
    );
  });

  it("runs both automatic continuation batches while their handoffs report remaining chain gaps", async () => {
    const chapter = "他把木料搬到工作台，低头核对了收货单上的数量。\n\n".repeat(
      20
    );
    const h = harness([submit("ep3", chapter), submit("ep4", chapter)], 2_400);
    for (const [id, section, continuedFrom] of [
      ["original", "ep1", undefined],
      ["legacy", "ep2", "original"]
    ] as const) {
      h.store.put({
        id,
        name: "写手",
        text: section,
        metadata: {
          ...(continuedFrom ? { continuedFrom } : {}),
          characterCount: section.length,
          complete: false,
          completedSections: [section],
          missingSections: continuedFrom ? ["ep3", "ep4"] : []
        }
      });
    }
    const result = await h.spawn.execute(
      "call",
      {
        tasks: [
          {
            subagent_id: "writer",
            task: "续补正文",
            output_kind: "writing",
            resume_result_id: "legacy",
            sections: [
              { id: "ep3", task: "交第三集" },
              { id: "ep4", task: "交第四集" }
            ]
          }
        ]
      },
      undefined,
      h.update
    );
    expect(result.details).toMatchObject({
      hasFailure: false,
      hasIncompleteResult: false
    });
    expect(
      h.progress.filter((event) => event.type === "completed")
    ).toMatchObject(
      ["ep3", "ep4"].map((id) => ({
        status: "completed",
        result: { complete: true, completedSections: [id] }
      }))
    );
    expect(textOf(result).match(/续补链未完整/gu)).toHaveLength(2);
    expect(textOf(result)).not.toMatch(
      /提交齐全|【程序实测排版几何】|source_result_id/u
    );
    await expect(h.store.resolveFullText("result-1")).rejects.toThrow("ep4");
    await expect(h.store.resolveFullText("result-2")).rejects.toThrow("ep3");
  });

  it("measures a continued result using the full continuation chain", async () => {
    const previousText = Array.from(
      { length: 10 },
      (_, index) => `前段${index + 1}已送到工作台，验货人逐项核对了木料数量。`
    ).join("\n\n");
    const continuedText = Array.from(
      { length: 10 },
      (_, index) =>
        `续段${index + 1}把剩余木料送到门边，双方签下收货单，收货后还要重新登记单号和日期。`
    ).join("\n\n");
    const store = createTeamResultStore("session");
    store.put({
      id: "previous-draft",
      name: "写手",
      text: previousText,
      metadata: {
        characterCount: previousText.length,
        complete: false,
        completedSections: [],
        missingSections: []
      }
    });
    store.put({
      id: "continued-draft",
      name: "写手",
      text: continuedText,
      metadata: {
        continuedFrom: "previous-draft",
        characterCount: continuedText.length,
        complete: true,
        completedSections: [],
        missingSections: []
      },
      includeProseGeometry: true
    });

    const expectedFullText = `${previousText}\n\n${continuedText}`;
    const receipt = await resolveTeamResultProseGeometryReceipt(
      store.get("continued-draft")!,
      store
    );
    const handoff = await teamResultHandoff(
      store.get("continued-draft")!,
      undefined,
      false,
      store
    );

    const fullReceipt = formatProseGeometryReceipt(expectedFullText);
    const partialReceipt = formatProseGeometryReceipt(continuedText);
    expect(fullReceipt).not.toBeNull();
    expect(partialReceipt).not.toBeNull();
    expect(receipt).toBe(fullReceipt);
    expect(handoff).toContain(fullReceipt!);
    expect(handoff).not.toContain(partialReceipt!);
    expect(store.get("continued-draft")?.text).toBe(continuedText);
  });
});

it("polishes completed team prose once before the reviewer receives it", async () => {
  const request = vi.fn(
    async ({
      targets
    }: import("@maomaoxiezuo/contracts").ProseLocalPolishRequest) => ({
      edits: targets.map(({ paragraph, before }) => ({
        paragraph,
        before,
        after: before.replace("眼神微眯", "眯起眼睛")
      }))
    })
  );
  const h = harness(
    [
      submit("one", "林岚眼神微眯，拿出钥匙。"),
      fauxAssistantMessage(fauxText("已经读完。"))
    ],
    100000,
    createLocalPolishRunner(request)
  );
  await h.spawn.execute("call", {
    tasks: [
      {
        key: "draft",
        subagent_id: "writer",
        task: "写正文",
        output_kind: "writing",
        sections: [{ id: "one", task: "第一章" }]
      },
      {
        key: "review",
        subagent_id: "critic",
        task: "审稿",
        output_kind: "review",
        depends_on: ["draft"]
      }
    ]
  });
  expect(request).toHaveBeenCalledTimes(1);
  expect(h.store.get("result-1")?.text).toBe("林岚眯起眼睛，拿出钥匙。");
  expect(h.contexts.at(-1)).toContain("林岚眯起眼睛，拿出钥匙。");
});

it("waits for the full continuation chain and preserves incomplete checkpoints", async () => {
  const request = vi.fn(
    async ({
      targets
    }: import("@maomaoxiezuo/contracts").ProseLocalPolishRequest) => ({
      edits: targets.map(({ paragraph, before }) => ({
        paragraph,
        before,
        after: before.replace("眼神微眯", "眯起眼睛")
      }))
    })
  );
  const run = createLocalPolishRunner(request);
  const store = createTeamResultStore("session", undefined, {
    mode: "fix",
    workspaceType: "short"
  });
  store.put({
    id: "first",
    name: "writer",
    text: "林岚眼神微眯，",
    includeProseGeometry: true,
    sections: { one: "林岚眼神微眯，" },
    metadata: {
      complete: false,
      completedSections: ["one/part1"],
      missingSections: ["one"],
      characterCount: 7
    }
  });
  await store.polishCompleted("first", run);
  expect(request).not.toHaveBeenCalled();
  store.put({
    id: "end",
    name: "writer",
    text: "拿出钥匙。",
    includeProseGeometry: true,
    sections: { one: "拿出钥匙。" },
    metadata: {
      complete: true,
      continuedFrom: "first",
      completedSections: ["one"],
      missingSections: [],
      characterCount: 5
    }
  });
  await store.polishCompleted("end", run);
  await store.polishCompleted("end", run);
  expect(request).toHaveBeenCalledTimes(1);
  expect((await store.resolveFullText("end")).text).toBe(
    "林岚眯起眼睛，\n\n拿出钥匙。"
  );
  expect(store.get("first")?.text).toBe("林岚眼神微眯，");
});

it("retains planned section order despite reverse delivery and numeric IDs", async () => {
  for (const ids of [
    ["one", "two"],
    ["20", "1"]
  ]) {
    const store = createTeamResultStore("session", undefined, {
      mode: "fix",
      workspaceType: "short"
    });
    const one = "林岚眼神微眯，拿出钥匙。";
    const two = "许宁眼神微眯，关上房门。";
    store.put({
      id: "r",
      name: "writer",
      text: one + "\n\n" + two,
      includeProseGeometry: true,
      sections: { [ids[1]!]: two, [ids[0]!]: one },
      metadata: {
        complete: true,
        expectedSections: ids,
        completedSections: [...ids].reverse(),
        missingSections: [],
        characterCount: one.length + two.length + 2
      }
    });
    const run = createLocalPolishRunner(async ({ targets }) => ({
      edits: targets.map(({ paragraph, before }) => ({
        paragraph,
        before,
        after: before.replace("眼神微眯", "眯起眼睛")
      }))
    }));
    await store.polishCompleted("r", run);
    expect((await store.resolveFullText("r")).text).toBe(
      (one + "\n\n" + two).replaceAll("眼神微眯", "眯起眼睛")
    );
  }
});
it("preserves legacy flat results when their sections cannot be recovered safely", async () => {
  const store = createTeamResultStore("session", undefined, {
    mode: "fix",
    workspaceType: "short"
  });
  const original = {
    id: "r",
    name: "writer",
    text: "林岚眼神微眯，拿出钥匙。",
    includeProseGeometry: true,
    metadata: {
      complete: true,
      expectedSections: ["one"],
      completedSections: ["one"],
      missingSections: [],
      characterCount: 15
    }
  };
  store.put(original);
  const run = vi.fn();
  await expect(store.polishCompleted("r", run)).rejects.toThrow("分段");
  expect(store.get("r")).toEqual(original);
  expect(run).not.toHaveBeenCalled();
});

import { drawEvaluatorTaskMessage } from "./subagent-draw-evaluator";
import { describe, expect, it, vi } from "vitest";
import { createTeamResultCapture } from "./team-result-capture";
import { createTeamResultStore, teamResultHandoff } from "./team-result-store";
import {
  batchTeamTasks,
  resumeTeamTasks,
  teamOutputInstruction
} from "./team-output-policy";
import { planSubagentTasks } from "./subagent-task-plan";
import type { BuildSpawnSubagentToolInput } from "./subagent-types";
import {
  longScreenplayRequirements,
  longSubagentContext
} from "./long-subagent-requirements";
import type { AgentRunInput } from "./runtime-types";
import { scriptScreenplayFormatRequirements } from "@maomaoxiezuo/contracts";

const definition = {
  id: "writer",
  name: "分场剧本写手",
  description: "写完整正文",
  systemPrompt: "写作",
  enabled: true,
  modelMode: "inherit" as const
};
const input = {
  model: { maxTokens: 8_000 },
  thinkingLevel: "high",
  definitions: [definition]
} as unknown as BuildSpawnSubagentToolInput;
const planned = () =>
  planSubagentTasks(
    [
      {
        key: "draft",
        subagent_id: "writer",
        task: "按已定内容写三集",
        sections: [1, 2, 3].map((id) => ({
          id: `ep${id}`,
          task: `第${id}集完整正文`
        }))
      },
      {
        key: "review",
        subagent_id: "writer",
        task: "逐集审读",
        output_kind: "review",
        depends_on: ["draft"]
      }
    ],
    [definition]
  );

describe("complete team delivery", () => {
  it("routes paragraph micro-fixes as revisions without mistaking a polish warning for one", () => {
    const makeInstruction = (task: string) =>
      teamOutputInstruction(
        input,
        {
          index: 0,
          key: "draft",
          definition,
          task,
          dependsOn: []
        },
        true
      );

    expect(makeInstruction("按段落微修单修改第 5 章")).toContain(
      "【极速返修纪律】"
    );
    expect(makeInstruction("新稿交稿时需精修机检")).toContain(
      "【直写提速纪律】"
    );
  });

  it("keeps capture tool schemas static across different expected units", () => {
    const first = createTeamResultCapture(
      ["unit-alpha", "unit-beta"],
      2000,
      () => {}
    );
    const second = createTeamResultCapture(["unit-gamma"], 2000, () => {});

    expect(first.tool.description).toBe(second.tool.description);
    expect(first.tool.parameters).toEqual(second.tool.parameters);
    expect(first.tool.description).not.toContain("unit-alpha");
    expect(first.tool.description).not.toContain("unit-beta");
    expect(first.tool.description).not.toContain("unit-gamma");
  });

  it("reconstructs multiple results beyond both old clipping limits, including Unicode boundaries", async () => {
    const store = createTeamResultStore("session");
    for (const id of ["one", "two", "three"]) {
      const text = (
        "😀第1场\n人物：沈宁\n△开门。\n沈宁：请签收。\n" + id
      ).repeat(1_200);
      store.put({
        id,
        name: "写手",
        text,
        metadata: {
          characterCount: text.length,
          complete: true,
          completedSections: ["ep1"],
          missingSections: []
        }
      });
      expect(text.length).toBeGreaterThan(20_000);
      let offset = 0,
        received = "";
      for (;;) {
        const page = await store.read(id, offset, offset === 0 ? 1 : 7999);
        expect(page).not.toBeNull();
        expect(page!.content).not.toMatch(/[\uD800-\uDBFF]$/u);
        received += page!.content;
        if (page!.nextOffset === null) break;
        expect(page!.nextOffset).toBeGreaterThan(offset);
        offset = page!.nextOffset;
      }
      expect(received).toBe(text);
      await expect(teamResultHandoff(store.get(id)!)).resolves.toContain(
        `成果 ID：${id}`
      );
      await expect(teamResultHandoff(store.get(id)!)).resolves.toContain(
        "全文已保留"
      );
    }
  });

  it("checkpoints accepted sections once and protects them from overwrites and missing parts", async () => {
    const checkpoint = vi.fn();
    const capture = createTeamResultCapture(["ep1", "ep2"], 2000, checkpoint);
    const submit = (id: string, content: string) =>
      capture.tool.execute("call", { section_id: id, content });
    await expect(submit("ep1/part2", "missing first part")).rejects.toThrow(
      "顺序"
    );
    await submit("ep2", "第二集");
    await submit("ep1/part1", "第一集前半");
    await submit("ep1", "第一集后半");
    await submit("ep1/part1", "第一集前半");
    expect(checkpoint).toHaveBeenCalledTimes(3);
    expect(capture.text()).toBe("第一集前半\n\n第一集后半\n\n第二集");
    expect(capture.metadata(true).complete).toBe(true);
    await expect(submit("ep1", "短版")).rejects.toThrow("不能覆盖");
    await expect(submit("ep1/part2", "晚到内容")).rejects.toThrow("已完成");
    await expect(submit("ep9", "越界")).rejects.toThrow("不在本批");
  });

  it("continues multipart submissions after a prior checkpoint", async () => {
    const previous = createTeamResultCapture([], 2000, () => {});
    await previous.tool.execute("submit", {
      section_id: "ep1/part1",
      content: "First part"
    });
    const continued = createTeamResultCapture(
      [],
      2000,
      () => {},
      "previous",
      previous.metadata().completedSections
    );
    await expect(
      continued.tool.execute("submit", {
        section_id: "ep1/part2",
        content: "Second part"
      })
    ).resolves.toBeDefined();
    await continued.tool.execute("submit", {
      section_id: "ep1",
      content: "Final part"
    });
    expect(continued.metadata(true)).toMatchObject({ complete: true });
  });

  it("does not mark missing units complete and resumes only missing whole units", async () => {
    const store = createTeamResultStore("session");
    const capture = createTeamResultCapture(
      ["ep1", "ep2", "ep3"],
      2000,
      () => {}
    );
    await capture.tool.execute("call", {
      section_id: "ep1",
      content: "已交第一集完整对白"
    });
    expect(capture.metadata(true)).toMatchObject({
      complete: false,
      missingSections: ["ep2", "ep3"]
    });
    store.put({
      id: "previous",
      name: "写手",
      text: capture.text(),
      metadata: capture.metadata(false)
    });
    const tasks = planned();
    tasks[0]!.resumeResultId = "previous";
    const resumed = await resumeTeamTasks(tasks, {
      ...input,
      resultStore: store
    });
    expect(resumed[0]!.sections?.map((s) => s.id)).toEqual(["ep2", "ep3"]);
    expect(resumed[0]!.task).toContain("不覆盖原成果");
    expect(store.get("previous")!.text).toBe("已交第一集完整对白");
    store.put({
      id: "second",
      name: "写手",
      text: "第二集续补",
      metadata: {
        continuedFrom: "previous",
        characterCount: 5,
        complete: false,
        completedSections: ["ep2"],
        missingSections: ["ep3"]
      }
    });
    const again = await resumeTeamTasks(
      [{ ...tasks[0]!, resumeResultId: "second" }],
      { ...input, resultStore: store }
    );
    expect(again[0]!.sections?.map((section) => section.id)).toEqual(["ep3"]);
    expect((await store.read("second", 0, 100))?.continuedFrom).toBe(
      "previous"
    );

    await expect(
      resumeTeamTasks([{ ...tasks[0]!, resumeResultId: "missing" }], {
        ...input,
        resultStore: store
      })
    ).rejects.toThrow("找不到");
  });

  it("reserves one entry for the new result when resuming a chain", async () => {
    const store = createTeamResultStore("session");
    for (let depth = 1; depth <= 20; depth++) {
      store.put({
        id: `link-${depth}`,
        name: "Writer",
        text: "checkpoint",
        metadata: {
          ...(depth > 1 ? { continuedFrom: `link-${depth - 1}` } : {}),
          characterCount: 10,
          complete: depth === 20,
          completedSections: [],
          missingSections: []
        }
      });
    }
    const resume = (resumeResultId: string) =>
      resumeTeamTasks([{ ...planned()[0]!, resumeResultId }], {
        ...input,
        resultStore: store
      });
    await expect(resume("link-19")).resolves.toHaveLength(1);
    await expect(store.resolveFullText("link-20")).resolves.toMatchObject({
      resultId: "link-20"
    });
    await expect(resume("link-20")).rejects.toThrow("层数过多");
  });

  it("uses model capacity to split units, preserves dependencies, and retains complete detail", () => {
    const batches = batchTeamTasks(planned(), input);
    expect(batches.map((t) => t.key)).toEqual([
      "draft_batch1",
      "draft_batch2",
      "draft_batch3",
      "review"
    ]);
    expect(batches[1]!.dependsOn).toEqual(["draft_batch1"]);
    expect(batches[3]!.dependsOn).toEqual([
      "draft_batch1",
      "draft_batch2",
      "draft_batch3"
    ]);
    expect(batches.slice(0, 3).map((t) => t.sections?.length)).toEqual([
      1, 1, 1
    ]);
    expect(batches[0]!.task.startsWith("【本批交付单元：ep1】")).toBe(true);
    expect(batches[1]!.task.startsWith("【本批交付单元：ep2】")).toBe(true);
    expect(teamOutputInstruction(input, batches[0]!)).toContain("完整交付");
    expect(
      teamOutputInstruction(
        {
          ...input,
          teamOutputSettings: { writing: "standard", review: "detailed" }
        },
        batches[3]!
      )
    ).toContain("详细交付");
    expect(teamOutputInstruction(input, batches[0]!, false)).not.toContain(
      "submit_team_result"
    );
  });

  it("gives the parent and both member modes the same screenplay example without changing ordinary novel tasks", async () => {
    const script = scriptScreenplayFormatRequirements("zh-CN");
    for (const marker of [
      "人物：胡玫玫 北辰",
      "第1集",
      "场1-1 夜 内 滨城/胡玫玫公寓·卧室",
      "场1-2 夜 外 深山/密林（雨）",
      "样稿版不机械追加",
      "胡玫玫（眼波流转，笑）：",
      "△",
      "完整单集必须交齐约定场景"
    ])
      expect(script).toContain(marker);
    const run = { subagentDefinitions: [definition] } as AgentRunInput;
    expect(longScreenplayRequirements(run)).toContain(script);
    const context = longSubagentContext(run, undefined);
    expect(
      await (context.systemPromptRequirements as () => Promise<string>)()
    ).toContain(script);
    expect(
      await (
        context.pureReadSystemPromptRequirements as () => Promise<string>
      )()
    ).toContain(script);
    expect(
      longScreenplayRequirements({
        subagentDefinitions: [{ ...definition, name: "小说写手" }]
      } as AgentRunInput)
    ).toBe("");
  });
});

it("preserves the full candidate result ID even when the evaluator preview is tiny", () => {
  const prompt = drawEvaluatorTaskMessage(
    "选择",
    [
      {
        number: 1,
        index: 0,
        subagentRunId: "full-candidate",
        summary: "正文预览".repeat(500)
      }
    ],
    1,
    true
  );
  expect(prompt).toContain("完整成果 ID：full-candidate");
});

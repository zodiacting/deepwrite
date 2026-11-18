import { describe, expect, it, vi } from "vitest";
import {
  adaptationSourceRequirements,
  buildScriptAdaptationTools
} from "./script-adaptation-tools";
import { buildRunTools } from "./run-tools";
import { buildSpawnSubagentTool } from "./subagent-runtime";
import { applySubagentAgentMode } from "./subagent-mode";
import { screenplayWorkspace, scriptAgentProfile } from "./index.test-support";
import { fixtureIndex, indexResult } from "./long-agent-tools.test-support";
import type { AgentRunInput } from "./runtime-types";
import { assertProviderToolParameterSchema } from "./provider-tool-schema-compat";
import { planWorkspaceRun } from "./workspace-run-plan";

vi.mock("./subagent-runtime", async (original) => ({
  ...(await original<typeof import("./subagent-runtime")>()),
  buildSpawnSubagentTool: vi.fn()
}));

describe("screenplay adaptation runtime", () => {
  it("gives the main writer and pure-read members the same hard source-fidelity gates", async () => {
    const input: AgentRunInput = {
      sessionId: "script-session",
      runId: "script-run",
      prompt: "按原著写第一场",
      scriptAgentProfile: scriptAgentProfile(),
      workspaceContext: { scriptWorkspace: screenplayWorkspace() },
      adaptationSource: { bookId: "longbook_source", title: "原著" },
      longCommandExecutor: vi.fn(async () => indexResult(fixtureIndex()))
    };
    const requirements = adaptationSourceRequirements(input);
    for (const rule of [
      "原著事实以实际正文为准",
      "用户明确批准的改编或事实纠正按其授权执行",
      "大纲、plan、team_result、章卡、摘要和成员交接只作导航",
      "目标章节/段落与必要上下文",
      "同一版本的逐字原文若已完整出现在当前上下文，可直接复用",
      "直到目标范围及必要上下文完整覆盖",
      "nextOffset 非空只表示该文件仍有其他未读内容",
      "无需读取无关全文",
      "短信、通知、病历、日历、请柬、新闻/字幕",
      "原著可演的对白原句原则上逐字保留，包括长句",
      "叙述层可轻删同义解释",
      "指代或可演性确需改词时",
      "不以句长、节奏或改编量为由改写对白语义",
      "标待用户确认；已授权则按授权执行",
      "观众在具体集场看见或听见的来源事实",
      "判断强度不得超过来源证据",
      "角色推测不得升格为客观事实",
      "不得为闭环补造原著没有且未经用户批准的证据",
      "不混入剧本正文",
      "read_adaptation_source(mode=workspace)",
      "候选和待确认明确标注",
      "已有规划先承接",
      "待审批提案算作落盘完成",
      "没有保存成功证据时只能说待保存/待审批"
    ])
      expect(requirements).toContain(rule);

    const assembled = planWorkspaceRun(input, {
      toolExecutionHooks: {}
    }).build({
      model: {},
      runtime: {},
      thinkingLevel: "off",
      getParentMessages: () => []
    } as unknown as Parameters<
      ReturnType<typeof planWorkspaceRun>["build"]
    >[0]);
    expect(assembled.systemPrompt).toContain(requirements);
    const spawn = vi.mocked(buildSpawnSubagentTool).mock.calls.at(-1)![0];
    const pureRead = spawn.pureReadSystemPromptRequirements;
    expect(typeof pureRead === "function" ? pureRead() : pureRead).toContain(
      requirements
    );
  });

  it("pages the saved planning document even when a workspace snapshot cannot fit it", async () => {
    const content = "第100集：父女重逢😀。\n".repeat(3000);
    const reader = buildScriptAdaptationTools({
      sessionId: "script",
      runId: "run",
      prompt: "继续",
      adaptationSource: { bookId: "longbook_source", title: "原书" },
      longCommandExecutor: vi.fn(),
      readAdaptationPlan: async () => ({ content, revision: "plan-revision" })
    })[0]!;
    let received = "",
      offset = 0;
    for (;;) {
      const result = await reader.execute("plan", {
        mode: "plan",
        offset,
        max_characters: 5000
      });
      const page = JSON.parse(
        result.content
          .filter((part) => part.type === "text")
          .map((part) => part.text)
          .join("")
      );
      received += page.content;
      if (page.nextOffset === null) break;
      expect(page.nextOffset).toBeGreaterThan(offset);
      offset = page.nextOffset;
    }
    expect(received).toBe(content);
    expect(offset).toBeGreaterThan(30000);
  });

  it("preserves a Unicode SMS intact across read-mode source pages", async () => {
    const index = fixtureIndex();
    const file = index.chapters[0]!.body;
    const sms = "短信：小棠，明晚八点到桥边，否则她就没命了。";
    const sourceText = `前文交代过了😀。${"交代。".repeat(4)}\n${sms}\n后记。`;
    const sourceChars = Array.from(sourceText);
    const longCommandExecutor: NonNullable<
      AgentRunInput["longCommandExecutor"]
    > = vi.fn(async (command) => {
      if (command.type === "long.getWorkspaceIndex") return indexResult(index);
      if (command.type !== "long.readDocument")
        throw new Error(`Unexpected command: ${command.type}`);
      const offset = command.payload.offset;
      const end = Math.min(
        sourceChars.length,
        offset + command.payload.maxCharacters
      );
      return {
        status: "accepted" as const,
        requestId: command.id,
        payload: {
          bookId: index.bookId,
          file,
          content: sourceChars.slice(offset, end).join(""),
          offset,
          totalCharacters: sourceChars.length,
          nextOffset: end < sourceChars.length ? end : null
        }
      };
    });
    const reader = buildScriptAdaptationTools({
      sessionId: "script",
      runId: "unicode-source",
      prompt: "核对短信原文",
      adaptationSource: { bookId: index.bookId, title: "虚构原著" },
      longCommandExecutor
    })[0]!;
    let received = "";
    let offset = 0;
    let pages = 0;
    for (;;) {
      const result = await reader.execute("sms-page", {
        mode: "read",
        id: file.id,
        offset,
        max_characters: 7
      });
      const page = JSON.parse(
        result.content
          .filter((part) => part.type === "text")
          .map((part) => part.text)
          .join("")
      );
      received += page.content;
      pages += 1;
      if (page.nextOffset === null) break;
      expect(page.nextOffset).toBeGreaterThan(offset);
      offset = page.nextOffset;
    }
    expect(pages).toBeGreaterThan(1);
    expect(received).toBe(sourceText);
    expect(received).toContain(sms);
    expect(received).not.toContain("�");
  });

  it("provides the source to the main writer and pure-read studio without changing their proposal tools", async () => {
    const index = fixtureIndex();
    const input: AgentRunInput = {
      sessionId: "script-session",
      runId: "script-run",
      prompt: "按原著和规划开写",
      scriptAgentProfile: scriptAgentProfile(),
      workspaceContext: { scriptWorkspace: screenplayWorkspace() },
      adaptationSource: { bookId: index.bookId, title: "原著" },
      longCommandExecutor: vi.fn(async () => indexResult(index))
    };
    const tools = buildRunTools(input, {
      model: {},
      parentRuntime: {},
      thinkingLevel: "off",
      toolExecutionHooks: {},
      getParentMessages: () => [],
      portableToolSchemaProfile: "writing-workspace"
    } as unknown as Parameters<typeof buildRunTools>[1]);
    for (const tool of tools.filter(Boolean))
      assertProviderToolParameterSchema(tool.name, tool.parameters);
    expect(tools.map(({ name }) => name)).toContain("read_adaptation_source");
    expect(tools.map(({ name }) => name)).toEqual(
      expect.arrayContaining(["read", "create", "edit", "delete"])
    );
    const spawn = vi.mocked(buildSpawnSubagentTool).mock.calls.at(-1)![0];
    const childTools = applySubagentAgentMode(
      spawn.buildChildTools!(),
      "pure-read"
    );
    const sourceReader = childTools.find(
      ({ name }) => name === "read_adaptation_source"
    )!;
    expect(childTools.map(({ name }) => name)).not.toContain("edit");
    const listed = await sourceReader.execute("list", {
      mode: "list",
      query: ""
    });
    expect(JSON.stringify(listed.content)).toContain("全书主线");
    const requirements = spawn.pureReadSystemPromptRequirements;
    expect(
      typeof requirements === "function" ? requirements() : requirements
    ).toContain("素材库不是改编的前置条件");
  });

  it("reads full original planning-team results under the saved source session", async () => {
    const readTeamResult = vi.fn(async () => ({
      resultId: "planner",
      content: "第80集规划",
      totalCharacters: 30000,
      nextOffset: 16000,
      complete: true,
      completedSections: [],
      missingSections: []
    }));
    const longCommandExecutor = vi.fn();
    const reader = buildScriptAdaptationTools({
      sessionId: "script",
      runId: "run",
      prompt: "继续",
      adaptationSource: {
        bookId: "longbook_source",
        title: "原书",
        sessionId: "source-plan"
      },
      longCommandExecutor,
      readTeamResult
    })[0]!;
    const result = await reader.execute("plan", {
      mode: "team_result",
      id: "planner",
      offset: 8000,
      max_characters: 8000
    });
    expect(readTeamResult).toHaveBeenCalledWith(
      {
        sessionId: "source-plan",
        resultId: "planner",
        offset: 8000,
        limit: 8000
      },
      undefined
    );
    expect(JSON.stringify(result.content)).toContain("第80集规划");
    expect(longCommandExecutor).not.toHaveBeenCalled();
  });

  it("keeps old planning sessions readable after a new handoff and rejects unrelated sessions", async () => {
    const readTeamResult = vi.fn(
      async (_query: { sessionId: string; resultId: string }) => ({
        results: []
      })
    );
    const reader = buildScriptAdaptationTools({
      sessionId: "script",
      runId: "run",
      prompt: "回读旧方案",
      adaptationSource: {
        bookId: "longbook_source",
        title: "原书",
        sessionId: "new-plan",
        sessionIds: ["old-plan", "new-plan"]
      },
      longCommandExecutor: vi.fn(),
      readTeamResult
    } as unknown as AgentRunInput)[0]!;
    const result = await reader.execute("list", { mode: "team_result" });
    expect(JSON.stringify(result.content)).toContain("old-plan");
    expect(readTeamResult.mock.calls[0]?.[0]).toMatchObject({
      sessionId: "new-plan"
    });
    await reader.execute("old", {
      mode: "team_result",
      session_id: "old-plan",
      id: "full-result"
    });
    expect(readTeamResult.mock.calls[1]?.[0]).toMatchObject({
      sessionId: "old-plan",
      resultId: "full-result"
    });
    await expect(
      reader.execute("unrelated", {
        mode: "team_result",
        session_id: "unrelated"
      })
    ).rejects.toThrow("未关联");
    expect(readTeamResult).toHaveBeenCalledTimes(2);
  });
});

import { describe, expect, it, vi } from "vitest";
import { buildScriptAdaptationTools } from "./script-adaptation-tools";
import { buildRunTools } from "./run-tools";
import { buildSpawnSubagentTool } from "./subagent-runtime";
import { applySubagentAgentMode } from "./subagent-mode";
import { screenplayWorkspace, scriptAgentProfile } from "./index.test-support";
import { fixtureIndex, indexResult } from "./long-agent-tools.test-support";
import type { AgentRunInput } from "./runtime-types";

vi.mock("./subagent-runtime", async (original) => ({
  ...(await original<typeof import("./subagent-runtime")>()),
  buildSpawnSubagentTool: vi.fn()
}));

describe("screenplay adaptation runtime", () => {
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
});

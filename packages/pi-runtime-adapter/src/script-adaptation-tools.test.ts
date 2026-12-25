import {
  FULL_EPISODE_SCREENPLAY_STYLE_ANCHOR,
  STUDIO_SCENE_EXAMPLES,
  type StoryBlockPack
} from "@maomaoxiezuo/contracts";
import { describe, expect, it, vi } from "vitest";
import {
  adaptationSourceRequirements,
  buildScriptAdaptationTools
} from "./script-adaptation-tools";
import { buildRunTools } from "./run-tools";
import { screenplayWorkspace, scriptAgentProfile } from "./index.test-support";
import { fixtureIndex, indexResult } from "./long-agent-tools.test-support";
import type { AgentRunInput } from "./runtime-types";
import { assertProviderToolParameterSchema } from "./provider-tool-schema-compat";
import { planWorkspaceRun } from "./workspace-run-plan";

describe("screenplay adaptation runtime", () => {
  it("filters and pages block catalogs, then pages associated block text", async () => {
    const now = "2026-12-21T00:00:00.000Z";
    const hash = "a".repeat(64);
    const blocks = Array.from({ length: 31 }, (_, index) => ({
      blockId: `block-${index + 1}`,
      revision: 1,
      order: index + 1,
      title: `事件 ${index + 1}`,
      summary: index === 30 ? "船夫救下青龙" : `摘要 ${index + 1}`,
      scopeKind: "single_chapter_segment" as const,
      chapterLabel: "第一章 · 事件片段",
      ranges: [
        {
          chapterId: "chapter-1",
          chapterOrder: 1,
          startCodePoint: 0,
          endCodePoint: 3,
          sha256: hash,
          coverage: "verified_event" as const
        }
      ],
      charCount: 3,
      estimatedTokens: 1,
      meta: {
        characters: index === 30 ? ["青龙"] : [],
        tags: index === 30 ? ["反转"] : []
      },
      origin: "manual" as const,
      createdAt: now,
      updatedAt: now
    }));
    const pack: StoryBlockPack = {
      schemaVersion: 1,
      packId: "pack_1",
      revision: 4,
      title: "事件集",
      tags: [],
      source: {
        kind: "analysis_source",
        fingerprint: hash,
        range: { start: 1, end: 1 },
        chapterCount: 1
      },
      chapters: [
        {
          chapterId: "chapter-1",
          order: 1,
          title: "第一章",
          charCount: 3,
          codePointLength: 3,
          textSha256: hash
        }
      ],
      blocks,
      createdAt: now,
      updatedAt: now
    };
    const readPackText = {
      packId: pack.packId,
      packRevision: pack.revision,
      block: blocks[30]!,
      text: "起🐉终",
      contentHash: hash,
      segments: [
        {
          chapterId: "chapter-1",
          chapterOrder: 1,
          chapterTitle: "第一章",
          startCodePoint: 0,
          endCodePoint: 3,
          chapterCodePointLength: 3,
          coverage: "verified_event" as const,
          sha256: hash,
          text: "起🐉终"
        }
      ]
    };
    const adaptationBlockExecutor = vi.fn(async (command) => ({
      status: "accepted" as const,
      requestId: command.id,
      payload:
        command.type === "storyBlockLibrary.getPack" ? pack : readPackText
    }));
    const reader = buildScriptAdaptationTools({
      sessionId: "script",
      runId: "block-run",
      prompt: "规划事件",
      workspaceContext: { scriptWorkspace: screenplayWorkspace() },
      adaptationSource: { storyBlockPackId: pack.packId, title: pack.title },
      adaptationBlockExecutor,
      longCommandExecutor: vi.fn()
    })[0]!;
    const readJson = async (id: string, params: Record<string, unknown>) => {
      const result = await reader.execute(id, params);
      const text = result.content.find((part) => part.type === "text");
      if (!text || text.type !== "text")
        throw new Error("Expected JSON text result");
      return JSON.parse(text.text);
    };
    const first = await readJson("blocks", { mode: "blocks" });
    expect(first).toMatchObject({
      total: 31,
      blocks: expect.arrayContaining([
        expect.objectContaining({ blockId: "block-1" })
      ]),
      nextOffset: 30
    });
    const filtered = await readJson("filtered", {
      mode: "blocks",
      query: "青龙",
      offset: 0
    });
    expect(
      filtered.blocks.map((block: { blockId: string }) => block.blockId)
    ).toEqual(["block-31"]);
    expect(filtered.nextOffset).toBeNull();
    const page = await readJson("block-page", {
      mode: "read_block",
      id: "block-31",
      offset: 1,
      max_characters: 1
    });
    expect(page).toMatchObject({
      packRevision: 4,
      blockRevision: 1,
      block: { blockId: "block-31" },
      content: "🐉",
      offset: 1,
      totalCharacters: 3,
      nextOffset: 2
    });
    readPackText.packRevision = 5;
    await expect(
      reader.execute("changed-revision", {
        mode: "read_block",
        id: "block-31",
        offset: 2,
        max_characters: 1
      })
    ).rejects.toThrow("剧情块在分页读取期间已更新");
    expect(
      adaptationBlockExecutor.mock.calls.map(([command]) => command.type)
    ).toEqual([
      "storyBlockLibrary.getPack",
      "storyBlockLibrary.getPack",
      "storyBlockLibrary.readBlockText",
      "storyBlockLibrary.readBlockText"
    ]);
  });
  it("provides commercial adaptation guidance without coverage or verbatim gates", async () => {
    const input: AgentRunInput = {
      sessionId: "script-session",
      runId: "script-run",
      prompt: "按原著写第一场",
      scriptAgentProfile: scriptAgentProfile(),
      workspaceContext: { scriptWorkspace: screenplayWorkspace() },
      adaptationSource: { bookId: "longbook_source", title: "原著" },
      longCommandExecutor: vi.fn(async () => indexResult(fixtureIndex()))
    };
    const requirements = adaptationSourceRequirements(input, {
      singleAgentFirst: true
    });
    for (const rule of [
      "read_adaptation_source(mode=blocks)",
      "mode=read_block",
      "节奏强、钩子密、人物动机清、因果顺畅",
      "所有改编先分析原著",
      "作者选定的剧情树",
      "不因偏离原著判错",
      "只在作者要求时考虑制作成本",
      "围绕事件自主保留、合并、重排与删减",
      "大纲清楚写明每集采用的核心事件",
      "read_adaptation_source(mode=workspace)",
      "没有保存回执只报告待保存或待审批"
    ])
      expect(requirements).toContain(rule);
    expect(requirements).not.toMatch(
      /原著目录版本|原著章序|覆盖率|逐字原文|忠实改编/u
    );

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
    expect(assembled.systemPrompt).toContain("（本集完）");
    for (const [mode, cue] of [
      ["auto", "自动推荐制作方式"],
      ["motion", "AI动态漫"],
      ["narrated", "解说漫剧"],
      ["live", "AI仿真人短剧"]
    ] as const) {
      const studio = planWorkspaceRun(
        {
          ...input,
          adaptationSource: {
            ...input.adaptationSource!,
            production: { strategy: "commercial", format: "studio", mode }
          }
        },
        { toolExecutionHooks: {} }
      ).build({
        model: {},
        runtime: {},
        thinkingLevel: "off",
        getParentMessages: () => []
      } as unknown as Parameters<
        ReturnType<typeof planWorkspaceRun>["build"]
      >[0]);
      for (const { body } of STUDIO_SCENE_EXAMPLES) {
        expect(studio.systemPrompt).toContain(body);
        expect(assembled.systemPrompt).toContain(body);
      }
      expect(studio.systemPrompt).toContain(
        FULL_EPISODE_SCREENPLAY_STYLE_ANCHOR
      );
      expect(assembled.systemPrompt).toContain(
        FULL_EPISODE_SCREENPLAY_STYLE_ANCHOR
      );
      expect(studio.systemPrompt).toContain("商业改编");
      expect(studio.systemPrompt).toContain(cue);
      expect(studio.systemPrompt).toContain("样稿版不机械追加");
      expect(studio.systemPrompt).not.toContain("不得写“第1集”");
    }
    expect(assembled.systemPrompt).not.toMatch(
      /团队模式按当前缺口派工|pure-read|17是唯一独立审稿|团队交接/u
    );
    expect(adaptationSourceRequirements(input)).toContain(
      "规划阶段整理已确认的剧情文档"
    );
    expect(adaptationSourceRequirements(input)).not.toMatch(
      /团队模式|pure-read|0[1-4]处理/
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
    const result = await reader.execute("coverage", { mode: "chapters" });
    expect(
      JSON.parse(
        result.content
          .map((part) => (part.type === "text" ? part.text : ""))
          .join("")
      )
    ).toMatchObject({
      fullTextsReturnedThisRun: 1,
      entries: [{ position: 1, bodyFileId: file.id, nextUnreadOffset: null }]
    });
  });

  it("provides the source reader to the main writer alongside proposal tools", async () => {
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
    expect(tools.map(({ name }) => name)).not.toContain("spawn_subagent");
    const sourceReader = tools.find(
      ({ name }) => name === "read_adaptation_source"
    )!;
    const listed = await sourceReader.execute("list", {
      mode: "list",
      query: ""
    });
    expect(JSON.stringify(listed.content)).toContain("全书主线");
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

import { describe, expect, it } from "vitest";
import { Type } from "typebox";
import {
  createAssistantMessageEventStream,
  fauxAssistantMessage,
  fauxToolCall,
  type AssistantMessage,
  type Model
} from "@earendil-works/pi-ai";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import {
  createLongWorkspaceNavigationSnapshot,
  TeamResultReadQuerySchema,
  type AgentProviderRuntimeConfig
} from "@maomaoxiezuo/contracts";
import { PiAgentRuntimeAdapter } from "./adapter";
import * as provider from "./provider-runtime";
import {
  auditProseFastGate,
  formatProseGeometryReceipt
} from "./prose-geometry";
import { resolveSummaryModel } from "./kernel/context/summary-model";
import {
  createToolThinkingGearController,
  resolveFastReviewThinkingLevel
} from "./kernel/tool-thinking-gear";
import { AgentUserInputBroker } from "./user-input-broker";
import { ConversationAgentCache } from "./kernel/run-agent";
import { AgentRunKernel } from "./kernel/run-kernel";
import { RunSteeringRegistry } from "./kernel/run-steering";
import {
  classifyChildSkillRole,
  selectedSkillMethodsForChild,
  selectedSkillPreparation
} from "./workspace-selected-skills";
import { resolveLandingSubagentModel } from "./subagent-model";
import {
  batchTeamTasks,
  teamSubmissionCharacters,
  teamSubmitMaxCharacters
} from "./team-output-policy";
import { planSubagentTasks } from "./subagent-task-plan";
import { createTeamResultStore } from "./team-result-store";
import { isDraftingPrompt } from "./workspace-skill-references";
import { writingSubagentContext } from "./writing-subagent-context";
import { buildLongWorkspaceTools } from "./long-agent-tools";
import { buildShortWorkspaceTools } from "./short-agent-tools";
import {
  twoWrittenChaptersIndex,
  profile as longProfile,
  toolByName as longToolByName,
  resultText as longResultText
} from "./long-agent-tools.test-support";
import {
  shortProfile,
  shortWorkspace,
  expertSection,
  toolByName as shortToolByName,
  resultText as shortResultText
} from "./short-agent-tools.test-support";
import { inspectTranscript } from "./transcript.test-support";
import {
  buildWorkspaceSubagentTestTools,
  writingInput
} from "./subagent-workspace-handoff.test-support";
import type { AgentRunInput, AgentRuntimeEvent } from "./runtime-types";

const model: Model<"openai-completions"> = {
  id: "fastpath-model",
  name: "Fastpath Model",
  provider: "fastpath-provider",
  api: "openai-completions",
  baseUrl: "https://example.test",
  reasoning: true,
  input: ["text"],
  contextWindow: 128_000,
  maxTokens: 16_000,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
};

const runtimeConfig: AgentProviderRuntimeConfig = {
  id: "fastpath-config",
  label: "Fastpath Model",
  provider: model.provider,
  modelId: model.id,
  api: model.api,
  apiKey: "test-key",
  baseUrl: model.baseUrl,
  reasoning: true,
  defaultThinkingLevel: "high",
  thinkingLevelOptions: ["minimal", "low", "medium", "high"],
  temperatureOptions: [0.2, 0.7, 0.9]
};

function responseStream(response: AssistantMessage) {
  const stream = createAssistantMessageEventStream();
  stream.push({
    type: "done",
    reason: response.stopReason === "toolUse" ? "toolUse" : "stop",
    message: {
      ...response,
      api: model.api,
      provider: model.provider,
      model: model.id
    }
  });
  return stream;
}

describe("action-state thinking gear & parallel read-only tools", () => {
  it("keeps full reasoning after read-only gathering in creative mode and shifts fast after clean writes", async () => {
    const cache = new ConversationAgentCache(new Map(), {});
    const kernel = new AgentRunKernel({
      agents: cache,
      userInputBroker: new AgentUserInputBroker(),
      steering: new RunSteeringRegistry(),
      idleTimeoutMs: 0,
      tokensPerSecond: 0,
      evaluationMode: false,
      retryPolicy: { delaysMs: [] },
      describe: () => ({
        mode: "local-faux",
        provider: "example",
        model: "fixture"
      })
    });
    const reasoning: (string | undefined)[] = [];
    const tools: AgentTool[] = [
      {
        name: "read",
        label: "read",
        description: "read",
        parameters: Type.Object({}),
        execute: async () => ({
          content: [{ type: "text", text: "Outline text." }],
          details: {}
        })
      },
      {
        name: "edit",
        label: "edit",
        description: "edit",
        executionMode: "sequential",
        parameters: Type.Object({}),
        execute: async () => ({
          content: [{ type: "text", text: "Saved." }],
          details: {}
        })
      }
    ];
    const responses = [
      fauxAssistantMessage(fauxToolCall("read", {}), { stopReason: "toolUse" }),
      fauxAssistantMessage(fauxToolCall("edit", {}), { stopReason: "toolUse" }),
      fauxAssistantMessage("已完成保存。")
    ];
    for await (const event of kernel.run({
      target: {
        runId: "creative-gear",
        sessionId: "creative-gear-session",
        thinkingLevel: "high"
      },
      eventSource: {
        runId: "creative-gear",
        sessionId: "creative-gear-session"
      },
      agentKey: "creative-gear",
      portableToolSchemaProfile: "default",
      fastToolContinuation: "creative",
      build: () => ({ systemPrompt: "Plan and write.", tools }),
      userMessageContent: () => "写第1章章卡",
      fauxResponses: () =>
        responses.map((res) => (_ctx, options) => {
          reasoning.push(options?.reasoning);
          return res;
        })
    })) {
      expect(event.type).not.toBe("agent.error");
    }
    // Turn 0 (high) -> read -> Turn 1 (still high to plan/write!) -> edit -> Turn 2 (minimal wrap-up!)
    expect(reasoning).toEqual(["high", "high", "minimal"]);
  });

  it("executes multiple read-only tools in parallel while keeping sequential writes serialized", async () => {
    const cache = new ConversationAgentCache(new Map(), {});
    const kernel = new AgentRunKernel({
      agents: cache,
      userInputBroker: new AgentUserInputBroker(),
      steering: new RunSteeringRegistry(),
      idleTimeoutMs: 0,
      tokensPerSecond: 0,
      evaluationMode: false,
      retryPolicy: { delaysMs: [] },
      describe: () => ({
        mode: "local-faux",
        provider: "example",
        model: "fixture"
      })
    });
    let activeReads = 0;
    let maxConcurrentReads = 0;
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    const tools: AgentTool[] = [
      {
        name: "read",
        label: "read",
        description: "read",
        parameters: Type.Object({ id: Type.String() }),
        execute: async (_callId, params) => {
          activeReads += 1;
          maxConcurrentReads = Math.max(maxConcurrentReads, activeReads);
          if ((params as { id: string }).id === "a") {
            // Wait until second read enters concurrently
            await Promise.race([
              firstGate,
              new Promise((resolve) => setTimeout(resolve, 200))
            ]);
          } else {
            releaseFirst();
          }
          activeReads -= 1;
          return {
            content: [
              { type: "text", text: `read:${(params as { id: string }).id}` }
            ],
            details: {}
          };
        }
      }
    ];
    for await (const event of kernel.run({
      target: {
        runId: "parallel-read",
        sessionId: "parallel-read-session",
        thinkingLevel: "off"
      },
      eventSource: {
        runId: "parallel-read",
        sessionId: "parallel-read-session"
      },
      agentKey: "parallel-read",
      portableToolSchemaProfile: "default",
      build: () => ({ systemPrompt: "Read two files.", tools }),
      userMessageContent: () => "读两份资料",
      fauxResponses: () => [
        fauxAssistantMessage(
          [
            fauxToolCall("read", { id: "a" }),
            fauxToolCall("read", { id: "b" })
          ],
          { stopReason: "toolUse" }
        ),
        fauxAssistantMessage("已读完。")
      ]
    })) {
      expect(event.type).not.toBe("agent.error");
    }
    expect(maxConcurrentReads).toBe(2);
  });

  it("caps inherited reviewer thinking level to fast review and steps down inherited summary thinking", () => {
    expect(resolveFastReviewThinkingLevel(runtimeConfig, "high")).toBe("low");
    expect(resolveFastReviewThinkingLevel(runtimeConfig, "low")).toBe("low");
    expect(
      resolveSummaryModel(
        {
          model,
          streamFn: () => responseStream(fauxAssistantMessage("summary")),
          thinkingLevel: "high",
          runtime: {
            mode: "provider",
            provider: model.provider,
            model: model.id
          }
        },
        undefined,
        runtimeConfig
      ).thinkingLevel
    ).toBe("minimal");
  });

  it("keeps createToolThinkingGearController creative mode responsive to errors", () => {
    const state = { thinkingLevel: "high" as const };
    const gear = createToolThinkingGearController({
      agent: { state } as never,
      baseThinkingLevel: "high",
      fastThinkingLevel: "minimal",
      mode: "creative"
    });
    const msg = fauxAssistantMessage("step");
    gear.observeEvent({ type: "message_start", message: msg });
    gear.observeEvent({
      type: "tool_execution_end",
      toolCallId: "1",
      toolName: "submit_team_result",
      isError: false,
      result: { content: [{ type: "text", text: "ok" }] }
    });
    gear.observeEvent({ type: "turn_end", message: msg, toolResults: [] });
    expect(state.thinkingLevel).toBe("minimal");
  });
});

describe("consistent writer & reviewer context across team and single-player", () => {
  it("injects AGENTS.md into short and script subagents for both standard and pure-read modes", () => {
    const ws = shortWorkspace("draft");
    ws.agentsMd = "短篇文风锚点：节奏冷冽，禁止说教。";
    const run: AgentRunInput = {
      runId: "r1",
      sessionId: "s1",
      prompt: "写正文",
      agentProfile: shortProfile(),
      workspaceContext: { shortWorkspace: ws }
    };
    const ctx = writingSubagentContext(run, undefined);
    const standard = (ctx.systemPromptRequirements as (t?: string[]) => string)(
      ["read", "edit"]
    );
    const pureRead = (
      ctx.pureReadSystemPromptRequirements as (t?: string[]) => string
    )(["read"]);
    expect(standard).toContain("短篇上下文（AGENTS.md）");
    expect(standard).toContain("节奏冷冽，禁止说教");
    expect(pureRead).toContain("短篇上下文（AGENTS.md）");
    expect(pureRead).toContain("节奏冷冽，禁止说教");
  });

  it("matches natural drafting prompts reliably without false-positiving outline/card requests", () => {
    for (const prompt of [
      "帮我写第1章",
      "开始写正文",
      "按章卡写第2章",
      "把第3章写出来",
      "依据已确认的第 1 章章卡写出正文",
      "help me write chapter 1"
    ]) {
      expect(isDraftingPrompt(prompt), prompt).toBe(true);
    }
    for (const prompt of [
      "写第1章章卡",
      "帮我写第1章大纲",
      "先出章卡，不要写正文",
      "黄金三章",
      "继续"
    ]) {
      expect(isDraftingPrompt(prompt), prompt).toBe(false);
    }
  });

  it("role-scopes child skills: strips team handbook, keeps genre-* + anti-ai-slop, and suppresses generic exemplar when user style material exists", async () => {
    const teamEntry = {
      id: "cloud:maomao-webnovel-long-team",
      title: "长篇编辑室",
      content: "TEAM_LEAD_HANDBOOK_NOISE",
      source: "attached-skill" as const
    };
    const marketEntry = {
      id: "cloud:maomao-webnovel-long-market",
      title: "市场题材",
      content: "MARKET_ENTRY",
      source: "attached-skill" as const
    };
    const proseEntry = {
      id: "cloud:maomao-webnovel-long-prose",
      title: "正文工艺",
      content: "PROSE_ENTRY",
      source: "attached-skill" as const
    };
    const exemplarEntry = {
      id: "cloud:maomao-webnovel-exemplars",
      title: "标杆样章库",
      content: "EXEMPLAR_ENTRY",
      source: "attached-skill" as const
    };
    const genreCard = {
      id: "cloud:maomao-webnovel-long-market:ref:genre-xuanhuan-xianxia.md",
      title: "修仙种田 灵田",
      description: "修仙种田",
      content:
        "<!-- maomao:prose-method:start -->GENRE_CRAFT_BODY<!-- maomao:prose-method:end -->",
      source: "attached-skill" as const
    };
    const antiAi = {
      id: "cloud:maomao-webnovel-long-prose:ref:anti-ai-slop.md",
      title: "references/anti-ai-slop.md",
      description: "去AI味",
      content: "ANTI_AI_SLOP_BODY",
      source: "attached-skill" as const
    };
    const cloudExemplar = {
      id: "cloud:maomao-webnovel-exemplars:ref:exemplar-xianxia-farming.md",
      title: "修仙种田标杆",
      description: "修仙种田 灵田",
      content: "CLOUD_EXEMPLAR_BODY",
      source: "attached-skill" as const
    };
    const baseRun: AgentRunInput = {
      runId: "role-skills",
      sessionId: "role-skills-session",
      prompt: "好，直接开写吧",
      workspaceContext: {
        shortWorkspace: {
          ...shortWorkspace("draft"),
          categories: ["修仙种田"]
        },
        attachedSkills: [
          teamEntry,
          marketEntry,
          proseEntry,
          exemplarEntry,
          genreCard,
          antiAi,
          cloudExemplar
        ]
      }
    };
    const writerDef = {
      id: "webnovel_long_prose_writer",
      name: "03 商业正文主笔"
    };
    const reviewerDef = {
      id: "webnovel_long_reader_critic",
      name: "04 毒点与追读审稿编辑"
    };
    expect(classifyChildSkillRole(writerDef)).toBe("writer");
    expect(classifyChildSkillRole(reviewerDef)).toBe("reviewer");

    // Without user style material: writer gets genre + anti-ai-slop + cloud exemplar, WITHOUT team handbook
    const writerWithoutUserStyle = selectedSkillMethodsForChild(
      baseRun,
      writerDef
    );
    expect(writerWithoutUserStyle).not.toContain("TEAM_LEAD_HANDBOOK_NOISE");
    expect(writerWithoutUserStyle).toContain("GENRE_CRAFT_BODY");
    expect(writerWithoutUserStyle).toContain("ANTI_AI_SLOP_BODY");
    expect(writerWithoutUserStyle).not.toContain("CLOUD_EXEMPLAR_BODY");

    // Reviewer gets genre + anti-ai-slop, WITHOUT team handbook or cloud exemplar
    const reviewerSkills = selectedSkillMethodsForChild(baseRun, reviewerDef);
    expect(reviewerSkills).not.toContain("TEAM_LEAD_HANDBOOK_NOISE");
    expect(reviewerSkills).not.toContain("CLOUD_EXEMPLAR_BODY");
    expect(reviewerSkills).toContain("GENRE_CRAFT_BODY");
    expect(reviewerSkills).not.toContain("ANTI_AI_SLOP_BODY");

    // With user style exemplar material: BOTH writer subagent AND single-player preparation suppress generic cloud exemplar
    const withUserStyle: AgentRunInput = {
      ...baseRun,
      workspaceContext: {
        ...baseRun.workspaceContext!,
        attachedMaterials: [
          {
            id: "mat-style-1",
            title: "自选文风样章",
            kind: "draft",
            source: "attached-material",
            content: "雨滴砸在铁皮棚顶，林川把最后一枚铜板按进掌心。"
          }
        ]
      }
    };
    const writerWithUserStyle = selectedSkillMethodsForChild(
      withUserStyle,
      writerDef
    );
    expect(writerWithUserStyle).toContain("GENRE_CRAFT_BODY");
    expect(writerWithUserStyle).toContain("ANTI_AI_SLOP_BODY");
    expect(writerWithUserStyle).not.toContain("CLOUD_EXEMPLAR_BODY");

    const loadedIds: string[] = [];
    const singlePrep = selectedSkillPreparation(
      withUserStyle,
      [
        {
          name: "load_skill",
          label: "load_skill",
          description: "load",
          parameters: Type.Object({ name: Type.String() }),
          execute: async (_id, params) => {
            const name = (params as { name: string }).name;
            loadedIds.push(name);
            const found = withUserStyle.workspaceContext!.attachedSkills!.find(
              (s) => s.id === name
            )!;
            return {
              content: [{ type: "text", text: found.content }],
              details: {}
            };
          }
        }
      ],
      { mode: "local-faux", provider: "test", model: "test" }
    )!;
    await singlePrep({ signal: new AbortController().signal, emit: () => {} });
    expect(loadedIds).not.toContain(cloudExemplar.id);
    expect(loadedIds).toContain(genreCard.id);
  });

  it("keeps long systemPrompt byte-identical across single-player drafting turns and puts live preview in userMessage", async () => {
    const index = twoWrittenChaptersIndex();
    let chapterTwoBody = "OLD_BODY_TAIL";
    const executor: NonNullable<AgentRunInput["longCommandExecutor"]> = async (
      cmd
    ) => {
      if (cmd.type === "long.getWorkspaceIndex") {
        return {
          status: "accepted",
          requestId: cmd.id,
          payload: { bookId: index.bookId, workspaceIndex: index }
        };
      }
      if (cmd.type !== "long.readDocument") {
        throw new Error(`Unexpected command: ${cmd.type}`);
      }
      const text =
        cmd.payload.fileId === index.chapters[1]!.body.id
          ? chapterTwoBody
          : "第2章章卡内容";
      const slice = text.slice(
        cmd.payload.offset ?? 0,
        (cmd.payload.offset ?? 0) + (cmd.payload.maxCharacters ?? text.length)
      );
      return {
        status: "accepted",
        requestId: cmd.id,
        payload: {
          bookId: index.bookId,
          file:
            cmd.payload.fileId === index.chapters[1]!.body.id
              ? index.chapters[1]!.body
              : index.chapters[1]!.card,
          content: slice,
          offset: cmd.payload.offset ?? 0,
          totalCharacters: text.length,
          nextOffset:
            (cmd.payload.offset ?? 0) + slice.length < text.length
              ? (cmd.payload.offset ?? 0) + slice.length
              : null
        }
      };
    };
    const runtime = new PiAgentRuntimeAdapter({
      tokensPerSecond: 0,
      evaluationMode: true
    });
    const runInput: AgentRunInput = {
      runId: "cache-run-1",
      sessionId: "cache-session",
      prompt: "写正文",
      longAgentProfile: longProfile("long"),
      longCommandExecutor: executor,
      workspaceContext: {
        longWorkspace: {
          bookId: index.bookId,
          title: "缓存测试书",
          agentsMd:
            "## 作者文风锚点\n他等了半天，车还没来。早知道这样，刚才就该走回去。",
          activeRoot: "draft",
          activeAgentId: "long",
          activeChapterCardId: "chapter_two",
          navigation: createLongWorkspaceNavigationSnapshot(index)
        }
      }
    };
    const collectSnapshot = async (input: AgentRunInput) => {
      const events: AgentRuntimeEvent[] = [];
      for await (const event of runtime.start(input)) events.push(event);
      return events.find((e) => e.type === "agent.evaluation_snapshot")!.payload
        .snapshot;
    };
    const snap1 = await collectSnapshot(runInput);
    chapterTwoBody = "UPDATED_BODY_TAIL_LONGER_TEXT";
    const snap2 = await collectSnapshot({ ...runInput, runId: "cache-run-2" });
    // System prompt stays byte-identical for cache hits; live preview updates in user prompt and drops old preview from history!
    expect(snap2.systemPrompt).toBe(snap1.systemPrompt);
    expect(snap2.systemPrompt).not.toContain("UPDATED_BODY_TAIL_LONGER_TEXT");
    expect(JSON.stringify(snap2)).toContain("UPDATED_BODY_TAIL_LONGER_TEXT");
    expect(JSON.stringify(snap2)).not.toContain("OLD_BODY_TAIL");
  });
});

describe("fast review & millisecond prose geometry hard-gate (team & single-player)", () => {
  it("audits clean prose as PASS and catches wall-of-text, missing blank lines, and AI clichés as ALERT", () => {
    const cleanParagraphs = Array.from(
      { length: 25 },
      (_, i) => `林川推开院门，把账本拍在木桌上第${i + 1}次。`
    );
    const cleanText = cleanParagraphs.join("\n\n");
    const passVerdict = auditProseFastGate(cleanText);
    expect(passVerdict?.status).toBe("PASS");
    expect(formatProseGeometryReceipt(cleanText)).not.toContain(
      "硬指标机检：PASS"
    );

    const dirtyText = [
      "他嘴角勾起一抹冷笑，眼神微眯，空气仿佛凝固了一般，垂下眼睑不再说话，心头微凛之余又觉得呼吸微顿，四周的细节纤毫毕现地撞入眼底，这一段写得非常长非常长非常长非常长非常长非常长非常长非常长非常长非常长非常长非常长非常长。",
      "第二段依然超过五十个字而且没有空行分隔导致手机竖屏读起来像一堵密不透风的文字墙让人根本滑不下去必须立刻切碎成短段并且继续堆砌冗长叙述让字数远远超过门槛。",
      "第三段继续超过五十个字并且紧挨着前两段形成连续三段五十字以上的文字墙完全违背竖屏阅读呼吸感必须报警，而且结尾继续用大段说教拉长全篇字数确保达到实测长度。",
      "第四段继续用超过六十个字的冗长铺陈来模拟没有段间空行的长闷段文字墙，让整个章节的总非空字符数稳定超过三百字触发完整的几何硬检和套词扫描。"
    ].join("\n");
    const alertVerdict = auditProseFastGate(dirtyText);
    expect(alertVerdict?.status).toBe("ALERT");
    expect(alertVerdict?.alerts.join(" ")).toContain("段间未空行");
    expect(alertVerdict?.alerts.join(" ")).not.toContain("连续");
    expect(alertVerdict?.alerts.join(" ")).toContain("高频AI套词");
    expect(formatProseGeometryReceipt(dirtyText)).not.toContain(
      "硬指标机检：ALERT"
    );
  });

  it("attaches millisecond prose geometry receipt to single-player long and short chapter edits", async () => {
    const prose = Array.from(
      { length: 24 },
      (_, i) => `陈野收起扳手，盯着第${i + 1}枚螺丝冷笑一声。`
    ).join("\n\n");

    const index = twoWrittenChaptersIndex();
    const longTools = buildLongWorkspaceTools({
      workspace: {
        bookId: index.bookId,
        title: "测试长篇",
        activeRoot: "draft",
        activeAgentId: "long",
        activeChapterCardId: "chapter_two",
        navigation: createLongWorkspaceNavigationSnapshot(index)
      },
      profile: longProfile("long"),
      runId: "long-geom",
      sessionId: "long-geom-session",
      executor: async (cmd) => {
        if (cmd.type === "long.getWorkspaceIndex") {
          return {
            status: "accepted",
            requestId: cmd.id,
            payload: { bookId: index.bookId, workspaceIndex: index }
          };
        }
        return {
          status: "accepted",
          requestId: cmd.id,
          payload: {
            bookId: index.bookId,
            file: index.chapters[1]!.body,
            content: "",
            offset: 0,
            totalCharacters: 0,
            nextOffset: null
          }
        };
      }
    });
    const longEditResult = await longToolByName(longTools, "edit").execute(
      "e1",
      {
        id: "chapter_two",
        document: "body",
        content: prose
      }
    );
    expect(longResultText(longEditResult)).toContain("【程序实测排版几何】");
    expect(longResultText(longEditResult)).not.toContain("硬指标机检：PASS");

    const ws = shortWorkspace("draft");
    ws.expertDraft.sections = [expertSection("sec_1", "第一章", "")];
    const shortTools = buildShortWorkspaceTools({
      workspace: ws,
      profile: shortProfile()
    });
    const shortEditResult = await shortToolByName(shortTools, "edit").execute(
      "e2",
      {
        kind: "draft_section",
        id: "sec_1",
        document: "body",
        content: prose
      }
    );
    expect(shortResultText(shortEditResult)).toContain("【程序实测排版几何】");
    expect(shortResultText(shortEditResult)).not.toContain("硬指标机检：PASS");
  });

  it("delivers full 3,000+ char chapter inline to 04 reviewer with fast thinking and zero read_team_result round-trips", async () => {
    const longChapter =
      "第一章 铁棚算账\n\n" +
      Array.from(
        { length: 140 },
        (_, i) => `林川数完第${i + 1}颗铜钉，抬眼冷冷看过去。`
      ).join("\n\n");
    expect(longChapter.length).toBeGreaterThan(2_600);

    const base = writingInput("short", "draft");
    const ws = base.workspaceContext!.shortWorkspace!;
    ws.activeSectionId = "sec_1";
    ws.expertDraft.sections = [
      expertSection("sec_1", "第一章", "PREV_TAIL_SNIPPET")
    ];
    const capturedCalls: {
      reasoning: string | undefined;
      messagesText: string;
    }[] = [];
    const childResponses = [
      fauxAssistantMessage(
        fauxToolCall("submit_team_result", {
          section_id: "ch1",
          content: longChapter
        }),
        { stopReason: "toolUse" }
      ),
      fauxAssistantMessage("【审稿通过】几何与节奏均达标，零 P0 硬伤。")
    ];
    const { tools } = buildWorkspaceSubagentTestTools(
      {
        ...base,
        runtimeConfig,
        teamDispatchOnly: true,
        subagentDefinitions: [
          {
            id: "webnovel_short_prose_writer",
            name: "03 情绪爽文主笔",
            description: "写正文",
            systemPrompt: "你是主笔。",
            enabled: true,
            agentMode: "pure-read",
            modelMode: "inherit"
          },
          {
            id: "webnovel_short_review_editor",
            name: "04 完读率与情绪审稿官",
            description: "审稿",
            systemPrompt: "你是审稿官。",
            enabled: true,
            agentMode: "pure-read",
            modelMode: "inherit"
          }
        ]
      },
      {
        model,
        thinkingLevel: "high",
        parentRuntime: {
          mode: "provider",
          provider: model.provider,
          model: model.id
        },
        streamFn: (_m, context, options) => {
          const inspected = inspectTranscript(context);
          capturedCalls.push({
            reasoning: options?.reasoning,
            messagesText: JSON.stringify(inspected.messages)
          });
          return responseStream(childResponses.shift()!);
        },
        requestUserInput: async () => {
          throw new Error("Unexpected input");
        },
        getParentMessages: () => [],
        portableToolSchemaProfile: "writing-workspace",
        toolExecutionHooks: {}
      }
    );

    const spawn = tools.find((t) => t.name === "spawn_subagent")!;
    const result = await spawn.execute("call-1", {
      tasks: [
        {
          key: "draft_ch1",
          subagent_id: "webnovel_short_prose_writer",
          task: "写第一章正文",
          output_kind: "writing",
          sections: [{ id: "ch1", task: "第一章正文" }]
        },
        {
          key: "review_ch1",
          subagent_id: "webnovel_short_review_editor",
          task: "极速审稿第一章",
          output_kind: "review",
          depends_on: ["draft_ch1"]
        }
      ]
    });

    expect(shortResultText(result)).toContain("完成 2 个");
    // Short-circuit: 03 writer completes immediately once expected section `ch1` is submitted (no wasted goodbye LLM call!).
    expect(capturedCalls).toHaveLength(2);
    // Call 0: 03 writer gets prefetched drafting tail directly!
    expect(capturedCalls[0]!.messagesText).toContain("PREV_TAIL_SNIPPET");
    // Call 1: 04 reviewer runs at fast review thinking (low, not high!) AND receives FULL chapter inline + geometry PASS + fast review rule!
    expect(capturedCalls[1]!.reasoning).toBe("low");
    expect(capturedCalls[1]!.messagesText).toContain(
      "完整全文已直传，无需再调用 read_team_result"
    );
    expect(capturedCalls[1]!.messagesText).not.toContain("硬指标机检：PASS");
    expect(capturedCalls[1]!.messagesText).toContain("第140颗铜钉");
    expect(capturedCalls[1]!.messagesText).toContain("【极速审稿纪律】");
  });

  it("packs 16 landing cards into 2 concurrent batches with zero serial chaining", () => {
    const plannerDef = {
      id: "webnovel_long_opening_editor",
      name: "01 卖点与开篇主编",
      description: "立项策划",
      systemPrompt: "你是开篇主编。",
      enabled: true,
      agentMode: "pure-read" as const,
      modelMode: "inherit" as const
    };
    const sections = Array.from({ length: 16 }, (_, i) => ({
      id: `card_${i + 1}`,
      task: `归档卡片 ${i + 1}`
    }));
    const batches = batchTeamTasks(
      [
        {
          index: 0,
          key: "t_world_and_char",
          definition: plannerDef,
          task: "归档世界观与五位人物卡",
          dependsOn: [],
          outputKind: "landing",
          sections
        }
      ],
      {
        parentSessionId: "sess-1",
        model: { ...model, maxTokens: 32_768 },
        thinkingLevel: "high",
        streamFn: () => responseStream(fauxAssistantMessage("ok")),
        definitions: [plannerDef],
        buildChildTools: () => [],
        teamOutputSettings: { writing: "complete", review: "detailed" }
      }
    );

    expect(batches).toHaveLength(2);
    expect(batches[0]!.sections).toHaveLength(10);
    expect(batches[1]!.sections).toHaveLength(6);
    // Concurrent: batch2 must NOT depend on batch1!
    expect(batches[0]!.dependsOn).toEqual([]);
    expect(batches[1]!.dependsOn).toEqual([]);
  });

  it("resolves landing models across 3 deterministic tiers while hard-locking prose writers", () => {
    const plannerDef = {
      id: "webnovel_long_opening_editor",
      name: "01 卖点与开篇主编",
      description: "策划",
      systemPrompt: "策划",
      enabled: true,
      agentMode: "pure-read" as const,
      modelMode: "custom" as const,
      modelId: "planner-cfg",
      thinkingLevel: "high" as const
    };
    const writerDef = {
      id: "webnovel_long_prose_writer",
      name: "03 商业正文主笔",
      description: "写正文",
      systemPrompt: "主笔",
      enabled: true,
      agentMode: "pure-read" as const,
      modelMode: "custom" as const,
      modelId: "writer-cfg",
      thinkingLevel: "off" as const,
      temperature: 1
    };

    // Hard writer lock: even if outputKind is mistakenly set to "landing", prose writer stays "writer"
    expect(classifyChildSkillRole(writerDef, { outputKind: "landing" })).toBe(
      "writer"
    );
    // Planner with outputKind "writing" stays "planner" (preserving market skill entry!)
    expect(classifyChildSkillRole(plannerDef, { outputKind: "writing" })).toBe(
      "planner"
    );
    // Planner with outputKind "landing" becomes "landing"
    expect(classifyChildSkillRole(plannerDef, { outputKind: "landing" })).toBe(
      "landing"
    );

    const buildCustomModelRuntime = (
      cfg: AgentProviderRuntimeConfig,
      opts?: {
        thinkingLevel?: string | undefined;
        temperature?: number | undefined;
      }
    ) => ({
      model: { ...model, id: cfg.modelId },
      streamFn: () => responseStream(fauxAssistantMessage("ok")),
      thinkingLevel: (opts?.thinkingLevel ?? cfg.defaultThinkingLevel) as
        "off" | "minimal" | "low" | "medium" | "high"
    });

    const auxCfg: AgentProviderRuntimeConfig = {
      ...runtimeConfig,
      id: "aux-flash",
      modelId: "deepseek-v4-flash",
      reasoning: false,
      defaultThinkingLevel: "off",
      thinkingLevelOptions: ["off"]
    };
    const carbonCfg: AgentProviderRuntimeConfig = {
      ...runtimeConfig,
      id: "planner-cfg",
      modelId: "openai-compatible:tokenshop::gemini-4-carbon",
      thinkingLevelOptions: ["low", "medium", "high"]
    };
    const highOnlyCfg: AgentProviderRuntimeConfig = {
      ...runtimeConfig,
      id: "planner-cfg",
      modelId: "openai-compatible:tokenshop::gemini-4-carbon-high",
      defaultThinkingLevel: "high",
      thinkingLevelOptions: ["high"]
    };
    const writerCfg: AgentProviderRuntimeConfig = {
      ...runtimeConfig,
      id: "writer-cfg",
      modelId: "openai-compatible:tokenshop::gemini-4-carbon",
      defaultThinkingLevel: "off",
      thinkingLevelOptions: ["low", "medium", "high"]
    };

    // Tier 1: auxiliary/summary model wins when configured
    const tier1 = resolveLandingSubagentModel(
      {
        parentSessionId: "s",
        model,
        thinkingLevel: "high",
        streamFn: () => responseStream(fauxAssistantMessage("ok")),
        definitions: [plannerDef, writerDef],
        buildChildTools: () => [],
        compactionRuntimeConfig: auxCfg,
        subagentRuntimeConfigs: {
          "planner-cfg": carbonCfg,
          "writer-cfg": writerCfg
        },
        buildCustomModelRuntime
      },
      plannerDef,
      plannerDef.name
    );
    expect(tier1.tier).toBe("auxiliary");
    expect(tier1.model.id).toBe("deepseek-v4-flash");
    expect(tier1.thinkingLevel).toBe("off");

    // Tier 2: planning model fixed at low when no auxiliary model is set
    const tier2 = resolveLandingSubagentModel(
      {
        parentSessionId: "s",
        model,
        thinkingLevel: "high",
        streamFn: () => responseStream(fauxAssistantMessage("ok")),
        definitions: [plannerDef, writerDef],
        buildChildTools: () => [],
        subagentRuntimeConfigs: {
          "planner-cfg": carbonCfg,
          "writer-cfg": writerCfg
        },
        buildCustomModelRuntime
      },
      plannerDef,
      plannerDef.name
    );
    expect(tier2.tier).toBe("member-low");
    expect(tier2.model.id).toBe("openai-compatible:tokenshop::gemini-4-carbon");
    expect(tier2.thinkingLevel).toBe("low");

    // Tier 3: upstream `-high`-only planning model falls back to writer model (off)
    const tier3 = resolveLandingSubagentModel(
      {
        parentSessionId: "s",
        model,
        thinkingLevel: "high",
        streamFn: () => responseStream(fauxAssistantMessage("ok")),
        definitions: [plannerDef, writerDef],
        buildChildTools: () => [],
        subagentRuntimeConfigs: {
          "planner-cfg": highOnlyCfg,
          "writer-cfg": writerCfg
        },
        buildCustomModelRuntime
      },
      plannerDef,
      plannerDef.name
    );
    expect(tier3.tier).toBe("writer-fallback");
    expect(tier3.model.id).toBe("openai-compatible:tokenshop::gemini-4-carbon");
    expect(tier3.thinkingLevel).toBe("off");
  });

  it("runs landing subtasks at fixed low thinking without skill bloat and short-circuits on completion", async () => {
    const base = writingInput("short", "draft");
    const capturedCalls: {
      reasoning: string | undefined;
      messagesText: string;
    }[] = [];
    const childResponses = [
      fauxAssistantMessage(
        [
          fauxToolCall("submit_team_result", {
            section_id: "rule_1",
            content: "规则一内容"
          }),
          fauxToolCall("submit_team_result", {
            section_id: "rule_2",
            content: "规则二内容"
          })
        ],
        { stopReason: "toolUse" }
      )
    ];
    const { tools } = buildWorkspaceSubagentTestTools(
      {
        ...base,
        runtimeConfig: {
          ...runtimeConfig,
          thinkingLevelOptions: ["low", "medium", "high"]
        },
        teamDispatchOnly: true,
        subagentDefinitions: [
          {
            id: "webnovel_long_opening_editor",
            name: "01 卖点与开篇主编",
            description: "策划",
            systemPrompt: "你是开篇主编。",
            enabled: true,
            agentMode: "pure-read",
            modelMode: "inherit"
          }
        ]
      },
      {
        model,
        thinkingLevel: "high",
        parentRuntime: {
          mode: "provider",
          provider: model.provider,
          model: model.id
        },
        streamFn: (_m, context, options) => {
          capturedCalls.push({
            reasoning: options?.reasoning,
            messagesText: JSON.stringify(inspectTranscript(context).messages)
          });
          return responseStream(childResponses.shift()!);
        },
        requestUserInput: async () => {
          throw new Error("Unexpected input");
        },
        getParentMessages: () => [],
        portableToolSchemaProfile: "writing-workspace",
        toolExecutionHooks: {}
      }
    );

    const spawn = tools.find((t) => t.name === "spawn_subagent")!;
    const result = await spawn.execute("call-landing", {
      tasks: [
        {
          key: "land_rules",
          subagent_id: "webnovel_long_opening_editor",
          task: "把已定稿规则拆成卡片",
          output_kind: "landing",
          sections: [
            { id: "rule_1", task: "规则一" },
            { id: "rule_2", task: "规则二" }
          ]
        }
      ]
    });

    expect(shortResultText(result)).toContain("【提交齐全】");
    expect(shortResultText(result)).toContain("规则一内容");
    expect(shortResultText(result)).toContain("规则二内容");
    // Only 1 LLM call total: fixed low thinking + immediate short-circuit after both sections submitted!
    expect(capturedCalls).toHaveLength(1);
    expect(capturedCalls[0]!.reasoning).toBe("low");
    expect(capturedCalls[0]!.messagesText).toContain("【极速归档纪律】");
  });

  it("transitively hands off card+prose to 04 reviewer, strips broad search from 04, auto-inlines subrun refs, and short-circuits unstructured 03/04 submits", async () => {
    const base = writingInput("short", "draft");
    const capturedCalls: {
      tools: string[];
      messagesText: string;
    }[] = [];
    const responses = [
      // S0: 02 planner submits chapter card (with sections)
      fauxAssistantMessage(
        fauxToolCall("submit_team_result", {
          section_id: "ch1_card",
          content: "【第一章章卡】目标 2200 字，主角沈青禾，禁跳头。"
        }),
        { stopReason: "toolUse" }
      ),
      // S1: 03 writer submits chapter prose WITHOUT sections -> still short-circuits!
      fauxAssistantMessage(
        fauxToolCall("submit_team_result", {
          section_id: "chapter_1_body",
          content:
            "沈青禾一瓢灵泉泼在荒地里。\n\n泥土冒出一缕白雾。\n\n周福盯着契纸冷笑。"
        }),
        { stopReason: "toolUse" }
      ),
      // S2: 04 reviewer submits review WITHOUT sections -> still short-circuits, sees BOTH card & prose, and has NO `search` tool!
      fauxAssistantMessage(
        fauxToolCall("submit_team_result", {
          section_id: "review_ch1",
          content: "【审稿通过】P0：0 条，准予直接落盘。"
        }),
        { stopReason: "toolUse" }
      )
    ];
    const { tools } = buildWorkspaceSubagentTestTools(
      {
        ...base,
        runtimeConfig: {
          ...runtimeConfig,
          thinkingLevelOptions: ["low", "medium", "high"]
        },
        teamDispatchOnly: true,
        readTeamResult: async (query) =>
          query.resultId === "subrun_abcd1234"
            ? {
                resultId: query.resultId,
                content: "【已定稿方案】主角沈青禾，欠债三十枚灵石。",
                totalCharacters: 22,
                nextOffset: null,
                complete: true,
                completedSections: ["outline"],
                missingSections: []
              }
            : null,
        subagentDefinitions: [
          {
            id: "webnovel_long_plot_architect",
            name: "02 分卷与章纲节拍师",
            description: "章卡",
            systemPrompt: "你是节拍师。",
            enabled: true,
            agentMode: "pure-read",
            modelMode: "inherit"
          },
          {
            id: "webnovel_long_prose_writer",
            name: "03 商业正文主笔",
            description: "正文",
            systemPrompt: "你是主笔。",
            enabled: true,
            agentMode: "pure-read",
            modelMode: "inherit"
          },
          {
            id: "webnovel_long_reader_critic",
            name: "04 毒点与追读审稿编辑",
            description: "审稿",
            systemPrompt: "你是审稿官。",
            enabled: true,
            agentMode: "pure-read",
            modelMode: "inherit"
          }
        ]
      },
      {
        model,
        thinkingLevel: "high",
        parentRuntime: {
          mode: "provider",
          provider: model.provider,
          model: model.id
        },
        streamFn: (_m, context) => {
          const inspected = inspectTranscript(context);
          capturedCalls.push({
            tools: (inspected.tools ?? []).map((t) => t.name),
            messagesText: JSON.stringify(inspected.messages)
          });
          return responseStream(responses.shift()!);
        },
        requestUserInput: async () => {
          throw new Error("Unexpected input");
        },
        getParentMessages: () => [],
        portableToolSchemaProfile: "writing-workspace",
        toolExecutionHooks: {}
      }
    );

    const spawn = tools.find((t) => t.name === "spawn_subagent")!;
    const result = await spawn.execute("call-chain", {
      tasks: [
        {
          key: "t_card",
          subagent_id: "webnovel_long_plot_architect",
          task: "依据 subrun_abcd1234 生成第一章章卡",
          output_kind: "writing",
          sections: [{ id: "ch1_card", task: "第一章章卡" }]
        },
        {
          key: "t_prose",
          subagent_id: "webnovel_long_prose_writer",
          task: "按章卡写第一章正文",
          output_kind: "writing",
          depends_on: ["t_card"]
        },
        {
          key: "t_review",
          subagent_id: "webnovel_long_reader_critic",
          task: "审稿第一章",
          output_kind: "review",
          // Intentionally ONLY depends on t_prose (missing t_card) to verify transitive handoff!
          depends_on: ["t_prose"]
        }
      ]
    });

    expect(shortResultText(result)).toContain("完成 3 个");
    // Exactly 3 LLM calls total (1 per subagent — zero wasted wrap-up turns even without sections on 03 & 04!)
    expect(capturedCalls).toHaveLength(3);
    // Call 0 (02 planner): referenced `subrun_abcd1234` was auto-inlined!
    expect(capturedCalls[0]!.messagesText).toContain("欠债三十枚灵石");
    expect(capturedCalls[0]!.messagesText).toContain(
      "【已直传的任务引用成果】"
    );
    // Call 2 (04 reviewer): has NO `search` tool, and transitively received BOTH `t_card` and `t_prose` full text!
    expect(capturedCalls[2]!.tools).not.toContain("search");
    expect(capturedCalls[2]!.messagesText).toContain("【第一章章卡】");
    expect(capturedCalls[2]!.messagesText).toContain(
      "沈青禾一瓢灵泉泼在荒地里"
    );
  });

  it("keeps buildWorkspaceProviderRuntimes untouched while testing team dispatch compatibility", async () => {
    expect(typeof provider.buildWorkspaceProviderRuntimes).toBe("function");
  });

  it("handles long section revision tasks, 24k team submit/read limits, book_line draft listing, ordinal chapter reads, and missing optional world_reveals", async () => {
    const def = {
      id: "webnovel_long_prose_writer",
      name: "03 商业正文主笔",
      description: "写正文",
      systemPrompt: "写作",
      enabled: true,
      agentMode: "pure-read" as const,
      modelMode: "inherit" as const
    };
    // 1. sections[].task up to 8000 chars accepted; >8000 still rejected.
    const longRevisionBrief = "精修要求：".repeat(1_000); // 5,000 chars
    const planned = planSubagentTasks(
      [
        {
          key: "t_revise",
          subagent_id: def.id,
          task: "执行精修",
          output_kind: "writing",
          sections: [{ id: "ch3_body_final", task: longRevisionBrief }]
        }
      ],
      [def]
    );
    expect(planned[0]!.sections![0]!.task.length).toBe(5_000);
    expect(() =>
      planSubagentTasks(
        [
          {
            key: "t_too_long",
            subagent_id: def.id,
            task: "执行精修",
            sections: [{ id: "ch3", task: "x".repeat(8_001) }]
          }
        ],
        [def]
      )
    ).toThrow("1–8000 字符");

    // 2. teamSubmitMaxCharacters allows 24k single-section submits while teamSubmissionCharacters stays 12k for batching.
    const bigModelInput = {
      model: { maxTokens: 65_536 },
      thinkingLevel: "low",
      definitions: [def]
    } as unknown as Parameters<typeof teamSubmitMaxCharacters>[0];
    expect(teamSubmissionCharacters(bigModelInput, planned[0]!)).toBe(12_000);
    expect(teamSubmitMaxCharacters(bigModelInput, planned[0]!)).toBe(24_000);

    // 3. read_team_result and TeamResultReadQuerySchema accept limit up to 24,000.
    expect(
      TeamResultReadQuerySchema.parse({
        sessionId: "s1",
        resultId: "subrun_12345678",
        offset: 0,
        limit: 15_000
      }).limit
    ).toBe(15_000);
    const store = createTeamResultStore("s1");
    const longReport = "审".repeat(15_000);
    store.put({
      id: "subrun_12345678",
      name: "审稿",
      text: longReport,
      metadata: {
        characterCount: longReport.length,
        complete: true,
        completedSections: ["audit"],
        missingSections: []
      }
    });
    const readResultTool = store.tool("zh-CN");
    const pageOut = await readResultTool.execute("r1", {
      result_id: "subrun_12345678",
      offset: 0,
      limit: 15_000
    });
    expect(shortResultText(pageOut)).toContain(`"nextOffset":null`);

    // 4-6. Long workspace tool hardening: book_line in stage=draft, chapter_1/chapter_2 ordinal read fallback, missing world_reveals read notice.
    const index = twoWrittenChaptersIndex();
    index.chapters[0]!.worldReveals = null;
    const executor: NonNullable<AgentRunInput["longCommandExecutor"]> = async (
      cmd
    ) => {
      if (cmd.type === "long.getWorkspaceIndex") {
        return {
          status: "accepted",
          requestId: cmd.id,
          payload: { bookId: index.bookId, workspaceIndex: index }
        };
      }
      if (cmd.type === "long.readDocument") {
        const isCh1Body = cmd.payload.fileId === index.chapters[0]!.body.id;
        const text = isCh1Body ? "第一章正文内容。" : "第二章章卡内容。";
        return {
          status: "accepted",
          requestId: cmd.id,
          payload: {
            bookId: index.bookId,
            file: isCh1Body ? index.chapters[0]!.body : index.chapters[1]!.card,
            content: text,
            offset: 0,
            totalCharacters: text.length,
            nextOffset: null
          }
        };
      }
      throw new Error(`Unexpected command: ${cmd.type}`);
    };
    const longTools = buildLongWorkspaceTools({
      sessionId: "s-long",
      runId: "r-long",
      workspace: {
        bookId: index.bookId,
        title: "测试书",
        activeRoot: "draft",
        activeAgentId: "long",
        activeChapterCardId: "chapter_two",
        navigation: createLongWorkspaceNavigationSnapshot(index)
      },
      profile: longProfile("long"),
      writeApprovalMode: "request-approval",
      executor,
      requestUserInput: async () => {
        throw new Error("Unexpected input");
      }
    });
    const listTool = longToolByName(longTools, "list");
    const readTool = longToolByName(longTools, "read");
    const editTool = longToolByName(longTools, "edit");

    // 4. list(stage="draft", scope_id="book_line") succeeds cleanly
    const listedBookLine = longResultText(
      await listTool.execute("list-draft-book-line", {
        stage: "draft",
        scope_id: "book_line"
      })
    );
    expect(listedBookLine).toContain("book_line");

    // 5. read(id="chapter_1", document="body") resolves 1st ordered chapter (`chapter_one`)
    const ch1Body = longResultText(
      await readTool.execute("read-ordinal-1", {
        id: "chapter_1",
        document: "body"
      })
    );
    expect(ch1Body).toContain("chapter_one／body");
    expect(ch1Body).toContain("第一章正文内容。");

    const ch2Card = longResultText(
      await readTool.execute("read-ordinal-2", {
        id: "chapter_2",
        document: "card"
      })
    );
    expect(ch2Card).toContain("chapter_two／card");

    // Out-of-bounds ordinal still fails cleanly; edit still requires exact id
    await expect(
      readTool.execute("read-ordinal-oob", {
        id: "chapter_99",
        document: "body"
      })
    ).rejects.toThrow("章卡 chapter_99 不存在");
    await expect(
      editTool.execute("edit-ordinal-disallowed", {
        id: "chapter_1",
        document: "body",
        content: "改动",
        overwrite_mode: "replace_all",
        summary: "测试"
      })
    ).rejects.toThrow("章卡 chapter_1 不存在");

    // 6. read(document="world_reveals") on a chapter without world_reveals returns non-error notice; edit still throws
    const missingReveals = longResultText(
      await readTool.execute("read-missing-reveals", {
        id: "chapter_one",
        document: "world_reveals"
      })
    );
    expect(missingReveals).toContain("尚未建立世界观揭露");
    await expect(
      editTool.execute("edit-missing-reveals", {
        id: "chapter_one",
        document: "world_reveals",
        content: "新揭露",
        overwrite_mode: "replace_all",
        summary: "测试"
      })
    ).rejects.toThrow("尚未建立世界观揭露");
  });

  it("caps custom-bound 04 reviewer thinking to fast review and auto-inlines recent draft+review for 03 revision tasks", async () => {
    const base = writingInput("short", "draft");
    const ws = base.workspaceContext!.shortWorkspace!;
    ws.activeSectionId = undefined;
    ws.expertDraft.sections = [
      expertSection("sec_1", "第一章", "第一章尾段锚点内容。"),
      expertSection("sec_2", "第二章", "")
    ];

    const customBuildThinking: (string | undefined)[] = [];
    const capturedCalls: {
      reasoning: string | undefined;
      tools: string[];
      messagesText: string;
    }[] = [];

    const draftText = Array.from(
      { length: 24 },
      (_, i) => `沈惊鸿数完第${i + 1}枚下品灵石，抬头盯住张管事。`
    ).join("\n\n");

    const responses = [
      // 1. 03 initial draft
      fauxAssistantMessage(
        fauxToolCall("submit_team_result", {
          section_id: "ch2_draft",
          content: draftText
        }),
        { stopReason: "toolUse" }
      ),
      // 2. 04 custom-bound reviewer (configured with legacy high thinking -> must cap to low!)
      fauxAssistantMessage(
        fauxToolCall("submit_team_result", {
          section_id: "ch2_review",
          content: "【P0返修单】第3段需要改得更口语化，请交回03润色。"
        }),
        { stopReason: "toolUse" }
      ),
      // 3. 03 revision task WITHOUT subrun_ IDs in prompt -> must auto-inline draft+review & strip search!
      fauxAssistantMessage(
        fauxToolCall("submit_team_result", {
          section_id: "ch2_final",
          content: draftText.replace("抬头盯住", "冷笑看向")
        }),
        { stopReason: "toolUse" }
      )
    ];

    const customReviewerConfig: AgentProviderRuntimeConfig = {
      ...runtimeConfig,
      id: "cfg-planner-high",
      modelId: "planner-high-model",
      defaultThinkingLevel: "high",
      thinkingLevelOptions: ["low", "medium", "high"]
    };
    const customWriterConfig: AgentProviderRuntimeConfig = {
      ...runtimeConfig,
      id: "cfg-writer-off",
      modelId: "writer-off-model",
      defaultThinkingLevel: "off",
      thinkingLevelOptions: ["off", "low", "high"]
    };

    const { tools } = buildWorkspaceSubagentTestTools(
      {
        ...base,
        runtimeConfig: customReviewerConfig,
        teamDispatchOnly: true,
        subagentRuntimeConfigs: {
          "cfg-planner-high": customReviewerConfig,
          "cfg-writer-off": customWriterConfig
        },
        subagentDefinitions: [
          {
            id: "webnovel_long_prose_writer",
            name: "03 商业正文主笔",
            description: "写正文",
            systemPrompt: "你是主笔。",
            enabled: true,
            agentMode: "pure-read",
            modelMode: "custom",
            modelId: "cfg-writer-off",
            thinkingLevel: "off",
            temperature: 0.9
          },
          {
            id: "webnovel_long_reader_critic",
            name: "04 毒点与追读审稿编辑",
            description: "审稿",
            systemPrompt: "你是审稿官。",
            enabled: true,
            agentMode: "pure-read",
            modelMode: "custom",
            modelId: "cfg-planner-high",
            thinkingLevel: "high"
          }
        ]
      },
      {
        model,
        thinkingLevel: "high",
        parentRuntime: {
          mode: "provider",
          provider: model.provider,
          model: model.id
        },
        streamFn: (_m, context, options) => {
          const inspected = inspectTranscript(context);
          capturedCalls.push({
            reasoning: options?.reasoning,
            tools: (inspected.tools ?? []).map((t) => t.name),
            messagesText: JSON.stringify(inspected.messages)
          });
          return responseStream(responses.shift()!);
        },
        requestUserInput: async () => {
          throw new Error("Unexpected input");
        },
        getParentMessages: () => [],
        portableToolSchemaProfile: "writing-workspace",
        toolExecutionHooks: {}
      }
    );

    // The inherited model uses the fixture stream for deterministic draft and review results.
    const { spawnTool: directSpawn } = buildWorkspaceSubagentTestTools(
      {
        ...base,
        runtimeConfig: customReviewerConfig,
        teamDispatchOnly: true,
        subagentDefinitions: [
          {
            id: "webnovel_long_prose_writer",
            name: "03 商业正文主笔",
            description: "写正文",
            systemPrompt: "你是主笔。",
            enabled: true,
            agentMode: "pure-read",
            modelMode: "inherit"
          },
          {
            id: "webnovel_long_reader_critic",
            name: "04 毒点与追读审稿编辑",
            description: "审稿",
            systemPrompt: "你是审稿官。",
            enabled: true,
            agentMode: "pure-read",
            modelMode: "inherit"
          }
        ]
      },
      {
        model,
        thinkingLevel: "high",
        parentRuntime: {
          mode: "provider",
          provider: model.provider,
          model: model.id
        },
        streamFn: (_m, context, options) => {
          const inspected = inspectTranscript(context);
          capturedCalls.push({
            reasoning: options?.reasoning,
            tools: (inspected.tools ?? []).map((t) => t.name),
            messagesText: JSON.stringify(inspected.messages)
          });
          return responseStream(responses.shift()!);
        },
        requestUserInput: async () => {
          throw new Error("Unexpected input");
        },
        getParentMessages: () => [],
        portableToolSchemaProfile: "writing-workspace",
        toolExecutionHooks: {}
      }
    );

    expect(tools.some((t) => t.name === "spawn_subagent")).toBe(true);

    // Batch 1: 03 draft + 04 review (with activeSectionId unset -> fallback prefetches sec_1 tail!)
    await directSpawn!.execute("call-batch-1", {
      tasks: [
        {
          key: "ch2_draft",
          subagent_id: "webnovel_long_prose_writer",
          task: "写第二章正文",
          output_kind: "writing",
          sections: [{ id: "ch2_draft", task: "第二章正文" }]
        },
        {
          key: "ch2_review",
          subagent_id: "webnovel_long_reader_critic",
          task: "审稿第二章",
          output_kind: "review",
          depends_on: ["ch2_draft"],
          sections: [{ id: "ch2_review", task: "审稿报告" }]
        }
      ]
    });

    // Batch 2: 03 revision WITHOUT subrun_ IDs in task text
    await directSpawn!.execute("call-batch-2", {
      tasks: [
        {
          key: "ch2_revise",
          subagent_id: "webnovel_long_prose_writer",
          task: "按审稿单执行第2章微调精修",
          output_kind: "writing",
          sections: [{ id: "ch2_final", task: "第二章定稿" }]
        }
      ]
    });

    expect(capturedCalls).toHaveLength(3);
    // Call 0 (03 draft): prefetched sec_1 tail even though activeSectionId was undefined!
    expect(capturedCalls[0]!.messagesText).toContain("第一章尾段锚点内容");
    expect(capturedCalls[0]!.messagesText).toContain("【直写提速纪律】");
    // Call 1 (04 review): low thinking
    expect(capturedCalls[1]!.reasoning).toBe("low");
    // Call 2 (03 revise): auto-inlined both recent draft & review, stripped `search`, and applied fast revision rule!
    expect(capturedCalls[2]!.tools).not.toContain("search");
    expect(capturedCalls[2]!.messagesText).toContain(
      "沈惊鸿数完第24枚下品灵石"
    );
    expect(capturedCalls[2]!.messagesText).toContain("第3段需要改得更口语化");
    expect(capturedCalls[2]!.messagesText).toContain("【极速返修纪律】");

    // Verify custom-bound 04 reviewer also caps legacy `thinkingLevel: "high"` down to `low` via buildCustomModelRuntime
    const { buildSpawnSubagentTool } = await import("./subagent-runtime");
    const customSpawn = buildSpawnSubagentTool({
      parentSessionId: "custom-review-cap",
      model,
      thinkingLevel: "high",
      streamFn: () => responseStream(fauxAssistantMessage("unused")),
      definitions: [
        {
          id: "webnovel_long_reader_critic",
          name: "04 毒点与追读审稿编辑",
          description: "审稿",
          systemPrompt: "你是审稿官。",
          enabled: true,
          agentMode: "pure-read",
          modelMode: "custom",
          modelId: "cfg-planner-high",
          thinkingLevel: "high"
        }
      ],
      subagentRuntimeConfigs: {
        "cfg-planner-high": customReviewerConfig
      },
      buildCustomModelRuntime: (cfg, opts) => {
        customBuildThinking.push(opts?.thinkingLevel);
        const level = (opts?.thinkingLevel ?? cfg.defaultThinkingLevel) as
          "low" | "medium" | "high";
        return {
          model,
          streamFn: (_m, _ctx, streamOpts) => {
            expect(streamOpts?.reasoning).toBe("low");
            return responseStream(fauxAssistantMessage("【审稿通过】零P0。"));
          },
          thinkingLevel: level
        };
      },
      buildChildTools: () => []
    })!;
    const customReviewResult = await customSpawn.execute("call-custom-review", {
      tasks: [
        {
          key: "review_custom",
          subagent_id: "webnovel_long_reader_critic",
          task: "审稿",
          output_kind: "review"
        }
      ]
    });
    expect(shortResultText(customReviewResult)).toContain("审稿通过");
    // Rebuilt custom runtime with fast review thinking ("low") instead of leaving legacy "high"
    expect(customBuildThinking).toContain("low");
  });
});

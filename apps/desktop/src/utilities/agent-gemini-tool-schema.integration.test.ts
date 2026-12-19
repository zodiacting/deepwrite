import {
  AgentPromptCommandPayloadSchema,
  createLongWorkspaceNavigationSnapshot,
  upsertStyleAnchorInAgentsMd,
  WRITE_APPROVAL_QUESTION_ID,
  DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES,
  type AgentPromptCommandPayload,
  type AgentProviderRuntimeConfig
} from "@maomaoxiezuo/contracts";
import {
  PiAgentRuntimeAdapter,
  type AgentRuntimeEvent
} from "@maomaoxiezuo/pi-runtime-adapter";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  shortProfile,
  shortWorkspace
} from "../../../../packages/pi-runtime-adapter/src/short-agent-tools.test-support";
import {
  profile as longProfile,
  workspace as longWorkspace
} from "../../../../packages/pi-runtime-adapter/src/long-agent-tools.test-support";
import {
  materialWorkspace,
  profile as libraryProfile,
  skillWorkspace
} from "../../../../packages/pi-runtime-adapter/src/library-agent-tools/test-fixtures";
import { GEMINI_CACHE_ANCHOR_ID } from "../../../../packages/pi-runtime-adapter/src/gemini-cache-anchor";
import { createFixture } from "./long-project-store.test-support";
import { createAgentRunInput } from "./agent-run-input";

type Domain = "short" | "script" | "long" | "material" | "skill";
interface ToolPayload {
  tools: Array<{
    function: {
      name: string;
      parameters: { properties: Record<string, Record<string, unknown>> };
    };
  }>;
}

const config: AgentProviderRuntimeConfig = {
  id: "gemini-tool-schema",
  label: "Gemini tool schema test",
  provider: "openai",
  api: "openai-completions",
  modelId: "google/gemini-3.8-flash",
  baseUrl: "https://gateway.example.test/v1",
  reasoning: false,
  defaultThinkingLevel: "off",
  thinkingLevelOptions: ["low", "high"],
  temperatureOptions: [0.2, 0.7, 1.2],
  apiKey: "invalid-desktop-schema-test-key"
};

function domainInput(domain: Domain): Partial<AgentPromptCommandPayload> {
  if (domain === "short") {
    return {
      agentProfile: shortProfile(),
      workspaceContext: { shortWorkspace: shortWorkspace("draft") }
    };
  }
  if (domain === "script") {
    return {
      scriptAgentProfile: DEFAULT_SCRIPT_WORKSPACE_AGENT_PROFILES[0]!,
      workspaceContext: {
        scriptWorkspace: {
          ...shortWorkspace("draft"),
          activeAgentId: "script"
        }
      }
    };
  }
  if (domain === "long") {
    return {
      longAgentProfile: longProfile("long"),
      workspaceContext: {
        longWorkspace: longWorkspace("long", "draft", "chapter_one")
      }
    };
  }
  return {
    libraryAgentProfile: libraryProfile(domain),
    workspaceContext: {
      libraryWorkspace:
        domain === "material" ? materialWorkspace() : skillWorkspace()
    }
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("desktop Agent utility Gemini gateway tool schemas", () => {
  it.each(["short", "script", "long", "material", "skill"] as const)(
    "sends portable tool schemas from the %s App workflow and completes its turn",
    async (domain) => {
      let payload: ToolPayload | undefined;
      const fetcher: typeof globalThis.fetch = async (input, init) => {
        const body =
          init?.body ??
          (input instanceof Request ? await input.clone().text() : "");
        payload = JSON.parse(String(body)) as ToolPayload;
        const chunk = {
          id: "completion-schema-test",
          object: "chat.completion.chunk",
          created: 0,
          model: config.modelId,
          choices: [
            {
              index: 0,
              delta: { role: "assistant", content: "检查完成。" },
              finish_reason: "stop"
            }
          ]
        };
        return new Response(
          `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`,
          { headers: { "content-type": "text/event-stream" } }
        );
      };
      vi.stubGlobal("fetch", fetcher);
      const commandPayload = AgentPromptCommandPayloadSchema.parse({
        sessionId: `session-schema-${domain}`,
        message: "检查当前工作区。",
        thinkingLevel: "off",
        runtimeConfig: config,
        ...domainInput(domain)
      });
      const input = createAgentRunInput(
        commandPayload,
        `run-schema-${domain}`,
        new AbortController().signal
      );
      const events: AgentRuntimeEvent[] = [];
      for await (const event of new PiAgentRuntimeAdapter().start(input)) {
        events.push(event);
      }
      expect(events.filter((event) => event.type === "agent.error")).toEqual(
        []
      );
      expect(events.some((event) => event.type === "agent.completed")).toBe(
        true
      );
      expect(payload).toBeDefined();
      const editNames =
        domain === "material" || domain === "skill"
          ? [`edit_${domain}_entry`, `edit_${domain}_library_overview`]
          : ["edit"];
      for (const name of editNames) {
        const properties = payload!.tools.find(
          (item) => item.function.name === name
        )!.function.parameters.properties;
        expect(properties.overwrite_mode).toMatchObject({
          type: "string",
          enum: ["replace_all"]
        });
        expect(properties.overwrite_mode).not.toHaveProperty("const");
        expect(properties).not.toHaveProperty("allow_overwrite_existing");
      }
      if (domain === "short" || domain === "script") {
        const readProperties = payload!.tools.find(
          (item) => item.function.name === "read"
        )!.function.parameters.properties;
        expect(readProperties.section_scope).toMatchObject({
          type: "string",
          enum: ["directory"]
        });
        expect(readProperties).not.toHaveProperty("include_all_sections");
      }
    }
  );
  it("reads the directory and then the selected section through the official Gemini OpenAI route", async () => {
    const officialConfig = {
      ...config,
      provider: "deepwrite-site",
      modelId: "gemini-3.8-flash-high",
      reasoning: true,
      defaultThinkingLevel: "high"
    };
    const requests: Array<Record<string, unknown>> = [];
    const fetcher: typeof globalThis.fetch = async (input, init) => {
      const body =
        init?.body ??
        (input instanceof Request ? await input.clone().text() : "");
      const payload = JSON.parse(String(body)) as Record<string, unknown>;
      requests.push(payload);
      const step = requests.length;
      const args =
        step === 1
          ? { kind: "draft", id: "draft", section_scope: "directory" }
          : { kind: "draft_section", id: "section-1", document: "body" };
      const delta =
        step <= 2
          ? {
              tool_calls: [
                {
                  index: 0,
                  id: `call-read-${step}`,
                  type: "function",
                  function: { name: "read", arguments: JSON.stringify(args) },
                  extra_content: {
                    google: {
                      thought_signature: `opaque-query-signature-${step}`
                    }
                  }
                }
              ]
            }
          : { content: "已读到第一节正文。" };
      const chunk = {
        id: "completion-read-test",
        object: "chat.completion.chunk",
        created: 0,
        model: officialConfig.modelId,
        choices: [
          { index: 0, delta, finish_reason: step <= 2 ? "tool_calls" : "stop" }
        ]
      };
      return new Response(
        `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`,
        { headers: { "content-type": "text/event-stream" } }
      );
    };
    vi.stubGlobal("fetch", fetcher);
    const payload = AgentPromptCommandPayloadSchema.parse({
      sessionId: "session-official-gemini-read",
      message: "先查小节目录，再读取第一节内容。",
      thinkingLevel: "high",
      runtimeConfig: officialConfig,
      ...domainInput("short")
    });
    const events: AgentRuntimeEvent[] = [];
    for await (const event of new PiAgentRuntimeAdapter().start(
      createAgentRunInput(
        payload,
        "run-official-gemini-read",
        new AbortController().signal
      )
    )) {
      events.push(event);
    }
    expect(events.filter((event) => event.type === "agent.error")).toEqual([]);
    expect(events.some((event) => event.type === "agent.completed")).toBe(true);
    expect(requests).toHaveLength(3);
    for (const request of requests.slice(1)) {
      const messages = request.messages as Array<Record<string, unknown>>;
      const calls = messages.flatMap((message) =>
        message.role === "assistant"
          ? (message.tool_calls as Array<Record<string, unknown>>)
          : []
      );
      calls
        .filter((call) => call.id !== GEMINI_CACHE_ANCHOR_ID)
        .forEach((call, index) => {
          expect(call).toHaveProperty(
            "extra_content.google.thought_signature",
            `opaque-query-signature-${index + 1}`
          );
        });
    }
    const results = (
      requests[2]!.messages as Array<Record<string, unknown>>
    ).filter(
      (message) =>
        message.role === "tool" &&
        message.tool_call_id !== GEMINI_CACHE_ANCHOR_ID
    );
    expect(results).toMatchObject([
      {
        name: "read",
        tool_call_id: "call-read-1",
        content: expect.stringContaining("section-1")
      },
      {
        name: "read",
        tool_call_id: "call-read-2",
        content: expect.stringContaining("汽笛迟到了七分钟。")
      }
    ]);
  });
});

it.each(["card", "body"] as const)(
  "recovers chat-only %s through the gateway request, approval and reopened Core project",
  async (document) => {
    const card = document === "card";
    const anchor = upsertStyleAnchorInAgentsMd(
      "",
      "门一开，男孩就朝他跑了过来。",
      "author_prose"
    );
    if (!anchor.ok) throw Error("invalid fixture");
    const { created, projectStore } = await createFixture("gateway-card");
    const dir = created.projectDirectory;
    const index = created.book.workspaceIndex;
    const chapter = index.chapters[0]!;
    const target = { id: chapter.chapterCardId, document };
    const read = () =>
      projectStore.readDocument(dir, { fileId: chapter[document].id });
    expect((await read()).content).toBe("");
    const content = !card
      ? "船家停了船。林岚低头看着手里的信封，钥匙已经掉在了甲板上。"
      : "## 当前场景\n旧渡口\n## 主角当下目标\n取回旧信\n## 主角主动动作\n拆开信封\n## 具体阻滞\n船家不愿靠岸\n## 本章可见变化\n信封里掉出钥匙\n## 结尾动作或台词\n船家停了船\n## 读者体验\n读者认出钥匙，担心船家会抢走它。";
    const payload = AgentPromptCommandPayloadSchema.parse({
      sessionId: "session-card",
      message: card ? "把第一章章卡写完" : "把第一章正文写完",
      conversationRole: card ? "planning" : "drafting",
      writeApprovalMode: "auto-approve",
      runtimeConfig: config,
      longAgentProfile: longProfile("long"),
      workspaceContext: {
        longWorkspace: {
          ...longWorkspace("long", "draft", target.id),
          bookId: index.bookId,
          agentsMd: anchor.content,
          navigation: createLongWorkspaceNavigationSnapshot(index)
        }
      }
    });
    const requests: ToolPayload[] = [];
    const fetcher: typeof fetch = async (input, init) => {
      const body =
        init?.body ??
        (input instanceof Request ? await input.clone().text() : "");
      requests.push(JSON.parse(String(body)) as ToolPayload);
      const step = requests.length;
      const tool = step === 2 ? "read" : step === 3 ? "edit" : undefined;
      const delta = tool
        ? {
            tool_calls: [
              {
                index: 0,
                id: `call-${step}`,
                type: "function",
                function: {
                  name: tool,
                  arguments: JSON.stringify(
                    tool === "read"
                      ? target
                      : {
                          ...target,
                          content,
                          summary: card ? "写入章卡" : "写入正文"
                        }
                  )
                }
              }
            ]
          }
        : {
            content:
              step === 1 ? "没有工具，请自行复制。" + content : "已处理。"
          };
      const chunk = {
        id: `fixture-${step}`,
        object: "chat.completion.chunk",
        created: 0,
        model: config.modelId,
        choices: [
          { index: 0, delta, finish_reason: tool ? "tool_calls" : "stop" }
        ]
      };
      return new Response(
        `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`,
        {
          headers: { "content-type": "text/event-stream" }
        }
      );
    };
    vi.stubGlobal("fetch", fetcher);
    const runtime = new PiAgentRuntimeAdapter({
      retryPolicy: { delaysMs: [] }
    });
    const input = createAgentRunInput(
      payload,
      "run-card",
      new AbortController().signal
    );
    input.longCommandExecutor = async (command) => {
      if (command.type === "long.getWorkspaceIndex")
        return {
          status: "accepted",
          requestId: command.id,
          payload: { bookId: index.bookId, workspaceIndex: index }
        };
      if (command.type === "long.readDocument") {
        const { file, content, offset, totalCharacters, nextOffset } =
          await projectStore.readDocument(dir, {
            fileId: command.payload.fileId,
            offset: command.payload.offset,
            limit: command.payload.maxCharacters
          });
        return {
          status: "accepted",
          requestId: command.id,
          payload: {
            bookId: index.bookId,
            file,
            content,
            offset,
            totalCharacters,
            nextOffset
          }
        };
      }
      throw new Error(command.type);
    };
    const events: AgentRuntimeEvent[] = [];
    for await (const event of runtime.start(input)) {
      events.push(event);
      if (
        event.type === "long.mutation_proposal" ||
        event.type === "long.chapter_write_proposal"
      ) {
        await projectStore.applyWorkspaceOperations(dir, {
          batch: event.payload.batch
        });
        expect((await read()).content).toBe(content);
      }
      if (event.type === "agent.user_input_requested") {
        expect((await read()).content).toBe(content);
        runtime.resolveUserInput({
          sessionId: input.sessionId,
          runId: input.runId,
          requestId: event.payload.requestId,
          answers: [{ id: WRITE_APPROVAL_QUESTION_ID, text: "settled" }],
          writeApproval: {
            items: [
              {
                title: card ? "章卡" : "正文",
                status: "saved",
                toolCallIds: event.payload.writeApproval!.toolCallIds
              }
            ]
          }
        });
      }
    }
    expect(events.filter((e) => e.type === "agent.error")).toEqual([]);
    expect(events.at(-1)?.type).toBe("agent.completed");
    expect(
      events.filter(
        (e) =>
          e.type ===
          (card ? "long.mutation_proposal" : "long.chapter_write_proposal")
      )
    ).toHaveLength(1);
    expect(requests).toHaveLength(4);
    for (const request of requests)
      expect(request.tools.map((t) => t.function.name)).toEqual(
        expect.arrayContaining(["list", "read", "edit", "create"])
      );
    expect(JSON.stringify(requests[1])).toContain(
      card ? "尚未提交目标章卡" : "尚未提交目标正文"
    );
    const reopened = (await projectStore.openBook(dir)).book.workspaceIndex
      .chapters[0]!;
    expect(
      (await projectStore.readDocument(dir, { fileId: reopened[document].id }))
        .content
    ).toBe(content);
    expect(
      (
        await projectStore.readDocument(dir, {
          fileId: reopened[card ? "body" : "card"].id
        })
      ).content
    ).toBe("");
  }
);

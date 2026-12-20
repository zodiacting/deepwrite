import {
  normalizeContext,
  toToolDeclaration,
  type Message,
  type UserMessage
} from "@earendil-works/pi-ai";
import {
  PlotFusionResolvedInputSchema,
  type PlotFusionResolvedInput
} from "@maomaoxiezuo/contracts";
import { describe, expect, it } from "vitest";
import { planExtrasRun } from "./extras/run-plan";
import { ConversationAgentCache } from "./kernel/run-agent";
import {
  resolveRunModel,
  restoredConversationMessages
} from "./kernel/run-model";
import {
  captureFetch,
  nativeIdentity,
  providerFixture
} from "./provider-cache.test-support";

const corpus =
  '<fusion_source_corpus version="1">B1 梗概：雨夜\r\n渡船。🛶</fusion_source_corpus>';
const tree = (order: string) => `<plot_tree_state>${order}</plot_tree_state>`;
const ask = (message: string) =>
  `<user_instruction>${message}</user_instruction>`;
const turns = [
  [corpus, tree("B1") + "\n" + ask("写细纲")],
  [ask("他为什么不走？")],
  [tree("B1:parallel_thread") + "\n" + ask("改成暗线")],
  [
    "<corpus_append>B2 梗概：新来客</corpus_append>\n\n" +
      tree("B2,B1") +
      "\n" +
      ask("新增来客")
  ],
  [
    '<corpus_append mode="fulltext_upgrade">B1 原文：风吹过河面。</corpus_append>\n\n' +
      tree("B2,B1") +
      "\n" +
      ask("升级原文后试写")
  ]
];
const createdAt = "2026-01-01T00:00:00.000Z";
const sessionId = "fixture-session";
type History = PlotFusionResolvedInput["wireHistory"];
type Api =
  | "openai-responses"
  | "anthropic-messages"
  | "openai-completions"
  | "google-generative-ai";
function prepare(
  api: Api,
  wireHistory: History,
  userWireBlocks: string[],
  cache: ConversationAgentCache
) {
  const config = providerFixture(
    api,
    api === "openai-completions" || api === "google-generative-ai",
    api === "openai-responses"
      ? nativeIdentity("openai", "gpt-5.1")
      : api === "anthropic-messages"
        ? nativeIdentity("anthropic", "claude-sonnet-4-5")
        : api === "openai-completions"
          ? nativeIdentity("openai", "gpt-4o")
          : undefined
  );
  const runtime = {
    mode: "provider" as const,
    provider: config.provider,
    model: config.modelId
  };
  const input = PlotFusionResolvedInputSchema.parse({
    sessionId,
    contextGeneration: 0,
    historyMode: "append",
    profilePromptChanged: false,
    cacheRetention: "long",
    corpusRootHash: "a".repeat(64),
    wireHistory,
    userWireBlocks
  });
  const plan = planExtrasRun({
    runId: `run-${wireHistory.length}`,
    spec: {
      sessionId,
      runtimeConfig: config,
      conversation: { message: "界面展示文本，不可替代 wire" },
      task: {
        agentId: "plot-fusion",
        input,
        profile: {
          id: "fixture",
          name: "测试",
          description: "测试",
          systemPrompt: "按树融梗。"
        }
      }
    }
  });
  const resolved = resolveRunModel(plan, runtime, 1);
  const assembly = plan.build({
    ...resolved,
    runtime,
    parentSignal: new AbortController().signal,
    requestUserInput: async () => {
      throw new Error("unexpected input");
    },
    getParentMessages: () => [],
    onContextCompacted: () => {},
    onWriteApprovalSettled: () => {}
  });
  const reusable = cache.select(plan);
  const agent = cache.prepare(plan, reusable, { ...resolved, ...assembly });
  const user: UserMessage = {
    role: "user",
    content: plan.userMessageContent(!wireHistory.length),
    timestamp: Date.parse(createdAt)
  };
  const messages = [
    ...agent.state.messages.filter((m): m is Message => m.role !== "system"),
    user
  ];
  async function send() {
    let raw = "";
    const stream = await agent.streamFunction(
      resolved.model,
      normalizeContext({
        systemPrompt: agent.state.systemPrompt,
        tools: agent.state.tools.map(toToolDeclaration),
        messages
      }),
      {
        sessionId,
        // Native Google disallows custom fetch. Stop at its SDK payload boundary.
        ...(api === "google-generative-ai"
          ? {
              onPayload: (value: unknown) => {
                raw = JSON.stringify(value);
                throw new Error("offline capture");
              }
            }
          : {
              fetch: captureFetch((value) => {
                raw = value;
              })
            })
      }
    );
    await stream.result();
    expect(raw).not.toBe("");
    return raw;
  }
  function commit(answer: string) {
    const assistant = {
      role: "assistant" as const,
      content: answer,
      createdAt
    };
    const restored = restoredConversationMessages(
      { ...plan.target, wireConversationHistory: [assistant] },
      resolved.model
    );
    agent.state.messages = [...agent.state.messages, user, ...restored];
    wireHistory.push(
      { role: "user", blocks: userWireBlocks, createdAt },
      assistant
    );
  }
  return { send, commit, reused: !!reusable, agent };
}

type Part = { text: string; cache_control?: unknown };
type WireMessage = { role: string; content: string | Part[] | null };
function transcript(api: Api, raw: string, blocks: string[]) {
  const body = JSON.parse(raw) as {
    messages: WireMessage[];
    input: WireMessage[];
    prompt_cache_key?: string;
    prompt_cache_retention?: string;
    system?: unknown;
    instructions?: unknown;
    tools: unknown[];
  };
  if (api === "google-generative-ai") {
    const google = JSON.parse(raw) as {
      config: { systemInstruction: string; tools: unknown[] };
      contents: { role: string; parts: Part[] }[];
    };
    expect(google.config.tools ?? []).toHaveLength(0);
    expect(google.config.systemInstruction).not.toContain(corpus);
    expect(google.contents[0]?.parts[0]?.text).toBe(corpus);
    return {
      header: google.config,
      messages: google.contents.map(({ role, parts }): WireMessage => ({
        role: role === "model" ? "assistant" : role,
        content: parts
      }))
    };
  }
  const messages = api === "openai-responses" ? body.input : body.messages;
  expect(body.tools ?? []).toHaveLength(0);
  if (api === "openai-responses") {
    expect(body.prompt_cache_key).toBe("pf:fixture-session:g0:aaaaaaaa");
    expect(body.prompt_cache_retention).toBe("24h");
  }
  if (api === "openai-completions")
    expect(messages.map((m) => m.role)).toEqual([
      "system",
      ...Array.from({ length: messages.length - 1 }, (_, i) =>
        i % 2 ? "assistant" : "user"
      )
    ]);
  if (api === "anthropic-messages") {
    const control = { type: "ephemeral", ttl: "1h" };
    const first = messages[0]!.content as Part[];
    expect(first[0]).toMatchObject({ text: corpus, cache_control: control });
    const last = messages.at(-1)!;
    expect(last.role).toBe("user");
    const tail = (last.content as Part[]).at(-1)!;
    expect(tail.cache_control).toEqual(control);
    for (const message of messages.slice(0, -1)) {
      if (!Array.isArray(message.content)) continue;
      for (const part of message.content)
        if (part !== first[0]) expect(part.cache_control).toBeUndefined();
    }
    // pi-ai wraps a scalar user string in a singleton text array only while
    // it carries the sliding breakpoint. Verify that exact envelope before
    // comparing it with the scalar that the SDK emits on the following turn.
    if (blocks.length === 1) {
      expect(last.content).toStrictEqual([
        { type: "text", text: blocks[0], cache_control: control }
      ]);
      last.content = tail.text;
    } else {
      delete tail.cache_control;
    }
  }
  return {
    messages,
    header: {
      system: body.system,
      instructions: body.instructions,
      tools: body.tools
    }
  };
}
const bytes = (value: unknown) =>
  new TextEncoder().encode(JSON.stringify(value));
describe("plot fusion committed provider wire prefix", () => {
  it.each([
    "google-generative-ai",
    "anthropic-messages",
    "openai-responses",
    "openai-completions"
  ] as const)(
    "%s keeps every committed turn across fresh agents",
    async (api) => {
      const cache = new ConversationAgentCache(new Map(), {});
      const history: History = [];
      let previous: ReturnType<typeof transcript> | undefined;
      const expected: string[] = [];
      for (const [i, blocks] of turns.entries()) {
        const live = prepare(api, history, blocks, cache);
        expect(live.reused).toBe(i > 0);
        const raw = await live.send();
        const cold = prepare(
          api,
          JSON.parse(JSON.stringify(history)) as History,
          [...blocks],
          new ConversationAgentCache(new Map(), {})
        );
        expect(cold.reused).toBe(false);
        expect(await cold.send()).toBe(raw);
        const current = transcript(api, raw, blocks);
        if (previous) {
          expect(
            current.messages.slice(previous.messages.length).map((m) => m.role)
          ).toEqual(["assistant", "user"]);
          expect(bytes(current.header)).toEqual(bytes(previous.header));
          expect(
            bytes(current.messages.slice(0, previous.messages.length))
          ).toEqual(bytes(previous.messages));
        }
        expected.push(...blocks);
        const actual = current.messages.flatMap((m) => {
          if (m.role !== "user" && m.role !== "assistant") return [];
          if (typeof m.content === "string") return [m.content];
          return m.content?.map((p) => p.text) ?? [];
        });
        expect(actual).toEqual(expected);
        const answer = `已提交答复 ${i}：\n  保留空格。`;
        live.commit(answer);
        expected.push(answer);
        previous = current;
      }
    }
  );
});

it("drops uncommitted cached messages rather than reusing them on retry", async () => {
  const cache = new ConversationAgentCache(new Map(), {});
  const history: History = [];
  const opening = prepare("openai-responses", history, turns[0]!, cache);
  opening.commit("定稿");
  opening.agent.state.messages.push({
    role: "user",
    content: "未提交的中止轮",
    timestamp: 1
  });
  const retry = prepare("openai-responses", history, turns[1]!, cache);
  expect(retry.reused).toBe(false);
  const payload = await retry.send();
  expect(payload).not.toContain("未提交的中止轮");
  expect(payload).toContain("定稿");
  expect(payload).toBe(
    await prepare(
      "openai-responses",
      history,
      turns[1]!,
      new ConversationAgentCache(new Map(), {})
    ).send()
  );
});

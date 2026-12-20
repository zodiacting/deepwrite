import {
  captureFetch,
  nativeIdentity,
  providerFixture
} from "./provider-cache.test-support";
import {
  Type,
  type Context,
  type SimpleStreamOptions
} from "@earendil-works/pi-ai";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import { describe, it, expect } from "vitest";
import { buildWorkspaceProviderRuntimes } from "./provider-runtime";

const corpus = '<fusion_source_corpus id="sample">固定</fusion_source_corpus>';
const text = (value: string) => ({ type: "text" as const, text: value });
type Part = { text: string; cache_control?: unknown };
type Body = {
  messages: { role: string; content: Part[] }[];
  prompt_cache_key?: string;
  prompt_cache_retention?: string;
};
async function capture(
  api: AgentProviderRuntimeConfig["api"],
  {
    retention = "long",
    gemini = false,
    format = false,
    identity,
    task = "指令",
    later = false,
    onPayload,
    source = corpus
  }: {
    retention?: "long" | "short" | "none";
    gemini?: boolean;
    format?: boolean;
    identity?: { provider: string; modelId: string; baseUrl?: string };
    task?: string;
    later?: boolean;
    onPayload?: SimpleStreamOptions["onPayload"];
    source?: string;
  } = {}
) {
  const runtime = buildWorkspaceProviderRuntimes(
    providerFixture(api, gemini, identity),
    undefined,
    undefined,
    { cacheRetention: retention, cacheSessionKey: "fixture-session" }
  );
  const model = format
    ? {
        ...runtime.model,
        compat: {
          ...runtime.model.compat,
          cacheControlFormat: "anthropic" as const
        }
      }
    : runtime.model;
  let body: Body | undefined;
  const messages: Context["messages"] = [
    {
      role: "user",
      content: [text(source), text(task), text("尾")],
      timestamp: 0
    }
  ];
  if (later) messages.push({ role: "user", content: "下一轮", timestamp: 1 });
  const stream = await runtime.streamFn(
    model,
    {
      systemPrompt: "系统",
      messages,
      tools: [
        { name: "read", description: "test", parameters: Type.Object({}) }
      ]
    },
    {
      sessionId: "old",
      ...(onPayload ? { onPayload } : {}),
      fetch: captureFetch((raw) => {
        body = JSON.parse(raw) as Body;
      })
    }
  );
  await stream.result();
  if (!body) throw new Error("no payload");
  return body;
}
function first(body: Body) {
  return body.messages.find((m) => m.role === "user")!.content[0]!;
}
describe("pi-ai provider cache payload", () => {
  it.each(["openai-responses", "openai-completions"] as const)(
    "%s uses native model capability rather than provider name alone",
    async (api) => {
      const nativeId = api === "openai-responses" ? "gpt-5.1" : "gpt-4o";
      const capable = await capture(api, {
        identity: nativeIdentity("openai", nativeId)
      });
      expect(capable.prompt_cache_key).toBe("fixture-session");
      expect(capable.prompt_cache_retention).toBe(
        api === "openai-responses" ? "24h" : undefined
      );
      const gpt41 = await capture(api, {
        identity: nativeIdentity("openai", "gpt-4.1-mini")
      });
      expect(gpt41.prompt_cache_retention).toBe("24h");
      expect(
        await capture(api, {
          identity: { provider: "openai", modelId: "gpt-4o" }
        })
      ).not.toHaveProperty("prompt_cache_retention");
      expect(
        await capture(api, {
          identity: {
            provider: "openai",
            modelId: "gpt-5-mini",
            baseUrl: "https://relay.example.test"
          }
        })
      ).not.toHaveProperty("prompt_cache_retention");
      expect(
        await capture(api, { identity: nativeIdentity("openai", "gpt-4.1") })
      ).toMatchObject({
        prompt_cache_key: "fixture-session",
        prompt_cache_retention: "24h"
      });
      expect(
        await capture(api, {
          identity: {
            provider: "relay",
            modelId: "gpt-5-mini",
            baseUrl: "https://relay.example.test"
          }
        })
      ).not.toHaveProperty("prompt_cache_retention");
      const disabled = await capture(api, { retention: "none" });
      expect(disabled.prompt_cache_key).toBeUndefined();
      expect(disabled.prompt_cache_retention).toBeUndefined();
    }
  );
  it.each(["anthropic-messages", "openai-completions"] as const)(
    "%s matches SDK ttl and respects none",
    async (api) => {
      const format = api === "openai-completions";
      const identity =
        api === "anthropic-messages"
          ? nativeIdentity("anthropic", "claude-sonnet-4-5")
          : nativeIdentity("openai", "gpt-4.1");
      const body = await capture(api, {
        format,
        identity,
        source: "前言" + corpus
      });
      expect(first(body).cache_control).toEqual({
        type: "ephemeral",
        ttl: "1h"
      });
      expect(JSON.stringify(body).match(/"cache_control"/gu)).toHaveLength(4);
      for (const opts of [{ retention: "short" as const }])
        expect(
          first(await capture(api, { format, identity, ...opts })).cache_control
        ).toEqual({ type: "ephemeral" });
      expect(
        first(await capture(api, { format, identity, retention: "none" }))
          .cache_control
      ).toBeUndefined();
    }
  );
  it("keeps upstream breakpoints and stops at four", async () => {
    for (const index of [0, 1]) {
      const body = await capture("anthropic-messages", {
        onPayload: (value) => {
          const copy = structuredClone(value) as Body;
          copy.messages[0]!.content[index]!.cache_control = {
            type: "ephemeral"
          };
          return copy;
        }
      });
      expect(first(body).cache_control).toEqual(
        index === 0 ? { type: "ephemeral" } : undefined
      );
      expect(JSON.stringify(body).match(/"cache_control"/gu)).toHaveLength(4);
    }
  });
  it("ignores unmarked text and plain completions", async () => {
    expect(
      first(await capture("anthropic-messages", { source: "ordinary" }))
        .cache_control
    ).toBeUndefined();
    expect(JSON.stringify(await capture("openai-completions"))).not.toContain(
      "cache_control"
    );
  });
  it("splits only a leading Gemini corpus and preserves the prefix", async () => {
    const api = "openai-completions";
    const a = await capture(api, { gemini: true });
    const b = await capture(api, { gemini: true, task: "改", later: true });
    expect(a.messages.map((m) => m.role)).toEqual([
      "system",
      "user",
      "assistant",
      "tool",
      "user"
    ]);
    expect(a.messages[1]!.content).toEqual([text(corpus)]);
    expect(a.messages[4]!.content).toEqual([text("指令"), text("尾")]);
    expect(b.messages.slice(0, 4)).toEqual(a.messages.slice(0, 4));
    expect(b.messages[4]!.content[0]!.text).toBe("改");
    expect(
      (await capture(api, { gemini: true, source: "引用" + corpus }))
        .messages[1]!.content
    ).toHaveLength(3);
    expect(
      (await capture(api, { gemini: true, retention: "none" })).messages
    ).toHaveLength(2);
  });
});

import { describe, expect, it } from "vitest";
import {
  GEMINI_CACHE_ANCHOR_ID,
  withGeminiCacheAnchor
} from "./gemini-cache-anchor";

const tools = [
  { type: "function", function: { name: "other" } },
  { type: "function", function: { name: "read" } },
  { type: "function", function: { name: "list" } }
];

function anchorCall(message: unknown): Record<string, unknown> | undefined {
  const value = message as Record<string, unknown>;
  const calls = value.tool_calls as Array<Record<string, unknown>> | undefined;
  return calls?.find((call) => call.id === GEMINI_CACHE_ANCHOR_ID);
}

describe("Gemini cache anchor", () => {
  it("inserts after a single user message and prefers read", () => {
    const result = withGeminiCacheAnchor({
      tools,
      messages: [
        { role: "system", content: "System" },
        { role: "user", content: "Task" },
        { role: "assistant", content: null, tool_calls: [] },
        { role: "tool", content: "Earlier result" }
      ]
    }) as { messages: Array<Record<string, unknown>> };

    expect(result.messages.slice(0, 4)).toEqual([
      { role: "system", content: "System" },
      { role: "user", content: "Task" },
      expect.objectContaining({ role: "assistant" }),
      {
        role: "tool",
        tool_call_id: GEMINI_CACHE_ANCHOR_ID,
        name: "read",
        content: "上文为本次会话的固定上下文，已完整载入。"
      }
    ]);
    expect(anchorCall(result.messages[2])).toMatchObject({
      id: GEMINI_CACHE_ANCHOR_ID,
      type: "function",
      function: { name: "read", arguments: "{}" },
      extra_content: {
        google: { thought_signature: "skip_thought_signature_validator" }
      }
    });
  });

  it("inserts before the final user message in a multi-message opening segment", () => {
    const result = withGeminiCacheAnchor({
      tools,
      messages: [
        { role: "system", content: "System" },
        { role: "user", content: "Context" },
        { role: "user", content: "Skills" },
        { role: "user", content: "Task" }
      ]
    }) as { messages: Array<Record<string, unknown>> };

    expect(result.messages.map(({ role, content }) => [role, content])).toEqual(
      [
        ["system", "System"],
        ["user", "Context"],
        ["user", "Skills"],
        ["assistant", null],
        ["tool", "上文为本次会话的固定上下文，已完整载入。"],
        ["user", "Task"]
      ]
    );
  });

  it("keeps the anchored turn as a strict prefix of the next turn", () => {
    const initialMessages = [
      { role: "system", content: "System" },
      { role: "user", content: "Fixed context" },
      { role: "user", content: "Task" }
    ];
    const turnOne = withGeminiCacheAnchor({
      tools,
      messages: initialMessages
    }) as { messages: unknown[] };
    const turnTwo = withGeminiCacheAnchor({
      tools,
      messages: [
        ...initialMessages,
        {
          role: "assistant",
          content: null,
          tool_calls: [{ id: "call_read", type: "function" }]
        },
        { role: "tool", tool_call_id: "call_read", content: "Result" }
      ]
    }) as { messages: unknown[] };

    expect(turnTwo.messages.slice(0, turnOne.messages.length)).toEqual(
      turnOne.messages
    );
  });

  it("shares the complete prefix through the anchor before sibling tasks diverge", () => {
    const makePayload = (task: string) => ({
      tools,
      messages: [
        { role: "system", content: "System" },
        { role: "user", content: "Shared context" },
        { role: "user", content: "Shared skills" },
        { role: "user", content: task }
      ]
    });
    const first = withGeminiCacheAnchor(makePayload("Task A")) as {
      messages: Array<Record<string, unknown>>;
    };
    const second = withGeminiCacheAnchor(makePayload("Task B")) as {
      messages: Array<Record<string, unknown>>;
    };
    const anchorEnd = (messages: Array<Record<string, unknown>>) =>
      messages.findIndex(
        (message) => message.tool_call_id === GEMINI_CACHE_ANCHOR_ID
      );
    const firstEnd = anchorEnd(first.messages);
    const secondEnd = anchorEnd(second.messages);

    expect(firstEnd).toBeGreaterThanOrEqual(0);
    expect(secondEnd).toBe(firstEnd);
    expect(first.messages.slice(0, firstEnd + 1)).toEqual(
      second.messages.slice(0, secondEnd + 1)
    );
  });

  it("is idempotent and leaves unsupported payloads unchanged", () => {
    const payload = {
      tools,
      messages: [
        { role: "system", content: "System" },
        { role: "user", content: "Task" }
      ]
    };
    const anchored = withGeminiCacheAnchor(payload);
    expect(withGeminiCacheAnchor(anchored)).toBe(anchored);

    const missingTools = { messages: payload.messages };
    const missingUser = { tools, messages: [{ role: "system" }] };
    const nonUserOpening = {
      tools,
      messages: [
        { role: "system" },
        { role: "assistant", content: "Earlier turn" },
        { role: "user", content: "Task" }
      ]
    };
    for (const unsupported of [
      null,
      [],
      {},
      missingTools,
      missingUser,
      nonUserOpening
    ]) {
      expect(withGeminiCacheAnchor(unsupported)).toBe(unsupported);
    }
  });

  it("uses the first tool as fallback and returns unchanged when it has no name", () => {
    const fallback = withGeminiCacheAnchor({
      tools: [
        { type: "function", function: { name: "custom-tool" } },
        { type: "function", function: { name: "later-tool" } }
      ],
      messages: [{ role: "user", content: "Task" }]
    }) as { messages: Array<Record<string, unknown>> };
    const fallbackAssistant = fallback.messages.find(
      ({ role }) => role === "assistant"
    );
    expect(anchorCall(fallbackAssistant)).toMatchObject({
      function: { name: "custom-tool" }
    });

    const payload = {
      tools: [
        { type: "function", function: {} },
        { type: "function", function: { name: "later-tool" } }
      ],
      messages: [{ role: "user", content: "Task" }]
    };

    expect(withGeminiCacheAnchor(payload)).toBe(payload);
  });
});

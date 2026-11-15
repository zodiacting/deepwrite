import { nextTick, ref } from "vue";
import { expect, it, vi } from "vitest";
import { createEnvelope } from "@maomaoxiezuo/contracts/renderer";
import type { ChatMessage } from "../types/conversation";
import { createScriptAdaptationRequests } from "./scriptAdaptationRequests";

function fixture() {
  const conversation = {
    sessionId: ref("session"),
    isBusy: ref(true),
    hasPendingEditReview: ref(false),
    messages: ref<ChatMessage[]>([
      {
        id: "message",
        role: "assistant",
        runId: "run",
        status: "streaming",
        content: "",
        createdAt: "2026-11-15T00:00:00Z"
      }
    ]),
    acceptsRunEvent: (session: string, run: string) =>
      session === conversation.sessionId.value && run === "run"
  };
  // Keep controller refs intact, as in WorkspaceShell's source callback.
  const bookId = ref<string | undefined>("source");
  const start = vi.fn(async () => {});
  const warn = vi.fn();
  const requests = createScriptAdaptationRequests({
    source: () =>
      bookId.value ? { bookId: bookId.value, conversation } : undefined,
    start,
    warn
  });
  const event = (overrides = {}) =>
    createEnvelope(
      "tool.execution_completed",
      {
        sessionId: "session",
        runId: "run",
        toolCallId: "call",
        toolName: "open_adaptation_workspace",
        isError: false,
        resultSummary: "已请求进入关联剧本",
        runtime: {
          mode: "local-faux" as const,
          provider: "example",
          model: "fixture"
        },
        ...overrides
      },
      { id: "tool-event" }
    );
  async function complete(status: ChatMessage["status"] = "completed") {
    conversation.messages.value[0]!.status = status;
    conversation.isBusy.value = false;
    await nextTick();
  }
  return { conversation, bookId, start, warn, requests, event, complete };
}

it("waits for the accepted original run to finish, then hands off once", async () => {
  const f = fixture();
  f.requests.handleEvent(f.event());
  await nextTick();
  expect(f.start).not.toHaveBeenCalled();
  await f.complete();
  expect(f.start).toHaveBeenCalledExactlyOnceWith("source", {
    preferExisting: true,
    teamMode: "team",
    handoffId: "run",
    isCurrent: expect.any(Function)
  });
  f.requests.handleEvent(f.event());
  await nextTick();
  expect(f.start).toHaveBeenCalledOnce();
  f.requests.dispose();
});

it("carries only the successful handoff tool's explicit writing task", async () => {
  const f = fixture();
  f.conversation.messages.value[0]!.toolCalls = [
    {
      id: "call",
      name: "open_adaptation_workspace",
      args: { writing_task: "按已确认方案写第一集，保留铜铃对白。" },
      status: "completed",
      requestedAt: "2026-11-15T00:00:00Z"
    }
  ];
  f.requests.handleEvent(f.event());
  await f.complete();
  expect(f.start).toHaveBeenCalledWith(
    "source",
    expect.objectContaining({
      writingTask: "按已确认方案写第一集，保留铜铃对白。"
    })
  );
  f.requests.dispose();
});

it.each([
  { sessionId: "other" },
  { runId: "other" },
  { toolName: "read" },
  { isError: true }
])("ignores unsuccessful or unrelated tools: %j", async (override) => {
  const f = fixture();
  f.requests.handleEvent(f.event(override));
  await f.complete();
  expect(f.start).not.toHaveBeenCalled();
  f.requests.dispose();
});

it.each(["stopped", "error"] as const)(
  "does not navigate after a %s original run",
  async (status) => {
    const f = fixture();
    f.requests.handleEvent(f.event());
    await f.complete(status);
    expect(f.start).not.toHaveBeenCalled();
    f.requests.dispose();
  }
);

it.each(["book", "session", "feature"])(
  "drops the request when the author changes %s",
  async (change) => {
    const f = fixture();
    f.requests.handleEvent(f.event());
    if (change === "book") f.bookId.value = "other";
    else if (change === "session") f.conversation.sessionId.value = "other";
    else f.bookId.value = undefined;
    await f.complete();
    f.bookId.value = "source";
    f.conversation.sessionId.value = "session";
    await nextTick();
    expect(f.start).not.toHaveBeenCalled();
    f.requests.dispose();
  }
);

it("waits for proposal review and reports a failed handoff without retrying automatically", async () => {
  const f = fixture();
  f.start.mockRejectedValueOnce(new Error("unavailable"));
  f.conversation.hasPendingEditReview.value = true;
  f.requests.handleEvent(f.event());
  await f.complete();
  expect(f.start).not.toHaveBeenCalled();
  f.conversation.hasPendingEditReview.value = false;
  await nextTick();
  await Promise.resolve();
  expect(f.warn).toHaveBeenCalledWith(
    expect.objectContaining({ message: "unavailable" })
  );
  expect(f.start).toHaveBeenCalledOnce();
  f.requests.dispose();
});

it("does not infer a handoff from plain conversation text and stops observing after disposal", async () => {
  const f = fixture();
  f.conversation.messages.value[0]!.content = "我会进入关联剧本";
  await f.complete();
  expect(f.start).not.toHaveBeenCalled();
  f.requests.dispose();
  f.requests.handleEvent(f.event());
  await nextTick();
  expect(f.start).not.toHaveBeenCalled();
});

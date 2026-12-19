// @vitest-environment deepwrite-renderer
import { afterEach, it, expect, vi } from "vitest";
import { nextTick } from "vue";
import type {
  DeskRequest,
  SystemEventEnvelope
} from "@maomaoxiezuo/contracts/renderer";
import {
  createDeferredApi,
  createEnvelope,
  eventOptions,
  runtime
} from "../composables/useAgentConversation.test-support";
import { renderBindings, activate } from "./bookBindings.test-support";
import FusionStoryBatch from "./FusionStoryBatch.vue";
import catalog from "../../../../../../resources/creative-library/ready.json";
const cleanup: Array<() => void> = [];
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
});
const excerpts = [
  "城里新挂起了灯笼。",
  "守门人收起了钥匙。",
  "老账房悄悄离开了。"
];
function mount(limit = 2, signed = true) {
  const chat = createDeferredApi();
  const listeners = new Set<(e: SystemEventEnvelope) => void>();
  chat.api.events.subscribe = (fn) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  };

  let account = "a".repeat(64),
    count = 0;
  const desk = vi.fn(async (req: DeskRequest) => {
    if (req.action === "storyNext")
      return {
        type: "storyTask",
        genre: "历史权谋",
        task: crypto.randomUUID(),
        excerpts
      };
    if (req.action !== "storySubmit") throw new Error();
    expect(req.shelfKey).toEqual(account);
    return {
      type: "ready",
      aiLimit: limit - ++count,
      catalogJson: JSON.stringify(catalog)
    };
  });
  const list = vi.fn(async () => ({
    models: [
      {
        id: "test",
        label: "test",
        managedBy: "maomao-writing",
        temperatureOptions: [0, 0.7, 1]
      }
    ],
    defaultModelId: "test"
  }));
  const api = {
    ...chat.api,
    maomaoAuth: {
      getStatus: async () => ({
        success: true,
        data: { authenticated: signed }
      })
    },
    models: { list },
    fusionLibrary: {
      listIdeas: async () => ({ shelfKey: account, ideas: [] }),
      desk
    }
  };
  const approve = vi.fn(() => false);
  vi.stubGlobal("window", { maomaoxiezuo: api, confirm: approve });
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});

  const onActive = vi.fn(),
    onUpdate = vi.fn();
  const view = renderBindings(FusionStoryBatch, {
    api,
    limit,
    version: "1.0.0",
    onActive,
    onUpdate
  });
  cleanup.push(() => view.app.unmount());
  async function waitRun(i: number) {
    await vi.waitFor(() => expect(chat.chatRuns).toHaveLength(i + 1));
    const request = chat.chatRuns[i]!;
    expect(request.task.agentId).toBe("chat-normal");
    expect(request.conversation?.history).toBeUndefined();
    expect(request.conversation?.message).not.toMatch(/书名|私有章节/);
    return request;
  }
  async function finish(i: number, reply: unknown) {
    const { sessionId } = await waitRun(i);
    const runId = `run-${i}`;
    chat.resolveAccepted(i, {
      sessionId,
      runId,
      runtime,
      acceptedAt: new Date().toISOString()
    });
    await nextTick();
    await nextTick();
    const event = createEnvelope(
      "agent.message_completed",
      {
        sessionId,
        runId,
        runtime,
        messageId: `reply-${i}`,
        role: "assistant" as const,
        content: JSON.stringify(reply)
      },
      eventOptions(sessionId, runId, `end-${i}`)
    );
    for (const fn of listeners) fn(event);
    await nextTick();
  }

  return {
    view,
    desk,
    chat,
    onUpdate,
    onActive,
    waitRun,
    finish,
    change: () => {
      account = "b".repeat(64);
    }
  };
}
it("uses isolated conversations, checks three inputs and continues after insufficient evidence", async () => {
  const ui = mount();
  const req = await ui.waitRun(0);
  for (const text of excerpts)
    expect(req.conversation?.message).toContain(text);
  expect(req.conversation?.message).not.toContain("a".repeat(64));
  await ui.finish(0, {});
  const second = await ui.waitRun(1);
  expect(second.sessionId).not.toBe(req.sessionId);
  const result = {
    story: catalog.stories[0],
    sources: excerpts.map((text) => ({ first: text, last: text }))
  };
  await ui.finish(1, result);
  await vi.waitFor(() => expect(ui.onUpdate).toHaveBeenCalledTimes(2));
  expect(ui.desk.mock.calls[1]![0]).toMatchObject({
    action: "storySubmit",
    result: null
  });
  expect(ui.desk.mock.calls[3]![0]).toMatchObject({
    action: "storySubmit",
    result
  });
  expect(ui.onActive).toHaveBeenLastCalledWith(false);
});
it("stops on an account change without submitting private output", async () => {
  const ui = mount();
  await ui.waitRun(0);
  ui.change();
  await ui.finish(0, {});
  await vi.waitFor(() => expect(ui.onActive).toHaveBeenLastCalledWith(false));
  expect(ui.desk).toHaveBeenCalledOnce();
  expect(ui.onUpdate).not.toHaveBeenCalled();
});
it("does not lease or send text while signed out or disabled", async () => {
  for (const ui of [mount(1, false), mount(0)]) {
    await nextTick();
    expect(ui.desk).not.toHaveBeenCalled();
    expect(ui.chat.chatRuns).toHaveLength(0);
  }
});
it("does not request a second group after stop", async () => {
  const ui = mount();
  await ui.waitRun(0);
  await activate(
    ui.view.nodes().find((n) => n.tag === "button" && n.text === "停止分析")!
  );
  await ui.finish(0, {});
  await vi.waitFor(() => expect(ui.onActive).toHaveBeenLastCalledWith(false));
  expect(ui.desk).toHaveBeenCalledOnce();
});

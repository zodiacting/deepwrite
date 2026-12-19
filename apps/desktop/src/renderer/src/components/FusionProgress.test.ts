// @vitest-environment deepwrite-renderer
import { afterEach, it, expect, vi } from "vitest";
import { nextTick, reactive } from "vue";
import type {
  SystemEventEnvelope,
  FusionProgressRequest,
  FusionProgress
} from "@maomaoxiezuo/contracts/renderer";
import {
  createDeferredApi,
  createEnvelope,
  eventOptions,
  runtime
} from "../composables/useAgentConversation.test-support";
import { activate, renderBindings } from "./bookBindings.test-support";
import SmartFusion from "./SmartFusion.vue";
vi.mock("./PopupSelect.vue", () => ({
  default: {
    inheritAttrs: false,
    props: { options: Array, disabled: Boolean },
    template: `<button v-for="item in options" :disabled="disabled" @click="$emit('update:modelValue',item.value)">{{item.label}}</button>`
  }
}));
const cleanup: Array<() => void> = [];
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
});
const texts = ["她把最后一张车票给了仇人。", "他当众将账本交给新娘。"];
const findings = texts.map((quote, i) => ({
  quote,
  kind: i ? "stakes" : "bond",
  focus: i ? "公开秘密迫使对手立即决断" : "让旧敌背上人情债",
  event: "一场抉择",
  appeal: "他会怎么做"
}));
const start = "开始本轮拆书",
  take = "加入这组，去选用",
  deep = "开篇 → 中段 → 结尾 → 补读";
async function mount() {
  const chat = createDeferredApi();
  const listeners = new Set<(e: SystemEventEnvelope) => void>();
  chat.api.events.subscribe = (fn) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  };
  const books = texts.map((text, i) => ({
    id: `book_${i}`,
    name: `书名${i}`,
    revision: 1,
    fingerprint: String(i).repeat(64),
    diagnostics: [{ code: "preface_detected" }],
    chapters: [
      { id: "0", title: "正文前内容", text: "前言含私有内容，不应送出" },
      { id: "1", title: "楔子", text },
      { id: "2", title: "续篇", text: `后文第${i}册还有下一段。` }
    ]
  }));
  const saved = new Map<string, FusionProgress>();
  const progress = vi.fn(async (req: FusionProgressRequest) => {
    const state =
      saved.get(req.sourceId) ??
      ({
        version: 1,
        head: null,
        completed: 0,
        findings: []
      } as FusionProgress);
    if (req.action === "append") {
      expect(state.head).toBe(req.expectedHead);
      expect(state.completed).toBe(req.ordinal);
      if (req.finding)
        state.findings.push({ ...req.finding, ordinal: req.ordinal });
      state.head = crypto.randomUUID();
      state.completed++;
      saved.set(req.sourceId, state);
    }
    return structuredClone(state);
  });
  const api = {
    ...chat.api,
    fusionLibrary: {
      listIdeas: async () => ({ shelfKey: "a".repeat(64), ideas: [] }),
      progress
    },
    longBookAnalysis: {
      chooseTexts: async () => books.map((b) => b.id),
      sources: {
        list: async () => ({ sources: [] }),
        load: async (id: string) => books.find((b) => b.id === id)
      }
    }
  };
  vi.stubGlobal("window", { maomaoxiezuo: api, confirm: () => true });
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  const settings = reactive({
    models: ["first", "saved"].map((id) => ({
      id,
      label: id,
      temperatureOptions: [0, 0.7, 1],
      thinkingLevelOptions: ["medium"]
    })),
    defaultModelId: "saved"
  });
  const view = renderBindings(SmartFusion, {
    api,
    books: [],
    settings
  });
  cleanup.push(() => view.app.unmount());
  const button = (text: string) =>
    view
      .nodes()
      .find(
        (n) =>
          n.tag === "button" &&
          (n.text === text || n.children.some((c) => c.text.trim() === text))
      )!;
  const field = (name: string) =>
    view.nodes().find((n) => n.props.name === name)!;
  async function click(text: string) {
    const n = button(text);
    expect(n, text).toBeDefined();
    expect(n.props.disabled).not.toBe(true);
    await activate(n);
    await nextTick();
  }
  async function confirm() {
    const n = field("batch-consent");
    Object.assign(n, { checked: true });
    n.dispatchEvent(new Event("change"));
    await nextTick();
  }
  async function begin() {
    await confirm();
    expect(button(start).props.disabled).toBe(false);
    void activate(button(start));
    await nextTick();
  }
  async function waitRun(i: number) {
    await vi.waitFor(() => expect(chat.chatRuns).toHaveLength(i + 1));
    const request = chat.chatRuns[i]!;
    expect(request.task.agentId).toBe("chat-normal");
    expect(request.conversation?.history).toBeUndefined();
    expect(request.conversation?.message).not.toMatch(/书名|前言含私有/);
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
  expect(button("多选 TXT（最多 5 本）")).toBeUndefined();
  await click("用自己的书");
  expect(button("让 AI 从书里找梗")).toBeUndefined();
  await click("多选 TXT（最多 5 本）");
  await click("让 AI 从书里找梗");
  await vi.waitFor(() => expect(button(start)).toBeDefined());
  return {
    view,
    settings,
    button,
    field,
    click,
    begin,
    waitRun,
    finish,
    confirm,
    chat,
    books,
    progress,
    saved
  };
}
it("requires one scoped confirmation, pauses after the in-flight page, then resumes at the next book", async () => {
  const ui = await mount();
  expect(ui.chat.chatRuns).toHaveLength(0);
  expect(ui.button(start).props.disabled).toBe(true);
  await ui.confirm();
  await ui.click(deep);
  expect(ui.button(start).props.disabled).toBe(true);
  await ui.begin();
  expect((await ui.waitRun(0)).conversation?.message).toContain(texts[0]);
  await ui.click("读完当前段暂停");
  await ui.finish(0, findings[0]);
  await vi.waitFor(() => expect(ui.button(start)?.props.disabled).toBe(true));
  expect(ui.chat.chatRuns).toHaveLength(1);
  expect(ui.saved.get("book_0")?.completed).toBe(1);
  await ui.begin();
  expect((await ui.waitRun(1)).conversation?.message).toContain(texts[1]);
  await ui.finish(1, findings[1]);
  expect((await ui.waitRun(2)).conversation?.message).toContain("后文第0册");
  await ui.click(take);
  expect(ui.button("融合成新故事").props.disabled).toBe(true);
  await ui.click("选用");
  await ui.click("锁定，必须保留");
  await ui.click("选用");
  await ui.finish(2, {});
  await ui.finish(3, {});
  await vi.waitFor(() => expect(ui.saved.get("book_1")?.completed).toBe(2));
  expect(ui.button("解锁")).toBeDefined();
  expect(ui.button("融合成新故事").props.disabled).toBe(true);
  const genre = ui.field("genre");
  genre.value = "年代文";
  genre.dispatchEvent(new Event("input"));
  await nextTick();
  expect(ui.button("融合成新故事").props.disabled).toBe(false);
  expect(ui.chat.chatRuns).toHaveLength(4);
});
it("stops at a one-request budget, does not checkpoint unsupported quotations, and does not silently retry", async () => {
  const ui = await mount();
  const budget = ui.field("budget");
  budget.value = "1";
  budget.dispatchEvent(new Event("input"));
  await nextTick();
  await ui.begin();
  await ui.finish(0, {});
  await vi.waitFor(() => expect(ui.saved.get("book_0")?.completed).toBe(1));
  await vi.waitFor(() => expect(ui.button(start)?.props.disabled).toBe(true));
  expect(ui.chat.chatRuns).toHaveLength(1);
  await ui.begin();
  await ui.finish(1, findings[0]);
  await vi.waitFor(() => expect(ui.button(start)?.props.disabled).toBe(true));
  expect(ui.saved.has("book_1")).toBe(false);
  expect(ui.chat.chatRuns).toHaveLength(2);
});
it("does not carry batch consent to a replacement model", async () => {
  const ui = await mount();
  await ui.begin();
  expect((await ui.waitRun(0)).modelId).toBe("first");
  ui.settings.models.shift();
  await ui.finish(0, findings[0]);
  await vi.waitFor(() => expect(ui.button(start)?.props.disabled).toBe(true));
  expect(ui.chat.chatRuns).toHaveLength(1);
  expect(ui.saved.size).toBe(0);
  await ui.begin();
  expect((await ui.waitRun(1)).modelId).toBe("saved");
  await ui.click("读完当前段暂停");
  await ui.finish(1, findings[0]);
});
it("blocks a revised edition before any manuscript is sent", async () => {
  const ui = await mount();
  ui.books[0]!.revision++;
  await ui.begin();
  await vi.waitFor(() => expect(ui.button(start)?.props.disabled).toBe(true));
  expect(ui.chat.chatRuns).toHaveLength(0);
  expect(ui.saved.size).toBe(0);
});
it("discards late findings after an edition changes while reading", async () => {
  const ui = await mount();
  await ui.begin();
  await ui.waitRun(0);
  ui.books[0]!.revision++;
  await ui.finish(0, findings[0]);
  await vi.waitFor(() => expect(ui.button(start)?.props.disabled).toBe(true));
  expect(ui.chat.chatRuns).toHaveLength(1);
  expect(ui.saved.size).toBe(0);
});

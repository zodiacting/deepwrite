// @vitest-environment deepwrite-renderer
import { afterEach, it, expect, vi } from "vitest";
import { nextTick } from "vue";
import type {
  DeskRequest,
  DeskQueue,
  DeskBook,
  SystemEventEnvelope
} from "@maomaoxiezuo/contracts/renderer";
import {
  createDeferredApi,
  createEnvelope,
  eventOptions,
  runtime
} from "../composables/useAgentConversation.test-support";
import { activate, renderBindings } from "./bookBindings.test-support";
import { planDesk, deskResult, suggested } from "../utils/fusionDesk";
import FusionDesk from "./FusionDesk.vue";
vi.mock("./WindowFrame.vue", () => ({
  default: { template: "<main><slot/></main>" }
}));
vi.mock("./ToastHost.vue", () => ({ default: { template: "<span/>" } }));
vi.mock("./PopupSelect.vue", () => ({ default: { template: "<span/>" } }));
vi.mock("../composables/appearanceThemeRuntime", () => ({
  applyAppearanceThemeToDocument: () => {}
}));
const cleanup: Array<() => void> = [];
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
});
const texts = ["他把最后一件雨衣递给了仇人。", "她将钥匙扔进了村口的水井。"];
const start = "开始本轮拆书";
const note = {
  kind: "bond",
  event: "让出雨衣",
  appeal: "仇人会怎么选",
  setup: "只剩一件",
  payoff: "留在雨里",
  focus: "让竞争者欠下一笔人情债",
  follow: "他何时还债？"
} as const;
function makeBook(i: number): DeskBook {
  return {
    name: `书名${i}.txt`,
    id: i.toString(16).padStart(64, "0"),
    completed: 0,
    deep: false,
    chapters: 3,
    total: 3,
    pages: [1, 2, 3].map((order) => ({
      order,
      chapter: `私有章节${order}`,
      offset: 0,
      length: [...texts[i % 2]!].length
    })),
    findings: i
      ? []
      : [
          {
            ...note,
            start: 0,
            length: [...texts[0]!].length,
            origin: "note",
            ordinal: 0,
            verdict: "pending"
          }
        ]
  };
}
async function mount(signedIn = true) {
  const chat = createDeferredApi();
  const listeners = new Set<(e: SystemEventEnvelope) => void>();
  chat.api.events.subscribe = (fn) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  };
  const q: DeskQueue = {
    version: 1,
    head: crypto.randomUUID(),
    books: [makeBook(0), makeBook(1)]
  };
  let account = "a".repeat(64),
    changed = false;
  const desk = vi.fn(async (req: DeskRequest) => {
    if (!("head" in req) && req.action !== "list")
      throw new Error("Unexpected operation");
    if (req.action !== "list") expect(req.head).toBe(q.head);
    if (req.action === "export")
      return { type: "export", name: "review-1.json", count: 1 };
    if (req.action !== "list") {
      const i = q.books.findIndex((b) => b.id === req.id),
        b = q.books[i]!;
      if (req.action === "page")
        return { type: "page", content: changed ? "新稿不可发送" : texts[i] };
      if (req.action === "append") {
        expect(req.shelfKey).toBe(account);
        expect(req.ordinal).toBe(b.completed);
        if (req.signal)
          b.findings.push({
            ...req.signal,
            origin: "model",
            ordinal: b.completed,
            verdict: "pending"
          });
        b.completed++;
      } else if (req.action === "deep") b.deep = req.enabled;
      else
        b.findings.find(
          (f) => f.ordinal === req.ordinal && f.origin === req.origin
        )!.verdict = req.verdict;
      q.head = crypto.randomUUID();
    }
    return { type: "queue", queue: structuredClone(q) };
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
  const view = renderBindings(FusionDesk, { signedIn });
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
    const n = field("desk-consent");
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
  await vi.waitFor(() => expect(button("保留待授权")).toBeDefined());
  return {
    q,
    desk,
    view,
    chat,
    approve,
    list,
    click,
    button,
    confirm,
    begin,
    finish,
    waitRun,
    swap: () => {
      account = "b".repeat(64);
    },
    change: () => {
      changed = true;
    }
  };
}
it("reads notes offline without model access, keeps privately and requires a separate export confirmation", async () => {
  const ui = await mount(false);
  expect(ui.view.nodes().find((n) => n.tag === "mark")?.text).toBe(texts[0]);
  expect(ui.button("导出私人审核单").props.disabled).toBe(true);
  await ui.click("保留待授权");
  expect(ui.q.books[0]?.completed).toBe(0);
  await ui.click("导出私人审核单");
  expect(ui.desk.mock.calls.some(([r]) => r.action === "export")).toBe(false);
  ui.approve.mockReturnValue(true);
  await ui.click("导出私人审核单");
  expect(ui.desk.mock.calls.at(-1)?.[0].action).toBe("export");
  await ui.click("加入深挖");
  await ui.click("批量拆书");
  expect(ui.button("登录后使用模型")).toBeDefined();
  expect(ui.button(start)).toBeUndefined();
  expect(ui.list).not.toHaveBeenCalled();
  expect(ui.chat.chatRuns).toHaveLength(0);
});
it("revokes consent on scope change and advances only confirmed isolated requests across a pause", async () => {
  const ui = await mount();
  await ui.click("批量拆书");
  expect(ui.button(start).props.disabled).toBe(true);
  await ui.confirm();
  await ui.click("只读已选深挖");
  await ui.click("先读开篇");
  expect(ui.button(start).props.disabled).toBe(true);
  await ui.begin();
  const first = await ui.waitRun(0);
  expect(first.conversation?.message).toContain(texts[0]);
  expect(first.conversation?.message).not.toContain(texts[1]);
  await ui.click("读完当前段暂停");
  await ui.finish(0, { ...note, quote: texts[0] });
  await vi.waitFor(() => expect(ui.button(start)?.props.disabled).toBe(true));
  expect(ui.q.books[0]?.completed).toBe(1);
  expect(ui.q.books[0]?.findings.map((f) => f.origin)).toEqual([
    "note",
    "model"
  ]);
  expect(ui.chat.chatRuns).toHaveLength(1);
  await ui.begin();
  const second = await ui.waitRun(1);
  expect(second.sessionId).not.toBe(first.sessionId);
  expect(second.conversation?.message).toContain(texts[1]);
  await ui.finish(1, {});
  await vi.waitFor(() => expect(ui.q.books[1]?.completed).toBe(1));
  expect(ui.q.books[1]?.findings).toHaveLength(0);
});
it.each(["forged quote", "changed account"])(
  "halts without checkpointing a %s",
  async (reason) => {
    const ui = await mount();
    await ui.click("批量拆书");
    await ui.begin();
    await ui.waitRun(0);
    if (reason === "changed account") ui.swap();
    await ui.finish(0, {
      ...note,
      quote: texts[reason === "changed account" ? 0 : 1]
    });
    await vi.waitFor(() => expect(ui.button(start)?.props.disabled).toBe(true));
    expect(ui.q.books[0]?.completed).toBe(0);
    expect(ui.chat.chatRuns).toHaveLength(1);
  }
);
it("verifies the second read before a paid request", async () => {
  const ui = await mount();
  await ui.click("批量拆书");
  ui.desk.mockImplementationOnce(async () => {
    ui.change();
    return { type: "page", content: texts[0] };
  });
  await ui.begin();
  await vi.waitFor(() => expect(ui.button(start)?.props.disabled).toBe(true));
  expect(ui.chat.chatRuns).toHaveLength(0);
});
it("schedules openings once and rotates only opted-in titles from the saved cursor", () => {
  const books = Array.from({ length: 45 }, (_, i) => makeBook(i));
  expect(planDesk(books, false, 50)).toHaveLength(45);
  expect(planDesk(books, false, 51)).toHaveLength(0);
  expect(planDesk(books, true, 50)).toHaveLength(0);
  const [a, b] = books as [DeskBook, DeskBook];
  a.deep = b.deep = true;
  a.completed = 1;
  expect(suggested(a)).toBe(true);
  a.findings[0]!.verdict = "reject";
  expect(suggested(a)).toBe(false);
  expect(planDesk(books, true, 5).map((s) => [s.book.id, s.ordinal])).toEqual([
    [b.id, 0],
    [a.id, 1],
    [b.id, 1],
    [a.id, 2],
    [b.id, 2]
  ]);
  const step = { book: a, ordinal: 0 };
  expect(() =>
    deskResult(
      JSON.stringify({ ...note, quote: texts[0], payoff: "" }),
      step,
      texts[0]!
    )
  ).toThrow();
});

// @vitest-environment deepwrite-renderer
import { afterEach, it, expect, vi } from "vitest";
import { nextTick } from "vue";
import type { SystemEventEnvelope } from "@maomaoxiezuo/contracts/renderer";
import {
  createDeferredApi,
  createEnvelope,
  eventOptions,
  runtime
} from "../composables/useAgentConversation.test-support";
import { activate, renderBindings } from "./bookBindings.test-support";
import { sourceShelf, sourceRoute } from "../utils/fusionCases";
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
const sentence = "大年三十，她把最后一张车票塞给了仇人。";
const other = "在订婚宴上，他却把那份账本交给新娘。";
async function mount() {
  const chat = createDeferredApi();
  let event: (e: SystemEventEnvelope) => void = () => {};
  chat.api.events.subscribe = (fn) => {
    event = fn;
    return () => {};
  };
  const shelf = { shelfKey: "a".repeat(64), ideas: [] };
  const draft = vi.fn();
  const original = {
    id: "book-a",
    name: "第一本",
    revision: 1,
    fingerprint: "a".repeat(64),
    chapters: [
      { id: "a", title: "序章", text: "不应发送的序章" },
      { id: "b", title: "出站", text: sentence }
    ]
  };
  const load = vi.fn(async () => original);
  const chooseSource = vi.fn(async () => original);
  const item = {
    id: "case-a",
    workId: "work-a",
    title: "孤岛余钟",
    author: "测试笔名",
    genre: "悬疑",
    chapter: "河岸",
    start: 8,
    excerpt: "⚓最后一班船在风浪中缓缓靠岸。码头上竟然站着两个船长。",
    quote: "码头上竟然站着两个船长。",
    event: "真假船长",
    appeal: "谁会留下",
    setup: "只许一人掌舵",
    payoff: "发现替身",
    focus: "让两人同时为一份特殊身份付出代价"
  };
  const catalog = { schemaVersion: 1, version: "1.0.0", cases: [item] };
  const getOfficialCases = vi.fn(async () => catalog);
  const listSaved = vi.fn(async () => ({
    sources: [{ id: original.id, name: original.name, chapterCount: 2 }]
  }));
  const api = {
    ...chat.api,
    fusionLibrary: {
      getOfficialCases,
      listIdeas: async () => ({ ...shelf }),
      progress: async () => ({ completed: 0, findings: [] })
    },
    longBookAnalysis: {
      chooseSource,
      sources: {
        list: listSaved,
        load
      }
    }
  };
  vi.stubGlobal("window", { maomaoxiezuo: api, confirm: () => true });
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  const view = renderBindings(SmartFusion, {
    books: [],
    api,
    onIncubate: draft,
    settings: {
      models: [{ id: "test", label: "test", temperatureOptions: [0, 0.7, 1] }],
      defaultModelId: "test"
    }
  });
  cleanup.push(() => view.app.unmount());
  const button = (s: string) =>
    view.nodes().find((n) => n.tag === "button" && n.text === s)!;
  const field = (s: string) => view.nodes().find((n) => n.props.name === s)!;
  async function click(label: string) {
    const n = button(label);
    expect(n, label).toBeDefined();
    expect(n.props.disabled, label).not.toBe(true);
    await activate(n);
    await nextTick();
  }
  async function input(name: string, value: string) {
    const n = field(name);
    n.value = value;
    n.dispatchEvent(new Event("input"));
    await nextTick();
  }
  async function consent() {
    const n = field("consent");
    Object.assign(n, { checked: true });
    n.dispatchEvent(new Event("change"));
    await nextTick();
  }
  async function complete(action: string, response: unknown) {
    const i = chat.chatRuns.length;
    return answer(i, response, click(action));
  }
  async function completeRaw(action: string, content: string) {
    const i = chat.chatRuns.length;
    return answer(i, content, click(action), true);
  }
  async function answer(
    i: number,
    response: unknown,
    sending = Promise.resolve(),
    raw = false
  ) {
    await vi.waitFor(() => expect(chat.chatRuns).toHaveLength(i + 1));
    const request = chat.chatRuns[i]!;
    const { sessionId } = request,
      runId = `test-${i}`;
    expect(request.task.agentId).toBe("chat-normal");
    expect(request.conversation?.history).toBeUndefined();
    chat.resolveAccepted(i, {
      sessionId,
      runId,
      runtime,
      acceptedAt: new Date().toISOString()
    });
    await sending;
    event(
      createEnvelope(
        "agent.message_completed",
        {
          sessionId,
          runId,
          runtime,
          messageId: `r-${i}`,
          role: "assistant" as const,
          content: raw ? String(response) : JSON.stringify(response)
        },
        eventOptions(sessionId, runId, `end-${i}`)
      )
    );
    await nextTick();
    await nextTick();
    return request.conversation?.message;
  }
  await nextTick();
  async function pick(title = sourceShelf.cases[0]!.title) {
    const book = view
      .nodes()
      .find((n) => n.props["aria-label"] === `选《${title}》`)!;
    expect(book).toBeDefined();
    await activate(book);
    await nextTick();
  }
  return {
    listSaved,
    pick,
    button,
    catalog,
    item,
    getOfficialCases,
    click,
    input,
    field,
    complete,
    completeRaw,
    answer,
    consent,
    chat,
    load,
    draft,
    chooseSource,
    shelf,
    original,
    view
  };
}
const extract = "发送选段并提炼";
const mix = "融合成新故事";
const continuity = {
  anchor: "厂里只给正式工发统一尺码的工装，改衣成了家属的活计",
  gain: "师傅愿意代她递进修申请",
  change: "师姐开始把自己接不完的单子分给她",
  uses: [
    {
      item: 1,
      stage: "first",
      scene: "挣出学费",
      affects: 2,
      turn: "用学费换到进修机会",
      effect: "抓住了进厂的机会"
    },
    {
      item: 2,
      stage: "next",
      scene: "用学费换到进修机会",
      affects: 1,
      turn: "和师姐合办工坊",
      effect: "合伙人愿意一起出资"
    }
  ],
  promise: "看她靠手艺争回主动权",
  relationships: "师傅想留她，师姐也要出师",
  conflict: "分工不分成",
  first: "挣出学费",
  next: "用学费换到进修机会",
  later: "和师姐合办工坊"
};
it("opens on a single book choice and preserves filters and edits without reading private books", async () => {
  const ui = await mount();
  const books = () =>
    ui.view
      .nodes()
      .filter(
        (n) =>
          n.tag === "button" && String(n.props["aria-label"]).startsWith("选《")
      );
  expect(books()).toHaveLength(45);
  expect(ui.view.nodes().some((n) => n.tag === "nav")).toBe(false);
  for (const label of [
    "主书编排",
    "原书选材",
    "用这本做主书",
    "让 AI 从书里找梗",
    "导入 TXT",
    "写成长篇方案 · 1 次",
    "查看选材并融合"
  ])
    expect(ui.button(label)).toBeUndefined();
  await ui.input("start-search", "没这本小说");
  expect(books()).toHaveLength(0);
  await ui.click("清除筛选");
  expect(books()).toHaveLength(45);
  await ui.input("start-search", "八零 猎户");
  expect(books()).toHaveLength(1);
  const chosen = sourceShelf.cases.find((c) => c.title.startsWith("八零猎户"))!;
  await ui.pick(chosen.title);
  expect(ui.field("lead-keep").value).toBe("");
  expect(ui.button("写成长篇方案 · 1 次").props.disabled).toBe(false);
  await ui.input("arc-note", "换成兄妹一起收山货");
  await ui.click("返回选书");
  expect(books()).toHaveLength(1);
  await ui.pick(chosen.title);
  expect(ui.field("arc-note").value).toBe("换成兄妹一起收山货");
  expect(ui.chat.chatRuns).toHaveLength(0);
  expect(ui.listSaved).not.toHaveBeenCalled();
  expect(ui.getOfficialCases).not.toHaveBeenCalled();
});
it("returns to multi-book picks when opening a lead there and only loads personal sources on demand", async () => {
  const ui = await mount();
  await ui.click("从多本书挑梗");
  await ui.click("按本书选材");
  await ui.click("用这本做主书");
  await ui.click("返回挑梗");
  expect(ui.button("取消本书组合")).toBeDefined();
  expect(ui.listSaved).not.toHaveBeenCalled();
  await ui.click("用自己的书");
  await vi.waitFor(() => expect(ui.listSaved).toHaveBeenCalledOnce());
  expect(ui.button("让 AI 从书里找梗")).toBeUndefined();
  await ui.click("导入 TXT");
  expect(ui.button("让 AI 从书里找梗")).toBeDefined();
  await ui.click("让 AI 从书里找梗");
  await ui.click("返回我的书");
  const reads = ui.listSaved.mock.calls.length;
  await ui.click("返回选书");
  await ui.click("用自己的书");
  expect(ui.listSaved).toHaveBeenCalledTimes(reads);
  expect(ui.button("2 · 出站")).toBeDefined();
  expect(ui.chat.chatRuns).toHaveLength(0);
});
it("reads imported chapter, requires consent per cut, blends with a manual second source, hands off only the original pitch", async () => {
  const ui = await mount();
  await ui.click("用自己的书");
  await ui.click("导入 TXT");
  expect(ui.chooseSource).toHaveBeenCalledWith("txt");
  expect(ui.button(extract).props.disabled).toBe(true);
  await ui.input("manual-focus", "这条只属于序章");
  await ui.consent();
  await ui.click("2 · 出站");
  expect(ui.field("manual-focus").props.value).not.toBe("这条只属于序章");
  expect(ui.button(extract).props.disabled).toBe(true);
  expect(ui.chat.chatRuns).toHaveLength(0);
  await ui.consent();
  const note = {
    quote: "她把最后一张车票塞给了仇人。",
    event: "送票",
    appeal: "想知道对方会不会报恩",
    focus: "用稀缺机会替对手解围"
  };
  const prompt = await ui.complete(extract, note);
  expect(prompt).toContain(sentence);
  expect(prompt).not.toMatch(/序章|第一本/);
  await ui.click("选用");
  await ui.click("锁定，必须保留");
  expect(ui.button(mix).props.disabled).toBe(true);
  await ui.click("用自己的书");
  await ui.click("粘贴片段");
  await ui.input("source-title", "第二本");
  await ui.input("source-heading", "宴会");
  await ui.input("source-text", other);
  await ui.click("加入参考书");
  await ui.input("manual-focus", "用众人见证迫使交易兑现");
  await ui.click("手动记下看点");
  await ui.click("选用");
  const result = {
    ...continuity,
    title: "我把名额让给竞争对手",
    genre: "年代文",
    synopsis: "家属院里只剩一个返城名额。",
    hook: "表决公开",
    blend: "让渡和见证同时发生"
  };
  await ui.input("genre", result.genre);
  const message = await ui.complete(mix, result);
  expect(message).toContain(note.focus);
  expect(message).toContain("用众人见证");
  expect(message).not.toMatch(/第一本|第二本|送票|报恩|账本|车票/);
  expect(ui.chat.chatRuns[0]?.sessionId).not.toBe(
    ui.chat.chatRuns[1]?.sessionId
  );
  expect(ui.draft).not.toHaveBeenCalled();
  await ui.click("带到创意孵化器，保存后验书 →");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledTimes(1));
  expect(ui.draft).toHaveBeenCalledWith({
    title: result.title,
    genre: result.genre,
    hook: result.hook,
    synopsis: result.synopsis,
    conflict: result.conflict,
    relationships: result.relationships,
    arc: expect.stringContaining(result.later),
    elements: expect.stringContaining("【锁定】")
  });
  expect(JSON.stringify(ui.draft.mock.calls)).not.toMatch(
    /书名|车票|账本|订婚宴|送票|报恩/
  );
});
it("keeps hallucinations out of the basket and fails closed on source edits or account switches", async () => {
  const ui = await mount();
  await ui.click("用自己的书");
  await vi.waitFor(() => expect(ui.button("第一本")).toBeDefined());
  await ui.click("第一本");
  await vi.waitFor(() => expect(ui.button("2 · 出站")).toBeDefined());
  await ui.click("2 · 出站");
  await ui.consent();
  await ui.complete(extract, {
    quote: "从未在章节出现过的原句",
    event: "事件",
    appeal: "心动",
    focus: "换位"
  });
  expect(ui.button("查看已选的梗（0）")).toBeUndefined();
  expect(ui.button(extract).props.disabled).toBe(true);
  ui.original.revision = 2;
  await ui.consent();
  await ui.click(extract);
  expect(ui.chat.chatRuns.length).toBe(1);
  ui.original.revision = 1;
  ui.shelf.shelfKey = "b".repeat(64);
  await ui.consent();
  await ui.click(extract);
  expect(ui.chat.chatRuns.length).toBe(1);
});

const curated = "官方精选案例";
const addCase = "加入看点，稍后选用";
const handoff = "带到创意孵化器，保存后验书 →";
async function mixedBasket() {
  const ui = await mount();
  await ui.click("用自己的书");
  expect(ui.getOfficialCases).not.toHaveBeenCalled();
  await ui.click("导入 TXT");
  await ui.click("2 · 出站");
  await ui.consent();
  await ui.click(curated);
  await vi.waitFor(() => expect(ui.button(addCase)).toBeDefined());
  expect(ui.button(extract)).toBeUndefined();
  expect(ui.view.nodes().find((n) => n.tag === "mark")?.text).toBe(
    ui.item.quote
  );
  await ui.click(addCase);
  expect(ui.button("选用")).toBeDefined();
  await ui.click("选用");
  expect(ui.button(mix).props.disabled).toBe(true);
  await ui.click("用自己的书");
  expect(ui.button(extract).props.disabled).toBe(true);
  await ui.input("manual-focus", "让弱者主动出让生存机会");
  await ui.click("手动记下看点");
  await ui.click("选用");
  await ui.input("genre", "年代文");
  expect(ui.button(mix).props.disabled).toBe(false);
  return ui;
}
it("mixes a curated case with a private source, validates again on handoff and never sends evidence", async () => {
  const ui = await mixedBasket();
  const message = await ui.complete(mix, {
    ...continuity,
    title: "被抢走的工号",
    genre: "年代文",
    synopsis: "新来的两个徒工都领到同一把钥匙。",
    hook: "把饭碗先让出去",
    blend: "用让步逼出冒名的人"
  });
  expect(message).toContain(ui.item.focus);
  expect(message).toContain("让弱者主动出让生存机会");
  expect(message).not.toMatch(
    /孤岛余钟|测试笔名|河岸|船长|谁会留下|掌舵|替身|车票|第一本/
  );
  expect(ui.getOfficialCases.mock.calls).toEqual([[], []]);
  ui.catalog.cases = [];
  await ui.click(handoff);
  expect(ui.draft).not.toHaveBeenCalled();
  expect(ui.getOfficialCases.mock.calls).toEqual([[], [], []]);
});
it("stops before the model on changed edition, evidence edits or withdrawal", async () => {
  const ui = await mixedBasket();
  ui.catalog.version = "1.0.1";
  await ui.click(mix);
  ui.catalog.version = "1.0.0";
  ui.item.start++;
  await ui.click(mix);
  ui.catalog.cases = [];
  await ui.click(mix);
  expect(ui.chat.chatRuns).toHaveLength(0);
  expect(ui.getOfficialCases).toHaveBeenCalledTimes(4);
});
it("keeps personal books usable offline and never treats two passages of one work as two books", async () => {
  const ui = await mount();
  await ui.click("用自己的书");
  ui.getOfficialCases.mockRejectedValueOnce(new Error("offline"));
  await ui.click(curated);
  await ui.click("导入 TXT");
  expect(ui.chooseSource).toHaveBeenCalledWith("txt");
  ui.catalog.cases.push({
    ...ui.item,
    id: "case-b",
    genre: "续章",
    chapter: "山中",
    excerpt: "两人商量一起进山找人。",
    quote: "两人商量一起进山找人。",
    focus: "共同目标让对手合作"
  });
  await ui.click("检查更新");
  await vi.waitFor(() => expect(ui.button(addCase)).toBeDefined());
  await ui.click(addCase);
  await ui.click("选用");
  await ui.click("用自己的书");
  await ui.click(curated);
  expect(ui.button("已加入看点").props.disabled).toBe(true);
  await ui.click("续章 · 孤岛余钟");
  await ui.click(addCase);
  await ui.click("选用");
  expect(ui.button(mix).props.disabled).toBe(true);
});
it("shares the five-book allowance across case and personal sources and frees it on removal", async () => {
  const ui = await mount();
  await ui.click("用自己的书");
  await ui.click(curated);
  await vi.waitFor(() => expect(ui.button(addCase)).toBeDefined());
  await ui.click(addCase);
  await ui.click("用自己的书");
  for (const num of [1, 2, 3, 4]) {
    await ui.click("粘贴片段");
    await ui.input("source-title", `小说${num}`);
    await ui.input("source-heading", "第一章");
    await ui.input("source-text", `${other}${num}`);
    await ui.click("加入参考书");
  }
  expect(ui.button("导入 TXT").props.disabled).toBe(true);
  await ui.click("查看已选的梗（1）");
  await ui.click("删除看点");
  await ui.click("用自己的书");
  expect(ui.button("导入 TXT").props.disabled).toBe(false);
});
it("does not count a copied case excerpt as a second novel when the quote selection differs", async () => {
  const ui = await mount();
  await ui.click("用自己的书");
  await ui.click(curated);
  await vi.waitFor(() => expect(ui.button(addCase)).toBeDefined());
  await ui.click(addCase);
  await ui.click("选用");
  await ui.click("用自己的书");
  await ui.click("粘贴片段");
  await ui.input("source-title", "不同的文件名");
  await ui.input("source-heading", "番外");
  await ui.input("source-text", "另一段前文。" + ui.item.excerpt);
  await ui.click("加入参考书");
  await ui.input("manual-focus", "最后一刻出现的悬念");
  await ui.click("手动记下看点");
  await ui.click("选用");
  expect(ui.button(mix).props.disabled).toBe(true);
  expect(ui.chat.chatRuns).toHaveLength(0);
});

it("starts on real works, selects across chapters, omits evidence and invalidates the old result on replacement", async () => {
  const ui = await mount();
  await ui.click("从多本书挑梗");
  await ui.click("全部单条");
  const [a, b, , c] = sourceShelf.cases;
  expect(ui.button("用这个故事创作")).toBeUndefined();
  expect(ui.button("查看选材并融合").props.disabled).toBe(true);
  await ui.click("选用这条");
  await ui.click("选用这条");
  await ui.click("查看选材并融合");
  expect(ui.button(mix).props.disabled).toBe(true);
  await ui.click("从多本书挑梗");
  await ui.input("source-search", c!.title);
  await ui.click("选用这条");
  await ui.click("查看选材并融合");
  const result = {
    ...continuity,
    first: "系统提前三十年派单，让她找回一卷旧胶片",
    next: "她用玉佩复制残片，放出另一版结局",
    later: "她为剧本谈下分成，给剧团租到新剧场。她把系统派的寻人单改成招募演员",
    uses: [
      {
        item: 1,
        stage: "first",
        scene: "系统提前三十年派单",
        affects: 3,
        turn: "她用玉佩复制残片",
        effect: "拿到寻找胶片的线索"
      },
      {
        item: 2,
        stage: "later",
        scene: "她为剧本谈下分成",
        affects: 1,
        turn: "她把系统派的寻人单改成招募演员",
        effect: "给剧团租到新剧场"
      },
      {
        item: 3,
        stage: "next",
        scene: "她用玉佩复制残片",
        affects: 2,
        turn: "她为剧本谈下分成",
        effect: "看见另一个结局"
      }
    ],
    title: "未写的明天",
    genre: "悬疑",
    synopsis: "系统让她用玉佩救回了那份遗失的剧本。",
    hook: "买错了一张票",
    blend: "一张票连接了选择"
  };
  await ui.input("genre", result.genre);
  const message = await ui.complete(mix, result);
  for (const entry of [a!, b!, c!]) {
    expect(message).toContain(entry.focus);
    for (const text of [entry.title, entry.event, entry.quote])
      expect(message).not.toContain(text);
  }
  expect(ui.button("带到创意孵化器，保存后验书 →")).toBeDefined();
  expect(ui.view.nodes().some((n) => n.text?.includes("逐条看"))).toBe(true);
  expect(
    JSON.parse(message!.split("\n").at(-1)!).ingredients.map(
      (r: { keep: string[] }) => r.keep
    )
  ).toEqual([
    ["系统", "提前三十年"],
    ["剧本", "分成"],
    ["玉佩", "复制"]
  ]);
  await ui.click("从多本书挑梗");
  await ui.click("取消选用");
  await ui.input("source-search", sourceShelf.cases[4]!.chapter);
  await ui.click("选用这条");
  await ui.click("查看选材并融合");
  expect(ui.button("带到创意孵化器，保存后验书 →")).toBeUndefined();
  await ui.click("带选材去孵化器");
  expect(ui.draft.mock.calls[0]![0].elements).toContain(a!.focus);
  expect(ui.draft.mock.calls[0]![0].elements).toContain(
    sourceShelf.cases[4]!.focus
  );
  expect(ui.draft.mock.calls[0]![0].elements).not.toContain(c!.focus);
  expect(ui.getOfficialCases).not.toHaveBeenCalled();
  expect(ui.load).not.toHaveBeenCalled();
});

it("sends only explicitly selected shelf passages including both sides of a linked reading", async () => {
  const ui = await mount();
  await ui.click("从多本书挑梗");
  await ui.click("全部单条");
  const linked = sourceShelf.cases.find((c) => c.origin?.echo)!;
  const prior = sourceShelf.cases.find(
    (c) => c.id === linked.origin!.echo!.prior
  )!;
  const otherBook = sourceShelf.cases.find((c) => c.workId !== linked.workId)!;
  await ui.input("source-search", linked.quote);
  await ui.click("选用这条");
  await ui.input("source-search", otherBook.quote);
  await ui.click("选用这条");
  await ui.click("查看选材并融合");
  await ui.input("genre", "古言");
  const opt = ui.field("shelf-evidence");
  expect(Reflect.get(opt, "checked")).not.toBe(true);
  Object.assign(opt, { checked: true });
  opt.dispatchEvent(new Event("change"));
  await nextTick();
  const message = await ui.complete(mix, {
    ...continuity,
    title: "百两渡船",
    genre: "古言",
    synopsis: "她向水匪买下一步官阶",
    hook: "渡钱先交给债主",
    blend: "债主变成证人"
  });
  const payload = JSON.parse(message!.split("\n").at(-1)!);
  expect(
    payload.ingredients.map((r: { passages: string[] }) => r.passages)
  ).toEqual([[prior.quote, linked.quote], [otherBook.quote]]);
  expect(message).not.toContain(linked.title);
  expect(message).not.toContain(linked.id);
  await ui.click("从多本书挑梗");
  await ui.click("查看选材并融合");
  expect(Reflect.get(ui.field("shelf-evidence"), "checked")).not.toBe(true);
});

it("finds a new timing without claiming source evidence, and picks the named details on the shelf", async () => {
  const ui = await mount();
  await ui.click("从多本书挑梗");
  await ui.click("可选具体设定");
  await ui.input("source-search", "迟到三十年的系统");
  const action = () =>
    ui.view
      .nodes()
      .find(
        (n) =>
          n.tag === "button" &&
          String(n.props["aria-label"]).startsWith("选「系统、迟到三十年」 · ")
      );
  await ui.click("后段");
  expect(action()).toBeUndefined();
  await ui.click("前段");
  expect(action()).toBeDefined();
  await activate(action()!);
  await nextTick();
  await ui.input("source-search", "提前三十年的系统");
  await ui.click("清除筛选");
  await ui.input("source-search", "废料、利润");
  await ui.click("废料、利润");
  await ui.click("查看选材并融合");
  await ui.input("genre", "年代文");
  expect(ui.field("keep-terms").value).toBe("系统、迟到三十年");
  await ui.click("带选材去孵化器");
  const text = ui.draft.mock.calls[0]![0].elements;
  expect(text).toContain("系统迟到三十年");
  expect(text).toContain("废料、利润");
  expect(text).toContain("脱粒机");
  expect(text).not.toMatch(/提前三十年|三十四年|解石台|陈远/);
  expect(ui.chat.chatRuns).toHaveLength(0);
  expect(ui.listSaved).not.toHaveBeenCalled();
});

it("mixes two real groups with a single pick without adding or sending a whole-book profile", async () => {
  const ui = await mount();
  const a = sourceShelf.cases[0]!;
  const b = sourceShelf.cases.find((c) => c.workId !== a.workId)!;
  const first = sourceRoute(a.workId)!.episodes.find((e) => e.to === 66)!;
  const second = sourceRoute(b.workId)!.episodes.find((e) => e.people)!;
  async function pickGroup(label: string, action: string) {
    const button = ui.view
      .nodes()
      .find(
        (n) =>
          n.tag === "button" && n.props["aria-label"] === `${action} · ${label}`
      )!;
    expect(button.props.disabled).not.toBe(true);
    await activate(button);
    await nextTick();
  }
  await ui.click("从多本书挑梗");
  await ui.input("source-search", first.steps[1]!.quote);
  await pickGroup(first.label, "只借写法");
  expect(ui.button("按本书选材")).toBeDefined();
  await ui.input("source-search", b.title);
  await ui.click("人物关系");
  await pickGroup(second.label, "选这组戏");
  await ui.click("全部单条");
  await ui.input("source-search", a.quote);
  await ui.click("选用这条");
  await ui.click("查看选材并融合");
  await ui.input("genre", "年代文");
  expect(ui.chat.chatRuns).toHaveLength(0);
  const original = ui.field("highlight").value;
  await ui.click("工钱");
  const concrete = ui.field("highlight").value;
  expect(concrete).toContain("工钱");
  expect(concrete).not.toBe(original);
  await ui.click("只借写法");
  expect(ui.field("highlight").value).toBe(original);
  await ui.input("highlight", "拿我的工钱替女儿换台缝纫机");
  await ui.click("工钱");
  expect(ui.field("highlight").value).toBe("拿我的工钱替女儿换台缝纫机");
  await ui.click("只借写法");
  expect(ui.field("highlight").value).toBe("拿我的工钱替女儿换台缝纫机");
  await ui.input("highlight", original);
  const message = await ui.complete(mix, { question: "谁先出工钱？" });
  const data = JSON.parse(message!.split("\n").at(-1)!);
  expect(data.ingredients.map((x: { sample: string }) => x.sample)).toEqual([
    "sequence",
    "thread",
    "point"
  ]);
  for (const s of [...first.steps, ...second.steps]) {
    expect(message).toContain(s.act);
    expect(message).not.toContain(s.quote);
  }
  expect(ui.getOfficialCases).not.toHaveBeenCalled();
  expect(ui.listSaved).not.toHaveBeenCalled();
});

it("uses a primary source for mixed books, accepts a genre override, and carries the role and arc forward", async () => {
  const ui = await mount();
  await ui.click("从多本书挑梗");
  const [a, , , b] = sourceShelf.cases;
  await ui.click("按本书选材");
  await ui.input("source-search", b!.title);
  await ui.click("按本书选材");
  await ui.click("查看选材并融合");
  expect(ui.button(mix).props.disabled).toBe(true);
  await ui.click(b!.title);
  await ui.input("genre", "年代文");
  await ui.click("成长与事业");
  await ui.click("成长 · 技艺精进");
  const result = {
    ...continuity,
    first: "系统提前三十年送来裁剪课，她缝出了样衣",
    next: "她把修仙手艺拍成番剧，换来进修名额",
    later: "她把系统课程改成剧组实训",
    uses: [
      {
        ...continuity.uses[0],
        scene: "系统提前三十年送来裁剪课",
        turn: "她把修仙手艺拍成番剧"
      },
      {
        ...continuity.uses[1],
        scene: "她把修仙手艺拍成番剧",
        turn: "她把系统课程改成剧组实训"
      }
    ],
    title: "小镇学徒",
    synopsis: "家属院里的缝纫铺靠系统学会了修仙的本事",
    hook: "学做工装",
    genre: "年代文",
    blend: "看点一学艺，看点二合伙"
  };
  const message = await ui.complete(mix, result);
  const data = JSON.parse(message!.split("\n").at(-1)!);
  expect(data.genre).toBe("年代文");
  expect(data.drive).toContain("技艺精进");
  expect(data.ingredients[0].role).toBe("成长与事业");
  expect(data.ingredients[1].primary).toBe(true);
  expect(message).not.toContain(a!.title);
  expect(message).not.toContain(b!.quote);
  await ui.click(handoff);
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledTimes(1));
  const seed = ui.draft.mock.calls[0]![0];
  expect(seed.elements).toContain("主书");
  expect(seed.elements).toContain(result.blend);
  expect(seed.arc).toContain(result.first);
  expect(seed.arc).toContain("技艺精进");
  expect(seed.arc).toContain(result.uses[1]!.effect);
  await ui.input("genre", "历史权谋");
  expect(ui.button(handoff)).toBeUndefined();
});

it("shows a single-event pitch for review without a retry, then hands off a new serial only on request", async () => {
  const ui = await mount();
  await ui.click("从多本书挑梗");
  const first = sourceShelf.cases[0]!;
  const second = sourceShelf.cases.find(
    (c) => c.genre === first.genre && c.workId !== first.workId
  )!;
  await ui.click("按本书选材");
  await ui.input("source-search", second.title);
  await ui.click("按本书选材");
  await ui.click("查看选材并融合");
  const genre = "年代文";
  const pitch = {
    ...continuity,
    uses: continuity.uses.map((u) => ({ ...u, stage: "first" })),
    title: "九零年，一封寻人信",
    genre,
    synopsis: "她收到未来的信，调查师姐失踪的真相。",
    hook: "在厂里收信",
    blend: "手艺与人情"
  };
  const message = await ui.complete(mix, pitch);
  const payload = JSON.parse(message!.split("\n").at(-1)!);
  expect(payload.genre).toBe(genre);
  expect(
    payload.ingredients.every((item: object) => !("passages" in item))
  ).toBe(true);
  expect(ui.view.nodes().some((n) => n.text?.includes("仅供对照"))).toBe(true);
  expect(ui.view.nodes().some((n) => n.text?.includes(pitch.title))).toBe(true);
  expect(ui.chat.chatRuns).toHaveLength(1);
  expect(ui.button(handoff)).toBeUndefined();
  expect(ui.draft).not.toHaveBeenCalled();
  await ui.input("direction", "学手艺，帮家里过上好日子");
  await ui.complete(mix, {
    ...pitch,
    first: "系统提前三十年给她结算，靠改工装挣出学费",
    next: continuity.next + "，她帮离婚的猎户做防水衣",
    later: "和师姐合办工坊，系统结算变成入股本钱",
    uses: [
      {
        ...continuity.uses[0],
        scene: "系统提前三十年给她结算",
        turn: "她帮离婚的猎户做防水衣"
      },
      {
        ...continuity.uses[1],
        scene: "她帮离婚的猎户做防水衣",
        turn: "系统结算变成入股本钱"
      }
    ],
    title: "九零年，我给全厂改工装",
    synopsis: "系统认错了年份。她改完自己的工装，隔壁猎户也来敲门了。",
    hook: "一条改短的裤子换回两张布样"
  });
  await ui.click(handoff);
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledTimes(1));
  expect(ui.chat.chatRuns).toHaveLength(2);
  expect(ui.draft).toHaveBeenCalledTimes(1);
  const draft = ui.draft.mock.calls[0]![0];
  expect(draft.genre).toBe(genre);
  expect(draft.relationships).toBe(continuity.relationships);
  expect(draft.conflict).toContain(continuity.conflict);
  for (const key of [
    "promise",
    "anchor",
    "first",
    "gain",
    "next",
    "change",
    "later"
  ] as const)
    expect(draft.arc).toContain(continuity[key]);
  expect(JSON.stringify(draft)).not.toContain(first.quote);
});

it("checks the actual device, blocks a missing pick, then accepts the author's edited direction", async () => {
  const ui = await mount();
  await ui.click("从多本书挑梗");
  await ui.click("按本书选材");
  await ui.input("source-search", "八零猎户");
  await ui.click("按本书选材");
  await ui.click("查看选材并融合");
  const story = {
    ...continuity,
    title: "乡里裁缝",
    genre: "年代文",
    synopsis: "猎户送来第一单",
    hook: "她开了缝纫铺",
    blend: "系统提前三十年派了单",
    next: "她给离婚的猎户改衣裳",
    later: "她把系统学徒名额让给了猎户",
    uses: [
      { ...continuity.uses[0], turn: "她给离婚的猎户改衣裳" },
      {
        ...continuity.uses[1],
        scene: "她给离婚的猎户改衣裳",
        turn: "她把系统学徒名额让给了猎户"
      }
    ]
  };
  const request = await ui.complete(mix, story);
  expect(request).toContain('"keep":["系统","提前三十年"]');
  expect(ui.button(handoff)).toBeUndefined();
  expect(
    ui.view
      .nodes()
      .some((n) => n.text?.includes("对应片段里没找到：系统、提前三十年"))
  ).toBe(true);
  expect(ui.chat.chatRuns).toHaveLength(1);
  await ui.input("keep-terms", "系统、迟到三十年");
  const scene = "迟到三十年的系统还让她考学徒";
  const second = await ui.complete(mix, {
    ...story,
    first: scene + "，她拿旧考卷教徒弟",
    hook: scene,
    blend: "把旧考卷做成新样衣",
    uses: [{ ...story.uses[0], scene }, story.uses[1]]
  });
  expect(second).toContain('"keep":["系统","迟到三十年"]');
  expect(second).not.toContain("提前三十年");
  await ui.click(handoff);
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledTimes(1));
  expect(ui.draft.mock.calls[0]![0].elements).toContain(
    "【必现：系统、迟到三十年】"
  );
  expect(ui.draft.mock.calls[0]![0].arc).toContain(scene);
  await ui.input("keep-terms", "");
  expect(ui.button(handoff)).toBeUndefined();
});

it("removes each pick in a fresh read; revises only on request and never sends a rejected candidate to planning", async () => {
  const ui = await mixedBasket();
  const pitch = {
    ...continuity,
    title: "工号",
    genre: "年代文",
    synopsis: "她替人做工装",
    hook: "学手艺",
    blend: "未公开的解释"
  };
  const has = (text: string) =>
    ui.view.nodes().some((n) => n.text?.includes(text));
  await ui.complete(mix, {
    ...pitch,
    next: pitch.next + "，师姐却离开了县城",
    uses: [{ ...pitch.uses[0], turn: "并不存在的后续原句" }, pitch.uses[1]]
  });
  expect(ui.button(handoff)).toBeUndefined();
  expect(ui.button("抽梗试验")).toBeUndefined();
  expect(has("缺少后果")).toBe(true);
  const retry = "针对断点重融";
  await ui.complete(retry, pitch);
  expect(ui.button(handoff)).toBeDefined();
  expect(ui.chat.chatRuns).toHaveLength(2);
  const cuts = [
    {
      item: 2,
      verdict: "same",
      quote: pitch.later,
      instead: "师姐本来就有意让她合伙"
    },
    { item: 1, verdict: "breaks", quote: pitch.next, instead: "她没有本钱进修" }
  ];
  const prompt = await ui.complete("抽梗试验", { cuts });
  const data = JSON.parse(prompt!.split("\n").at(-1)!);
  expect(Object.keys(data).sort()).toEqual(["first", "later", "next", "picks"]);
  expect(data.picks).toHaveLength(2);
  for (const hidden of [
    pitch.blend,
    pitch.gain,
    pitch.uses[0]!.effect,
    ui.item.title,
    ui.item.quote,
    sentence,
    pitch.genre
  ])
    expect(prompt).not.toContain(hidden);
  expect(has("拿掉也能照走")).toBe(true);
  expect(ui.chat.chatRuns).toHaveLength(3);
  await ui.complete("再做一次抽梗试验", { cuts: [cuts[0]] });
  expect(has("试验回复缺项")).toBe(true);
  expect(has("拿掉也能照走")).toBe(true);
  const revise = await ui.complete(retry, { ...pitch, uses: [] });
  expect(has("已保留当前版本")).toBe(true);
  expect(JSON.parse(revise!.split("\n").at(-1)!).weak).toEqual([2]);
  expect(revise).not.toContain(cuts[0]!.instead);
  expect(ui.button(handoff)).toBeDefined();
  expect(JSON.parse(revise!.split("\n").at(-1)!).questioned).toEqual([
    { item: 2, quote: pitch.later }
  ]);
  await ui.complete(retry, {
    ...pitch,
    title: "只改书名",
    later: pitch.later + "。"
  });
  expect(has("后两场戏没有实际文字变化")).toBe(true);
  expect(has("只改书名")).toBe(false);
  const edited = {
    ...pitch,
    title: "新工号",
    later: "她凭借进修资格和师姐合办工坊"
  };
  await ui.complete(retry, edited);
  expect(has(edited.title)).toBe(true);
  expect(ui.button(retry)).toBeUndefined();
  expect(has(cuts[0]!.instead)).toBe(false);
  expect(new Set(ui.chat.chatRuns.map((r) => r.sessionId)).size).toBe(7);
  await ui.click(handoff);
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledTimes(1));
  const draft = ui.draft.mock.calls[0]![0];
  expect(draft.arc).toContain("→ #2");
  expect(draft.arc).toContain("若抽掉看点 1（假设）");
  expect(JSON.stringify(draft)).not.toContain(cuts[0]!.instead);
});

it("checks source version before testing a cut and drops stale reports on edits", async () => {
  const ui = await mixedBasket();
  const pitch = {
    ...continuity,
    title: "工号",
    genre: "年代文",
    synopsis: "她替人做工装",
    hook: "学手艺",
    blend: "手艺与人情"
  };
  await ui.complete(mix, pitch);
  ui.catalog.version = "2.0.0";
  await ui.click("抽梗试验");
  expect(ui.chat.chatRuns).toHaveLength(1);
  await ui.input("direction", "学艺");
  expect(ui.button("抽梗试验")).toBeUndefined();
});

const compare = "三路比选 · 最多 2 次";
const routes = [
  {
    path: "contrast",
    premise: "老师傅给小学徒当帮工",
    first: continuity.first,
    next: continuity.next,
    later: continuity.later,
    moves: ["把上学机会给了师姐", "进修过后交换师徒身份"]
  },
  {
    path: "desire",
    premise: "在家里也能挣现钱",
    first: "她靠改衣攒下布票",
    next: "她拿布票换缝纫机",
    later: "她带孩子们去赶集",
    moves: ["用工号换回家自由", "学会裁衣后自己做生意"]
  },
  {
    path: "mutation",
    premise: "一人进修全厂得益",
    first: "她接下没人愿做的夜班",
    next: "她组建厂里的扫盲班",
    later: "她代表女工争取带薪培训",
    moves: ["她让出白班名额", "两班共用一个工号"]
  }
];
function expanded(i: number) {
  const { first, next, later } = routes[i]!;
  return {
    ...continuity,
    title: "试读稿" + i,
    genre: "年代文",
    synopsis: "一起做工",
    hook: "两个人，一个饭碗",
    blend: "主动争取",
    first,
    next,
    later,
    uses: [
      { ...continuity.uses[0], scene: first, turn: next },
      { ...continuity.uses[1], scene: next, turn: later }
    ]
  };
}
async function beginComparison(ui: Awaited<ReturnType<typeof mixedBasket>>) {
  const prompt = await ui.complete(compare, { routes });
  expect(prompt).toContain("contrast");
  await vi.waitFor(() => expect(ui.chat.chatRuns).toHaveLength(2));
  const second = ui.chat.chatRuns[1]!;
  expect(second.sessionId).not.toBe(ui.chat.chatRuns[0]!.sessionId);
  const message = second.conversation!.message;
  for (const privateText of [
    '"path"',
    '"contrast"',
    sentence,
    ui.item.quote,
    ui.item.title
  ])
    expect(message).not.toContain(privateText);
  const { candidates } = JSON.parse(message.split("\n").at(-1)!);
  const winner = candidates.find(
    (c: { first: string }) => c.first === continuity.first
  ).id;
  const vote = (quote: string, why: string) => ({ pick: winner, quote, why });
  return {
    winner,
    votes: {
      click: vote(continuity.first, "第一笔钱靠自己挣"),
      stay: vote(continuity.next, "把所得换成手艺"),
      series: vote(continuity.later, "从拜师变成合伙")
    },
    risks: candidates.map((c: { premise: string }) => c.premise + "需要铺垫"),
    story: expanded(0)
  };
}
it("compares once, lets the author develop a single alternative, then restores the first without reusing reports or spending again", async () => {
  const ui = await mixedBasket();
  const ranked = await beginComparison(ui);
  await ui.answer(1, ranked);
  const alt = "展开欲望型 · 1 次";
  await vi.waitFor(() => expect(ui.button(alt)?.props.disabled).toBe(false));
  expect(ui.chat.chatRuns).toHaveLength(2);
  expect(ui.button(handoff)).toBeDefined();
  await ui.complete("抽梗试验", {
    cuts: [
      {
        item: 1,
        verdict: "breaks",
        quote: continuity.next,
        instead: "缺少了学费"
      },
      {
        item: 2,
        verdict: "same",
        quote: continuity.later,
        instead: "师姐本来就能合伙"
      }
    ]
  });
  expect(ui.button("再做一次抽梗试验")).toBeDefined();
  const message = await ui.complete(alt, expanded(1));
  expect(message).toContain(routes[1]!.premise);
  for (const text of [
    routes[0]!.premise,
    routes[2]!.premise,
    "师姐本来就能合伙",
    '"votes"'
  ])
    expect(message).not.toContain(text);
  const back = "切回反差型 · 不调用模型";
  await vi.waitFor(() => expect(ui.button(back)).toBeDefined());
  expect(ui.button("再做一次抽梗试验")).toBeUndefined();
  await ui.click(back);
  expect(ui.chat.chatRuns).toHaveLength(4);
  await ui.click(handoff);
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledOnce());
  const seed = ui.draft.mock.calls[0]![0];
  expect(seed.title).toBe("试读稿0");
  expect(JSON.stringify(seed)).not.toMatch(/布票|师姐本来|需要铺垫/);
});
it("retains routes after an inconsistent judgment; manual development cannot swap in a different pitch", async () => {
  const ui = await mixedBasket();
  const ranked = await beginComparison(ui);
  await ui.answer(1, { ...ranked, winner: 0 });
  const retry = "用这三条重新比选 · 1 次";
  await vi.waitFor(() => expect(ui.button(retry)?.props.disabled).toBe(false));
  expect(ui.button(handoff)).toBeUndefined();
  expect(ui.chat.chatRuns).toHaveLength(2);
  await ui.complete("展开变异型 · 1 次", expanded(1));
  await vi.waitFor(() => expect(ui.button(retry)?.props.disabled).toBe(false));
  expect(ui.button(handoff)).toBeUndefined();
  await ui.complete("展开欲望型 · 1 次", expanded(1));
  await vi.waitFor(() => expect(ui.button(handoff)).toBeDefined());
  await ui.input("direction", "另写一个故事");
  expect(ui.button(retry)).toBeUndefined();
  expect(ui.button(handoff)).toBeUndefined();
});
it("does not spend on judging invalid or withdrawn routes, or turn a single response into a contest", async () => {
  const ui = await mixedBasket();
  for (const data of [
    expanded(0),
    { routes: routes.slice(0, 2) },
    { question: "要保留什么身份？" }
  ]) {
    await ui.complete(compare, data);
    await vi.waitFor(() =>
      expect(ui.button(compare)?.props.disabled).toBe(false)
    );
    expect(ui.button(handoff)).toBeUndefined();
  }
  expect(ui.chat.chatRuns).toHaveLength(3);
  const sent = ui.click(compare);
  await vi.waitFor(() => expect(ui.chat.chatRuns).toHaveLength(4));
  ui.shelf.shelfKey = "b".repeat(64);
  await ui.answer(3, { routes }, sent);
  await vi.waitFor(() =>
    expect(ui.button(compare)?.props.disabled).toBe(false)
  );
  expect(ui.chat.chatRuns).toHaveLength(4);
});

it("cancels before acceptance without starting the second paid call", async () => {
  const ui = await mixedBasket();
  await ui.click(compare);
  await vi.waitFor(() => expect(ui.chat.chatRuns).toHaveLength(1));
  await ui.click("停止试推");
  const sessionId = ui.chat.chatRuns[0]!.sessionId;
  ui.chat.resolveAccepted(0, {
    sessionId,
    runId: "run-stop",
    runtime,
    acceptedAt: new Date().toISOString()
  });
  await vi.waitFor(() => expect(ui.chat.aborts).toHaveLength(1));
  expect(ui.chat.aborts[0]!.sessionId).toBe(sessionId);
  expect(ui.button(compare)?.props.disabled).toBe(false);
  expect(ui.chat.chatRuns).toHaveLength(1);
});

it("shows three whole-book choices, updates the plan locally, and carries the chosen scope into the incubator", async () => {
  const ui = await mount();
  await ui.pick();
  const modes = () =>
    ui.view.nodes().filter((n) => n.props.name === "lineup-mode");
  expect(modes()).toHaveLength(3);
  expect(modes().map((n) => n.props.checked)).toEqual([false, true, false]);
  expect(ui.field("arc-gain")).toBeDefined();
  await activate(modes()[0]!, "onChange");
  await nextTick();
  expect(ui.field("arc-gain")).toBeUndefined();
  await activate(modes()[2]!, "onChange");
  await nextTick();
  expect(ui.field("arc-gain")).toBeDefined();
  await ui.click("带编排去孵化器");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledOnce());
  expect(ui.draft.mock.calls[0]![0].elements).toContain("#8 保留经典场面");
  expect(ui.chat.chatRuns).toHaveLength(0);
});
it("opens one lead book without basket picks, transfers local changes and refuses a changed account", async () => {
  const ui = await mount();
  await ui.pick();
  expect(ui.field("lead-keep").value).toBe("");
  const lock = ui.field("lock-gift");
  Object.assign(lock, { checked: true });
  lock.dispatchEvent(new Event("change"));
  await nextTick();
  await ui.input("setting-gift", "一套迟到的系统");
  await ui.input("lead-keep", "系统、迟到三十年");
  await ui.input("arc-note", "靠给街坊缝补贴家用");
  await ui.click("下移");
  await ui.click("返回选书");
  await ui.click(`继续上次的方案 · 参考《${sourceShelf.cases[0]!.title}》`);
  await ui.click("带编排去孵化器");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledTimes(1));
  const seed = ui.draft.mock.calls[0]![0];
  expect(seed.elements).toContain("系统、迟到三十年");
  expect(seed.elements).toContain("给街坊缝补");
  expect(seed.elements).toContain("一套迟到的系统");
  expect(seed.elements).not.toContain("提前三十年");
  expect(seed.arc).toContain("先补足");
  expect(seed.genre).toBe("年代文");
  expect(ui.chat.chatRuns).toHaveLength(0);
  ui.shelf.shelfKey = "b".repeat(64);
  await ui.click("带编排去孵化器");
  await vi.waitFor(() =>
    expect(ui.button("写成长篇方案 · 1 次")?.props.disabled).toBe(false)
  );
  await ui.click("写成长篇方案 · 1 次");
  await vi.waitFor(() =>
    expect(ui.button("写成长篇方案 · 1 次")?.props.disabled).toBe(false)
  );
  expect(ui.draft).toHaveBeenCalledTimes(1);
  expect(ui.chat.chatRuns).toHaveLength(0);
});
function leadStory() {
  return {
    title: "一家人的裁缝铺",
    genre: "年代文",
    hook: "系统迟到三十年才肯派活。",
    synopsis: "第一单做给女儿。",
    next: "娘俩接下校服订单。",
    units: Array.from({ length: 14 }, (_, i) => ({
      n: i + 1,
      setup: "家人围坐算账",
      scene: [
        "迟到三十年的系统让她找回第一件试做的小棉袄。",
        "她拿边角布拼了书包去赶集。",
        "她把铺子开到了女工下夜班必经的小桥旁。",
        "妹妹拿一盒纽扣换来了师傅的旧账本。",
        "系统迟到三十年，通知她当年的裁缝比赛改了地点，她这回带着闺女一起去。",
        "爹挑着两袋米偷偷给学徒家里送去。",
        "几家服装店按销货件数分账，头一单先给了娘。",
        "她请老对手来挑样衣，对方留下了订金。",
        "大姐推着车去镇上买了两匹蓝布。",
        "她把样衣穿在自家小子身上去赶集。",
        "几个老师傅提着尺子守在学校门口。",
        "她们把旧工装拆开做成帆布书包。",
        "老娘领着徒弟去分店试机子。",
        "天一亮，舅舅送来一车上好棉布。"
      ][i],
      payoff: "邻居带人来订衣服"
    }))
  };
}
it("shows a readable recovery preview and offers a user-triggered repair", async () => {
  const ui = await mount();
  await ui.pick();
  const raw = '{"title":"可见标题","genre":"年代文","hook":"可见开场",';
  const copied = vi.fn(async () => {});
  vi.stubGlobal("navigator", { clipboard: { writeText: copied } });
  await ui.completeRaw("写成长篇方案 · 1 次", raw);
  await vi.waitFor(() =>
    expect(
      ui.view.nodes().some((n) => n.text === "生成结果预览（未写入）")
    ).toBe(true)
  );
  const preview = ui.view
    .nodes()
    .find((n) => n.props.class === "lu-recovery-text");
  expect(preview?.text).toContain("书名\n可见标题");
  expect(preview?.text).not.toBe(raw);
  expect(ui.chat.chatRuns).toHaveLength(1);
  expect(ui.draft).not.toHaveBeenCalled();
  await ui.click("复制可读结果");
  expect(copied).toHaveBeenCalledWith(preview?.text);
  await ui.complete("整理为可用方案 · 1 次", leadStory());
  await vi.waitFor(() => expect(ui.button("带方案去孵化器")).toBeDefined());
  expect(ui.chat.chatRuns).toHaveLength(2);
});

it("shows a parsed story with a field mismatch as readable text but never transfers it", async () => {
  const ui = await mount();
  await ui.pick();
  const response = { ...leadStory(), genre: "悬疑" };
  await ui.complete("写成长篇方案 · 1 次", response);
  await vi.waitFor(() =>
    expect(
      ui.view.nodes().some((n) => n.text === "生成结果预览（未写入）")
    ).toBe(true)
  );
  const preview = ui.view
    .nodes()
    .find((n) => n.props.class === "lu-recovery-text")!;
  expect(preview.text).toContain(response.title);
  expect(preview.text).toContain("第 14 段");
  expect(preview.text).toContain(response.units[0]!.scene);
  expect(preview.text).not.toContain('"genre"');
  expect(ui.button("用这版开新书")).toBeUndefined();
  expect(ui.chat.chatRuns).toHaveLength(1);
  expect(ui.draft).not.toHaveBeenCalled();
});

it("does not cancel a fusion request at the former three-minute cutoff", async () => {
  const ui = await mount();
  await ui.pick();
  const response = leadStory();
  await ui.click("写成长篇方案 · 1 次");
  await vi.waitFor(() => expect(ui.chat.chatRuns).toHaveLength(1));
  vi.useFakeTimers();
  try {
    await vi.advanceTimersByTimeAsync(180_001);
    expect(ui.chat.aborts).toHaveLength(0);
    await ui.answer(0, response);
    expect(ui.chat.aborts).toHaveLength(0);
  } finally {
    vi.useRealTimers();
  }
  await vi.waitFor(() => expect(ui.button("带方案去孵化器")).toBeDefined());
  expect(ui.chat.chatRuns).toHaveLength(1);
});

it("writes from a main book, keeps borrowed tactics and resumes the right workflow without losing a result", async () => {
  const ui = await mount();
  const title = sourceShelf.cases[0]!.title;
  await ui.click("用这本写开头");
  expect(ui.chat.chatRuns).toHaveLength(0);
  await ui.click("借另一本书的招");
  await ui.click("在这一步用这招");
  await ui.input("lead-direction", "母女俩先做一笔裁缝生意");
  await ui.input("lead-keep", "系统、迟到三十年");
  const raw = leadStory();
  raw.units = raw.units.slice(0, 9);
  const msg = await ui.complete("生成开头和前期方案 · 1 次", raw);
  await vi.waitFor(() => expect(ui.button("带方案去孵化器")).toBeDefined());
  expect(msg).toContain("母女俩先做");
  expect(msg).not.toContain("提前三十年");
  expect(msg).toContain('"borrowed":true');
  expect(msg).not.toContain(title);
  expect(
    ui.view
      .nodes()
      .filter((n) => n.tag === "p")
      .map((n) => n.text)
  ).toEqual(
    expect.arrayContaining([
      raw.units[0]!.scene,
      raw.units[0]!.payoff,
      raw.units[1]!.scene,
      raw.next
    ])
  );
  await ui.click("用这版开新书");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledOnce());
  expect(ui.draft).toHaveBeenCalledWith(
    expect.objectContaining({
      title: raw.title,
      hook: raw.hook,
      arc: expect.stringContaining(raw.next)
    }),
    1
  );
  expect(JSON.stringify(ui.draft.mock.calls[0])).not.toContain(title);
  ui.draft.mockClear();
  await ui.click("撤下这招");
  expect(ui.button("用这版开新书")).toBeUndefined();
  expect(ui.button("带第 1 版去孵化器")).toBeDefined();
  await ui.click("返回选书");
  await ui.pick(title);
  expect(ui.field("lead-direction").value).toBe("");
  await ui.click("返回选书");
  await ui.click("用这本写开头");
  await ui.click("返回选书");
  await ui.click(`继续上次的方案 · 参考《${title}》`);
  expect(ui.field("lead-direction").value).toContain("母女俩先做");
  await ui.click("带第 1 版去孵化器");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledOnce());
  expect(ui.draft.mock.calls[0]![0].title).toBe(raw.title);
  expect(ui.chat.chatRuns).toHaveLength(1);
});
it("keeps separate verified versions, including local repairs, through edits and failed rewrites", async () => {
  const ui = await mount();
  await ui.pick();
  await ui.input("lead-keep", "系统、迟到三十年");
  const raw = leadStory();
  const message = await ui.complete("写成长篇方案 · 1 次", raw);
  await vi.waitFor(() => expect(ui.button("带方案去孵化器")).toBeDefined());
  expect(message).not.toContain("提前三十年");
  expect(message).not.toContain("人在八零");
  expect(message).not.toContain("老年逆袭系统加载");
  expect(ui.chat.chatRuns).toHaveLength(1);
  await ui.input("arc-keep", "月饼");
  expect(ui.button("带第 1 版去孵化器")?.props.disabled).toBe(false);
  expect(ui.view.nodes().some((n) => n.text === raw.title)).toBe(true);
  await ui.complete("按新编排写一版 · 1 次", raw);
  await vi.waitFor(() =>
    expect(ui.button("去修改草稿")?.props.disabled).toBe(false)
  );
  expect(ui.button("带方案去孵化器")).toBeUndefined();
  expect(ui.button("带编排去孵化器")).toBeUndefined();
  expect(
    ui.view.nodes().some((n) => n.text.includes("第 1 段：请把「月饼」"))
  ).toBe(true);
  await ui.click("去修改草稿");
  const change = "迟到三十年的系统派下新活，她拿月饼换回了旧剪刀。";
  await ui.input("story-scene-1", change);
  expect(ui.button("带方案去孵化器")?.props.disabled).toBe(false);
  await ui.input("story-payoff-1", sourceShelf.cases[0]!.quote);
  expect(ui.button("带方案去孵化器")).toBeUndefined();
  await ui.input("story-payoff-1", "她攒下了第一匹布。");
  await ui.click("带方案去孵化器");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledTimes(1));
  expect(ui.draft.mock.calls[0]![0].arc).toContain(change);
  expect(ui.chat.chatRuns).toHaveLength(2);
  await ui.complete("再写一版 · 1 次", { ...raw, units: [] });
  await vi.waitFor(() =>
    expect(ui.button("带方案去孵化器")?.props.disabled).toBe(false)
  );
  expect(ui.field("story-scene-1").value).toBe(change);
  await ui.complete("再写一版 · 1 次", raw);
  const version = (n: number) => `第 ${n} 版 · 跟着主角成长`;
  await vi.waitFor(() => expect(ui.button(version(3))).toBeDefined());
  expect(ui.button("带方案去孵化器")).toBeUndefined();
  await ui.click(version(2));
  expect(ui.button("带方案去孵化器")?.props.disabled).toBe(false);
  expect(ui.view.nodes().some((n) => n.text === change)).toBe(true);
  await ui.input("lead-keep", "另一个设定");
  await ui.click(version(3));
  expect(ui.button("去修改草稿")).toBeDefined();
  await ui.click(version(1));
  expect(ui.button("带第 1 版去孵化器")?.props.disabled).toBe(false);
  await ui.click(version(2));
  expect(ui.field("lead-keep").value).toBe("另一个设定");
  expect(ui.view.nodes().some((n) => n.text === change)).toBe(true);
  await ui.click("带第 2 版去孵化器");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledTimes(2));
  const selected = ui.draft.mock.calls[1]![0];
  expect(selected.arc).toContain(change);
  expect(selected.elements).toContain("迟到三十年");
  expect(selected.elements).not.toContain("另一个设定");
  expect(ui.chat.chatRuns).toHaveLength(4);
});

it("binds a draft to its original arcs across mode switches, deletions, different books and restores", async () => {
  const ui = await mount();
  await ui.pick();
  const raw = leadStory();
  await ui.input("arc-note", "先给妹妹缝衣裳");
  await ui.complete("写成长篇方案 · 1 次", raw);
  await vi.waitFor(() => expect(ui.button("带方案去孵化器")).toBeDefined());
  const modes = () =>
    ui.view.nodes().filter((n) => n.props.name === "lineup-mode");
  await activate(modes()[2]!, "onChange");
  await nextTick();
  expect(ui.button("带第 1 版去孵化器")).toBeDefined();
  await ui.click("下移");
  await ui.click("删除");
  expect(ui.view.nodes().filter((n) => n.props["data-story-arc"])).toHaveLength(
    14
  );
  await ui.input("arc-note", "只属于新编排");
  await ui.click("只带新编排去孵化器");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledOnce());
  expect(ui.draft.mock.calls[0]![0].elements).toContain("只属于新编排");
  expect(ui.draft.mock.calls[0]![0].elements).toContain("保留经典场面");
  expect(ui.draft.mock.calls[0]![0].arc).not.toContain(raw.units[0]!.scene);
  await ui.click("返回选书");
  await ui.pick("随母改嫁，继女当家");
  expect(ui.view.nodes().some((n) => n.text === raw.title)).toBe(false);
  await ui.input("arc-note", "独立编排");
  await ui.click("返回选书");
  await ui.pick();
  expect(modes()[2]?.props.checked).toBe(true);
  expect(ui.view.nodes().some((n) => n.text === raw.title)).toBe(true);
  await ui.click("带第 1 版去孵化器");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledTimes(2));
  const saved = ui.draft.mock.calls[1]![0];
  expect(saved.elements).toContain("先给妹妹缝衣裳");
  expect(saved.elements).not.toContain("只属于新编排");
  expect(saved.arc).toContain(raw.units[13]!.scene);
  expect(saved.elements).toContain("#14 跟着主角成长");
  const confirm = vi
    .spyOn(window, "confirm")
    .mockReturnValueOnce(false)
    .mockReturnValue(true);
  await ui.click("用第 1 版的编排");
  expect(modes()[2]?.props.checked).toBe(true);
  await ui.click("用第 1 版的编排");
  expect(modes()[1]?.props.checked).toBe(true);
  expect(ui.field("arc-note").value).toBe("先给妹妹缝衣裳");
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(ui.button("带方案去孵化器")).toBeDefined();
  await ui.input("arc-note", "另一个改动");
  await ui.click("返回选书");
  await ui.pick("随母改嫁，继女当家");
  expect(ui.field("arc-note").value).toBe("独立编排");
  await ui.click("返回选书");
  await ui.pick();
  ui.shelf.shelfKey = "b".repeat(64);
  await ui.click("带第 1 版去孵化器");
  await vi.waitFor(() =>
    expect(ui.button("带第 1 版去孵化器")?.props.disabled).toBe(false)
  );
  expect(ui.draft).toHaveBeenCalledTimes(2);
  expect(ui.chat.chatRuns).toHaveLength(1);
});

it("retains the previous draft when a new request stops or the next settings are incomplete", async () => {
  const ui = await mount();
  await ui.pick();
  const raw = leadStory();
  await ui.complete("写成长篇方案 · 1 次", raw);
  await vi.waitFor(() => expect(ui.button("再写一版 · 1 次")).toBeDefined());
  await ui.click("再写一版 · 1 次");
  await vi.waitFor(() => expect(ui.chat.chatRuns).toHaveLength(2));
  await ui.click("停止");
  await ui.answer(1, { ...raw, title: "被取消的稿子" });
  await vi.waitFor(() =>
    expect(ui.button("带方案去孵化器")?.props.disabled).toBe(false)
  );
  // The minimal host dispatches v-model separately from the @input handler.
  await activate(ui.field("setting-gift"), "onInput");
  await ui.input("setting-gift", "");
  expect(ui.button("按新编排写一版 · 1 次").props.disabled).toBe(true);
  expect(ui.button("只带新编排去孵化器").props.disabled).toBe(true);
  await ui.click("带第 1 版去孵化器");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledOnce());
  expect(ui.draft.mock.calls[0]![0].title).toBe(raw.title);
  expect(ui.chat.chatRuns).toHaveLength(2);
});

it("cancels a lead request before acceptance and never transfers its late result", async () => {
  const ui = await mount();
  await ui.pick();
  await ui.click("写成长篇方案 · 1 次");
  await vi.waitFor(() => expect(ui.chat.chatRuns).toHaveLength(1));
  await ui.click("停止");
  const { sessionId } = ui.chat.chatRuns[0]!;
  ui.chat.resolveAccepted(0, {
    sessionId,
    runId: "stop-lead",
    runtime,
    acceptedAt: new Date().toISOString()
  });
  await vi.waitFor(() => expect(ui.chat.aborts).toHaveLength(1));
  expect(ui.button("带方案去孵化器")).toBeUndefined();
  expect(ui.draft).not.toHaveBeenCalled();
});

it("shows the actual source scope and names missing fields only when action is needed", async () => {
  const ui = await mount();
  await ui.pick();
  const write = "写成长篇方案 · 1 次";
  const loop = ui.field("lead-loop").value;
  expect(
    ui.view.nodes().some((n) => n.text.includes("85 个章段，精选 16 处"))
  ).toBe(true);
  expect(ui.button("看还没选的 2 处")).toBeDefined();
  expect(ui.field("setting-gift").props.required).toBe(false);
  expect(ui.field("setting-gift").props.placeholder).toContain("迟到三十年");
  expect(ui.button(write).props.disabled).toBe(false);
  await ui.input("lead-loop", "  ");
  expect(ui.button("补填「反复上演的情节」")).toBeDefined();
  expect(ui.button(write).props.disabled).toBe(true);
  await ui.click("恢复原书写法");
  expect(ui.field("lead-loop").value).toBe(loop);
  await activate(ui.field("setting-gift"), "onInput");
  await ui.input("setting-gift", " ");
  expect(ui.field("setting-gift").props.required).toBe(true);
  expect(ui.button("补填「金手指 / 专长」或取消勾选")).toBeDefined();
  const lock = ui.field("lock-gift");
  Object.assign(lock, { checked: false });
  lock.dispatchEvent(new Event("change"));
  await nextTick();
  expect(ui.button(write).props.disabled).toBe(false);
  expect(ui.chat.chatRuns).toHaveLength(0);
});
it("does not accept an unusably short pasted excerpt, counts codepoints and keeps manual notes optional", async () => {
  const ui = await mount();
  await ui.click("用自己的书");
  await ui.click("粘贴片段");
  await ui.input("source-title", "一张借据");
  await ui.input("source-heading", "第一章");
  await ui.input("source-text", "  123456🌳  ");
  expect(ui.button("加入参考书").props.disabled).toBe(true);
  await ui.input("source-text", "123456🌳8");
  await ui.click("加入参考书");
  expect(ui.button("手动记下看点").props.disabled).toBe(true);
  expect(ui.field("manual-focus").props.placeholder).toContain("例：");
  expect(ui.chat.chatRuns).toHaveLength(0);
});
it("shows genre and focus requirements based on the selected material, not on empty optional inputs", async () => {
  const ui = await mount();
  await ui.click("从多本书挑梗");
  await ui.click("按本书选材");
  await ui.input("source-search", "状元是买");
  await ui.click("按本书选材");
  await ui.click("查看选材并融合");
  expect(ui.field("genre").props.required).toBe(true);
  expect(ui.button(mix).props.disabled).toBe(true);
  await ui.input("genre", "其他");
  expect(ui.button("请写具体题材，不要填「其他」")).toBeDefined();
  await ui.input("genre", "历史权谋");
  expect(ui.button(mix).props.disabled).toBe(false);
  const focus = ui.field("highlight").value;
  await ui.input("highlight", " ");
  expect(ui.button("补填看点 1，或取消选用")).toBeDefined();
  expect(ui.button(mix).props.disabled).toBe(true);
  await ui.input("highlight", focus);
  expect(ui.button(mix).props.disabled).toBe(false);
  expect(ui.chat.chatRuns).toHaveLength(0);
});
it("previews and applies a two-book opening without spending a call and hands the actual selected version to the new book", async () => {
  const ui = await mount();
  await ui.click("用这本写开头");
  await ui.click("用这两招");
  await ui.click("撤回这两招");
  await ui.input("lead-keep", "系统、迟到三十年");
  await ui.click("用这两招");
  expect(ui.chat.chatRuns).toHaveLength(0);
  const raw = leadStory();
  raw.units = raw.units.slice(0, 9);
  raw.units[1]!.scene = "她宁可少分两斤油，也要把脚踏机搬回小屋";
  raw.units[1]!.payoff = "女儿踩着脚踏机缝完第一只帆布包";
  raw.units[2]!.scene = "她拎着女儿缝的帆布包找隔壁老裁缝借柜台";
  raw.units[2]!.payoff = "老裁缝掏出钥匙，把铺子交给娘俩看半天";
  const msg = await ui.complete("生成开头和前期方案 · 1 次", raw);
  await vi.waitFor(() => expect(ui.button("用这版开新书")).toBeDefined());
  expect(msg?.match(/"borrowed":true/g)).toHaveLength(2);
  expect(msg).toContain("半袋粮");
  expect(msg).toContain("半扇门板");
  expect(msg).not.toContain("周海生");
  expect(msg).not.toContain("赶海：");
  expect(ui.view.nodes().some((n) => n.text === "两招在新书里怎么接？")).toBe(
    true
  );
  await ui.click("用这版开新书");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledOnce());
  const seed = ui.draft.mock.calls[0]![0];
  expect(seed.arc).toContain(raw.units[1]!.payoff);
  expect(seed.arc).toContain(raw.units[2]!.scene);
  expect(seed.elements).toContain("迟到三十年");
  expect(seed.elements).not.toContain("半扇门板");
  await ui.click("撤回这两招");
  expect(ui.button("带第 1 版去孵化器")).toBeDefined();
  expect(ui.chat.chatRuns).toHaveLength(1);
});
it("keeps the chosen opening through a same-turn sample, a failed retry and a separate opt-in take", async () => {
  const ui = await mount();
  await ui.click("用这本写开头");
  const story = leadStory();
  story.units = story.units.slice(0, 9);
  const after = "她把袖子翻给孩子看。里面一寸一寸，缝的全是她闺女的名字。";
  const other =
    "闺女没接那件棉袄，指了指箱底。\n“娘，底下那件是你给自己做的。”";
  const message = await ui.complete("生成开头和前期方案 · 1 次", {
    ...story,
    after
  });
  const shows = (s: string) =>
    ui.view.nodes().some((n) => n.text === story.hook + "\n\n" + s);
  await vi.waitFor(() => expect(shows(after)).toBe(true));
  expect(message).toContain('"after"');
  expect(ui.chat.chatRuns).toHaveLength(1);
  const retry = "换种写法 · 1 次";
  const request = await ui.complete(retry, { after: story.hook });
  await vi.waitFor(() => expect(ui.button(retry)?.props.disabled).toBe(false));
  expect(shows(after)).toBe(true);
  expect(request).toContain(story.hook);
  expect(request).toContain(story.units[0]!.scene);
  for (const skip of [
    after,
    story.next,
    story.units.at(-1)!.scene!,
    sourceShelf.cases[0]!.title
  ])
    expect(request).not.toContain(skip);
  await ui.complete(retry, {
    after: other,
    title: "不要换成我",
    hook: "伪造开头"
  });
  await vi.waitFor(() => expect(shows(other)).toBe(true));
  await ui.click("第 1 版 · 新书开头和前期");
  expect(shows(after)).toBe(true);
  expect(shows(other)).toBe(false);
  await ui.click("第 2 版 · 新书开头和前期");
  await ui.click("用这版开新书");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledOnce());
  expect(ui.draft.mock.calls[0]![0]).toMatchObject({
    title: story.title,
    hook: story.hook + "\n\n" + other
  });
  expect(ui.chat.chatRuns).toHaveLength(3);
});
it("can resume a legacy opening; never forks after stop or a board change", async () => {
  const ui = await mount();
  await ui.click("用这本写开头");
  const story = leadStory();
  story.units = story.units.slice(0, 9);
  await ui.complete("生成开头和前期方案 · 1 次", story);
  const action = "接着试写第一场 · 1 次";
  await vi.waitFor(() => expect(ui.button(action)).toBeDefined());
  const after = "她又摸了一回口袋，里头多出张洗得发白的量衣单。";
  await ui.click(action);
  await vi.waitFor(() => expect(ui.chat.chatRuns).toHaveLength(2));
  await ui.click("停止");
  await ui.answer(1, { after });
  await vi.waitFor(() => expect(ui.button(action)?.props.disabled).toBe(false));
  expect(ui.button("第 2 版 · 新书开头和前期")).toBeUndefined();
  await ui.input("lead-direction", "重新起一个书名");
  expect(ui.button(action)).toBeUndefined();
  await ui.input("lead-direction", "");
  await ui.complete(action, { after });
  await vi.waitFor(() =>
    expect(ui.button("第 2 版 · 新书开头和前期")).toBeDefined()
  );
});

it("previews an optional story idea, applies it independently, and shows the actual action before creating a book", async () => {
  const ui = await mount();
  await ui.click("用这本写开头");
  await ui.click("用这两招");
  await ui.click("提前三十年的系统");
  expect(ui.button("撤下这个梗")).toBeUndefined();
  await ui.click("迟到三十年的系统");
  await ui.click("用这个梗");
  await ui.click("撤下这个梗");
  await ui.click("先替一家人办粮本");
  await ui.click("用这个梗");
  expect(ui.chat.chatRuns).toHaveLength(0);
  expect(ui.button("撤回这两招")).toBeDefined();
  expect(ui.field("lead-keep").value).toBe("");
  const raw = leadStory();
  raw.units = raw.units.slice(0, 9);
  raw.units[0]!.scene = "母亲把粮本放在柜台上，让女儿看清少了哪一口人的份额。";
  const msg = await ui.complete("生成开头和前期方案 · 1 次", raw);
  await vi.waitFor(() => expect(ui.button("用这版开新书")).toBeDefined());
  expect(msg).toContain('"keep":["粮本"]');
  expect(msg).not.toContain("迟到三十年");
  expect(msg?.match(/"borrowed":true/g)).toHaveLength(2);
  for (const sentence of [
    raw.units[0]!.scene,
    raw.units[0]!.payoff,
    raw.units[1]!.scene
  ])
    expect(
      ui.view.nodes().some((n) => n.tag === "p" && n.text === sentence)
    ).toBe(true);
  await ui.click("用这版开新书");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledOnce());
  const seed = ui.draft.mock.calls[0]![0];
  expect(seed.elements).toContain("粮本");
  expect(seed.arc).toContain(raw.units[0]!.scene);
  expect(seed.elements).not.toContain("舍掉一桩好差事");
  expect(ui.chat.chatRuns).toHaveLength(1);
});
it("can fix the opening and the following choice with one send, compare the original, and start the book without outlining", async () => {
  const ui = await mount();
  await ui.click("用这本写开头");
  await ui.click("迟到三十年的系统");
  await ui.click("用这个梗");
  const story = leadStory();
  story.units = story.units.slice(0, 9);
  story.hook = "娘，你就让我试这一次吧。";
  story.units[0]!.scene = "她把最好的绸子叠起来垫在熨斗下面。";
  const old = "窗外有人敲了敲玻璃，送布的人到了。";
  await ui.complete("生成开头和前期方案 · 1 次", { ...story, after: old });
  const show = "换个开场，接回后文",
    send = "另写开场和下一步 · 1 次";
  await vi.waitFor(() => expect(ui.button(show)).toBeDefined());
  await ui.click(show);
  expect(ui.field("rewrite-note").value).toBe("");
  await ui.click("收起改写");
  await ui.click("让这个梗改变开场和下一步");
  expect(ui.field("rewrite-note").value).toContain("迟到三十年");
  expect(ui.chat.chatRuns).toHaveLength(1);
  const reply = {
    genre: story.genre,
    hook: "“娘，您认不认我这个徒弟？”",
    synopsis: "退休裁缝从女儿手里挣到第一笔学徒费。",
    after:
      "迟到三十年的系统这一回没再催。女儿接了她的针，转头给她数了三张布票。",
    units: [
      {
        n: 1,
        setup: "学徒证上少个签名",
        scene: "迟到三十年的系统催交针线活，她请女儿验了自己的绣样。",
        payoff: "女儿让出三张布票，领她进了车间。"
      },
      {
        n: 2,
        setup: "布料不够做整身",
        scene: "她拿三张布票换了次品布，给夜班女工一人补了一副套袖。",
        payoff: "女工们轮班来取，约好在桥边交货。"
      }
    ]
  };
  await ui.complete(send, { ...reply, after: old });
  await vi.waitFor(() => expect(ui.button(send)?.props.disabled).toBe(false));
  expect(ui.button("第 2 版 · 新书开头和前期")).toBeUndefined();
  const prompt = await ui.complete(send, reply);
  expect(prompt).not.toContain(old);
  expect(prompt).toContain(story.units[2]!.scene);
  await vi.waitFor(() => expect(ui.button("回看第 1 版")).toBeDefined());
  expect(
    ui.view.nodes().some((n) => n.text === story.hook + "\n\n" + old)
  ).toBe(true);
  await ui.click("回看第 1 版");
  expect(ui.button("用这版开新书")).toBeUndefined();
  await ui.click("第 2 版 · 新书开头和前期");
  await ui.click("用这版开新书");
  await vi.waitFor(() => expect(ui.draft).toHaveBeenCalledOnce());
  const seed = ui.draft.mock.calls[0]![0];
  expect(seed.hook).toBe(reply.hook + "\n\n" + reply.after);
  expect(seed.arc).toContain(reply.units[1]!.scene);
  expect(seed.arc).toContain(story.units[2]!.scene);
  expect(ui.chat.chatRuns).toHaveLength(3);
});
it("does not apply a stopped opening take or offer it against a changed plan", async () => {
  const ui = await mount();
  await ui.click("用这本写开头");
  const story = leadStory();
  story.units = story.units.slice(0, 9);
  await ui.complete("生成开头和前期方案 · 1 次", story);
  const show = "换个开场，接回后文",
    send = "另写开场和下一步 · 1 次";
  await vi.waitFor(() => expect(ui.button(show)).toBeDefined());
  await ui.click(show);
  await ui.click(send);
  await vi.waitFor(() => expect(ui.chat.chatRuns).toHaveLength(2));
  await ui.click("停止");
  await ui.answer(1, {
    genre: "年代文",
    synopsis: "娘俩一起办厂",
    hook: "“三十块钱，我只要这台旧机器。”",
    after: "小姑娘不吭气，伸手按住了那张皱巴巴的钞票。",
    units: [
      {
        n: 1,
        setup: "缺钱",
        scene: "母亲把家里唯一的一对耳环拿去换缝纫机。",
        payoff: "她换到一台旧机器。"
      },
      {
        n: 2,
        setup: "买不起线",
        scene: "女儿推着机器去厂里抵租金换来线头。",
        payoff: "手艺传开了。"
      }
    ]
  });
  await vi.waitFor(() => expect(ui.button(send)?.props.disabled).toBe(false));
  await ui.input("lead-direction", "另开一家店");
  expect(ui.button(show)).toBeUndefined();
  expect(ui.button(send)?.props.disabled).toBe(true);
  await ui.click("退出局部改写");
  expect(ui.button("第 2 版 · 新书开头和前期")).toBeUndefined();
  expect(ui.chat.chatRuns).toHaveLength(2);
});

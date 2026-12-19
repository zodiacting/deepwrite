// @vitest-environment deepwrite-renderer
import { afterEach, expect, it, vi } from "vitest";
import { nextTick, reactive } from "vue";
import { createPinia } from "pinia";
import type {
  LongBookSummary,
  LongSearchInput,
  LongSearchResult
} from "@maomaoxiezuo/contracts/renderer";
import { useLongWorkspaceStore } from "../stores/longWorkspaceStore";
import {
  fusionTrialPrompt,
  validFusionBrief,
  type FusionSource
} from "../utils/longFusionTrial";
import {
  findFusionCards,
  fusionTerms,
  matchesFusionPreview,
  suggestFusionTerms
} from "../utils/longFusionCards";
import { deferred } from "../composables/useLongWorkspaceSessionCoordinator.test-support";
import { activate, renderBindings } from "./bookBindings.test-support";
import LongFusionSources from "./LongFusionSources.vue";

vi.mock("./PopupSelect.vue", () => ({ default: { template: "<span />" } }));
const cleanups: Array<() => void> = [];
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
});
const chapters = Array.from({ length: 5 }, (_, n) => ({
  id: `chapter_${n + 1}`,
  title: `标题${n + 1}`,
  volumeId: "vol",
  narrativeOrder: n + 1
}));
function hit(
  n: number,
  start: number,
  snippet = "片段",
  length = 2
): LongSearchResult["hits"][number] {
  return {
    fileId: `file_chapter_${n}:card`,
    root: "plot_design",
    path: "private.md",
    title: "ignored",
    start,
    end: start + length,
    snippet
  };
}
function page(
  { bookId, query, scope }: LongSearchInput,
  hits: LongSearchResult["hits"],
  nextCursor: string | null = null
): LongSearchResult {
  return { bookId, query, scope, hits, nextCursor };
}
function mount(count = 1) {
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  const search = vi.fn(async (args: LongSearchInput) =>
    page(args, [hit(4, 600, "命中的原片段")])
  );
  const read = vi.fn(
    async ({
      bookId,
      fileId,
      offset
    }: {
      bookId: string;
      fileId: string;
      offset: number;
    }) => ({
      bookId,
      file: { id: fileId },
      offset,
      content: "😀".repeat(239) + "反转与代价",
      nextOffset: null
    })
  );
  vi.stubGlobal("window", {
    maomaoxiezuo: { long: { search, readDocument: read } }
  });
  const pinia = createPinia();
  const store = useLongWorkspaceStore(pinia);
  store.longBooks = ["current", "a", "b", "unused"].map(
    (id) =>
      ({
        id,
        title: `作品${id}`,
        updatedAt: "v1",
        genre: "悬疑",
        navigation: {
          bookId: id,
          volumes: [{ id: "vol", order: 1 }],
          chapterCards: chapters
        }
      }) as LongBookSummary
  );
  const sources = reactive<FusionSource[]>(
    store.longBooks.slice(1, count + 1).map((book) => ({
      bookId: book.id,
      title: book.title,
      updatedAt: "v1",
      locked: true,
      focus: "反转"
    }))
  );
  const view = renderBindings(
    LongFusionSources,
    { bookId: "current", brief: "反转", modelValue: sources, disabled: false },
    pinia
  );
  cleanups.push(() => view.app.unmount());
  const button = (text: string) =>
    view.nodes().find((n) => n.tagName === "BUTTON" && n.text === text);
  const click = async (text: string) => {
    await activate(button(text)!);
    await nextTick();
  };
  const input = () => view.nodes().find((n) => n.props.type === "search")!;
  const change = async (text: string) => {
    const box = input();
    box.value = text;
    box.dispatchEvent(new Event("input"));
    await nextTick();
  };
  const text = () =>
    view
      .nodes()
      .map((n) => n.text)
      .join(" ");
  return { click, button, input, change, text, store, sources, search, read };
}

it("suggests editable keywords and deduplicates normalized literal overrides", () => {
  expect(
    suggestFusionTerms("我想 写 一本 小说，反转，反转，代价，记忆，结局")
  ).toBe("反转 代价 记忆");
  expect(suggestFusionTerms("the hero with a COST and memory")).toBe(
    "COST memory"
  );
  expect(fusionTerms(" 代价、记忆，Cafe\u0301 CAFÉ; 代价")).toEqual([
    "代价",
    "记忆",
    "Café"
  ]);
  expect(suggestFusionTerms("？！1 2 3")).toBe("");
});

it("ranks distinct words in one window, not repeated hits; rejects outlines and unknown files", async () => {
  const search = async (args: LongSearchInput) =>
    page(
      args,
      args.query === "反转"
        ? [
            hit(5, 0),
            hit(1, 0),
            hit(1, 200),
            hit(1, 201),
            hit(4, 100),
            hit(2, 0),
            hit(3, 0),
            hit(99, 0, "未选"),
            { ...hit(1, 0, "正文"), root: "draft" },
            { ...hit(1, 0, "大纲"), fileId: "outline" }
          ]
        : [hit(1, 800), hit(4, 550), hit(2, 900)]
    );
  const result = await findFusionCards(
    { search },
    "a",
    chapters,
    [{ word: "反转" }, { word: "代价" }],
    () => true
  );
  expect(result?.picks.map((p) => [p.number, p.match.hits.length])).toEqual([
    [4, 2],
    [1, 1],
    [2, 1]
  ]);
  expect(JSON.stringify(result)).not.toMatch(/大纲|正文|未选|private|ignored/);
  expect(result?.picks[0]?.match.offset).toBe(86);
});

it("verifies code point offsets with decomposed accents and rejects shifted text", () => {
  const match = { offset: 501, hits: [{ word: "CAFÉ", start: 502, end: 507 }] };
  expect(matchesFusionPreview("😀cafe\u0301", match)).toBe(true);
  expect(matchesFusionPreview("😀!cafe\u0301", match)).toBe(false);
});

it("only searches selected books on demand, then reads around the match and projects only the accepted preview", async () => {
  const m = mount(2);
  await m.click("按意图找章卡");
  expect(m.input().value).toBe("反转");
  expect(m.search).not.toHaveBeenCalled();
  await m.click("查找候选");
  expect(m.search.mock.calls.map(([v]) => v)).toEqual(
    ["a", "b"].map((bookId) => ({
      bookId,
      query: "反转",
      scope: "plot_design",
      limit: 24,
      maxSnippetCharacters: 144
    }))
  );
  expect(m.read).not.toHaveBeenCalled();
  expect(m.text()).toContain("命中：反转");
  expect(m.sources[0]?.card).toBeUndefined();
  await m.click("采用这段");
  expect(m.read).toHaveBeenCalledExactlyOnceWith({
    bookId: "a",
    fileId: "file_chapter_4:card",
    offset: 361,
    maxCharacters: 480
  });
  expect(m.text()).toContain("已采用");
  expect(m.sources[0]).toMatchObject({
    focus: "反转",
    locked: true,
    card: { status: "ready", partial: true }
  });
  expect(m.sources[1]?.card).toBeUndefined();
  const prompt = fusionTrialPrompt("", false, m.sources);
  expect(prompt).toContain("反转与代价");
  expect(prompt).not.toMatch(
    /命中的原片段|matchedOffset|file_chapter|private|ignored/
  );
});

it("blocks sending while verifying a replacement, and restores a previous preview when words moved", async () => {
  const m = mount();
  const old = {
    status: "ready" as const,
    id: "chapter_1",
    title: "旧卡",
    excerpt: "原有片段",
    partial: false
  };
  m.sources[0]!.card = old;
  const pending = deferred<Awaited<ReturnType<typeof m.read>>>();
  m.read.mockImplementationOnce(() => pending.promise);
  await m.click("按意图找章卡");
  await m.click("查找候选");
  await m.click("替换当前预览");
  expect(validFusionBrief("要写喜剧", m.sources)).toBe(false);
  pending.resolve({
    bookId: "a",
    file: { id: "file_chapter_4:card" },
    offset: 361,
    content: "反转已移动",
    nextOffset: null
  });
  await pending.promise;
  await nextTick();
  expect(m.sources[0]?.card).toEqual(old);
});

it("drops late results and stops the remaining queries after a keyword change", async () => {
  const m = mount();
  const pending = deferred<LongSearchResult>();
  m.search.mockImplementationOnce(() => pending.promise);
  await m.click("按意图找章卡");
  await m.change("反转 代价");
  const running = m.click("查找候选");
  await m.change("记忆");
  pending.resolve(page(m.search.mock.calls[0]![0], [hit(1, 0, "过期结果")]));
  await running;
  expect(m.text()).not.toContain("过期结果");
  expect(m.search).toHaveBeenCalledTimes(1);
  expect(m.button("采用这段")).toBeUndefined();
  await m.change("甲 乙 丙 丁");
  await m.click("查找候选");
  expect(m.search).toHaveBeenCalledTimes(1);
  await m.click("从意向重新取词");
  expect(m.input().value).toBe("反转");
});

it("keeps cursor ownership per term and retries a failed page without searching other books again", async () => {
  const m = mount(2);
  m.search.mockImplementationOnce(async (args) => page(args, [], "cursor-a"));
  await m.click("按意图找章卡");
  await m.click("查找候选");
  expect(m.text()).toContain("本批未匹配到章卡");
  m.search.mockRejectedValueOnce(new Error("private"));
  await m.click("继续查下一批");
  expect(m.text()).not.toContain("private");
  await m.click("重试查找");
  expect(
    m.search.mock.calls.slice(2).map(([arg]) => [arg.bookId, arg.cursor])
  ).toEqual([
    ["a", "cursor-a"],
    ["a", "cursor-a"]
  ]);
  expect(m.button("继续查下一批")).toBeUndefined();
  m.store.longBooks = m.store.longBooks.filter((b) => b.id !== "a");
  await nextTick();
  expect(m.sources[0]?.stale).toBe(true);
  expect(m.button("采用这段")).toBeUndefined();
});

it.each([{ bookId: "unselected" }, { query: "other" }, { scope: "draft" }])(
  "doesn't display a mismatched result %o",
  async (override) => {
    const m = mount();
    m.search.mockImplementationOnce(
      async (args) =>
        ({
          ...page(args, [hit(2, 1, "不能展示")]),
          ...override
        }) as LongSearchResult
    );
    await m.click("按意图找章卡");
    await m.click("查找候选");
    expect(m.text()).not.toContain("不能展示");
    expect(m.button("重试查找")).toBeDefined();
  }
);

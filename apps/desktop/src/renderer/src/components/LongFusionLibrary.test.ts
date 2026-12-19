// @vitest-environment deepwrite-renderer
import { afterEach, expect, it, vi } from "vitest";
import { nextTick, reactive } from "vue";
import { createPinia } from "pinia";
import { index } from "../composables/useLongWorkspaceSessionCoordinator.test-support";
import { locale } from "../i18n";
import { useFusionLibraryStore } from "../stores/fusionLibraryStore";
import {
  fusionNoteLimit,
  fallbackOfficialFusionCatalog,
  officialGene,
  officialIds,
  type FusionPick
} from "../utils/longFusionGenes";
import {
  fusionTrialPrompt,
  validFusionBrief,
  type FusionSource
} from "../utils/longFusionTrial";
import {
  activate,
  renderBindings,
  type BindingNode
} from "./bookBindings.test-support";
import LongPlanningActions from "./LongPlanningActions.vue";

vi.mock("./PopupSelect.vue", () => ({ default: { template: "<span />" } }));
const cleanup: Array<() => void> = [];
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  locale.value = "zh-CN";
  vi.unstubAllGlobals();
});
function nodeText(node: BindingNode): string {
  return node.text + node.children.map(nodeText).join("");
}
async function mount(
  pinia = createPinia(),
  remoteCatalog = fallbackOfficialFusionCatalog
) {
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  const read = vi.fn();
  const saved = {
    personal: [] as string[],
    books: {} as Record<string, string[]>
  };
  const fusionLibrary = {
    async getOfficialCatalog() {
      return structuredClone(remoteCatalog);
    },
    async list() {
      return {
        version: 1 as const,
        personal: [...saved.personal],
        books: structuredClone(saved.books)
      };
    },
    async save(input: {
      scope: "personal" | "book";
      bookId: string;
      text: string;
    }) {
      const shelf =
        input.scope === "personal"
          ? saved.personal
          : (saved.books[input.bookId] ??= []);
      if (shelf.includes(input.text))
        return { changed: false, snapshot: await this.list() };
      shelf.unshift(input.text);
      return { changed: true, snapshot: await this.list() };
    },
    async remove(input: {
      scope: "personal" | "book";
      bookId: string;
      text: string;
    }) {
      if (input.scope === "personal")
        saved.personal = saved.personal.filter((text) => text !== input.text);
      else
        saved.books[input.bookId] = (saved.books[input.bookId] ?? []).filter(
          (text) => text !== input.text
        );
      return this.list();
    }
  };
  vi.stubGlobal("window", {
    maomaoxiezuo: {
      long: { getWorkspaceIndex: read, readDocument: read, search: read },
      fusionLibrary,
      conversationExport: {
        begin: vi.fn(),
        append: vi.fn(),
        finish: vi.fn(),
        cancel: vi.fn()
      }
    }
  });
  const workspaceIndex = reactive(index("current"));
  const sent = vi.fn();
  const view = renderBindings(
    LongPlanningActions,
    {
      workspaceIndex,
      role: "planning",
      disabled: false,
      modelReady: true,
      canRun: true,
      onPrompt: sent
    },
    pinia
  );
  cleanup.push(() => view.app.unmount());
  const find = (value: string, key = "class") =>
    view.nodes().find((n) => n.props[key] === value)!;
  const click = async (value: string, key = "class") => {
    await activate(find(value, key));
    await nextTick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await nextTick();
  };
  const input = async (node: BindingNode, text: string) => {
    node.value = text;
    node.dispatchEvent(new Event("input"));
    await nextTick();
  };
  const draft = () => find("用一句话写下你的机制或变体", "aria-label");
  const shelf = (s: string) => click(s, "data-shelf");
  const gene = (id: string) => click(id, "data-gene");
  const start = () => click("guide-start");
  const switchTo = async (id: string) => {
    workspaceIndex.bookId = id;
    await nextTick();
  };
  const text = () => nodeText(view.root);
  await click("fusion", "data-step");
  await new Promise((resolve) => setTimeout(resolve, 0));
  await click("library-toggle");
  return {
    view,
    find,
    click,
    input,
    draft,
    shelf,
    gene,
    start,
    switchTo,
    text,
    read,
    sent,
    workspaceIndex
  };
}

it("starts without a library, uploads no example and projects only the pair the author selected", async () => {
  const m = await mount();
  expect(m.text()).toContain(fallbackOfficialFusionCatalog.pairs[0]!.zh);
  await m.click("next-pair");
  expect(m.text()).toContain(fallbackOfficialFusionCatalog.pairs[1]!.zh);
  await m.click("take-pair primary");
  expect(m.sent).not.toHaveBeenCalled();
  expect(m.find("guide-start").props.disabled).toBe(false);
  await m.start();
  expect(m.read).not.toHaveBeenCalled();
  expect(m.sent).toHaveBeenCalledTimes(1);
  const { value, role } = m.sent.mock.calls[0]![0];
  expect(role).toBe("planning");
  expect(value).toContain("辟谣即许愿");
  expect(value).toContain("替身先辞职");
  expect(value).toContain("不当作原书或市场证据");
  expect(value).not.toMatch(
    /预支明天|预支了明天|王冠|官印|longbook_|chapter_|official|private/
  );
  await m.click("chip");
  await m.start();
  expect(m.sent).toHaveBeenCalledTimes(1);
});
it("lets a card and a reference contribute independently; malformed, repeated and excessive choices are blocked", () => {
  const source: FusionSource = {
    bookId: "private",
    title: "参考一",
    updatedAt: "v1",
    focus: "借走好运",
    locked: true
  };
  const pick: FusionPick = { type: "official", id: "witness" };
  const message = fusionTrialPrompt("", false, [source], [pick]);
  expect(message).toContain("借走好运");
  expect(message).toContain("只有对手能作证");
  expect(message).not.toContain("private");
  for (const invalid of [
    [pick, pick],
    [{ type: "official", id: "unknown" }],
    [{ type: "personal", text: "  " }],
    [{ type: "book", text: "甲".repeat(fusionNoteLimit + 1) }],
    officialIds.map((id) => ({ type: "official", id })),
    [
      { type: "book", text: "测试" },
      { type: "personal", text: " 测试 " }
    ]
  ]) {
    expect(validFusionBrief("想法", [], invalid as FusionPick[])).toBe(false);
  }
});
it("isolates temporary personal and book variants across independent apps and switches without sharing drafts or selections", async () => {
  const a = await mount();
  const b = await mount();
  await a.shelf("book");
  await a.input(a.draft(), "只在甲书出现的暗号");
  await a.shelf("personal");
  expect(a.draft().value).toBe("");
  await a.input(a.draft(), "甲作者的手摘机制");
  expect(a.find("save-gene primary").props.disabled).toBe(false);
  await a.click("save-gene primary");
  expect(a.text()).toContain("甲作者的手摘机制");
  await a.click("pick-note");
  await a.shelf("book");
  expect(a.draft().value).toBe("只在甲书出现的暗号");
  await a.click("save-gene primary");
  expect(a.find("guide-start").props.disabled).toBe(true);
  await a.click("pick-note");
  await a.start();
  expect(a.sent.mock.calls[0]![0].value).toContain("只在甲书出现的暗号");
  await a.input(a.draft(), "未暂存草稿");
  await a.switchTo("longbook_second");
  expect(a.find("guide-start").props.disabled).toBe(true);
  await a.click("library-toggle");
  await a.shelf("book");
  expect(a.text()).not.toContain("暗号");
  expect(a.draft().value).toBe("");
  await a.shelf("personal");
  expect(a.text()).toContain("甲作者的手摘机制");
  expect(a.find("pick-note").props["aria-pressed"]).toBe(false);
  await a.click("pick-note");
  await a.shelf("official");
  await a.gene("memory");
  await a.start();
  const prompt = a.sent.mock.calls[1]![0].value;
  expect(prompt).toContain("甲作者的手摘机制");
  expect(prompt).not.toMatch(/暗号|未暂存|longbook_second|personal/);
  await b.shelf("personal");
  expect(b.text()).not.toContain("甲作者");
  await b.shelf("book");
  expect(b.text()).not.toContain("暗号");
});
it("keeps the selected shelf unambiguous when a variation exists on both shelves", async () => {
  const m = await mount();
  await m.gene("memory");
  for (const scope of ["personal", "book"]) {
    await m.shelf(scope);
    await m.input(m.draft(), "每张车票记得一座旧城");
    await m.click("save-gene primary");
    if (scope === "personal") await m.click("pick-note");
  }
  expect(m.find("pick-note")).toBeUndefined();
  expect(m.text()).toContain("相同内容已从另一处选用");
  await m.click("remove-note");
  await m.shelf("personal");
  expect(m.find("pick-note").props["aria-pressed"]).toBe(true);
  await m.start();
  expect(
    m.sent.mock.calls[0]![0].value.match(/每张车票记得一座旧城/g)
  ).toHaveLength(1);
  await m.click("remove-note");
  expect(m.find("guide-start").props.disabled).toBe(true);
});
it("adapts a card as a private variant without changing the original or storing a duplicate", async () => {
  const m = await mount();
  const button = m.view
    .nodes()
    .find((n) => n.tagName === "BUTTON" && n.text === "改成本书变体")!;
  await activate(button);
  await nextTick();
  const rule = officialGene("advance", false)!.rule;
  expect(m.draft().value).toBe(rule);
  expect(m.find("save-gene primary").props.disabled).toBe(true);
  await m.input(m.draft(), "预支的不是能力，是对手明天的勇气");
  await m.click("save-gene primary");
  await m.input(m.draft(), " 预支的不是能力，是对手明天的勇气 ");
  expect(m.find("save-gene primary").props.disabled).toBe(true);
  await m.click("pick-note");
  await m.shelf("official");
  await m.gene("witness");
  expect(m.text()).toContain(rule);
  await m.start();
  const prompt = m.sent.mock.calls[0]![0].value;
  expect(prompt).toContain("对手明天的勇气");
  expect(prompt).not.toContain(rule);
});
it("invalidates an in-flight plan when an included note is removed and leaves the shelf out of future prompts", async () => {
  const pinia = createPinia();
  const m = await mount(pinia);
  const store = useFusionLibraryStore(pinia);
  await store.save("book", m.workspaceIndex.bookId, "会消失的地图");
  await m.gene("memory");
  await m.shelf("book");
  await m.click("pick-note");
  const running = m.start();
  await store.remove("book", m.workspaceIndex.bookId, "会消失的地图");
  await running;
  expect(m.sent).not.toHaveBeenCalled();
  expect(m.text()).not.toContain("会消失的地图");
  await m.shelf("official");
  await m.gene("shelter");
  await m.start();
  expect(m.sent.mock.calls[0]![0].value).not.toContain("会消失的地图");
});
it("preserves selected IDs across language changes, keeps the author's words and limits the number of picks", async () => {
  const m = await mount();
  await m.gene("rumor");
  await m.gene("proxy");
  await m.gene("shelter");
  expect(m.find("memory", "data-gene").props.disabled).toBe(true);
  await m.gene("memory");
  await m.gene("shelter");
  await m.shelf("personal");
  await m.input(m.draft(), "手写的规则");
  await m.click("save-gene primary");
  await m.click("pick-note");
  locale.value = "en-US";
  await nextTick();
  expect(m.text()).toContain("The stand-in quits");
  await m.start();
  const prompt = m.sent.mock.calls[0]![0].value;
  expect(prompt).toContain("手写的规则");
  expect(prompt).toContain("Denials make evidence");
  expect(prompt).not.toMatch(/It takes two|A moving refuge|替身先辞职/);
});

it("uses a refreshed COS catalog in the chooser and the exact planning prompt", async () => {
  const remoteCatalog = structuredClone(fallbackOfficialFusionCatalog);
  remoteCatalog.version = "1.1.0";
  remoteCatalog.cards.push({
    id: "echo-debt",
    zh: {
      title: "回声欠条",
      rule: "说出的秘密会变成一笔必须偿还的债。",
      genres: "奇幻 · 悬疑",
      craft: "先展示谁会来收债，再让秘密影响合作关系。",
      example: "主角替朋友保密，债主却先找上朋友的证人。"
    },
    en: {
      title: "Echo debt",
      rule: "A spoken secret becomes a debt that must be repaid.",
      genres: "Fantasy · Mystery",
      craft: "Show who collects before the secret alters an alliance.",
      example:
        "The hero keeps a friend’s secret; the collector visits the witness first."
    }
  });
  const m = await mount(createPinia(), remoteCatalog);
  expect(m.text()).toContain("回声欠条");
  await m.gene("echo-debt");
  await m.gene("advance");
  await m.start();
  const prompt = m.sent.mock.calls[0]![0].value;
  expect(prompt).toContain("说出的秘密会变成一笔必须偿还的债。");
  expect(prompt).toContain("先展示谁会来收债");
  expect(prompt).not.toContain("主角替朋友保密");
});

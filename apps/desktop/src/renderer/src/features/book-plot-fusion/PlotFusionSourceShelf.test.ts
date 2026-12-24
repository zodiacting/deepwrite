// @vitest-environment deepwrite-renderer
import { describe, it, expect, vi } from "vitest";
import {
  activate,
  bindingButton,
  bindingText,
  inputBinding,
  settleBindings,
  useBindingInteractions
} from "../../components/bookBindings.test-support";
import { getActiveFusionDrag } from "./plotFusionDrag";
import { block } from "./fusion.test-support";
import PlotFusionSourceShelf from "./PlotFusionSourceShelf.vue";
const render = useBindingInteractions();
const a = block("a", "旧桥"),
  b = block("b", "归途");
async function mount(overrides = {}) {
  const api = {
    listSources: vi.fn(async (input?: { excludeLongBookId?: string }) =>
      [
        { kind: "long" as const, title: "当前作品", id: "book" },
        { kind: "long" as const, title: "手稿", id: "other_book" },
        { kind: "decomposition" as const, id: "job", title: "事件集" }
      ].filter(
        (source) =>
          source.kind !== "long" || source.id !== input?.excludeLongBookId
      )
    ),
    listDecompositionBlocks: async () => [a, b],
    listChapters: async () => ({
      chapters: [{ id: "one", title: "开头", index: 0 }],
      bookUpdatedAt: "2026-12-21T00:00:00.000Z"
    }),
    previewBlock: vi.fn(async () => ({ block: b, text: "核验内容" })),
    ...overrides
  };
  Object.assign(window, { maomaoxiezuo: { bookPlotFusion: api } });
  const addBlocks = vi.fn(async () => true),
    onLocate = vi.fn();
  const view = render(PlotFusionSourceShelf, {
    book: { projectType: "long", projectId: "book" },
    collapsed: false,
    existingBlockIds: ["a"],
    addBlocks,
    onLocate
  });
  await settleBindings();
  const find = (name: string) =>
    view.nodes().find((n) => String(n.props.class).split(" ").includes(name))!;
  return {
    ...view,
    api,
    addBlocks,
    onLocate,
    find,
    cards: () => view.nodes().filter((n) => n.tag === "article")
  };
}
describe("fusion shelf", () => {
  it("excludes the active long book and selects usable blocks", async () => {
    const { root, cards, onLocate, nodes, api } = await mount();
    expect(api.listSources).toHaveBeenCalledWith({ excludeLongBookId: "book" });
    expect(bindingText(root)).not.toContain("当前作品");
    expect(cards()).toHaveLength(2);
    await activate(bindingButton(root, "已入树"));
    expect(cards()).toHaveLength(1);
    await activate(bindingButton(root, "已在树中 · 定位"));
    expect(onLocate).toHaveBeenCalledWith("a");
    await activate(bindingButton(root, "未入树"));
    expect(bindingText(cards()[0]!)).toContain("归途");
    await activate(bindingButton(root, "全部"));
    inputBinding(
      nodes().find((n) => n.props.placeholder === "搜剧情")!,
      "旧桥 摘要"
    );
    await settleBindings();
    expect(cards()).toHaveLength(1);
    expect(bindingText(cards()[0]!)).toContain("旧桥");
  });
  it("opens a separate full-text reader, resizes the text and appends once", async () => {
    const { cards, find, addBlocks, root } = await mount();
    const card = cards()[1]!;
    activate(card, "onDragstart");
    expect(getActiveFusionDrag()).toEqual({ kind: "source_block", block: b });
    activate(card, "onDragend");
    expect(getActiveFusionDrag()).toBeNull();
    await activate(bindingButton(card, "预览"));
    await settleBindings();
    const reader = find("fusion-source-preview");
    expect(reader.tag).toBe("dialog");
    expect(bindingText(reader)).toContain("核验内容");
    expect(bindingText(reader)).toContain("归途");
    expect(find("reader-text").props.style).toEqual({ fontSize: "17px" });
    await activate(bindingButton(reader, "A+"));
    expect(find("reader-text").props.style).toEqual({ fontSize: "19px" });
    expect(addBlocks).not.toHaveBeenCalled();
    await activate(bindingButton(root, "加入树尾"));
    expect(addBlocks).toHaveBeenCalledExactlyOnceWith([b]);
    await settleBindings();
    expect(find("fusion-source-preview")).toBeUndefined();
  });
  it("dismisses a pending read without reopening on its late response", async () => {
    let resolve!: (value: { text: string; block: typeof a }) => void;
    const pending = new Promise<{ text: string; block: typeof a }>(
      (done) => (resolve = done)
    );
    const { cards, find, addBlocks } = await mount({
      previewBlock: () => pending
    });
    activate(bindingButton(cards()[0]!, "预览"));
    await settleBindings();
    expect(find("reader-scroll").props["aria-busy"]).toBe(true);
    await activate(find("fusion-source-preview"), "onCancel");
    resolve({ text: "迟到回执", block: a });
    await settleBindings();
    expect(find("fusion-source-preview")).toBeUndefined();
    expect(addBlocks).not.toHaveBeenCalled();
    expect(cards()).toHaveLength(2);
  });
  it("does not offer a duplicate append for a used card", async () => {
    const { cards, find, addBlocks } = await mount();
    await activate(bindingButton(cards()[0]!, "预览"));
    await settleBindings();
    expect(bindingText(find("fusion-source-preview"))).not.toContain(
      "加入树尾"
    );
    await activate(find("reader-close"));
    await settleBindings();
    expect(find("fusion-source-preview")).toBeUndefined();
    expect(addBlocks).not.toHaveBeenCalled();
  });
  it("closes only the book chooser with Escape and restores focus", async () => {
    const { find, nodes, cards } = await mount();
    const opener = { focus: vi.fn() };
    Object.assign(document, { activeElement: opener });
    await activate(find("fusion-book-pill"));
    expect(nodes().filter((n) => n.props.role === "dialog")).toHaveLength(1);
    window.dispatchEvent(
      Object.assign(new Event("keydown"), { key: "Escape" })
    );
    await settleBindings();
    expect(nodes().filter((n) => n.props.role === "dialog")).toHaveLength(0);
    expect(opener.focus).toHaveBeenCalledOnce();
    expect(cards()).toHaveLength(2);
  });
  it("discards a late preview on book change and keeps chapter range actions", async () => {
    type Preview = { text: string; block: typeof a };
    let resolve!: (value: Preview) => void;
    const late = new Promise<Preview>((done) => (resolve = done));
    const { find, nodes, cards, root } = await mount({
      previewBlock: () => late
    });
    activate(bindingButton(cards()[0]!, "预览"));
    await activate(find("fusion-book-pill"));
    await activate(
      nodes().find(
        (n) => n.tag === "button" && bindingText(n).includes("手稿")
      )!
    );
    resolve({ block: a, text: "过期内容" });
    await settleBindings();
    expect(bindingText(root)).not.toContain("过期内容");
    expect(bindingText(root)).toContain("开头");
    expect(nodes().some((n) => n.props.role === "dialog")).toBe(false);
  });
  it("prefers a ready card stream to a chapter-only reference", async () => {
    const { cards, find } = await mount({
      listSources: async () => [
        {
          kind: "reference",
          id: "ref",
          title: "章节",
          catalogBookId: "ref",
          editionId: "first"
        },
        { kind: "decomposition", id: "job", title: "剧情块集" }
      ]
    });
    expect(bindingText(find("fusion-book-pill"))).toContain("剧情块集");
    expect(cards()).toHaveLength(2);
  });
  it("skips unavailable or empty sources on entry", async () => {
    const { root } = await mount({ listDecompositionBlocks: async () => [] });
    expect(bindingText(root)).toContain("开头");
  });
});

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
import { dismissUiMessage, uiMessageItems } from "../../ui-feedback";
import { getActiveFusionDrag } from "./plotFusionDrag";
import { block } from "./fusion.test-support";
import PlotFusionSourceShelf from "./PlotFusionSourceShelf.vue";
const render = useBindingInteractions();
const a = block("a", "旧桥"),
  b = block("b", "归途");
async function mount(overrides = {}, catalog?: object) {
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
  Object.assign(window, { maomaoxiezuo: { bookPlotFusion: api, catalog } });
  const addBlocks = vi.fn(async () => true),
    onLocate = vi.fn();
  const view = render(PlotFusionSourceShelf, {
    book: { projectType: catalog ? "script" : "long", projectId: "book" },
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

function screenplayCatalog() {
  const sections = [1, 2, 3].map((n) => ({
    title: `第${n}集`,
    body: {
      id: `body${n}`,
      contentBytes: n === 2 ? 0 : 16,
      contentStamp: `stamp${n}`
    },
    characterState: { id: `notes${n}`, contentBytes: 42 }
  }));
  const script = {
    id: "old",
    title: "盐港旧剧",
    bookType: "script",
    projectRevision: 9,
    draft: { sections }
  };
  const index = vi.fn(async () => ({
    books: [
      script,
      { ...script, id: "book", title: "正在写的新剧" },
      { ...script, id: "novel", bookType: "short", title: "不是剧本" }
    ]
  }));
  const readDocument = vi.fn(
    async ({ documentId }: { documentId: string }) => ({
      projectId: "old",
      projectRevision: 9,
      target: "document",
      documentId,
      content: `正文:${documentId}`
    })
  );
  return { index, readDocument };
}

async function openScript() {
  const reader = screenplayCatalog();
  const previewBlock = vi.fn(
    async (input: { sourceRef: { text: string } }) => ({
      block: { ...b, ...input },
      text: input.sourceRef.text
    })
  );
  const view = await mount({ previewBlock }, reader);
  expect(reader.index).not.toHaveBeenCalled();
  await activate(view.find("fusion-book-pill"));
  await settleBindings();
  expect(bindingText(view.root)).not.toContain("正在写的新剧");
  expect(bindingText(view.root)).not.toContain("不是剧本");
  await activate(
    view
      .nodes()
      .find((n) => n.tag === "button" && bindingText(n).includes("盐港旧剧"))!
  );
  await settleBindings();
  expect(bindingText(view.root)).not.toContain("第2集");
  await activate(bindingButton(view.root, "全选有正文的剧集"));
  await settleBindings();
  expect(reader.readDocument).not.toHaveBeenCalled();
  return { ...view, reader, previewBlock };
}

describe("existing screenplay as a local reference", () => {
  it("lists on demand, reads only saved bodies and appends a snapshot after preview", async () => {
    const { root, reader, addBlocks, previewBlock } = await openScript();
    expect(bindingText(root)).toContain("已选 2 集");
    await activate(bindingButton(root, "预览原文"));
    await vi.waitFor(() => expect(previewBlock).toHaveBeenCalledTimes(1));
    expect(reader.readDocument.mock.calls.map(([input]) => input)).toEqual(
      ["body1", "body3"].map((documentId) => ({
        projectId: "old",
        target: "document",
        documentId
      }))
    );
    expect(previewBlock.mock.calls[0]?.[0]).toMatchObject({
      sourceRef: {
        kind: "paste",
        title: "盐港旧剧",
        chapterLabel: "剧本快照 v9 · 第1集、第3集",
        text: "第1集\n正文:body1\n\n第3集\n正文:body3"
      }
    });
    expect(addBlocks).not.toHaveBeenCalled();
    await settleBindings();
    await activate(bindingButton(root, "加入树尾"));
    expect(addBlocks).toHaveBeenCalledTimes(1);
  });

  it("stops reading when a preview is dismissed and ignores the late body", async () => {
    const { root, reader, find, previewBlock, addBlocks } = await openScript();
    let release!: () => void;
    const get = reader.readDocument.getMockImplementation()!;
    reader.readDocument.mockImplementationOnce(async (input) => {
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return get(input);
    });
    activate(bindingButton(root, "预览原文"));
    await settleBindings();
    await activate(find("fusion-source-preview"), "onCancel");
    release();
    await settleBindings();
    expect(reader.readDocument).toHaveBeenCalledTimes(1);
    expect(previewBlock).not.toHaveBeenCalled();
    expect(addBlocks).not.toHaveBeenCalled();
  });

  it("rejects a changed episode even when the project revision did not advance", async () => {
    const { root, reader, previewBlock, addBlocks } = await openScript();
    const latest = await reader.index();
    latest.books[0]!.draft.sections[0]!.body.contentStamp = "changed";
    await activate(bindingButton(root, "预览原文"));
    await settleBindings();
    const warning = uiMessageItems.value.find((item) => item.kind === "error");
    expect(warning?.content).toContain("旧剧已变更");
    dismissUiMessage(warning!.id);
    expect(previewBlock).not.toHaveBeenCalled();
    expect(addBlocks).not.toHaveBeenCalled();
  });
});

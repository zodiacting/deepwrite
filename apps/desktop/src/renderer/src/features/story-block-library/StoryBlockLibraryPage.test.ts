// @vitest-environment deepwrite-renderer
import type {
  MaomaoxiezuoApi,
  StoryBlock,
  StoryBlockLibraryApi,
  StoryBlockPack,
  StoryBlockPackSummary,
  StoryBlockReadResult
} from "@maomaoxiezuo/contracts/renderer";
import { expect, it, vi } from "vitest";
import { nextTick } from "vue";
import {
  activate,
  bindingButton as button,
  bindingDescendants as descendants,
  bindingText as text,
  clickBinding as click,
  findBinding as find,
  inputBinding as input,
  settleBindings as settle,
  useBindingInteractions
} from "../../components/bookBindings.test-support";
import { StoryBlockLibraryPage as LazyPage } from "../../components/lazyAppComponents";
import StoryBlockLibraryPage from "./StoryBlockLibraryPage.vue";

const stamp = "2026-08-14T08:00:00.000Z";
const digest = "a".repeat(64);
const first = "🔑林岚开门。\n\n";
const second = "她取出旧账册。";
function segment(
  chapterOrder: number,
  chapterTitle: string,
  text: string,
  startCodePoint = 0
): StoryBlockReadResult["segments"][number] {
  const endCodePoint = startCodePoint + Array.from(text).length;
  return {
    chapterId: "chapter_" + chapterOrder,
    chapterOrder,
    chapterTitle,
    text,
    startCodePoint,
    endCodePoint,
    sha256: digest,
    chapterCodePointLength: startCodePoint ? 70 : endCodePoint,
    coverage: startCodePoint ? "verified_event" : "full_chapter"
  };
}
const singleText = [segment(3, "河仓", first + second, 12)];
const crossText = [
  segment(4, "追船", "雨夜码头"),
  segment(5, "渡河", "清晨渡口")
];
const single: StoryBlock = {
  blockId: "block_ledger",
  revision: 2,
  order: 1,
  title: "打开河仓",
  summary: "找到藏起的账册",
  chapterLabel: "第3章",
  scopeKind: "single_chapter_segment",
  ranges: [range(singleText[0]!)],
  charCount: 15,
  estimatedTokens: 10,
  meta: { characters: ["林岚"], tags: ["调查"] },
  origin: "manual",
  createdAt: stamp,
  updatedAt: stamp
};
const cross: StoryBlock = {
  ...single,
  blockId: "block_ferry",
  order: 2,
  title: "追船渡河",
  summary: "持账册追到渡口",
  chapterLabel: "第4–5章",
  scopeKind: "cross_chapter_full",
  ranges: crossText.map(range),
  charCount: 8,
  meta: { characters: [], tags: ["追逐"] }
};
function range({
  chapterId,
  chapterOrder,
  startCodePoint,
  endCodePoint,
  coverage,
  sha256
}: StoryBlockReadResult["segments"][number]) {
  return {
    chapterId,
    chapterOrder,
    startCodePoint,
    endCodePoint,
    coverage,
    sha256
  };
}
const pack: StoryBlockPack = {
  schemaVersion: 1,
  packId: "pack_river",
  revision: 7,
  title: "河仓旧案",
  tags: [],
  source: {
    kind: "analysis_source",
    sourceId: "source_river",
    fingerprint: digest,
    range: { start: 3, end: 5 },
    chapterCount: 3
  },
  chapters: [...singleText, ...crossText].map((entry) => ({
    chapterId: entry.chapterId,
    order: entry.chapterOrder,
    title: entry.chapterTitle,
    charCount: entry.chapterCodePointLength,
    codePointLength: entry.chapterCodePointLength,
    textSha256: digest
  })),
  blocks: [single, cross],
  createdAt: stamp,
  updatedAt: stamp
};
const emptyPack = {
  ...pack,
  packId: "pack_empty",
  title: "空块集",
  blocks: []
};
function summarize(value: StoryBlockPack): StoryBlockPackSummary {
  return {
    packId: value.packId,
    revision: value.revision,
    title: value.title,
    tags: value.tags,
    blockCount: value.blocks.length,
    chapterCount: value.chapters.length,
    totalChars: 78,
    sourceKind: value.source.kind,
    updatedAt: value.updatedAt
  };
}

const render = useBindingInteractions();

async function mount(component = StoryBlockLibraryPage) {
  let current = pack;
  const readPack = (id: string) => {
    if (id === current.packId) return current;
    if (id === emptyPack.packId) return emptyPack;
    throw new Error("Unknown pack: " + id);
  };
  const saveBlocks = (blocks: StoryBlock[]) =>
    (current = { ...current, revision: current.revision + 1, blocks });
  const api = {
    listPacks: vi.fn<StoryBlockLibraryApi["listPacks"]>(async () =>
      [emptyPack, current].map(summarize)
    ),
    getPack: vi.fn<StoryBlockLibraryApi["getPack"]>(async ({ packId }) =>
      readPack(packId)
    ),
    readBlockText: vi.fn<StoryBlockLibraryApi["readBlockText"]>(
      async ({ packId, blockId }) => {
        const value = readPack(packId);
        const block = value.blocks.find((item) => item.blockId === blockId);
        if (!block) throw new Error("Unknown block");
        const segments =
          block.scopeKind === "cross_chapter_full" ? crossText : singleText;
        return {
          packId,
          packRevision: value.revision,
          block,
          text: segments.map((item) => item.text).join("\n\n"),
          contentHash: digest,
          segments
        };
      }
    ),
    updateBlock: vi.fn<StoryBlockLibraryApi["updateBlock"]>(),
    mergeBlocks: vi.fn<StoryBlockLibraryApi["mergeBlocks"]>(),
    splitBlock: vi.fn<StoryBlockLibraryApi["splitBlock"]>(),
    deleteBlock: vi.fn<StoryBlockLibraryApi["deleteBlock"]>()
  } satisfies Partial<StoryBlockLibraryApi>;
  const onFusePack = vi.fn(),
    onAdaptPack = vi.fn(),
    onRewritePack = vi.fn(),
    onDecompose = vi.fn();
  const view = render(component, {
    api: { storyBlockLibrary: api } as unknown as MaomaoxiezuoApi,
    initialPack: { packId: pack.packId, token: 1 },
    onFusePack,
    onAdaptPack,
    onRewritePack,
    onDecompose
  });
  if (component === LazyPage) {
    expect(api.listPacks).not.toHaveBeenCalled();
    await vi.dynamicImportSettled();
  }
  await settle();
  const section = (label: string) =>
    find(
      view.root,
      label,
      (node) => node.tag === "section" && node.props["aria-label"] === label
    );
  const timeline = () => section("剧情时间线");
  const inspector = () => section("剧情块详情");
  const titles = () =>
    descendants(timeline())
      .filter((node) => node.props.class === "sb-card-title")
      .map((node) => text(node).trim());
  const check = (block: StoryBlock) =>
    activate(
      find(
        timeline(),
        block.title,
        (node) => node.props["aria-label"] === "勾选 " + block.title
      ),
      "onChange",
      { target: { checked: true } }
    );
  return {
    ...view,
    api,
    saveBlocks,
    onFusePack,
    onAdaptPack,
    onRewritePack,
    onDecompose,
    timeline,
    inspector,
    titles,
    check
  };
}

it("resolves the optional page through both lazy registrations", async () => {
  const { loadStoryBlockLibraryPage } =
    await import("../../components/lazyFeatureImports");
  const loading = loadStoryBlockLibraryPage();
  expect(loading).toBeInstanceOf(Promise);
  expect((await loading).default).toBe(StoryBlockLibraryPage);
  expect(LazyPage).not.toBe(StoryBlockLibraryPage);
  const view = await mount(LazyPage);
  expect(view.api.getPack).toHaveBeenCalledExactlyOnceWith({
    packId: pack.packId
  });
  expect(view.titles()).toEqual([single.title, cross.title]);
});

it("opens the requested pack and combines keyword and tag filters", async () => {
  const view = await mount();
  expect(view.api.getPack).toHaveBeenCalledExactlyOnceWith({
    packId: pack.packId
  });
  const search = find(
    view.timeline(),
    "搜索剧情块",
    (node) => node.tag === "input" && node.props["aria-label"] === "搜索剧情块"
  );
  input(search, " 渡口 ");
  await nextTick();
  expect(view.titles()).toEqual([cross.title]);
  await view.choose(view.timeline(), "功能标签", "调查");
  expect(view.titles()).toEqual([]);
  input(search, "");
  await nextTick();
  expect(view.titles()).toEqual([single.title]);
  await view.choose(view.timeline(), "功能标签", "全部标签");
  expect(view.titles()).toEqual([single.title, cross.title]);
});

it("saves edited title and summary with the latest pack revision", async () => {
  const view = await mount();
  const title = "河仓取证";
  const summary = "林岚找到记着渡船去向的账册。";
  view.api.updateBlock.mockImplementation(async (edit) =>
    view.saveBlocks([
      {
        ...single,
        title: edit.title!,
        summary: edit.summary!,
        revision: edit.expectedRevision
      },
      cross
    ])
  );
  function edit(label: string, tag: string, value: string) {
    const field = find(
      view.inspector(),
      label,
      (node) => node.tag === "label" && text(node).trim() === label
    );
    input(
      find(field, tag, (node) => node.tag === tag),
      value
    );
  }
  async function save() {
    await nextTick();
    expect(button(view.inspector(), "保存").props.disabled).toBe(false);
    activate(
      find(view.inspector(), "编辑表单", (node) => node.tag === "form"),
      "onSubmit"
    );
    await settle();
  }
  edit("剧情块标题", "input", title);
  edit("摘要", "textarea", summary);
  await save();
  expect(view.api.updateBlock).toHaveBeenNthCalledWith(1, {
    packId: pack.packId,
    expectedRevision: 7,
    blockId: single.blockId,
    title,
    summary,
    meta: {
      characters: ["林岚"],
      tags: ["调查"],
      conflict: "",
      hookOrPayoff: "",
      turnSummary: ""
    }
  });
  expect(view.titles()).toEqual([title, cross.title]);
  expect(text(view.timeline())).toContain(summary);
  edit("摘要", "textarea", "补记渡船去向。");
  await save();
  expect(view.api.updateBlock).toHaveBeenNthCalledWith(
    2,
    expect.objectContaining({
      packId: pack.packId,
      expectedRevision: 8,
      blockId: single.blockId,
      title,
      summary: "补记渡船去向。"
    })
  );
  expect(text(view.timeline())).toContain("补记渡船去向。");
});

it("merges two checked blocks in timeline order and renders the receipt", async () => {
  const view = await mount();
  const merged = {
    ...cross,
    blockId: "block_merged",
    order: 1,
    title: "河仓至渡口",
    origin: "merged" as const
  };
  view.api.mergeBlocks.mockImplementationOnce(async () =>
    view.saveBlocks([merged])
  );
  view.check(cross);
  await nextTick();
  expect(button(view.timeline(), "合并选中块（1）").props.disabled).toBe(true);
  view.check(single);
  await nextTick();
  click(button(view.timeline(), "合并选中块（2）"));
  await settle();
  expect(view.api.mergeBlocks).toHaveBeenCalledExactlyOnceWith({
    packId: pack.packId,
    expectedRevision: 7,
    blockIds: [single.blockId, cross.blockId]
  });
  expect(view.titles()).toEqual([merged.title]);
  expect(button(view.timeline(), "合并选中块（0）").props.disabled).toBe(true);
});

it("splits at a paragraph in single-chapter text using the chapter code-point offset", async () => {
  const view = await mount();
  const split = { ...single, revision: 3, title: "河仓门前" };
  view.api.splitBlock.mockImplementationOnce(async () =>
    view.saveBlocks([split, cross])
  );
  expect(view.api.readBlockText).toHaveBeenCalledExactlyOnceWith({
    packId: pack.packId,
    blockId: single.blockId
  });
  const paragraph = find(
    view.inspector(),
    "首段原文",
    (node) =>
      node.props.class === "sb-paragraph" && text(node).startsWith(first)
  );
  expect(text(view.inspector())).toContain(second);
  click(button(paragraph, "在此拆分"));
  await settle();
  expect(view.api.splitBlock).toHaveBeenCalledExactlyOnceWith({
    packId: pack.packId,
    expectedRevision: 7,
    blockId: single.blockId,
    split: {
      mode: "within_chapter",
      chapterId: "chapter_3",
      splitCodePoint: 20
    }
  });
  expect(view.titles()).toEqual([split.title, cross.title]);
});

it("splits a cross-chapter block at the selected chapter boundary", async () => {
  const view = await mount();
  const split = { ...cross, revision: 3, title: "码头追船" };
  view.api.splitBlock.mockImplementationOnce(async () =>
    view.saveBlocks([single, split])
  );
  click(button(view.timeline(), cross.title));
  await settle();
  expect(view.api.readBlockText).toHaveBeenLastCalledWith({
    packId: pack.packId,
    blockId: cross.blockId
  });
  expect(text(view.inspector())).toMatch(/雨夜码头.*清晨渡口/u);
  expect(button(view.inspector(), "拆块").props.disabled).toBe(true);
  await view.choose(view.inspector(), "在此章后拆分", "第 4 章 · 追船");
  click(button(view.inspector(), "拆块"));
  await settle();
  expect(view.api.splitBlock).toHaveBeenCalledExactlyOnceWith({
    packId: pack.packId,
    expectedRevision: 7,
    blockId: cross.blockId,
    split: { mode: "by_chapter", afterChapterOrder: 4 }
  });
  expect(view.titles()).toEqual([single.title, split.title]);
});

it("deletes only after confirming the named block", async () => {
  const view = await mount();
  view.api.deleteBlock.mockImplementationOnce(async () =>
    view.saveBlocks([single])
  );
  const card = find(
    view.timeline(),
    cross.title,
    (node) => node.tag === "article" && text(node).includes(cross.title)
  );
  const dialog = () =>
    find(view.body, "删除确认", (node) => node.props.role === "alertdialog");
  click(button(card, "删除"));
  await nextTick();
  expect(text(dialog())).toContain("删除「追船渡河」？");
  click(button(dialog(), "取消"));
  await nextTick();
  expect(view.api.deleteBlock).not.toHaveBeenCalled();
  click(button(card, "删除"));
  await nextTick();
  click(button(dialog(), "删除"));
  await settle();
  expect(view.api.deleteBlock).toHaveBeenCalledExactlyOnceWith({
    packId: pack.packId,
    expectedRevision: 7,
    blockId: cross.blockId
  });
  expect(view.titles()).toEqual([single.title]);
});

it("emits fusion with all blocks or the checked subset and opens light decomposition", async () => {
  const view = await mount();
  click(button(view.root, "去融梗选材"));
  expect(view.onFusePack).toHaveBeenNthCalledWith(1, {
    packId: pack.packId,
    packRevision: pack.revision
  });
  view.check(single);
  view.check(cross);
  await nextTick();
  click(button(view.root, "去融梗（2）"));
  expect(view.onFusePack).toHaveBeenNthCalledWith(2, {
    packId: pack.packId,
    packRevision: pack.revision,
    blockIds: [single.blockId, cross.blockId]
  });
  click(button(view.root, "导入新书轻拆"));
  expect(view.onDecompose).toHaveBeenCalledExactlyOnceWith();
});

it("emits adaptation and rewrite for a populated pack and disables both for an empty pack", async () => {
  const view = await mount();
  click(button(view.root, "去改编商业剧本"));
  click(button(view.root, "去长篇重写"));
  expect(view.onAdaptPack).toHaveBeenCalledExactlyOnceWith(summarize(pack));
  expect(view.onRewritePack).toHaveBeenCalledExactlyOnceWith(summarize(pack));
  click(
    find(
      view.root,
      emptyPack.title,
      (node) =>
        node.tag === "button" &&
        node.props.class === "sb-pack" &&
        text(node).startsWith(emptyPack.title)
    )
  );
  await settle();
  expect(view.titles()).toEqual([]);
  expect(button(view.root, "去改编商业剧本").props.disabled).toBe(true);
  expect(button(view.root, "去长篇重写").props.disabled).toBe(true);
});

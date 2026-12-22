// @vitest-environment deepwrite-renderer
import type {
  LongOpenBookResult,
  LongRewriteSource,
  LongWorkspaceIndexSnapshot,
  StoryBlock,
  StoryBlockPack,
  StoryBlockPackSummary,
  StoryBlockReadResult
} from "@maomaoxiezuo/contracts/renderer";
import { expect, it, vi } from "vitest";
import { h, nextTick, shallowRef } from "vue";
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
import {
  deferred,
  index,
  NOW,
  summary
} from "../../composables/useLongWorkspaceSessionCoordinator.test-support";
import LongRewriteSourceDrawer from "./LongRewriteSourceDrawer.vue";
import { uiMessage } from "../../ui-feedback";
import type { LongRewriteSourceProps } from "./useLongRewriteSource";

const bookId = "longbook_rewrite";
const digest = "b".repeat(64);
function block(
  blockId: string,
  order: number,
  title: string,
  summaryText: string
): StoryBlock {
  return {
    blockId,
    order,
    title,
    summary: summaryText,
    revision: 1,
    chapterLabel: "第" + order + "章",
    scopeKind: "single_chapter_full",
    charCount: 9,
    estimatedTokens: 8,
    ranges: [
      {
        chapterId: "chapter_" + order,
        chapterOrder: order,
        startCodePoint: 0,
        endCodePoint: 9,
        sha256: digest,
        coverage: "full_chapter"
      }
    ],
    meta: { characters: ["林岚"], tags: [] },
    origin: "manual",
    createdAt: NOW,
    updatedAt: NOW
  };
}
const pending = block("block_ledger", 1, "河仓线索", "在河仓找到旧账册。");
const used = block("block_signal", 2, "渡船交易", "用灯号通知船家。");
const skipped = block("block_watch", 3, "城楼脱身", "趁换岗离开城楼。");
function makePack(
  packId: string,
  title: string,
  blocks: StoryBlock[]
): StoryBlockPack {
  return {
    schemaVersion: 1,
    packId,
    title,
    blocks,
    revision: 4,
    tags: [],
    createdAt: NOW,
    updatedAt: NOW,
    source: {
      kind: "analysis_source",
      sourceId: "source_river",
      fingerprint: digest,
      range: { start: 1, end: 3 },
      chapterCount: 3
    },
    chapters: [pending, used, skipped].map((entry) => ({
      chapterId: entry.ranges[0]!.chapterId,
      order: entry.order,
      title: entry.chapterLabel,
      charCount: 9,
      codePointLength: 9,
      textSha256: digest
    }))
  };
}
const pack = makePack("pack_river", "河仓旧案", [skipped, used, pending]);
const nextBlock = {
  ...pending,
  title: "新稿遇故人",
  summary: "林岚在雪桥相认。"
};
const nextPack = makePack("pack_snow", "雪桥纪事", [nextBlock]);
const originalText = "林岚抬起灯。\n船上有人应声。";
function packSummary(value: StoryBlockPack): StoryBlockPackSummary {
  return {
    packId: value.packId,
    title: value.title,
    revision: value.revision,
    tags: [],
    blockCount: value.blocks.length,
    chapterCount: value.chapters.length,
    totalChars: 27,
    sourceKind: value.source.kind,
    updatedAt: NOW
  };
}
function source(value: StoryBlockPack = pack): LongRewriteSource {
  return {
    packId: value.packId,
    packTitle: value.title,
    linkedAt: NOW,
    blockStatuses: { [used.blockId]: "used", [skipped.blockId]: "skipped" },
    blockNotes: {}
  };
}
function bound(
  id: string = bookId,
  value: StoryBlockPack = pack
): LongWorkspaceIndexSnapshot {
  return { ...index(id), rewriteSource: source(value) };
}
function receipt(
  workspaceIndex: LongWorkspaceIndexSnapshot
): LongOpenBookResult {
  const bookSummary = summary(workspaceIndex.bookId);
  return {
    summary: bookSummary,
    book: { ...bookSummary, workspaceIndex }
  } as LongOpenBookResult;
}
function readResult(
  value: StoryBlockPack,
  entry: StoryBlock,
  original: string
): StoryBlockReadResult {
  return {
    packId: value.packId,
    packRevision: value.revision,
    block: entry,
    text: original,
    contentHash: digest,
    segments: [
      {
        ...entry.ranges[0]!,
        chapterTitle: entry.chapterLabel,
        chapterCodePointLength: 9,
        text: original
      }
    ]
  };
}

const render = useBindingInteractions();
const planning = "参考所选块写大纲/章卡";
const drafting = "参考所选块重写/精编正文";

async function mount(initialIndex = bound()) {
  const props = shallowRef({
    book: { id: initialIndex.bookId },
    workspaceIndex: initialIndex
  });
  const onRewriteSourceUpdated = vi.fn(
    (workspaceIndex: LongWorkspaceIndexSnapshot) => {
      props.value = { ...props.value, workspaceIndex };
    }
  );
  const onWorkflowPrompt = vi.fn<(payload: { prompt: string }) => void>();
  type StoryApi = NonNullable<LongRewriteSourceProps["storyBlockApi"]>;
  type LongApi = NonNullable<LongRewriteSourceProps["longApi"]>;
  const storyBlockApi = {
    listPacks: vi.fn<StoryApi["listPacks"]>(async () =>
      [pack, nextPack].map(packSummary)
    ),
    getPack: vi.fn<StoryApi["getPack"]>(async ({ packId }) => {
      const result = [pack, nextPack].find((entry) => entry.packId === packId);
      if (!result) throw new Error("Unknown pack: " + packId);
      return result;
    }),
    readBlockText: vi.fn<StoryApi["readBlockText"]>(async () =>
      readResult(pack, used, originalText)
    )
  };
  const longApi = {
    bindRewriteSource: vi.fn<LongApi["bindRewriteSource"]>(),
    unbindRewriteSource: vi.fn<LongApi["unbindRewriteSource"]>(),
    updateRewriteBlockState: vi.fn<LongApi["updateRewriteBlockState"]>()
  };
  const view = render({
    render: () =>
      h(LongRewriteSourceDrawer, {
        ...props.value,
        storyBlockApi,
        longApi,
        onRewriteSourceUpdated,
        onWorkflowPrompt
      })
  });
  await settle();
  const titles = () =>
    descendants(view.root)
      .filter((node) => node.tag === "article")
      .map((article) =>
        text(find(article, "剧情块标题", (node) => node.tag === "strong"))
      );
  const checkbox = ({ title }: StoryBlock) =>
    find(
      view.root,
      title,
      (node) => node.props["aria-label"] === "选择 " + title
    );
  const row = (entry: StoryBlock) => checkbox(entry).parent!;
  const dialog = () =>
    find(view.body, "参考源确认框", (node) => node.props.role === "dialog");
  const previews = () =>
    descendants(view.root)
      .filter((node) => node.tag === "pre")
      .map(text);
  function check(entry: StoryBlock) {
    const node = checkbox(entry);
    // The custom host keeps rendered attributes separate from input properties.
    Object.assign(node, { checked: true, value: node.props.value });
    node.dispatchEvent(new Event("change"));
  }
  async function changeSource(workspaceIndex: LongWorkspaceIndexSnapshot) {
    props.value = { book: { id: workspaceIndex.bookId }, workspaceIndex };
    await settle();
  }
  async function expand() {
    click(button(view.root, "展开"));
    await settle();
  }
  return {
    ...view,
    storyBlockApi,
    longApi,
    onRewriteSourceUpdated,
    onWorkflowPrompt,
    titles,
    row,
    dialog,
    previews,
    check,
    changeSource,
    expand
  };
}

it("offers binding for an unbound book and publishes the returned workspace index", async () => {
  const view = await mount(index(bookId));
  const updated = bound();
  view.longApi.bindRewriteSource.mockResolvedValueOnce(receipt(updated));
  click(button(view.root, "挂载参考剧情块"));
  await settle();
  expect(view.storyBlockApi.listPacks).toHaveBeenCalledOnce();
  expect(button(view.dialog(), "确认挂载").props.disabled).toBe(true);
  await view.choose(view.dialog(), "选择剧情块集", pack.title);
  expect(view.longApi.bindRewriteSource).not.toHaveBeenCalled();
  click(button(view.dialog(), "确认挂载"));
  await settle();
  expect(view.longApi.bindRewriteSource).toHaveBeenCalledExactlyOnceWith({
    bookId,
    packId: pack.packId
  });
  expect(view.onRewriteSourceUpdated).toHaveBeenCalledExactlyOnceWith(updated);
  expect(text(view.root)).toContain("《河仓旧案》 · 已用 1 / 3");
});

it("loads on expansion and combines every status filter with keyword search", async () => {
  const view = await mount();
  expect(text(view.root)).toContain("《河仓旧案》 · 已用 1 / 3");
  expect(view.storyBlockApi.getPack).not.toHaveBeenCalled();
  await view.expand();
  expect(view.storyBlockApi.getPack).toHaveBeenCalledExactlyOnceWith({
    packId: pack.packId
  });
  expect(view.titles()).toEqual([pending.title, used.title, skipped.title]);
  for (const [status, titles] of [
    ["待用", [pending.title]],
    ["已用", [used.title]],
    ["跳过", [skipped.title]],
    ["全部", [pending.title, used.title, skipped.title]]
  ] as const) {
    await view.choose(view.root, "状态筛选", status);
    expect(view.titles()).toEqual(titles);
  }
  const search = find(
    view.root,
    "搜索剧情块",
    (node) => node.props["aria-label"] === "搜索剧情块"
  );
  input(search, " 灯号 ");
  await nextTick();
  expect(view.titles()).toEqual([used.title]);
  await view.choose(view.root, "状态筛选", "待用");
  expect(view.titles()).toEqual([]);
});

it("reads the block by ID and renders the returned original in the drawer", async () => {
  const view = await mount();
  await view.expand();
  click(button(view.row(used), "看原文"));
  await settle();
  expect(view.storyBlockApi.readBlockText).toHaveBeenCalledExactlyOnceWith({
    packId: pack.packId,
    blockId: used.blockId
  });
  expect(view.previews()).toEqual([originalText]);
  click(button(view.root, "关闭原文"));
  await nextTick();
  expect(view.previews()).toEqual([]);
});

it("refreshes the pack on reopening and refuses a preview from a newer revision", async () => {
  const warning = vi.spyOn(uiMessage, "warning");
  const view = await mount();
  await view.expand();
  click(button(view.root, "收起"));
  await settle();
  await view.expand();
  expect(view.storyBlockApi.getPack).toHaveBeenCalledTimes(2);
  const revised = { ...used, title: "更换渡船接头", revision: 2 };
  const latest = { ...pack, revision: 5, blocks: [revised] };
  view.storyBlockApi.getPack.mockResolvedValueOnce(latest);
  view.storyBlockApi.readBlockText.mockResolvedValue(
    readResult(latest, revised, originalText)
  );
  click(button(view.row(used), "看原文"));
  await settle();
  expect(view.previews()).toEqual([]);
  expect(view.titles()).toEqual([revised.title]);
  expect(warning).toHaveBeenCalledWith(
    "已同步最新剧情块，请重新选择要看的原文。"
  );
  click(button(view.row(revised), "看原文"));
  await settle();
  expect(view.previews()).toEqual([originalText]);
  warning.mockRestore();
});

it("saves a block status and rewrite note and renders both returned indexes", async () => {
  const view = await mount();
  const note = "改成用暗号交接，不沿用旧账册。";
  const afterStatus = {
    ...index(bookId, 2),
    rewriteSource: {
      ...source(),
      blockStatuses: {
        ...source().blockStatuses,
        [pending.blockId]: "used" as const
      }
    }
  };
  const afterNote = {
    ...afterStatus,
    updatedAt: index(bookId, 3).updatedAt,
    rewriteSource: {
      ...afterStatus.rewriteSource,
      blockNotes: { [pending.blockId]: note }
    }
  };
  view.longApi.updateRewriteBlockState
    .mockResolvedValueOnce(receipt(afterStatus))
    .mockResolvedValueOnce(receipt(afterNote));
  await view.expand();
  await view.choose(view.row(pending), "状态：河仓线索", "已用");
  expect(view.longApi.updateRewriteBlockState).toHaveBeenNthCalledWith(1, {
    bookId,
    blockId: pending.blockId,
    status: "used"
  });
  expect(view.onRewriteSourceUpdated).toHaveBeenNthCalledWith(1, afterStatus);
  expect(text(view.root)).toContain("已用 2 / 3");
  const noteInput = () =>
    find(
      view.row(pending),
      "改写备忘",
      (node) => node.props["aria-label"] === "改写备忘"
    );
  activate(noteInput(), "onChange", { target: { value: note } });
  await settle();
  expect(view.longApi.updateRewriteBlockState).toHaveBeenNthCalledWith(2, {
    bookId,
    blockId: pending.blockId,
    note
  });
  expect(view.onRewriteSourceUpdated).toHaveBeenNthCalledWith(2, afterNote);
  expect(noteInput().props.value).toBe(note);
});

it("composes planning and drafting prompts from exactly the checked blocks", async () => {
  const view = await mount();
  await view.expand();
  view.check(used);
  await nextTick();
  view.check(pending);
  await nextTick();
  click(button(view.root, planning));
  click(button(view.root, drafting));
  expect(view.onWorkflowPrompt).toHaveBeenCalledTimes(2);
  const calls = view.onWorkflowPrompt.mock.calls.map(([payload]) => payload);
  expect(calls).toEqual([
    {
      role: "planning",
      sendImmediately: false,
      prompt: expect.stringContaining("规划新书大纲或章卡")
    },
    {
      role: "drafting",
      sendImmediately: false,
      prompt: expect.stringContaining("重写或精编新书正文")
    }
  ]);
  for (const { prompt } of calls) {
    for (const entry of [pending, used]) {
      expect(prompt).toContain(
        "块 " +
          entry.blockId +
          "《" +
          entry.title +
          "》·" +
          entry.chapterLabel +
          "\n摘要：" +
          entry.summary
      );
    }
    expect(prompt).not.toContain(skipped.blockId);
  }
});

it.each(["book.id", "rewriteSource.packId"])(
  "clears blocks, checked IDs and original text when %s changes",
  async (key) => {
    const view = await mount();
    await view.expand();
    view.check(pending);
    await nextTick();
    click(button(view.row(used), "看原文"));
    await settle();
    expect(view.previews()).toEqual([originalText]);
    expect(button(view.root, planning).props.disabled).toBe(false);
    const id = key === "book.id" ? "longbook_next" : bookId;
    const replacement = {
      ...nextPack,
      packId: key === "book.id" ? pack.packId : nextPack.packId
    };
    const response = deferred<StoryBlockPack>();
    view.storyBlockApi.getPack.mockReturnValueOnce(response.promise);
    await view.changeSource(bound(id, replacement));
    expect(view.storyBlockApi.getPack).toHaveBeenLastCalledWith({
      packId: replacement.packId
    });
    expect(view.titles()).toEqual([]);
    expect(view.previews()).toEqual([]);
    expect(button(view.root, planning).props.disabled).toBe(true);
    response.resolve(replacement);
    await settle();
    expect(view.titles()).toEqual([nextBlock.title]);
    // The new pack has the same block ID, so a leaked selection would re-enable these buttons.
    expect(button(view.root, planning).props.disabled).toBe(true);
    expect(button(view.root, drafting).props.disabled).toBe(true);
  }
);

it("discards a late list and original-text response after changing source generations", async () => {
  const view = await mount();
  await view.expand();
  const oldText = deferred<StoryBlockReadResult>();
  const oldList = deferred<StoryBlockPack>();
  view.storyBlockApi.readBlockText.mockReturnValueOnce(oldText.promise);
  click(button(view.row(used), "看原文"));
  view.storyBlockApi.getPack.mockReturnValueOnce(oldList.promise);
  const middle = { ...pack, packId: "pack_middle", title: "途中参考" };
  await view.changeSource(bound(bookId, middle));
  expect(view.storyBlockApi.getPack).toHaveBeenLastCalledWith({
    packId: middle.packId
  });
  await view.changeSource(bound(bookId, nextPack));
  expect(view.storyBlockApi.getPack).toHaveBeenLastCalledWith({
    packId: nextPack.packId
  });
  oldText.resolve(readResult(pack, used, originalText));
  oldList.resolve(middle);
  await settle();
  expect(view.titles()).toEqual([nextBlock.title]);
  expect(
    view
      .nodes()
      .some((node) => node.props.class === "long-rewrite-source-preview")
  ).toBe(false);
});

it("unbinds after confirmation and synchronizes the unbound index", async () => {
  const view = await mount();
  const updated = index(bookId, 2);
  view.longApi.unbindRewriteSource.mockResolvedValueOnce(receipt(updated));
  click(button(view.root, "解绑"));
  await nextTick();
  expect(text(view.dialog())).toContain("确认解绑当前参考剧情块集？");
  click(button(view.dialog(), "取消"));
  await nextTick();
  expect(view.longApi.unbindRewriteSource).not.toHaveBeenCalled();
  click(button(view.root, "解绑"));
  await nextTick();
  click(button(view.dialog(), "解绑"));
  await settle();
  expect(view.longApi.unbindRewriteSource).toHaveBeenCalledExactlyOnceWith({
    bookId
  });
  expect(view.onRewriteSourceUpdated).toHaveBeenCalledExactlyOnceWith(updated);
  expect(button(view.root, "挂载参考剧情块").props.disabled).toBe(false);
  expect(view.titles()).toEqual([]);
});

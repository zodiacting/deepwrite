// @vitest-environment deepwrite-renderer
import { afterEach, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, reactive } from "vue";
import {
  upsertStyleAnchorInAgentsMd,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import {
  renderBindings,
  activate,
  type BindingNode
} from "./bookBindings.test-support";
import BookChapterStyleAnchors from "./BookChapterStyleAnchors.vue";
import {
  bookStyleAnchorSelections,
  booksWithStyleAnchor,
  booksWithLegacyAutoAnchor
} from "../composables/bookStyleAnchorState";
import { bookInitialStyleAnchors } from "../composables/bookStyleAnchorState";

const state = vi.hoisted(() => ({
  list: vi.fn(),
  save: vi.fn(),
  error: vi.fn(),
  success: vi.fn()
}));
vi.mock("../utils/derivedBookStyleAnchor", () => ({
  listBookStyleAnchorChapters: state.list,
  saveSelectedBookStyleAnchor: state.save
}));
vi.mock("../ui-feedback", () => ({
  uiMessage: { error: state.error, success: state.success }
}));
const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  bookStyleAnchorSelections.clear();
  bookInitialStyleAnchors.clear();
  booksWithStyleAnchor.clear();
  booksWithLegacyAutoAnchor.clear();
});
const chapters = [1, 2].map((i) => ({
  id: `c${i}`,
  kind: "chapter" as const,
  documentId: `b${i}`,
  title: `Chapter ${i}`
}));

it("shows the sourced initial passage and replaces its preview after a chapter is selected", async () => {
  const sample = {
    id: "fixture",
    title: "参考原书",
    author: "原作者",
    chapter: "第一章",
    sourceId: "fixture",
    sha256: "a".repeat(64),
    excerpt: "来源明确的测试正文，只有实际片段可作为锚点。".repeat(35)
  };
  const initial = upsertStyleAnchorInAgentsMd(
    "",
    sample.excerpt,
    "initial_excerpt",
    [],
    sample
  );
  if (!initial.ok) throw new Error("fixture");
  const view = await mount(initial.content);
  expect(label(view.root)).toContain("参考原书");
  expect(label(view.root)).toContain("原作者");
  expect(label(view.root)).toContain(sample.excerpt);
  expect(label(view.root)).toContain("查看当前真实文风片段");
  const selected = upsertStyleAnchorInAgentsMd(
    initial.content,
    "Author chapter prose",
    "book_chapters",
    [chapters[1]!]
  );
  state.save.mockResolvedValue(selected);
  activate(view.button("设为风格锚点"));
  await settle();
  expect(label(view.root)).not.toContain(sample.excerpt);
  expect(label(view.root)).toContain("Chapter 2");
});
const settle = async () => {
  for (let i = 0; i < 8; i++) {
    await Promise.resolve();
    await nextTick();
  }
};
function descendants(node: BindingNode): BindingNode[] {
  return [node, ...node.children.flatMap(descendants)];
}
function label(node: BindingNode): string {
  return node.text + node.children.map(label).join("");
}
async function mount(content = "# Book") {
  state.list.mockResolvedValue(chapters);
  state.save.mockImplementation(async (_api, _book, ids: string[]) =>
    upsertStyleAnchorInAgentsMd(
      "# Book",
      "Selected prose",
      "book_chapters",
      chapters.filter((c) => ids.includes(c.id))
    )
  );
  vi.stubGlobal("window", {
    maomaoxiezuo: {
      long: {
        readAgentsMd: async ({ bookId }: { bookId: string }) => ({
          bookId,
          content,
          truncated: false
        })
      }
    } as unknown as MaomaoxiezuoApi
  });
  const props = reactive({
    currentDocumentUnsaved: false,
    book: { id: "book", title: "Book", workspaceType: "long" as const },
    currentDocumentId: "b2"
  });
  const view = renderBindings(
    defineComponent({
      setup: () => () => {
        // The short editor renders badges from this shared map and passes a fresh
        // book object. A save/load must not turn that render into another reload.
        void bookStyleAnchorSelections.get(`long:${props.book.id}`);
        return h(BookChapterStyleAnchors, {
          ...props,
          book: { ...props.book }
        });
      }
    })
  );
  cleanups.push(() => view.app.unmount());
  await settle();
  const button = (text: string) => {
    const found = descendants(view.root).find(
      (node) => node.tag === "button" && label(node) === text
    );
    if (!found) throw new Error(`Missing ${text}`);
    return found;
  };
  return { ...view, button, props };
}
it("offers a prominent current-chapter toggle and persistent badge, and can remove it", async () => {
  const view = await mount();
  activate(view.button("设为风格锚点"));
  await settle();
  expect(state.save.mock.calls[0]?.[2]).toEqual(["c2"]);
  expect(bookStyleAnchorSelections.get("long:book")).toEqual([chapters[1]]);
  expect(label(view.root)).toContain("风格锚点");
  state.save.mockResolvedValue({ ok: true, content: "# Book" });
  activate(view.button("取消风格锚点"));
  await settle();
  expect(state.save.mock.calls[1]?.[2]).toEqual([]);
  expect(bookStyleAnchorSelections.get("long:book")).toEqual([]);
});
it("applies multiple selected checkboxes without mutating state before save", async () => {
  const view = await mount();
  activate(view.button("选择 / 调整章节"));
  await settle();
  const checkbox = descendants(view.root).find((node) => node.tag === "input");
  expect(checkbox).toBeDefined();
  const handler = checkbox!.props["onUpdate:modelValue"] as (
    value: string[]
  ) => void;
  handler(["c1", "c2"]);
  await nextTick();
  expect(bookStyleAnchorSelections.get("long:book")).toEqual([]);
  activate(view.button("应用所选章节"));
  await settle();
  expect(state.save.mock.calls[0]?.[2]).toEqual(["c1", "c2"]);
  expect(bookStyleAnchorSelections.get("long:book")).toEqual(chapters);
});
it("keeps existing badges on a failed save", async () => {
  const view = await mount();
  state.save.mockResolvedValue({ ok: false, reason: "conflict" });
  activate(view.button("设为风格锚点"));
  await settle();
  expect(state.error).toHaveBeenCalled();
  expect(bookStyleAnchorSelections.get("long:book")).toEqual([]);
});
it("shows and clears a legacy or manual anchor even without selected chapter IDs", async () => {
  const anchor = upsertStyleAnchorInAgentsMd(
    "# Book",
    "Author prose",
    "author_prose"
  );
  if (!anchor.ok) throw new Error("fixture");
  const view = await mount(anchor.content);
  expect(label(view.root)).toContain("当前使用手动、预设或旧版锚点");
  const clear = view.button("清空锚点");
  expect(clear.props.disabled).toBe(false);
  state.save.mockResolvedValue({ ok: true, content: "# Book" });
  activate(clear);
  await settle();
  expect(state.save.mock.calls[0]?.[2]).toEqual([]);
  expect(label(view.root)).toContain("未选择章节锚点");
});

it("labels a legacy automatic anchor and removes its notice after manual replacement", async () => {
  const old = upsertStyleAnchorInAgentsMd(
    "# Book",
    "Old prose",
    "book_chapter_1"
  );
  if (!old.ok) throw new Error("fixture");
  const view = await mount(old.content);
  expect(label(view.root)).toContain("旧版自动首章锚点（建议重新手动选章）");
  expect(state.save).not.toHaveBeenCalled();
  activate(view.button("设为风格锚点"));
  await settle();
  expect(state.save.mock.calls[0]?.[2]).toEqual(["c2"]);
  expect(label(view.root)).not.toContain("旧版自动首章锚点");
});

it("reflects an anchor cleared from another UI entry without reloading the editor", async () => {
  const old = upsertStyleAnchorInAgentsMd(
    "# Book",
    "Old prose",
    "book_chapter_1"
  );
  if (!old.ok) throw new Error("fixture");
  const view = await mount(old.content);
  expect(label(view.root)).toContain("旧版自动首章锚点");
  booksWithLegacyAutoAnchor.delete("long:book");
  await nextTick();
  expect(label(view.root)).not.toContain("旧版自动首章锚点");
});

it("reports rejected saves and leaves the picker usable for a retry", async () => {
  const view = await mount();
  state.save.mockRejectedValueOnce(new Error("offline"));
  activate(view.button("设为风格锚点"));
  await settle();
  expect(state.error).toHaveBeenCalledTimes(1);
  expect(view.button("设为风格锚点").props.disabled).toBe(false);
  expect(bookStyleAnchorSelections.get("long:book")).toEqual([]);
});
it("ignores a save result after switching books and unlocks the new book", async () => {
  const view = await mount();
  let finish!: (value: unknown) => void;
  state.save.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  activate(view.button("设为风格锚点"));
  view.props.book = { id: "other", title: "Other", workspaceType: "long" };
  await settle();
  finish({ ok: true, content: "# Stale" });
  await settle();
  expect(state.success).not.toHaveBeenCalled();
  expect(bookStyleAnchorSelections.get("long:book")).toEqual([]);
  expect(view.button("设为风格锚点").props.disabled).toBe(false);
});
it("does not extract stale disk prose while the current chapter has unsaved changes", async () => {
  const view = await mount();
  view.props.currentDocumentUnsaved = true;
  await nextTick();
  expect(view.button("设为风格锚点").props.disabled).toBe(true);
  activate(view.button("设为风格锚点"));
  await settle();
  expect(state.save).not.toHaveBeenCalled();
  activate(view.button("选择 / 调整章节"));
  await settle();
  expect(label(view.root)).toContain("请先保存正文");
  activate(view.button("取消"));
  await settle();
  expect(descendants(view.root).some((node) => node.tag === "input")).toBe(
    false
  );
});
it("allows clearing an anchor while the current manuscript has unsaved edits", async () => {
  const anchor = upsertStyleAnchorInAgentsMd("# Book", "Prose", "author_prose");
  if (!anchor.ok) throw new Error("fixture");
  const view = await mount(anchor.content);
  view.props.currentDocumentUnsaved = true;
  await nextTick();
  expect(view.button("清空锚点").props.disabled).toBe(false);
  state.save.mockResolvedValue({ ok: true, content: "# Book" });
  activate(view.button("清空锚点"));
  await settle();
  expect(state.save).toHaveBeenCalled();
});

it("keeps an in-flight anchor save authoritative when moving to another chapter", async () => {
  const view = await mount();
  let finish!: (value: unknown) => void;
  state.save.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  activate(view.button("设为风格锚点"));
  view.props.currentDocumentId = "b1";
  await settle();
  expect(state.list).toHaveBeenCalledTimes(1);
  const saved = upsertStyleAnchorInAgentsMd(
    "# Book",
    "Prose",
    "book_chapters",
    [chapters[1]!]
  );
  finish(saved);
  await settle();
  expect(bookStyleAnchorSelections.get("long:book")).toEqual([chapters[1]]);
  expect(state.success).toHaveBeenCalledTimes(1);
  expect(view.button("设为风格锚点").props.disabled).toBe(false);
});

it("does not reload when the parent recreates an equivalent book prop for badges", async () => {
  const view = await mount();
  expect(state.list).toHaveBeenCalledTimes(1);
  bookStyleAnchorSelections.set("long:book", [chapters[0]!]);
  await settle();
  expect(state.list).toHaveBeenCalledTimes(1);
  expect(label(view.root)).toContain("Chapter 1");
});

// @vitest-environment deepwrite-renderer
import { afterEach, expect, it, vi } from "vitest";
import { nextTick } from "vue";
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
  booksWithStyleAnchor.clear();
  booksWithLegacyAutoAnchor.clear();
});
const chapters = [1, 2].map((i) => ({
  id: `c${i}`,
  kind: "chapter" as const,
  documentId: `b${i}`,
  title: `Chapter ${i}`
}));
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
        readAgentsMd: async () => ({
          bookId: "book",
          content,
          truncated: false
        })
      }
    } as unknown as MaomaoxiezuoApi
  });
  const view = renderBindings(BookChapterStyleAnchors, {
    book: { id: "book", title: "Book", workspaceType: "long" },
    currentDocumentId: "b2"
  });
  cleanups.push(() => view.app.unmount());
  await settle();
  const button = (text: string) => {
    const found = descendants(view.root).find(
      (node) => node.tag === "button" && label(node) === text
    );
    if (!found) throw new Error(`Missing ${text}`);
    return found;
  };
  return { ...view, button };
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

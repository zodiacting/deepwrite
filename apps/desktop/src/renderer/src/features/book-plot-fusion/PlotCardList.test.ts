// @vitest-environment deepwrite-renderer
import { afterEach, describe, expect, it, vi } from "vitest";
import PlotCardList from "./PlotCardList.vue";
import {
  activate,
  renderBindings
} from "../../components/bookBindings.test-support";

const book = {
  id: "book-1",
  title: "短篇",
  bookType: "short" as const,
  genre: "悬疑" as const,
  status: "editing" as const,
  linkedMaterialIdsByKind: {
    character: [],
    gimmick: [],
    plot: [],
    draft: [],
    other: []
  },
  linkedSkillIdsByKind: { general: [], plot: [], style: [], other: [] },
  characterStructure: { format: "list" as const, items: [] },
  plotStructure: {
    format: "list" as const,
    items: [{ id: "plot-1", title: "第一卡", order: 1 }]
  },
  plotStages: [],
  documents: [],
  draft: {
    id: "draft",
    title: "正文",
    sections: [],
    createdAt: "2026-12-22T00:00:00.000Z",
    updatedAt: "2026-12-22T00:00:00.000Z"
  },
  projectRevision: 2,
  createdAt: "2026-12-22T00:00:00.000Z",
  updatedAt: "2026-12-22T00:00:00.000Z"
};

afterEach(() => vi.unstubAllGlobals());

describe("PlotCardList", () => {
  it("supports open, rename and two-step delete through the catalog mutation API", async () => {
    const snapshot = vi.fn().mockResolvedValue({ books: [book] });
    const mutateBookPlotStructure = vi
      .fn()
      .mockImplementation(async ({ mutation }) => ({
        ...book,
        plotStructure:
          mutation.type === "deleteItem"
            ? { format: "list", items: [] }
            : book.plotStructure,
        projectRevision: 3
      }));
    vi.stubGlobal("window", {
      maomaoxiezuo: { catalog: { snapshot, mutateBookPlotStructure } }
    });
    const open = vi.fn();
    const view = renderBindings(PlotCardList, {
      bookId: book.id,
      onOpen: open,
      onChanged: vi.fn()
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    const card = view
      .nodes()
      .find((node) => node.tag === "button" && node.text === "第一卡");
    expect(card).toBeDefined();
    await activate(card!);
    expect(open).toHaveBeenCalledWith("plot-1");
    const deleteButton = view
      .nodes()
      .find(
        (node) =>
          node.tag === "button" && node.props["aria-label"] === "删除剧情卡"
      );
    expect(deleteButton).toBeDefined();
    await activate(deleteButton!);
    const confirmButton = view
      .nodes()
      .find(
        (node) =>
          node.tag === "button" && node.props["aria-label"] === "确认删除"
      );
    expect(confirmButton).toBeDefined();
    await activate(confirmButton!);
    expect(mutateBookPlotStructure).toHaveBeenCalledWith(
      expect.objectContaining({
        mutation: { type: "deleteItem", itemId: "plot-1" }
      })
    );
    view.app.unmount();
  });

  it("offers the legacy text-to-list upgrade inside the compact fusion surface", async () => {
    const legacyBook = { ...book, plotStructure: { format: "text" as const } };
    const upgradedBook = {
      ...legacyBook,
      plotStructure: { format: "list" as const, items: [] }
    };
    const snapshot = vi.fn().mockResolvedValue({ books: [legacyBook] });
    const mutateBookPlotStructure = vi.fn().mockResolvedValue(upgradedBook);
    vi.stubGlobal("window", {
      maomaoxiezuo: { catalog: { snapshot, mutateBookPlotStructure } }
    });
    const changed = vi.fn();
    const view = renderBindings(PlotCardList, {
      bookId: legacyBook.id,
      compact: true,
      onChanged: changed
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(view.nodes().some((node) => node.text === "升级为剧情卡列表")).toBe(
      true
    );
    expect(view.nodes().some((node) => node.text === "新建剧情卡")).toBe(false);
    await activate(
      view.nodes().find((node) => node.text === "升级为剧情卡列表")!
    );
    expect(mutateBookPlotStructure).toHaveBeenCalledWith(
      expect.objectContaining({ mutation: { type: "upgradeToList" } })
    );
    expect(changed).toHaveBeenCalledOnce();
    view.app.unmount();
  });
});

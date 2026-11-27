import { afterEach, describe, expect, it, vi } from "vitest";
import ExportLongManuscriptDialog from "./ExportLongManuscriptDialog.vue";
import {
  flushExportDialog,
  mountExportDialog
} from "../../../test-utils/exportDialogRenderer";

vi.mock("../ui-feedback", () => ({ uiMessage: { error: vi.fn() } }));
const cleanups: Array<() => void> = [];
afterEach(async () => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  await flushExportDialog();
  vi.unstubAllGlobals();
});
const workspaceIndex = {
  plot: {
    volumes: [{ id: "volume-1", title: "第一卷", order: 0 }],
    chapterCards: [
      {
        id: "chapter-2",
        title: "第二章",
        volumeId: "volume-1",
        narrativeOrder: 2
      },
      {
        id: "chapter-1",
        title: "第一章",
        volumeId: "volume-1",
        narrativeOrder: 1
      }
    ]
  }
};

describe("unified long export dialog", () => {
  it("exports the selected format, mode, sections and volume/chapter scope", async () => {
    const getWorkspaceIndex = vi.fn(async () => ({ workspaceIndex }));
    vi.stubGlobal("window", { maomaoxiezuo: { long: { getWorkspaceIndex } } });
    const onExport = vi.fn();
    const dialog = mountExportDialog(ExportLongManuscriptDialog, {
      open: true,
      bookId: "long-1",
      bookTitle: "长篇",
      onExport
    });
    cleanups.push(dialog.unmount);
    await flushExportDialog();
    expect(getWorkspaceIndex).toHaveBeenCalledWith({ bookId: "long-1" });
    dialog.choose("md");
    dialog.choose("single-file");
    await flushExportDialog();
    expect(dialog.text()).toContain(".assets");
    dialog.choose("chapter-2", false);
    await flushExportDialog();
    dialog.submit();
    expect(onExport).toHaveBeenLastCalledWith({
      mode: "single-file",
      format: "md",
      sections: ["worldbuilding", "characters", "plot", "manuscript"],
      manuscriptChapterCardIds: ["chapter-1"]
    });
    dialog.choose("volume-1", false);
    await flushExportDialog();
    dialog.submit();
    expect(onExport).toHaveBeenCalledTimes(1);
    dialog.choose("volume-1");
    await flushExportDialog();
    dialog.submit();
    expect(onExport.mock.lastCall?.[0].manuscriptChapterCardIds).toEqual([
      "chapter-1",
      "chapter-2"
    ]);
    dialog.choose("manuscript", false);
    await flushExportDialog();
    dialog.submit();
    expect(onExport.mock.lastCall?.[0].manuscriptChapterCardIds).toEqual([]);
  });

  it("ignores stale chapter loads when switching books", async () => {
    let resolveFirst!: (value: unknown) => void;
    const getWorkspaceIndex = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveFirst = resolve;
          })
      )
      .mockResolvedValue({
        workspaceIndex: { plot: { volumes: [], chapterCards: [] } }
      });
    vi.stubGlobal("window", { maomaoxiezuo: { long: { getWorkspaceIndex } } });
    const onExport = vi.fn();
    const dialog = mountExportDialog(ExportLongManuscriptDialog, {
      open: true,
      bookId: "first",
      bookTitle: "长篇",
      onExport
    });
    cleanups.push(dialog.unmount);
    await flushExportDialog();
    dialog.props.bookId = "second";
    await flushExportDialog();
    resolveFirst({ workspaceIndex });
    await flushExportDialog();
    expect(dialog.text()).not.toContain("第一章");
    dialog.submit();
    expect(onExport).not.toHaveBeenCalled();
    dialog.choose("manuscript", false);
    await flushExportDialog();
    dialog.submit();
    expect(onExport.mock.lastCall?.[0]).toMatchObject({
      format: "txt",
      mode: "folder",
      manuscriptChapterCardIds: []
    });
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import ExportShortManuscriptDialog from "./ExportShortManuscriptDialog.vue";
import {
  flushExportDialog,
  mountExportDialog
} from "../../../test-utils/exportDialogRenderer";

const cleanups: Array<() => void> = [];
afterEach(async () => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  await flushExportDialog();
  vi.unstubAllGlobals();
});

describe("unified short and screenplay export dialog", () => {
  it.each(["short", "script"])(
    "selects Markdown and clipboard for %s and resets when reopened",
    async (workspaceType) => {
      const onExport = vi.fn();
      const dialog = mountExportDialog(ExportShortManuscriptDialog, {
        open: true,
        bookTitle: "测试作品",
        workspaceType,
        onExport
      });
      cleanups.push(dialog.unmount);
      await flushExportDialog();
      expect(dialog.text()).toContain(
        workspaceType === "script" ? "剧集正文" : "导语"
      );
      expect(
        dialog
          .nodes()
          .filter((node) => node.tag === "input")
          .map((node) => node.props.value)
      ).toEqual(["docx", "txt", "epub", "md", "clipboard"]);
      dialog.choose("md");
      await flushExportDialog();
      dialog.submit();
      expect(onExport).toHaveBeenLastCalledWith("md");
      dialog.choose("clipboard");
      await flushExportDialog();
      dialog.submit();
      expect(onExport).toHaveBeenLastCalledWith("clipboard");
      dialog.props.open = false;
      await flushExportDialog();
      expect(document.activeElement).toBe(dialog.opener);
      expect(dialog.nodes().some((node) => node.props.role === "dialog")).toBe(
        false
      );
      dialog.props.open = true;
      await flushExportDialog();
      dialog.submit();
      expect(onExport).toHaveBeenLastCalledWith("docx");
    }
  );

  it("blocks submit and close while exporting and restores them afterward", async () => {
    const onExport = vi.fn();
    const onClose = vi.fn();
    const dialog = mountExportDialog(ExportShortManuscriptDialog, {
      open: true,
      bookTitle: "作品",
      submitting: true,
      onExport,
      onClose
    });
    cleanups.push(dialog.unmount);
    await flushExportDialog();
    dialog.submit();
    dialog.fire(
      dialog.find((node) => node.props.role === "dialog"),
      "onKeydown",
      { key: "Escape" }
    );
    expect(onExport).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(
      dialog.nodes().find((node) => node.tag === "fieldset")?.props.disabled
    ).toBe(true);
    dialog.props.submitting = false;
    await flushExportDialog();
    dialog.fire(
      dialog.find((node) => node.props.role === "dialog"),
      "onKeydown",
      { key: "Escape" }
    );
    expect(onClose).toHaveBeenCalledOnce();
  });
});

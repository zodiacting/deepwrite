import { afterEach, describe, expect, it, vi } from "vitest";
import ExportLibraryPackageDialog from "./ExportLibraryPackageDialog.vue";
import {
  flushExportDialog,
  mountExportDialog
} from "../../../../test-utils/exportDialogRenderer";
const cleanups: Array<() => void> = [];
afterEach(async () => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  await flushExportDialog();
  vi.unstubAllGlobals();
});

describe("unified material library export dialog", () => {
  it.each(["library", "group"])(
    "shows %s scope, ZIP format and waits for explicit confirmation",
    async (type) => {
      const onSubmit = vi.fn();
      const onClose = vi.fn();
      const dialog = mountExportDialog(ExportLibraryPackageDialog, {
        target: {
          domain: "material",
          title: "素材",
          target: { type, id: "material-1" },
          memberCount: 2
        },
        submitting: false,
        onSubmit,
        onClose
      });
      cleanups.push(dialog.unmount);
      await flushExportDialog();
      expect(dialog.text()).toContain(type === "group" ? "2" : "全部条目");
      expect(
        dialog.nodes().find((node) => node.tag === "input")?.props.value
      ).toBe("zip");
      expect(onSubmit).not.toHaveBeenCalled();
      dialog.submit();
      expect(onSubmit).toHaveBeenCalledOnce();
      dialog.props.submitting = true;
      await flushExportDialog();
      dialog.submit();
      dialog.fire(
        dialog.find((node) => node.props.role === "dialog"),
        "onKeydown",
        { key: "Escape" }
      );
      expect(onSubmit).toHaveBeenCalledOnce();
      expect(onClose).not.toHaveBeenCalled();
      dialog.props.submitting = false;
      await flushExportDialog();
      dialog.fire(
        dialog.find((node) => node.props.role === "dialog"),
        "onKeydown",
        { key: "Escape" }
      );
      expect(onClose).toHaveBeenCalledOnce();
    }
  );
});

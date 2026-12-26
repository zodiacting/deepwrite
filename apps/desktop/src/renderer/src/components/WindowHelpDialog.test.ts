// @vitest-environment deepwrite-renderer
import { expect, it, vi } from "vitest";
import {
  activate,
  bindingText,
  useBindingInteractions
} from "./bookBindings.test-support";
import WindowHelpDialog from "./WindowHelpDialog.vue";

const bind = useBindingInteractions();

function exportButton(view: ReturnType<typeof bind>) {
  return view
    .nodes()
    .find(
      (node) =>
        node.tag === "button" && bindingText(node).trim() === "导出诊断日志"
    );
}

it("exports a sanitized diagnostic archive from Help when the bridge exists", async () => {
  const exportDiagnostics = vi
    .fn()
    .mockResolvedValue({ canceled: false, fileName: "diagnostics.zip" });
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      maomaoxiezuo: { system: { exportDiagnostics } }
    })
  );
  const view = bind(WindowHelpDialog);
  const button = exportButton(view);
  expect(button).toBeDefined();
  expect(button?.props.disabled).not.toBe(true);
  await activate(button!);
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  expect(exportDiagnostics).toHaveBeenCalledOnce();
});

it("keeps diagnostic export unavailable without the desktop bridge", () => {
  vi.stubGlobal("window", Object.assign(new EventTarget(), {}));
  const view = bind(WindowHelpDialog);
  expect(exportButton(view)?.props.disabled).toBe(true);
});

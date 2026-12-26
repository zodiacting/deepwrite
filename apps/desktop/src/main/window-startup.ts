import type { BrowserWindow } from "electron";
import type { StartupLog } from "./startup-log";

interface WindowStartupOptions {
  log: StartupLog;
  onFailure: (error: unknown) => void;
  show: boolean;
  timeoutMs?: number;
}

/** A hidden window must either finish loading or report a bounded startup failure. */
export function guardWindowStartup(
  window: BrowserWindow,
  options: WindowStartupOptions
) {
  const contents = window.webContents;
  let settled = false;
  let shown = false;
  const show = (): void => {
    if (!shown && !settled && !window.isDestroyed() && options.show) {
      shown = true;
      window.show();
    }
  };
  const cleanup = (): void => {
    settled = true;
    clearTimeout(timer);
    window.removeListener("ready-to-show", show);
    window.removeListener("closed", cleanup);
    contents.removeListener("did-finish-load", loaded);
    contents.removeListener("preload-error", preloadFailed);
    contents.removeListener("render-process-gone", rendererGone);
  };
  const fail = (error: unknown): void => {
    if (settled) return;
    cleanup();
    options.onFailure(error);
  };
  const loaded = (): void => {
    // Some machines never emit ready-to-show. A completed load is also sufficient.
    show();
    cleanup();
    options.log.write("window.loaded");
  };
  const preloadFailed = (_event: unknown, _path: string, error: Error): void =>
    fail(error);
  const rendererGone = (
    _event: unknown,
    details: Electron.RenderProcessGoneDetails
  ): void => {
    fail(
      Object.assign(new Error("Renderer exited during startup"), {
        code: details.exitCode
      })
    );
  };
  const timer = setTimeout(() => {
    fail(
      Object.assign(new Error("Window startup timed out"), {
        code: "WINDOW_STARTUP_TIMEOUT"
      })
    );
  }, options.timeoutMs ?? 30_000);
  timer.unref();
  window.once("ready-to-show", show);
  window.once("closed", cleanup);
  contents.once("did-finish-load", loaded);
  contents.once("preload-error", preloadFailed);
  contents.once("render-process-gone", rendererGone);
  return { fail };
}

/** Record actual Renderer responsiveness transitions without capturing content. */
export function observeRendererResponsiveness(
  contents: Pick<Electron.WebContents, "on" | "removeListener">,
  log: Pick<StartupLog, "write">
): () => void {
  const unresponsive = (): void => log.write("renderer.unresponsive");
  const responsive = (): void => log.write("renderer.responsive");
  let observing = true;
  contents.on("unresponsive", unresponsive);
  contents.on("responsive", responsive);
  return () => {
    if (!observing) return;
    observing = false;
    contents.removeListener("unresponsive", unresponsive);
    contents.removeListener("responsive", responsive);
  };
}

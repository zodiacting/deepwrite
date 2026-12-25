import type { BrowserWindow } from "electron";
import type { StartupLog } from "./startup-log";

/** Packaged apps always use their own build; development may fall back to it. */
export async function loadWindowRenderer(
  window: Pick<BrowserWindow, "loadURL" | "loadFile" | "isDestroyed">,
  indexPath: string,
  isPackaged: boolean,
  developmentUrl?: string
): Promise<"local" | "development" | undefined> {
  if (!isPackaged && developmentUrl) {
    try {
      await window.loadURL(developmentUrl);
      return "development";
    } catch {
      if (window.isDestroyed()) return;
      // The built renderer uses the same validated preload bridge.
    }
  }
  if (!window.isDestroyed()) {
    await window.loadFile(indexPath);
    return "local";
  }
}

/** Keep a later development reload failure from stranding the live app on an error page. */
export function recoverDevelopmentRenderer(
  window: Pick<
    BrowserWindow,
    "loadFile" | "isDestroyed" | "webContents" | "once"
  >,
  options: {
    indexPath: string;
    developmentUrl: string;
    log: StartupLog;
    onFailure(error: unknown): void;
  }
): void {
  const documentUrl = (raw: string): string | undefined => {
    try {
      const url = new URL(raw);
      url.hash = "";
      return url.href;
    } catch {
      return undefined;
    }
  };
  const expected = documentUrl(options.developmentUrl);
  let recovering = false;
  let local = false;
  const failed = (
    _event: unknown,
    code: number,
    _description: string,
    url: string,
    isMainFrame: boolean
  ): void => {
    if (
      !isMainFrame ||
      code === -3 ||
      !expected ||
      documentUrl(url) !== expected ||
      recovering ||
      local ||
      window.isDestroyed()
    )
      return;
    recovering = true;
    options.log.write("renderer.recovery.begin", { exitCode: code });
    // Leave the failed navigation's event stack before starting its replacement.
    void Promise.resolve()
      .then(async () => {
        if (window.isDestroyed()) return;
        await window.loadFile(options.indexPath);
        local = true;
        options.log.write("renderer.recovery.completed", {
          rendererSource: "local"
        });
      })
      .catch((error: unknown) => {
        options.log.write("renderer.recovery.failed", { error });
        if (!window.isDestroyed()) options.onFailure(error);
      })
      .finally(() => {
        recovering = false;
      });
  };
  // The BrowserWindow accessor throws once the native window has closed.
  if (window.isDestroyed()) return;
  const contents = window.webContents;
  contents.on("did-fail-load", failed);
  window.once("closed", () => contents.removeListener("did-fail-load", failed));
}

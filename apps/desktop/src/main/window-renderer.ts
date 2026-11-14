import type { BrowserWindow } from "electron";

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

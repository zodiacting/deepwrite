import { ipcMain, type BrowserWindow } from "electron";
import { MARKETPLACE_IPC_CHANNEL } from "@maomaoxiezuo/contracts";

export function registerMarketplaceIpc(options: {
  getMainWindow: () => BrowserWindow | undefined;
}): void {
  ipcMain.handle(MARKETPLACE_IPC_CHANNEL, async (event): Promise<never> => {
    const mainWindow = options.getMainWindow();
    if (
      !mainWindow ||
      mainWindow.isDestroyed() ||
      event.sender !== mainWindow.webContents
    ) {
      throw new Error("技能广场 IPC 请求来源无效。");
    }
    // Keep the channel for old preload callers, without account or network access.
    throw new Error("上游技能广场已停用，请使用毛毛云端技能库。");
  });
}

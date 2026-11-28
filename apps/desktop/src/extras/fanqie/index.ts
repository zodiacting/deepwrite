import type { BrowserWindow } from "electron";
import { IPC_EVENT_CHANNEL } from "@maomaoxiezuo/contracts";
import { FanqieClient } from "./client";
import { fanqieProgressEvent } from "./commands";
import { FanqieService } from "./service";
import { FanqieSession } from "./session";
import { fanqieRootDir } from "./root";

export interface FanqieRuntime {
  service: FanqieService;
  session: FanqieSession;
}

/** Main 进程持有的番茄资料运行时；首次使用时才创建。 */
export function createFanqieRuntime(
  getMainWindow: () => BrowserWindow | null
): FanqieRuntime {
  const session = new FanqieSession(getMainWindow);
  // 用 Node 的 fetch，才能可靠地带上登录后的 Cookie 头。
  const client = new FanqieClient({
    cookieHeader: () => session.cookieHeader()
  });
  const service = new FanqieService({
    client,
    rootDir: fanqieRootDir(),
    onProgress: (snapshot) => {
      const window = getMainWindow();
      if (!window || window.isDestroyed()) return;
      window.webContents.send(IPC_EVENT_CHANNEL, fanqieProgressEvent(snapshot));
    }
  });
  return { service, session };
}

export { FanqieError } from "./page-parsers";
export { handleFanqieCommand, type FanqieHandlers } from "./commands";
export type { FanqieCommand } from "@maomaoxiezuo/contracts";

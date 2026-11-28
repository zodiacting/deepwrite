import { BrowserWindow, session, shell } from "electron";
import type { FanqieLoginState } from "@maomaoxiezuo/contracts";

const PARTITION = "persist:fanqie-reader";
const LOGIN_COOKIE_NAMES = [
  "sessionid",
  "sessionid_ss",
  "sid_tt",
  "passport_assist_user",
  "passport_csrf_token"
];
const ALLOWED_NAVIGATION = [
  "fanqienovel.com",
  "toutiao.com",
  "douyin.com",
  "iesdouyin.com",
  "amemv.com",
  "bytedance.com",
  "snssdk.com",
  "zijieapi.com",
  "byteimg.com",
  "bytegoofy.com"
];

/** 用应用内窗口完成番茄登录，Cookie 只保留在本机 Electron 分区里。 */
export class FanqieSession {
  private loginWindow: BrowserWindow | null = null;
  private pending: Promise<FanqieLoginState> | null = null;

  constructor(private readonly getParentWindow: () => BrowserWindow | null) {}

  async login(): Promise<FanqieLoginState> {
    if (this.pending) {
      this.loginWindow?.focus();
      return this.pending;
    }
    this.pending = this.openLoginWindow().finally(() => {
      this.pending = null;
      this.loginWindow = null;
    });
    return this.pending;
  }

  async state(): Promise<FanqieLoginState> {
    const cookies = await this.browserSession().cookies.get({
      url: "https://fanqienovel.com"
    });
    const loggedIn = cookies.some(
      (cookie) =>
        LOGIN_COOKIE_NAMES.includes(cookie.name) &&
        typeof cookie.value === "string" &&
        cookie.value.length > 8
    );
    return {
      loggedIn,
      hint: loggedIn
        ? "已登录，可下载账号有权阅读的章节。"
        : "未登录时只能下载公开章节；登录后可继续下载后续章节。"
    };
  }

  async cookieHeader(): Promise<string> {
    const cookies = await this.browserSession().cookies.get({
      url: "https://fanqienovel.com"
    });
    return cookies
      .filter((cookie) => cookie.value)
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ");
  }

  async logout(): Promise<void> {
    const browser = this.browserSession();
    await browser.clearStorageData({
      origin: "https://fanqienovel.com",
      storages: ["cookies", "localstorage", "indexdb"]
    });
  }

  private browserSession(): Electron.Session {
    return session.fromPartition(PARTITION);
  }

  private openLoginWindow(): Promise<FanqieLoginState> {
    return new Promise((resolve) => {
      const parent = this.getParentWindow();
      const options: Electron.BrowserWindowConstructorOptions = {
        width: 520,
        height: 820,
        title: "登录番茄小说",
        autoHideMenuBar: true,
        webPreferences: {
          partition: PARTITION,
          nodeIntegration: false,
          contextIsolation: true,
          sandbox: true
        }
      };
      if (parent) options.parent = parent;
      const window = new BrowserWindow(options);
      this.loginWindow = window;
      window.setMenuBarVisibility(false);
      window.loadURL("https://fanqienovel.com/").catch(() => undefined);
      window.webContents.setWindowOpenHandler(({ url }) => {
        if (/^https?:\/\//iu.test(url)) void shell.openExternal(url);
        return { action: "deny" };
      });
      window.webContents.on("will-navigate", (event, url) => {
        if (!isAllowedNavigation(url)) {
          event.preventDefault();
          if (/^https?:\/\//iu.test(url)) void shell.openExternal(url);
        }
      });
      window.on("closed", () => {
        void this.state().then(resolve, () =>
          resolve({ loggedIn: false, hint: "登录窗口已关闭。" })
        );
      });
    });
  }
}

function isAllowedNavigation(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase();
    return ALLOWED_NAVIGATION.some(
      (domain) => host === domain || host.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
}

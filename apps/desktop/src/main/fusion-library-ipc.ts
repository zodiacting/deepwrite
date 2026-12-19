import { app, BrowserWindow, ipcMain, safeStorage } from "electron";
import {
  FUSION_LIBRARY_IPC_CHANNELS,
  FUSION_DESK_CHANNEL,
  DeskRequestSchema,
  FusionLibraryRemoveSchema,
  FusionLibrarySaveResultSchema,
  FusionLibrarySaveSchema,
  FusionCaseCatalogSchema,
  OfficialFusionCatalogSchema
} from "@maomaoxiezuo/contracts";
import { FusionLibraryStore } from "./fusion-library-store";
import {
  getOfficialFusionCatalog,
  getOfficialFusionCases
} from "./services/officialFusionCatalog";
import type { MaomaoAuthStatus } from "./services/maomaoAuthService";

function encryptedStore(userDataPath: string, accountId: string) {
  const available = async () => {
    if (
      process.platform === "linux" &&
      safeStorage.getSelectedStorageBackend() === "basic_text"
    )
      return false;
    return safeStorage.isAsyncEncryptionAvailable();
  };
  return new FusionLibraryStore(userDataPath, accountId, {
    async encrypt(value) {
      if (!(await available()))
        throw new Error("系统安全存储暂不可用，创意收藏未保存。");
      return safeStorage.encryptStringAsync(value);
    },
    async decrypt(value) {
      if (!(await available()))
        throw new Error("系统安全存储暂不可用，创意收藏未读取。");
      return (await safeStorage.decryptStringAsync(value)).result;
    }
  });
}

export function registerFusionLibraryIpc(
  getMainWindow: () => BrowserWindow | null | undefined,
  auth: { getStatus(): Promise<MaomaoAuthStatus> },
  userDataPath: string
): void {
  const verifySender = (event: Electron.IpcMainInvokeEvent) => {
    const window = getMainWindow();
    if (
      !window ||
      window.isDestroyed() ||
      event.sender !== window.webContents ||
      event.senderFrame !== window.webContents.mainFrame
    )
      throw new Error("创意库请求来源无效。");
  };
  const authorize = async (event: Electron.IpcMainInvokeEvent) => {
    verifySender(event);
    const status = await auth.getStatus();
    if (!status.authenticated || !status.user?.id)
      throw new Error("请登录后再访问私人创意收藏。");
    return encryptedStore(userDataPath, status.user.id);
  };
  if (import.meta.env.MODE === "fusion-desk" && !app.isPackaged) {
    const file = process.env.MAOMAOXIEZUO_FUSION_QUEUE,
      root = process.env.MAOMAOXIEZUO_FUSION_BOOKS;
    if (file && root) {
      let factory:
        Promise<import("./fusion-factory").FusionFactory> | undefined;
      ipcMain.handle(FUSION_DESK_CHANNEL, async (event, raw: unknown) => {
        verifySender(event);
        const input = DeskRequestSchema.parse(raw);
        if (
          (input.action === "append" ||
            input.action === "storyNext" ||
            input.action === "storySubmit") &&
          (await (await authorize(event)).listIdeas()).shelfKey !==
            input.shelfKey
        )
          throw new Error("账号已变更");
        try {
          if (
            input.action === "storyNext" ||
            input.action === "storySubmit" ||
            input.action === "produce" ||
            input.action === "status" ||
            input.action === "proof"
          ) {
            const encoder = process.env.MAOMAOXIEZUO_FUSION_ENCODER;
            factory ??= Promise.all([
              import("./fusion-factory"),
              import("./fusion-timeline")
            ]).then(
              ([{ FusionFactory }, { offlineEncoder }]) =>
                new FusionFactory(
                  file,
                  root,
                  Number(process.env.MAOMAOXIEZUO_FUSION_AI_LIMIT),
                  encoder ? offlineEncoder(encoder) : undefined
                )
            );
            return await (await factory).run(input);
          }
          const { FusionDeskStore } = await import("./fusion-desk-store");
          return await new FusionDeskStore(file, root).run(input);
        } catch {
          throw new Error("请检查书稿版本和本机审核队列。");
        }
      });
    }
  }
  ipcMain.handle(
    FUSION_LIBRARY_IPC_CHANNELS.progress,
    async (event, raw: unknown) => (await authorize(event)).progress(raw)
  );
  ipcMain.handle(FUSION_LIBRARY_IPC_CHANNELS.listIdeas, async (event) =>
    (await authorize(event)).listIdeas()
  );
  ipcMain.handle(
    FUSION_LIBRARY_IPC_CHANNELS.changeIdea,
    async (event, raw: unknown) => (await authorize(event)).changeIdea(raw)
  );
  ipcMain.handle(FUSION_LIBRARY_IPC_CHANNELS.list, async (event) =>
    (await authorize(event)).list()
  );
  ipcMain.handle(FUSION_LIBRARY_IPC_CHANNELS.officialCases, async (event) => {
    verifySender(event);
    return FusionCaseCatalogSchema.parse(await getOfficialFusionCases());
  });
  ipcMain.handle(
    FUSION_LIBRARY_IPC_CHANNELS.officialCatalog,
    async (event, channel: unknown) => {
      verifySender(event);
      return OfficialFusionCatalogSchema.parse(
        await getOfficialFusionCatalog(undefined, channel)
      );
    }
  );
  ipcMain.handle(
    FUSION_LIBRARY_IPC_CHANNELS.save,
    async (event, raw: unknown) =>
      FusionLibrarySaveResultSchema.parse(
        await (await authorize(event)).save(FusionLibrarySaveSchema.parse(raw))
      )
  );
  ipcMain.handle(
    FUSION_LIBRARY_IPC_CHANNELS.remove,
    async (event, raw: unknown) =>
      (await authorize(event)).remove(FusionLibraryRemoveSchema.parse(raw))
  );
}

import { ipcRenderer } from "electron";
import {
  FanqieBookResultSchema,
  FanqieLibraryResultSchema,
  FanqieLoginStateSchema,
  FanqieProgressEventEnvelopeSchema,
  FanqieSearchResultSchema,
  FanqieSimpleResultSchema,
  FanqieTaskResultSchema,
  IPC_EVENT_CHANNEL,
  createEnvelope,
  type FanqieApi,
  type FanqieBookResult,
  type FanqieLibraryResult,
  type FanqieLoginState,
  type FanqieProgressEvent,
  type FanqieSearchResult,
  type FanqieSimpleResult,
  type FanqieTaskResult
} from "@maomaoxiezuo/contracts";
import { browserId, invokeCommand } from "./invoke";

export const fanqieApi: FanqieApi = {
  async search(query): Promise<FanqieSearchResult> {
    const id = browserId("cmd_fanqie_search");
    return FanqieSearchResultSchema.parse(
      await invokeCommand<FanqieSearchResult>(
        createEnvelope("fanqie.search", { query }, { id, correlationId: id })
      )
    );
  },
  async book(bookId): Promise<FanqieBookResult> {
    const id = browserId("cmd_fanqie_book");
    return FanqieBookResultSchema.parse(
      await invokeCommand<FanqieBookResult>(
        createEnvelope("fanqie.book", { bookId }, { id, correlationId: id })
      )
    );
  },
  async start(bookId, chapterIds): Promise<FanqieTaskResult> {
    const id = browserId("cmd_fanqie_start");
    return FanqieTaskResultSchema.parse(
      await invokeCommand<FanqieTaskResult>(
        createEnvelope(
          "fanqie.start",
          { bookId, chapterIds },
          { id, correlationId: id }
        )
      )
    );
  },
  async cancel(): Promise<FanqieTaskResult> {
    const id = browserId("cmd_fanqie_cancel");
    return FanqieTaskResultSchema.parse(
      await invokeCommand<FanqieTaskResult>(
        createEnvelope("fanqie.cancel", {}, { id, correlationId: id })
      )
    );
  },
  async task(): Promise<FanqieTaskResult> {
    const id = browserId("cmd_fanqie_task");
    return FanqieTaskResultSchema.parse(
      await invokeCommand<FanqieTaskResult>(
        createEnvelope("fanqie.task", {}, { id, correlationId: id })
      )
    );
  },
  async library(): Promise<FanqieLibraryResult> {
    const id = browserId("cmd_fanqie_library");
    return FanqieLibraryResultSchema.parse(
      await invokeCommand<FanqieLibraryResult>(
        createEnvelope("fanqie.library", {}, { id, correlationId: id })
      )
    );
  },
  async removeBook(bookId): Promise<FanqieSimpleResult> {
    const id = browserId("cmd_fanqie_remove");
    return FanqieSimpleResultSchema.parse(
      await invokeCommand<FanqieSimpleResult>(
        createEnvelope("fanqie.removeBook", { bookId }, { id, correlationId: id })
      )
    );
  },
  async openFolder(bookId): Promise<FanqieSimpleResult> {
    const id = browserId("cmd_fanqie_open_folder");
    return FanqieSimpleResultSchema.parse(
      await invokeCommand<FanqieSimpleResult>(
        createEnvelope(
          "fanqie.openFolder",
          bookId ? { bookId } : {},
          { id, correlationId: id }
        )
      )
    );
  },
  async login(): Promise<FanqieLoginState> {
    const id = browserId("cmd_fanqie_login");
    return FanqieLoginStateSchema.parse(
      await invokeCommand<FanqieLoginState>(
        createEnvelope("fanqie.login", {}, { id, correlationId: id })
      )
    );
  },
  async loginState(): Promise<FanqieLoginState> {
    const id = browserId("cmd_fanqie_login_state");
    return FanqieLoginStateSchema.parse(
      await invokeCommand<FanqieLoginState>(
        createEnvelope("fanqie.loginState", {}, { id, correlationId: id })
      )
    );
  },
  async logout(): Promise<FanqieSimpleResult> {
    const id = browserId("cmd_fanqie_logout");
    return FanqieSimpleResultSchema.parse(
      await invokeCommand<FanqieSimpleResult>(
        createEnvelope("fanqie.logout", {}, { id, correlationId: id })
      )
    );
  },
  onProgress(listener: (event: FanqieProgressEvent) => void): () => void {
    const handler = (_event: Electron.IpcRendererEvent, raw: unknown): void => {
      const parsed = FanqieProgressEventEnvelopeSchema.safeParse(raw);
      if (parsed.success) listener(parsed.data);
    };
    ipcRenderer.on(IPC_EVENT_CHANNEL, handler);
    return () => {
      ipcRenderer.removeListener(IPC_EVENT_CHANNEL, handler);
    };
  }
};

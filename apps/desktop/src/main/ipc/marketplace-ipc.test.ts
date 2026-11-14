import type { BrowserWindow, IpcMainInvokeEvent } from "electron";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  MARKETPLACE_IPC_CHANNEL,
  MarketplaceIpcRequestSchema
} from "@maomaoxiezuo/contracts";
import { registerMarketplaceIpc } from "./marketplace-ipc";

const { handle, networkFetch } = vi.hoisted(() => ({
  handle: vi.fn(),
  networkFetch: vi.fn()
}));
vi.mock("electron", () => ({
  ipcMain: { handle },
  net: { fetch: networkFetch }
}));

function register(destroyed = false) {
  const sender = {};
  registerMarketplaceIpc({
    getMainWindow: () =>
      ({
        isDestroyed: () => destroyed,
        webContents: sender
      }) as unknown as BrowserWindow
  });
  expect(handle).toHaveBeenCalledWith(
    MARKETPLACE_IPC_CHANNEL,
    expect.any(Function)
  );
  const invoke = handle.mock.calls[0]![1] as (
    event: IpcMainInvokeEvent,
    request: unknown
  ) => Promise<never>;
  return { invoke, event: { sender } as IpcMainInvokeEvent };
}

describe("disabled upstream marketplace IPC", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(
    MarketplaceIpcRequestSchema.options.map(
      (schema) => schema.shape.operation.value
    )
  )(
    "rejects %s before attempting account or network access",
    async (operation) => {
      const { invoke, event } = register();
      await expect(invoke(event, { operation })).rejects.toThrow(
        "上游技能广场已停用，请使用毛毛云端技能库。"
      );
      expect(networkFetch).not.toHaveBeenCalled();
    }
  );

  it("also rejects malformed legacy calls", async () => {
    const { invoke, event } = register();
    await expect(invoke(event, null)).rejects.toThrow("上游技能广场已停用");
  });

  it("continues to reject foreign senders and destroyed windows", async () => {
    const { invoke } = register();
    await expect(
      invoke({ sender: {} } as IpcMainInvokeEvent, { operation: "session" })
    ).rejects.toThrow("请求来源无效");
    handle.mockClear();
    const destroyed = register(true);
    await expect(
      destroyed.invoke(destroyed.event, { operation: "session" })
    ).rejects.toThrow("请求来源无效");
  });
});

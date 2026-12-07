import { EventEmitter } from "node:events";
import { dialog, type BrowserWindow } from "electron";
import type { UpdateState } from "@maomaoxiezuo/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { offerStartupUpdate } from "./startup-update";

vi.mock("electron", () => ({
  dialog: { showMessageBox: vi.fn() }
}));

const available: UpdateState = {
  status: "available",
  currentVersion: "2.0.2",
  latestVersion: "2.0.3",
  releaseNotes: ["Release notes"],
  mandatory: false,
  canDownload: true,
  canInstall: false
};
const downloaded: UpdateState = {
  ...available,
  status: "downloaded",
  canDownload: false,
  canInstall: true
};

function setup() {
  const isQuitting = vi.fn(() => false);
  const isDestroyed = vi.fn(() => false);
  const isVisible = vi.fn(() => true);
  const isMinimized = vi.fn(() => false);
  const events = new EventEmitter();
  const window = Object.assign(events, {
    isDestroyed,
    isVisible,
    isMinimized
  }) as unknown as BrowserWindow;
  const getState = vi.fn(() => available);
  const updates = {
    check: vi.fn(async () => available),
    getState,
    download: vi.fn(async () => {
      getState.mockReturnValue(downloaded);
      return downloaded;
    }),
    install: vi.fn(async () => undefined)
  };
  const offer = () => offerStartupUpdate(window, updates, isQuitting);
  return {
    window,
    events,
    isDestroyed,
    isVisible,
    isMinimized,
    updates,
    offer
  };
}

const showMessageBox = vi.mocked(dialog.showMessageBox);

function choose(response: number): void {
  showMessageBox.mockResolvedValueOnce({ response, checkboxChecked: false });
}

describe("startup update offer", () => {
  beforeEach(() => showMessageBox.mockReset());

  it("shows a newer version and defaults to postponing", async () => {
    const { window, updates, offer } = setup();
    choose(1);
    await offer();

    expect(showMessageBox).toHaveBeenCalledExactlyOnceWith(
      window,
      expect.objectContaining({
        message: expect.stringContaining("2.0.3"),
        detail: "Release notes",
        buttons: ["立即更新", "稍后"],
        defaultId: 1,
        cancelId: 1
      })
    );
    expect(updates.download).not.toHaveBeenCalled();
    expect(updates.install).not.toHaveBeenCalled();
  });

  it.each(["not-available", "error", "unsupported"] as const)(
    "keeps startup quiet for %s",
    async (status) => {
      const { updates, offer } = setup();
      updates.check.mockResolvedValue({
        ...available,
        status,
        canDownload: false
      });
      await offer();
      expect(showMessageBox).not.toHaveBeenCalled();
      expect(updates.download).not.toHaveBeenCalled();
    }
  );

  it.each([0, 1])(
    "downloads after consent and installs only with a restart response of %i (0 = confirm)",
    async (response) => {
      const { updates, offer } = setup();
      choose(0);
      choose(response);
      await offer();

      expect(updates.download).toHaveBeenCalledTimes(1);
      expect(showMessageBox).toHaveBeenCalledTimes(2);
      expect(updates.install).toHaveBeenCalledTimes(response === 0 ? 1 : 0);
    }
  );

  it("reports download failure without asking for a restart", async () => {
    const { updates, offer } = setup();
    const failure: UpdateState = {
      ...available,
      status: "error",
      message: "Download failed"
    };
    updates.download.mockImplementation(async () => {
      updates.getState.mockReturnValue(failure);
      return failure;
    });
    choose(0);
    choose(0);
    await offer();

    expect(showMessageBox).toHaveBeenLastCalledWith(
      expect.any(Object),
      expect.objectContaining({ type: "warning", detail: "Download failed" })
    );
    expect(updates.install).not.toHaveBeenCalled();
  });

  it("drops the offer when the window closes during the check", async () => {
    const { isDestroyed, updates, offer } = setup();
    updates.check.mockImplementation(async () => {
      isDestroyed.mockReturnValue(true);
      return available;
    });
    await offer();
    expect(showMessageBox).not.toHaveBeenCalled();
  });

  it.each(["show", "restore", "focus"] as const)(
    "prompts once when a window that became unavailable during the check emits %s",
    async (event) => {
      const { events, isMinimized, isVisible, updates, offer } = setup();
      updates.check.mockImplementation(async () => {
        isVisible.mockReturnValue(event === "restore");
        isMinimized.mockReturnValue(event === "restore");
        return available;
      });
      choose(1);
      const pending = offer();
      await Promise.resolve();

      expect(showMessageBox).not.toHaveBeenCalled();
      isVisible.mockReturnValue(true);
      isMinimized.mockReturnValue(false);
      events.emit(event);
      await pending;
      events.emit(event);

      expect(showMessageBox).toHaveBeenCalledTimes(1);
      expect(updates.check).toHaveBeenCalledTimes(1);
      expect(updates.download).not.toHaveBeenCalled();
      expect(events.eventNames()).toEqual([]);
    }
  );

  it("releases the pending offer when a hidden window closes", async () => {
    const { events, isVisible, offer } = setup();
    isVisible.mockReturnValue(false);
    const pending = offer();
    await Promise.resolve();
    events.emit("closed");
    await pending;

    expect(showMessageBox).not.toHaveBeenCalled();
    expect(events.eventNames()).toEqual([]);
  });

  it("offers to restart after a window hidden during download returns", async () => {
    const { events, isVisible, updates, offer } = setup();
    updates.download.mockImplementation(async () => {
      isVisible.mockReturnValue(false);
      updates.getState.mockReturnValue(downloaded);
      return downloaded;
    });
    choose(0);
    choose(0);
    const pending = offer();
    await vi.waitFor(() => expect(events.listenerCount("show")).toBe(1));

    expect(showMessageBox).toHaveBeenCalledTimes(1);
    expect(updates.install).not.toHaveBeenCalled();
    isVisible.mockReturnValue(true);
    events.emit("show");
    await pending;

    expect(showMessageBox).toHaveBeenCalledTimes(2);
    expect(updates.install).toHaveBeenCalledTimes(1);
  });

  it("does not download a different release if the state changes during the prompt", async () => {
    const { updates, offer } = setup();
    showMessageBox.mockImplementationOnce(async () => {
      updates.getState.mockReturnValue({
        ...available,
        latestVersion: "2.0.4"
      });
      return { response: 0, checkboxChecked: false };
    });
    await offer();
    expect(updates.download).not.toHaveBeenCalled();
  });
});

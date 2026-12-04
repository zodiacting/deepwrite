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
  const window = { isDestroyed, isVisible } as unknown as BrowserWindow;
  const updates = {
    check: vi.fn(async () => available),
    getState: vi.fn(() => available),
    download: vi.fn(async () => downloaded),
    install: vi.fn(async () => undefined)
  };
  const offer = () => offerStartupUpdate(window, updates, isQuitting);
  return { window, isQuitting, isDestroyed, updates, offer };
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
    updates.download.mockResolvedValue({
      ...available,
      status: "error",
      message: "Download failed"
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

  it("does not download a different release if the state changes during the prompt", async () => {
    const { updates, offer } = setup();
    updates.getState.mockReturnValue({ ...available, latestVersion: "2.0.4" });
    choose(0);
    await offer();
    expect(updates.download).not.toHaveBeenCalled();
  });
});

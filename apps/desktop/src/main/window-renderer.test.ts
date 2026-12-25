import { EventEmitter } from "node:events";
import type { BrowserWindow } from "electron";
import { describe, expect, it, vi } from "vitest";
import {
  loadWindowRenderer,
  recoverDevelopmentRenderer
} from "./window-renderer";

function windowStub() {
  return {
    loadURL: vi.fn(async () => undefined),
    loadFile: vi.fn(async () => undefined),
    isDestroyed: vi.fn(() => false)
  };
}

describe("window renderer loading", () => {
  it("uses the development server when available", async () => {
    const window = windowStub();
    const source = await loadWindowRenderer(
      window,
      "/test/index.html",
      false,
      "https://example.test"
    );
    expect(source).toBe("development");
    expect(window.loadURL).toHaveBeenCalledWith("https://example.test");
    expect(window.loadFile).not.toHaveBeenCalled();
  });

  it("falls back to the built renderer when the development server is gone", async () => {
    const window = windowStub();
    window.loadURL.mockRejectedValue(new Error("ERR_CONNECTION_REFUSED"));
    const source = await loadWindowRenderer(
      window,
      "/test/index.html",
      false,
      "https://example.test"
    );
    expect(source).toBe("local");
    expect(window.loadFile).toHaveBeenCalledExactlyOnceWith("/test/index.html");
  });

  it("loads the local build without a development URL", async () => {
    const window = windowStub();
    const source = await loadWindowRenderer(window, "/test/index.html", false);
    expect(source).toBe("local");
    expect(window.loadURL).not.toHaveBeenCalled();
    expect(window.loadFile).toHaveBeenCalledWith("/test/index.html");
  });

  it("ignores an inherited development URL in a packaged application", async () => {
    const window = windowStub();
    const source = await loadWindowRenderer(
      window,
      "/test/resources/app.asar/out/renderer/index.html",
      true,
      "https://example.test"
    );
    expect(source).toBe("local");
    expect(window.loadURL).not.toHaveBeenCalled();
    expect(window.loadFile).toHaveBeenCalledExactlyOnceWith(
      "/test/resources/app.asar/out/renderer/index.html"
    );
  });

  it("does not load a fallback after the window is destroyed", async () => {
    const window = windowStub();
    window.loadURL.mockRejectedValue(new Error("ERR_ABORTED"));
    window.isDestroyed.mockReturnValue(true);
    const source = await loadWindowRenderer(
      window,
      "/test/index.html",
      false,
      "https://example.test"
    );
    expect(source).toBeUndefined();
    expect(window.loadFile).not.toHaveBeenCalled();
  });

  it("reports a missing local build to the startup error handler", async () => {
    const window = windowStub();
    window.loadFile.mockRejectedValue(new Error("ERR_FILE_NOT_FOUND"));
    await expect(
      loadWindowRenderer(window, "/test/index.html", true)
    ).rejects.toThrow("ERR_FILE_NOT_FOUND");
  });
});

describe("development reload recovery", () => {
  function setup() {
    const window = Object.assign(new EventEmitter(), windowStub(), {
      webContents: new EventEmitter()
    });
    const log = { path: "/test/startup.log", write: vi.fn() };
    const onFailure = vi.fn();
    recoverDevelopmentRenderer(window as unknown as BrowserWindow, {
      indexPath: "/test/index.html",
      developmentUrl: "http://example.test:5173/",
      log,
      onFailure
    });
    const fail = (
      code = -102,
      url = "http://example.test:5173/",
      mainFrame = true
    ) =>
      window.webContents.emit(
        "did-fail-load",
        {},
        code,
        "failed",
        url,
        mainFrame
      );
    return { window, log, onFailure, fail };
  }

  it("recovers a later failed main-frame reload to the local build", async () => {
    const { window, log, onFailure, fail } = setup();
    window.webContents.emit("did-finish-load");
    fail();
    await vi.waitFor(() =>
      expect(log.write).toHaveBeenCalledWith("renderer.recovery.completed", {
        rendererSource: "local"
      })
    );
    expect(window.loadFile).toHaveBeenCalledExactlyOnceWith("/test/index.html");
    expect(onFailure).not.toHaveBeenCalled();
  });

  it.each([
    [-3, "http://example.test:5173/", true],
    [-102, "http://example.test:5173/", false],
    [-102, "https://example.test:5173/", true],
    [-102, "http://example.test:5173/another-page", true],
    [-102, "file:///test/index.html", true]
  ] as const)(
    "ignores unrelated or cancelled loads: %s %s %s",
    async (code, url, mainFrame) => {
      const { window, fail } = setup();
      fail(code, url, mainFrame);
      await Promise.resolve();
      expect(window.loadFile).not.toHaveBeenCalled();
    }
  );

  it("deduplicates concurrent failures and never loops on the local fallback", async () => {
    const { window, log, fail } = setup();
    fail(-102, "http://example.test:5173/#workspace");
    fail();
    await vi.waitFor(() =>
      expect(log.write).toHaveBeenCalledWith("renderer.recovery.completed", {
        rendererSource: "local"
      })
    );
    fail(-6, "file:///test/index.html");
    fail();
    expect(window.loadFile).toHaveBeenCalledOnce();
  });

  it("reports a broken fallback without unhandled rejection or recursive reload", async () => {
    const { window, log, onFailure, fail } = setup();
    const error = Object.assign(new Error("not found"), {
      code: "ERR_FILE_NOT_FOUND"
    });
    window.loadFile.mockRejectedValue(error);
    fail();
    await vi.waitFor(() =>
      expect(onFailure).toHaveBeenCalledExactlyOnceWith(error)
    );
    fail(-6, "file:///test/index.html");
    expect(window.loadFile).toHaveBeenCalledOnce();
    expect(log.write).toHaveBeenCalledWith("renderer.recovery.failed", {
      error
    });
  });

  it("cancels a queued recovery and removes listeners when the window closes", async () => {
    const { window, fail, onFailure } = setup();
    fail();
    const contents = window.webContents;
    window.isDestroyed.mockReturnValue(true);
    Object.defineProperty(window, "webContents", {
      get() {
        throw new Error("Object has been destroyed");
      }
    });
    window.emit("closed");
    await Promise.resolve();
    expect(window.loadFile).not.toHaveBeenCalled();
    expect(contents.listenerCount("did-fail-load")).toBe(0);
    expect(onFailure).not.toHaveBeenCalled();
  });
});

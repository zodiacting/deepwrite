import { afterEach, describe, expect, it, vi } from "vitest";
import source from "./MaomaoLogin.vue?raw";

const ipv4 = /\b(?:\d{1,3}\.){3}\d{1,3}\b/u;

describe("MaomaoLogin privacy", () => {
  it("does not display a cloud endpoint or server address", () => {
    expect(source).not.toContain("连接到");
    expect(source).not.toMatch(/https?:\/\//iu);
    expect(source).not.toMatch(ipv4);
  });

  it("does not render raw errors returned by the IPC layer", () => {
    expect(source).not.toContain("error.message");
  });

  it("reloads the new application after a successful login", () => {
    expect(source).toContain(
      "response?.success && response.data?.authenticated"
    );
    expect(source).toContain("window.location.reload()");
  });
});

// Exercise the actual desktop entry, without mounting an editor or using credentials.
const root = vi.hoisted(() => ({
  provide: vi.fn().mockReturnThis(),
  use: vi.fn().mockReturnThis(),
  mount: vi.fn(),
  onUnmount: vi.fn()
}));
vi.mock("vue", () => ({ createApp: () => root }));
vi.mock("pinia", () => ({ createPinia: () => ({}) }));
vi.mock("../src/App.vue", () => ({ default: {} }));
vi.mock("./MaomaoLogin.vue", () => ({ default: {} }));
vi.mock("../src/i18n/StartupFailure.vue", () => ({ default: {} }));
vi.mock("../src/i18n", () => ({ i18n: {}, setAppLanguage: vi.fn() }));
vi.mock("../src/i18n/load-messages", () => ({ loadMessageCatalogs: vi.fn() }));
vi.mock("../src/i18n/bootstrap", () => ({ initializeAppLanguage: vi.fn() }));
vi.mock("../src/composables/nativeTextContextMenu", () => ({}));

describe("standalone login shutdown", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.resetModules();
  });

  async function start(authenticated: boolean) {
    const dispose = vi.fn();
    const onBeforeClose = vi.fn((_flush: () => Promise<void>) => dispose);
    vi.stubGlobal("navigator", { userAgent: "Mac", language: "zh-CN" });
    vi.stubGlobal("document", { documentElement: { dataset: {} } });
    vi.stubGlobal("window", {
      maomaoxiezuo: {
        maomaoAuth: {
          getStatus: async () => ({ success: true, data: { authenticated } })
        },
        conversationPersistence: { onBeforeClose }
      }
    });
    await import("../src/main");
    await vi.waitFor(() => expect(root.mount).toHaveBeenCalledTimes(1));
    return { onBeforeClose, dispose };
  }

  it("acknowledges close only after mounting the empty login root and cleans up", async () => {
    const { onBeforeClose, dispose } = await start(false);
    expect(onBeforeClose).toHaveBeenCalledTimes(1);
    expect(root.mount).toHaveBeenCalledBefore(onBeforeClose);
    await expect(onBeforeClose.mock.calls[0]![0]()).resolves.toBeUndefined();
    expect(root.onUnmount).toHaveBeenCalledWith(dispose);
  });

  it("never installs an empty acknowledgement over a writing session", async () => {
    const { onBeforeClose } = await start(true);
    expect(root.provide).toHaveBeenCalledOnce();
    expect(onBeforeClose).not.toHaveBeenCalled();
  });
});

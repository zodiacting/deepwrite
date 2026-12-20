import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import {
  invalidatePlotFusionRuntimeCaches,
  registerPlotFusionRuntimeCache
} from "./runtime-cache";
import { PlotFusionSessionStore } from "./session-store";
import { PlotFusionReferenceLibrary } from "./reference-library";
const profile = vi.hoisted(() => ({ root: "" }));
vi.mock("electron", () => ({
  app: { getPath: () => profile.root },
  safeStorage: { isEncryptionAvailable: () => false }
}));
it("invalidates running session and reference operations when credentials expire without bridge logout", async () => {
  profile.root = await mkdtemp(join(tmpdir(), "pf-expiry-"));
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("MAIN_VITE_CLOUD_CONFIG_BASE_URL", "https://cloud.example.test");
  const fetcher = vi.fn(async () =>
    Response.json({
      success: true,
      user: { id: "fixture", name: "fixture" },
      tokens: {
        accessToken: "invalid-test-access",
        refreshToken: "invalid-test-refresh",
        accessExpiresAt: new Date(Date.now() + 3600000).toISOString(),
        refreshExpiresAt: new Date(Date.now() + 7200000).toISOString()
      }
    })
  );
  vi.stubGlobal("fetch", fetcher);
  const { maomaoAuthService: auth } =
    await import("../../../main/services/maomaoAuthService");
  const store = new PlotFusionSessionStore(profile.root, () => "fixture");
  const library = new PlotFusionReferenceLibrary(profile.root, {
    auth,
    getAccountId: () => "fixture"
  });
  const unsubscribe = auth.onSessionChange(invalidatePlotFusionRuntimeCaches);
  const unregister = [
    registerPlotFusionRuntimeCache(store),
    registerPlotFusionRuntimeCache(library)
  ];
  try {
    await auth.login("fixture", "invalid-test-password");
    const epoch = store.epoch,
      signal = library["controller"].signal;
    vi.setSystemTime(Date.now() + 3 * 3600000);
    expect((await auth.getStatus()).authenticated).toBe(false);
    expect(signal.aborted).toBe(true);
    expect(store.epoch).toBe(epoch + 1);
    expect(fetcher).toHaveBeenCalledOnce();
  } finally {
    unsubscribe();
    for (const remove of unregister) remove();
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await rm(profile.root, { recursive: true, force: true });
  }
});

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ModelConfigStore } from "./model-config-store";
import {
  modelSmokeOptions,
  setDecompositionSmokeModel
} from "./smoke-model-config";
import { smokeErrorMessage } from "./smoke";

vi.mock("electron", () => ({
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: vi.fn()
  }
}));

const roots: string[] = [];
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await Promise.all(
    roots.splice(0).map((root) => rm(root, { recursive: true, force: true }))
  );
});

describe("Faux smoke model configuration", () => {
  it("uses the existing isolated writing catalog for decomposition UI and resolves only its current local fixture", async () => {
    vi.stubEnv("MAOMAOXIEZUO_SMOKE", "1");
    vi.stubEnv("MAOMAOXIEZUO_SMOKE_SUITE", "decomposition");
    const fetcher = vi.fn().mockRejectedValue(new Error("Network unavailable"));
    vi.stubGlobal("fetch", fetcher);
    const root = await mkdtemp(join(tmpdir(), "deepwrite-smoke-model-config-"));
    roots.push(root);
    setDecompositionSmokeModel({
      id: "local-writing-fixture",
      label: "隔离 writing 夹具",
      provider: "openai",
      modelId: "fixture",
      api: "openai-completions",
      baseUrl: "http://127.0.0.1:12345/v1",
      apiKey: "invalid-smoke-placeholder",
      reasoning: false,
      defaultThinkingLevel: "off",
      thinkingLevelOptions: ["low"],
      temperatureOptions: [0.1, 0.7, 1],
      contextWindow: 128000,
      maxTokens: 8192
    });
    try {
      const store = new ModelConfigStore(root, {
        appVersion: "1.0.0",
        ...modelSmokeOptions({
          MAOMAOXIEZUO_SMOKE: "1",
          MAOMAOXIEZUO_SMOKE_SUITE: "decomposition"
        })
      });
      await store.initialize();
      expect(await store.list()).toMatchObject({
        defaultModelId: "local-writing-fixture",
        models: [
          {
            id: "local-writing-fixture",
            provider: "maomao",
            managedBy: "maomao-writing"
          }
        ]
      });
      expect(await store.resolve("local-writing-fixture")).toMatchObject({
        provider: "openai",
        baseUrl: "http://127.0.0.1:12345/v1",
        apiKey: "invalid-smoke-placeholder"
      });
      expect(
        (await store.resolve("local-writing-fixture"))?.managedBy
      ).toBeUndefined();
      setDecompositionSmokeModel();
      expect((await store.list()).models).toHaveLength(0);
      await expect(store.resolve("local-writing-fixture")).rejects.toThrow();
      expect(fetcher).not.toHaveBeenCalled();
      const saved = JSON.parse(
        await readFile(join(root, "config", "models.json"), "utf8")
      );
      expect(saved.encryptedApiKeys).toEqual({});
    } finally {
      setDecompositionSmokeModel();
    }
  });
  it("does not allow the decomposition fixture to configure a regular profile", () => {
    vi.stubEnv("MAOMAOXIEZUO_SMOKE", "0");
    expect(() => setDecompositionSmokeModel()).toThrow("isolated smoke suite");
  });
  it("initializes and resolves without network credentials or secure storage", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("Network unavailable"));
    vi.stubGlobal("fetch", fetcher);
    const root = await mkdtemp(join(tmpdir(), "deepwrite-smoke-model-config-"));
    roots.push(root);
    const store = new ModelConfigStore(root, {
      appVersion: "1.0.0",
      ...modelSmokeOptions({ MAOMAOXIEZUO_SMOKE: "1" })
    });

    await store.initialize();
    await expect(store.list()).resolves.toMatchObject({
      models: [],
      defaultModelId: ""
    });
    await expect(store.resolve()).resolves.toBeUndefined();
    await expect(store.refreshFreeModels()).resolves.toMatchObject({
      models: []
    });
    expect(fetcher).not.toHaveBeenCalled();
    const saved = JSON.parse(
      await readFile(join(root, "config", "models.json"), "utf8")
    );
    expect(saved.encryptedApiKeys).toEqual({});
  });

  it.each([
    {},
    { MAOMAOXIEZUO_SMOKE: "0" },
    {
      MAOMAOXIEZUO_SMOKE: "1",
      MAOMAOXIEZUO_SMOKE_SUITE: "decomposition-real-model"
    }
  ])(
    "retains the real model catalog outside Faux smoke (%j)",
    (environment) => {
      expect(modelSmokeOptions(environment)).toEqual({});
    }
  );
});

describe("smoke error reporting", () => {
  it("reports a structured IPC rejection instead of losing its message", () => {
    expect(
      smokeErrorMessage({ code: "fixture.run_failed", message: "模型不可用" })
    ).toBe("fixture.run_failed: 模型不可用");
    expect(smokeErrorMessage(new Error("Desktop startup failed"))).toBe(
      "Desktop startup failed"
    );
    expect(smokeErrorMessage(undefined)).toBe("unknown");
  });
});

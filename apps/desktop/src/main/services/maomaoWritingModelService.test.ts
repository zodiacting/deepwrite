import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  MAOMAO_CLOUD_MODEL_PUBLIC_BASE_URL,
  parseMaomaoWritingCatalog
} from "../maomao-writing-models";
import { emptyCatalog, customModel } from "../model-config-store.test-support";
import { ModelConfigStore } from "../model-config-store";

vi.mock("electron", () => ({
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (text: string) => Buffer.from(text),
    decryptString: (bytes: Buffer) => bytes.toString()
  }
}));
vi.mock("./maomaoAuthService", () => ({
  maomaoAuthService: { getBootstrapCredential: vi.fn() }
}));
import { maomaoAuthService } from "./maomaoAuthService";
import { MaomaoWritingModelService } from "./maomaoWritingModelService";

const cloudBase = "https://cloud.example.test";
const entry = {
  value: "openai-compatible:test-main::writer",
  label: "Cloud writer",
  providerName: "Test main line",
  capabilities: { llm: { reasoningEffortOptions: ["low", "medium", "high"] } },
  writing: {
    contextWindow: 128000,
    maxTokens: 8192,
    inputPrice: 1,
    outputPrice: 2,
    supportsTools: true,
    supportsStreaming: true,
    protocol: "chat-completions",
    systemRole: "system",
    isDefault: true,
    tags: []
  }
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});
function auth() {
  vi.mocked(maomaoAuthService.getBootstrapCredential).mockImplementation(
    async (options) => ({
      baseUrl: cloudBase,
      accessToken: options?.forceRefresh
        ? "refreshed-test-token"
        : "invalid-test-token",
      sessionId: "00000000-0000-4000-8000-000000000001",
      userId: "test-user",
      headers: { "x-team-id": "test-team" }
    })
  );
}

describe("cloud writing catalog and Main-to-Agent credentials", () => {
  it("preserves line-qualified model keys, protocol, capacities and default without mixing other catalogs", () => {
    const catalog = parseMaomaoWritingCatalog({
      llm: [
        entry,
        {
          ...entry,
          value: "openai-compatible:test-responses::writer",
          writing: {
            ...entry.writing,
            protocol: "responses",
            isDefault: false
          }
        },
        { value: "unrelated", label: "Other catalog" },
        { ...entry, writing: { ...entry.writing, supportsTools: false } }
      ]
    });
    expect(catalog.models).toHaveLength(2);
    expect(catalog.models[0]).toMatchObject({
      modelId: entry.value,
      supportsDeveloperRole: false,
      maxTokens: 8192,
      reasoning: true,
      defaultThinkingLevel: "medium",
      managedBy: "maomao-writing",
      baseUrl: MAOMAO_CLOUD_MODEL_PUBLIC_BASE_URL
    });
    expect(catalog.models[1]?.api).toBe("openai-responses");
    expect(catalog.models[0]?.id).not.toBe(catalog.models[1]?.id);
    expect(catalog.defaultModelId).toBe(catalog.models[0]?.id);
  });

  it("refreshes a rejected access token once and retries the real catalog endpoint", async () => {
    auth();
    const fetcher = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(Response.json({ llm: [entry] }));
    vi.stubGlobal("fetch", fetcher);
    const service = new MaomaoWritingModelService();
    expect((await service.getCatalog()).models).toHaveLength(1);
    expect(fetcher.mock.calls[0]?.[0]).toBe(cloudBase + "/api/user/models");
    expect(
      new Headers(fetcher.mock.calls[1]?.[1]?.headers).get("authorization")
    ).toBe("Bearer refreshed-test-token");
    expect(maomaoAuthService.getBootstrapCredential).toHaveBeenCalledWith({
      forceRefresh: true,
      rejectedAccessToken: "invalid-test-token"
    });
    const config = await service.resolveRuntime(
      (await service.getCatalog()).models[0]!
    );
    expect(config.apiKey).toBe("invalid-test-token");
    expect(config.baseUrl).toBe(cloudBase);
    expect(config.cloudAuthHeaders?.["x-team-id"]).toBe("test-team");
  });

  it("keeps cloud entries and default after saving, but never persists account tokens or exposes them to Renderer", async () => {
    auth();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(Response.json({ llm: [entry] }))
    );
    const service = new MaomaoWritingModelService();
    const root = await mkdtemp(join(tmpdir(), "maomao-writing-store-test-"));
    try {
      const store = new ModelConfigStore(root, {
        freeModelCatalog: {
          initialize: async () => {},
          getCatalog: async () => emptyCatalog()
        },
        officialModelCatalog: {
          initialize: async () => {},
          getCatalog: async () => ({
            revision: "",
            enabled: false,
            message: "",
            manifestAvailable: false,
            defaultModelId: "",
            models: []
          })
        },
        writingModelCatalog: service
      });
      const initial = await store.list();
      expect(initial.models).toHaveLength(1);
      expect(initial.defaultModelId).toBe(initial.models[0]?.id);
      expect(JSON.stringify(initial)).not.toContain("test-token");
      expect(JSON.stringify(initial)).not.toContain(cloudBase);
      const saved = await store.save({
        models: initial.models,
        defaultModelId: initial.defaultModelId
      });
      expect(saved.defaultModelId).toBe(initial.defaultModelId);
      expect(saved.models).toHaveLength(1);
      await expect(
        store.save({
          models: [customModel()],
          defaultModelId: customModel().id
        })
      ).rejects.toThrow("当前仅支持服务器启用的云端 writing 模型");
      expect((await store.resolve(initial.defaultModelId))?.apiKey).toBe(
        "invalid-test-token"
      );
      const disk = await readFile(join(root, "config/models.json"), "utf8");
      expect(disk).not.toContain("test-token");
      expect(disk).not.toContain(cloudBase);
      expect((await store.resolveDraft(saved.models[0]!)).apiKey).toBe(
        "invalid-test-token"
      );
      service.invalidate();
      vi.mocked(maomaoAuthService.getBootstrapCredential).mockResolvedValue(
        null
      );
      expect((await store.list()).models).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

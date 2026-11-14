import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const state = vi.hoisted(() => ({ directory: "" }));
vi.mock("electron", () => ({
  app: { getPath: () => state.directory },
  safeStorage: {
    isEncryptionAvailable: () => true,
    encryptString: (text: string) => Buffer.from(text),
    decryptString: (bytes: Buffer) => bytes.toString()
  }
}));
const fetchMock = vi.fn();
const cloudBase = "https://cloud.example.test";
let service: (typeof import("./maomaoAuthService"))["maomaoAuthService"];
beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv("MAIN_VITE_CLOUD_CONFIG_BASE_URL", cloudBase);
  state.directory = await mkdtemp(path.join(tmpdir(), "maomao-auth-refresh-"));
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  service = (await import("./maomaoAuthService")).maomaoAuthService;
  const future = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  fetchMock.mockResolvedValueOnce(
    Response.json({
      success: true,
      user: { id: "test-user", name: "test-name" },
      tokens: {
        accessToken: "old-test-token",
        refreshToken: "test-refresh-token",
        accessExpiresAt: future,
        refreshExpiresAt: future
      }
    })
  );
  await service.login("test-name", "invalid-test-password");
  fetchMock.mockClear();
});
afterEach(async () => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(state.directory, { recursive: true, force: true });
});

describe("existing 毛毛 auth refresh lifecycle", () => {
  it("does not expose the cloud address in auth status", async () => {
    const status = await service.getStatus();
    expect(status).not.toHaveProperty("baseUrl");
    expect(JSON.stringify(status)).not.toContain("cloud.example.test");
  });

  it("reports a missing cloud endpoint without falling back to a literal address", async () => {
    vi.resetModules();
    vi.stubEnv("MAIN_VITE_CLOUD_CONFIG_BASE_URL", "");
    vi.stubEnv("VITE_CLOUD_CONFIG_BASE_URL", "");
    const { maomaoAuthService: unconfigured } =
      await import("./maomaoAuthService");
    await expect(
      unconfigured.login("test-name", "invalid-test-password")
    ).rejects.toThrow("毛毛云端服务地址未配置");
  });

  it("forces one refresh for a rejected but unexpired access token and shares concurrent refreshes", async () => {
    let release!: (value: Response) => void;
    const response = new Promise<Response>((resolve) => {
      release = resolve;
    });
    fetchMock.mockReturnValue(response);
    const first = service.getBootstrapCredential({ forceRefresh: true });
    const second = service.getBootstrapCredential({ forceRefresh: true });
    release(
      Response.json({
        success: true,
        tokens: {
          accessToken: "new-test-token",
          refreshToken: "new-test-refresh",
          accessExpiresAt: new Date(Date.now() + 3600000).toISOString(),
          refreshExpiresAt: new Date(Date.now() + 86400000).toISOString()
        }
      })
    );
    expect((await first)?.accessToken).toBe("new-test-token");
    expect((await second)?.accessToken).toBe("new-test-token");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(new URL(fetchMock.mock.calls[0]![0]).pathname).toBe(
      "/api/desktop/auth/refresh"
    );
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).refreshToken).toBe(
      "test-refresh-token"
    );
  });
});

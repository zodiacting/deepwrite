import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, rm } from "node:fs/promises";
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
        refreshExpiresAt: new Date(Date.now() + 90 * 86400000).toISOString()
      }
    })
  );
  await service.login("test-name", "invalid-test-password");
  fetchMock.mockClear();
});
afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  await rm(state.directory, { recursive: true, force: true });
});

function refreshResponse(token = "new-test-token"): Response {
  return Response.json({
    success: true,
    tokens: {
      accessToken: token,
      refreshToken: "new-test-refresh",
      accessExpiresAt: new Date(Date.now() + 3600000).toISOString(),
      refreshExpiresAt: new Date(Date.now() + 86400000).toISOString()
    }
  });
}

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

  it("coalesces expired-token refreshes and reuses the rotated token for delayed 401 responses", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const initial = (await service.getBootstrapCredential())!;
    fetchMock.mockImplementation(async () => refreshResponse());
    vi.setSystemTime(Date.now() + 24 * 3600000 - 60000);
    const credentials = await Promise.all(
      Array.from({ length: 32 }, () => service.getBootstrapCredential())
    );
    expect(
      credentials.every((value) => value?.accessToken === "new-test-token")
    ).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(
      (
        await service.getBootstrapCredential({
          sessionId: initial.sessionId,
          rejectedAccessToken: initial.accessToken!
        })
      )?.accessToken
    ).toBe("new-test-token");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(credentials[0]?.sessionId).toBe(initial.sessionId);
  });

  it.each([401, 403])(
    "requires login when refresh is rejected with %s",
    async (status) => {
      fetchMock.mockResolvedValue(new Response(null, { status }));
      expect(
        await service.getBootstrapCredential({ forceRefresh: true })
      ).toBeNull();
      expect((await service.getStatus()).authenticated).toBe(false);
      await expect(
        readFile(path.join(state.directory, "maomao-auth.json"))
      ).rejects.toMatchObject({ code: "ENOENT" });
    }
  );

  it("keeps the login after a temporary refresh network failure", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(
      service.getBootstrapCredential({ forceRefresh: true })
    ).rejects.toThrow("fetch failed");
    expect((await service.getStatus()).authenticated).toBe(true);
    fetchMock.mockResolvedValueOnce(refreshResponse());
    expect(
      (await service.getBootstrapCredential({ forceRefresh: true }))
        ?.accessToken
    ).toBe("new-test-token");
  });

  it.each([true, false])(
    "never resurrects logout when an old refresh finishes (success=%s)",
    async (success) => {
      let finish!: (response: Response) => void;
      const pending = new Promise<Response>((resolve) => {
        finish = resolve;
      });
      fetchMock
        .mockReturnValueOnce(pending)
        .mockResolvedValueOnce(Response.json({ success: true }));
      const original = (await service.getBootstrapCredential())!;
      const refresh = service.getBootstrapCredential({ forceRefresh: true });
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
      await service.logout();
      finish(success ? refreshResponse() : new Response(null, { status: 401 }));
      expect(await refresh).toBeNull();
      expect(
        await service.getBootstrapCredential({ sessionId: original.sessionId })
      ).toBeNull();
      expect((await service.getStatus()).authenticated).toBe(false);
    }
  );

  it.each([true, false])(
    "does not overwrite a new login with an old refresh (success=%s)",
    async (success) => {
      let finish!: (response: Response) => void;
      fetchMock.mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          finish = resolve;
        })
      );
      const original = (await service.getBootstrapCredential())!;
      const refresh = service.getBootstrapCredential({ forceRefresh: true });
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
      const future = new Date(Date.now() + 86400000).toISOString();
      fetchMock.mockResolvedValueOnce(
        Response.json({
          success: true,
          user: { id: "other-test-user", name: "other-test-user" },
          tokens: {
            accessToken: "other-test-token",
            refreshToken: "other-test-refresh",
            accessExpiresAt: future,
            refreshExpiresAt: future
          }
        })
      );
      await service.login("other-test-user", "invalid-test-password");
      finish(success ? refreshResponse() : new Response(null, { status: 401 }));
      expect(await refresh).toBeNull();
      expect(
        await service.getBootstrapCredential({
          sessionId: original.sessionId,
          rejectedAccessToken: original.accessToken!
        })
      ).toBeNull();
      expect((await service.getBootstrapCredential())?.accessToken).toBe(
        "other-test-token"
      );
      const stored = JSON.parse(
        await readFile(path.join(state.directory, "maomao-auth.json"), "utf8")
      );
      expect(
        JSON.parse(Buffer.from(stored.session, "base64").toString()).tokens
          .accessToken
      ).toBe("other-test-token");
      expect(fetchMock).toHaveBeenCalledTimes(2);
    }
  );
});

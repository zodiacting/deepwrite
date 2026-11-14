import { randomUUID } from "node:crypto";
import { app, safeStorage } from "electron";
import path from "node:path";
import fs from "node:fs/promises";
import {
  MaomaoAuthConfigError,
  MaomaoAuthHttpError,
  MaomaoAuthRejectedError,
  describeMaomaoAuthError
} from "./maomao-auth-error";

const DESKTOP_AUTH_TIMEOUT_MS = 8000;
const DESKTOP_AUTH_REFRESH_SKEW_MS = 120_000;
const CLOUD_NOT_CONFIGURED_MESSAGE =
  "毛毛云端服务地址未配置，请更新应用后重试。";

const trimUrl = (value?: string): string =>
  String(value || "")
    .trim()
    .replace(/\/+$/, "");

/** Resolve the cloud endpoint only from ignored env files, never from source. */
const readCloudBaseUrl = (): string => {
  const configured = [
    process.env.MAIN_VITE_CLOUD_CONFIG_BASE_URL,
    process.env.VITE_CLOUD_CONFIG_BASE_URL,
    import.meta.env.MAIN_VITE_CLOUD_CONFIG_BASE_URL,
    import.meta.env.VITE_CLOUD_CONFIG_BASE_URL
  ]
    .map((value) => trimUrl(value))
    .find(Boolean);
  return configured || "";
};

const MAOMAO_CLOUD_BASE_URL = readCloudBaseUrl();

const requireCloudBaseUrl = (): string => {
  if (!MAOMAO_CLOUD_BASE_URL) {
    throw new MaomaoAuthConfigError(CLOUD_NOT_CONFIGURED_MESSAGE);
  }
  return MAOMAO_CLOUD_BASE_URL;
};

export interface MaomaoAuthUser {
  id: string;
  username: string;
  displayName?: string | null;
  email?: string | null;
  role?: string | null;
  approvalStatus?: string | null;
}

/** Renderer-facing status; the cloud address must never be added here. */
export interface MaomaoAuthStatus {
  authenticated: boolean;
  user: MaomaoAuthUser | null;
}

interface MaomaoAuthTokens {
  accessToken: string;
  refreshToken: string;
  accessExpiresAt?: string | null;
  refreshExpiresAt?: string | null;
}

interface MaomaoStoredSession {
  baseUrl: string;
  activeOrganizationId?: string | null;
  activeTeamId?: string | null;
  user: {
    id: string;
    name: string;
    displayName?: string | null | undefined;
    email?: string | null | undefined;
    role?: string | null | undefined;
    approvalStatus?: string | null | undefined;
  };
  tokens: MaomaoAuthTokens;
}

interface MaomaoAuthPayload {
  success?: boolean;
  message?: string;
  memberships?: Array<{ organizationId: string; teamId?: string | null }>;
  user?: {
    id: string;
    name: string;
    displayName?: string;
    email?: string;
    role?: string;
    approvalStatus?: string;
  };
  tokens?: {
    accessToken: string;
    refreshToken: string;
    accessExpiresAt?: string;
    refreshExpiresAt?: string;
  };
}

interface MaomaoRefreshPayload {
  success?: boolean;
  message?: string;
  tokens?: {
    accessToken: string;
    refreshToken: string;
    accessExpiresAt?: string;
    refreshExpiresAt?: string;
  };
}

const buildUrl = (baseUrl: string, endpoint: string): string =>
  `${trimUrl(baseUrl)}${endpoint.startsWith("/") ? endpoint : `/${endpoint}`}`;

const readJson = async <T>(response: Response): Promise<T | null> => {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
};

const readErrorMessage = async (response: Response): Promise<string> => {
  const payload = await readJson<{ message?: string; error?: string }>(
    response
  );
  return payload?.message || payload?.error || `HTTP ${response.status}`;
};

const normalizeUser = (
  payload:
    MaomaoStoredSession["user"] | MaomaoAuthPayload["user"] | undefined | null
): MaomaoAuthUser | null => {
  const id = String(payload?.id || "").trim();
  const username = String(payload?.name || "").trim();
  if (!id || !username) return null;
  return {
    id,
    username,
    displayName: payload?.displayName || null,
    email: payload?.email || null,
    role: payload?.role || null,
    approvalStatus: payload?.approvalStatus || null
  };
};

const hasUsableAccessToken = (
  session: MaomaoStoredSession | null
): session is MaomaoStoredSession => {
  return Boolean(String(session?.tokens?.accessToken || "").trim());
};

const hasUsableRefreshToken = (
  session: MaomaoStoredSession | null
): session is MaomaoStoredSession => {
  return Boolean(String(session?.tokens?.refreshToken || "").trim());
};

const isExpiredAt = (value?: string | null): boolean => {
  if (!value) return true;
  const timestamp = Date.parse(value);
  if (Number.isNaN(timestamp)) return true;
  return timestamp <= Date.now() + DESKTOP_AUTH_REFRESH_SKEW_MS;
};

class MaomaoAuthService {
  private session: MaomaoStoredSession | null = null;
  private deviceId: string | null = null;
  private refreshInFlight: Promise<MaomaoStoredSession | null> | null = null;
  private configPath: string;
  private initialization: Promise<void> | null = null;

  constructor() {
    this.configPath = path.join(app.getPath("userData"), "maomao-auth.json");
  }

  async init(): Promise<void> {
    this.initialization ??= (async () => {
      await this.loadSession();
      await this.loadOrCreateDeviceId();
    })();
    await this.initialization;
  }

  private async loadSession(): Promise<void> {
    try {
      const data = await fs.readFile(this.configPath, "utf8");
      const encrypted = JSON.parse(data);
      if (encrypted.session && safeStorage.isEncryptionAvailable()) {
        const decrypted = safeStorage.decryptString(
          Buffer.from(encrypted.session, "base64")
        );
        this.session = JSON.parse(decrypted) as MaomaoStoredSession;
      }
    } catch {
      this.session = null;
    }
  }

  private async saveSession(
    session: MaomaoStoredSession | null
  ): Promise<void> {
    this.session = session;
    try {
      if (session && safeStorage.isEncryptionAvailable()) {
        const json = JSON.stringify(session);
        const encrypted = safeStorage.encryptString(json);
        await fs.mkdir(path.dirname(this.configPath), { recursive: true });
        await fs.writeFile(
          this.configPath,
          JSON.stringify({ session: encrypted.toString("base64") }),
          "utf8"
        );
      } else {
        await fs.unlink(this.configPath).catch(() => {});
      }
    } catch (error) {
      console.error("[MaomaoAuthService] Failed to save session:", error);
    }
  }

  private async loadOrCreateDeviceId(): Promise<string> {
    if (this.deviceId) return this.deviceId;

    const deviceIdPath = path.join(
      app.getPath("userData"),
      "maomao-device-id.txt"
    );
    try {
      this.deviceId = (await fs.readFile(deviceIdPath, "utf8")).trim();
      if (this.deviceId) return this.deviceId;
    } catch {
      // File doesn't exist or is empty
    }

    this.deviceId = randomUUID();
    await fs.mkdir(path.dirname(deviceIdPath), { recursive: true });
    await fs.writeFile(deviceIdPath, this.deviceId, "utf8");
    return this.deviceId;
  }

  private async fetchJson<T>(input: string, init?: RequestInit): Promise<T> {
    const response = await fetch(input, {
      ...init,
      signal: AbortSignal.timeout(DESKTOP_AUTH_TIMEOUT_MS)
    });
    if (!response.ok) {
      throw new MaomaoAuthHttpError(
        await readErrorMessage(response),
        response.status
      );
    }
    const payload = await readJson<T>(response);
    if (!payload) {
      throw new MaomaoAuthRejectedError(
        "毛毛云端服务返回了无法识别的响应，请稍后重试。"
      );
    }
    return payload;
  }

  private toStatus(session: MaomaoStoredSession | null): MaomaoAuthStatus {
    return {
      authenticated: Boolean(
        session && hasUsableAccessToken(session) && normalizeUser(session.user)
      ),
      user: normalizeUser(session?.user)
    };
  }

  private mapLoginPayload(
    baseUrl: string,
    payload: MaomaoAuthPayload
  ): MaomaoStoredSession {
    const user = normalizeUser(payload.user);
    const accessToken = String(payload.tokens?.accessToken || "").trim();
    const refreshToken = String(payload.tokens?.refreshToken || "").trim();
    if (!user || !accessToken || !refreshToken) {
      throw new Error("Missing auth session data");
    }

    return {
      baseUrl,
      activeOrganizationId: payload.memberships?.[0]?.organizationId || null,
      activeTeamId: payload.memberships?.[0]?.teamId || null,
      user: {
        id: user.id,
        name: user.username,
        displayName: user.displayName,
        email: user.email,
        role: user.role,
        approvalStatus: user.approvalStatus
      },
      tokens: {
        accessToken,
        refreshToken,
        accessExpiresAt: payload.tokens?.accessExpiresAt || null,
        refreshExpiresAt: payload.tokens?.refreshExpiresAt || null
      }
    };
  }

  async login(username: string, password: string): Promise<MaomaoAuthStatus> {
    await this.init();
    const baseUrl = requireCloudBaseUrl();
    const deviceId = await this.loadOrCreateDeviceId();

    const payload = await this.fetchJson<MaomaoAuthPayload>(
      buildUrl(baseUrl, "/api/desktop/auth/login"),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          password,
          deviceId
        })
      }
    );

    if (!payload.success) {
      throw new MaomaoAuthRejectedError(
        payload.message || "登录失败，请检查用户名和密码后重试。"
      );
    }

    const session = this.mapLoginPayload(baseUrl, payload);
    await this.saveSession(session);
    return this.toStatus(session);
  }

  async logout(): Promise<void> {
    const session = this.session;
    if (session && hasUsableAccessToken(session)) {
      try {
        await this.fetchJson(
          buildUrl(session.baseUrl, "/api/desktop/auth/logout"),
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.tokens.accessToken}`
            }
          }
        );
      } catch (error) {
        console.warn(
          "[MaomaoAuthService] Logout request failed:",
          describeMaomaoAuthError(error)
        );
      }
    }
    await this.saveSession(null);
  }

  async getStatus(): Promise<MaomaoAuthStatus> {
    await this.init();
    await this.refreshIfNeeded();
    return this.toStatus(this.session);
  }

  async getBootstrapCredential(options?: { forceRefresh?: boolean }): Promise<{
    baseUrl: string;
    accessToken: string | null;
    userId?: string;
    headers?: { "x-organization-id"?: string; "x-team-id"?: string };
  } | null> {
    await this.init();
    await this.refreshIfNeeded(options?.forceRefresh);
    if (!this.session || !hasUsableAccessToken(this.session)) return null;
    return {
      baseUrl: this.session.baseUrl,
      accessToken: this.session.tokens.accessToken,
      userId: this.session.user.id,
      headers: {
        ...(this.session.activeOrganizationId
          ? { "x-organization-id": this.session.activeOrganizationId }
          : {}),
        ...(this.session.activeTeamId
          ? { "x-team-id": this.session.activeTeamId }
          : {})
      }
    };
  }

  private async refreshIfNeeded(forceRefresh = false): Promise<void> {
    if (!this.session) return;
    if (!hasUsableAccessToken(this.session)) {
      await this.saveSession(null);
      return;
    }
    if (!forceRefresh && !isExpiredAt(this.session.tokens.accessExpiresAt))
      return;
    if (
      !hasUsableRefreshToken(this.session) ||
      isExpiredAt(this.session.tokens.refreshExpiresAt)
    ) {
      await this.saveSession(null);
      return;
    }

    if (this.refreshInFlight) {
      await this.refreshInFlight;
      return;
    }

    this.refreshInFlight = this.refreshSession(this.session);
    try {
      const refreshed = await this.refreshInFlight;
      if (refreshed) {
        await this.saveSession(refreshed);
      } else {
        await this.saveSession(null);
      }
    } finally {
      this.refreshInFlight = null;
    }
  }

  private async refreshSession(
    session: MaomaoStoredSession
  ): Promise<MaomaoStoredSession | null> {
    try {
      const deviceId = await this.loadOrCreateDeviceId();
      const payload = await this.fetchJson<MaomaoRefreshPayload>(
        buildUrl(session.baseUrl, "/api/desktop/auth/refresh"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            refreshToken: session.tokens.refreshToken,
            deviceId
          })
        }
      );

      if (!payload.success || !payload.tokens) {
        return null;
      }

      return {
        ...session,
        tokens: {
          accessToken: payload.tokens.accessToken,
          refreshToken: payload.tokens.refreshToken,
          accessExpiresAt: payload.tokens.accessExpiresAt || null,
          refreshExpiresAt: payload.tokens.refreshExpiresAt || null
        }
      };
    } catch (error) {
      if (
        error instanceof MaomaoAuthHttpError &&
        (error.status === 401 || error.status === 403)
      ) {
        return null;
      }
      throw error;
    }
  }
}

export const maomaoAuthService = new MaomaoAuthService();

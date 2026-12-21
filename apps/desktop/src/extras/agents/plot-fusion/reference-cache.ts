import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes
} from "node:crypto";
import {
  lstat,
  readdir,
  rm,
  writeFile,
  rename,
  unlink
} from "node:fs/promises";
import { join } from "node:path";
import { missing, readRegular, safeDirectory } from "./session-files";
export type ReferenceContext = Readonly<{
  accountId: string;
  epoch: number;
  signal: AbortSignal;
}>;

export interface PlotFusionSecureStorage {
  isAvailable(): Promise<boolean>;
  encrypt(value: string): Promise<string>;
  decrypt(value: string): Promise<string>;
}

type CacheEntry = { iv: string; tag: string; data: string };
const MAX_CACHE_BYTES = 256 * 1024 * 1024;
const hash = (value: string) =>
  createHash("sha256").update(value, "utf8").digest("hex");

export const secureStorage: PlotFusionSecureStorage = {
  async isAvailable() {
    const { safeStorage } = await import("electron");
    return (
      !!safeStorage &&
      (process.platform !== "linux" ||
        safeStorage.getSelectedStorageBackend() !== "basic_text") &&
      safeStorage.isAsyncEncryptionAvailable()
    );
  },
  async encrypt(value: string) {
    const { safeStorage } = await import("electron");
    return (await safeStorage.encryptStringAsync(value)).toString("base64");
  },
  async decrypt(value: string) {
    const { safeStorage } = await import("electron");
    return (await safeStorage.decryptStringAsync(Buffer.from(value, "base64")))
      .result;
  }
};

const MAX_MEMORY_BYTES = 64 * 1024 * 1024;
const MAX_ENTRIES = 200;
export class PlotFusionReferenceCache {
  private readonly memory = new Map<string, Buffer>();
  private memoryBytes = 0;
  private readonly keys = new Map<string, Buffer>();
  private epoch = 0;
  private readonly pendingKeys = new Map<string, Promise<Buffer | null>>();
  private readonly clearing = new Map<string, Promise<void>>();
  constructor(
    private readonly userDataPath: string,
    private readonly getAccountId: () =>
      string | null | undefined | Promise<string | null | undefined>,
    private readonly secureStorage: PlotFusionSecureStorage,
    private readonly namespace: "ref-cache" | "wire-cache" = "ref-cache"
  ) {}
  invalidateRuntimeCache() {
    this.epoch++;
    for (const key of this.keys.values()) key.fill(0);
    this.keys.clear();
    this.pendingKeys.clear();
    for (const value of this.memory.values()) value.fill(0);
    this.memory.clear();
    this.memoryBytes = 0;
  }
  private forget(id: string) {
    const old = this.memory.get(id);
    if (old) {
      this.memoryBytes -= old.length;
      old.fill(0);
      this.memory.delete(id);
    }
  }
  private remember(id: string, value: Buffer) {
    this.forget(id);
    if (value.length > MAX_MEMORY_BYTES) return;
    while (
      this.memoryBytes + value.length > MAX_MEMORY_BYTES ||
      this.memory.size >= MAX_ENTRIES
    )
      this.forget(this.memory.keys().next().value!);
    this.memory.set(id, Buffer.from(value));
    this.memoryBytes += value.length;
  }
  private path(account: string) {
    return join(
      this.userDataPath,
      "plot-fusion",
      this.namespace,
      hash(account)
    );
  }
  clearAccount(account: string) {
    this.invalidateRuntimeCache();
    const dir = this.path(account);
    const existing = this.clearing.get(dir);
    if (existing) return existing;
    const clearing = (async () => {
      try {
        await safeDirectory(this.userDataPath, dir, false);
        await rm(dir, { recursive: true, force: true });
      } catch (error) {
        if (!missing(error)) throw error;
      }
    })();
    this.clearing.set(dir, clearing);
    // Failed removal must block this partition, not unlock stale ciphertext.
    void clearing.then(
      () => {
        if (this.clearing.get(dir) === clearing) this.clearing.delete(dir);
      },
      () => undefined
    );
    return clearing;
  }
  private async context(cacheKey: string, ctx?: ReferenceContext) {
    const epoch = this.epoch;
    const check = () => {
      if (epoch !== this.epoch || ctx?.signal.aborted)
        throw new Error("账号已切换，请重新载入缓存。");
    };
    const account = ctx?.accountId || (await this.getAccountId()) || "local";
    check();
    const dir = this.path(account);
    await this.clearing.get(dir);
    check();
    await safeDirectory(this.userDataPath, join(dir, "objects"));
    check();
    return {
      dir,
      check,
      id: `${dir}:${cacheKey}`,
      path: join(dir, "objects", `${hash(cacheKey)}.bin`)
    };
  }
  private async sessionKey(dir: string, check: () => void) {
    check();
    const existing = this.keys.get(dir) ?? this.pendingKeys.get(dir);
    if (existing) return existing;
    const task = this.loadKey(dir, check);
    this.pendingKeys.set(dir, task);
    try {
      return await task;
    } finally {
      if (this.pendingKeys.get(dir) === task) this.pendingKeys.delete(dir);
    }
  }
  private async createKey(dir: string, check: () => void) {
    const path = join(dir, "data-key.enc");
    const key = randomBytes(32);
    try {
      const encrypted = await this.secureStorage.encrypt(
        key.toString("base64")
      );
      check();
      await safeDirectory(this.userDataPath, dir, false);
      check();
      await writeFile(path, encrypted, { mode: 0o600, flag: "wx" });
      check();
      return key;
    } catch (error) {
      key.fill(0);
      throw error;
    }
  }

  /**
   * Reference blobs are a disposable cache. If the OS safe-storage key was
   * rotated (for example after switching between a packaged build and the
   * local Electron preview), the encrypted per-account cache key cannot be
   * recovered. Drop only this account's cache and recreate its key instead of
   * surfacing the low-level safeStorage error as an authorization failure.
   */
  private async resetIncompatibleKey(dir: string, check: () => void) {
    await safeDirectory(this.userDataPath, dir, false);
    check();
    await rm(join(dir, "data-key.enc"), { force: true });
    await rm(join(dir, "objects"), { recursive: true, force: true });
    check();
  }

  private async loadKey(dir: string, check: () => void) {
    const available = await this.secureStorage.isAvailable().catch(() => false);
    check();
    if (!available) return null;
    await safeDirectory(this.userDataPath, dir, false);
    check();
    const path = join(dir, "data-key.enc");
    let key: Buffer | undefined;
    try {
      const file = await readRegular(path, 64 * 1024).catch((error) => {
        if (!missing(error)) throw error;
        return null;
      });
      check();
      if (file !== null) {
        try {
          key = Buffer.from(await this.secureStorage.decrypt(file), "base64");
          check();
          if (key.length !== 32) throw new Error("参考缓存密钥损坏。");
        } catch {
          key?.fill(0);
          key = undefined;
          await this.resetIncompatibleKey(dir, check);
          key = await this.createKey(dir, check);
        }
      } else {
        key = await this.createKey(dir, check);
      }
      this.keys.set(dir, key);
      return key;
    } catch (error) {
      key?.fill(0);
      throw error;
    }
  }
  async remove(cacheKey: string, ctx?: ReferenceContext) {
    const { id, path, check } = await this.context(cacheKey, ctx);
    check();
    this.forget(id);
    await rm(path, { force: true });
    check();
  }
  async get(cacheKey: string, ctx?: ReferenceContext): Promise<Buffer | null> {
    const { dir, check, id, path } = await this.context(cacheKey, ctx);
    check();
    const hit = this.memory.get(id);
    if (hit) {
      this.memory.delete(id);
      this.memory.set(id, hit);
      return Buffer.from(hit);
    }
    const key = await this.sessionKey(dir, check);
    check();
    if (!key) return null;
    try {
      await safeDirectory(this.userDataPath, join(dir, "objects"), false);
      check();
      const serialized = await readRegular(path, 32 * 1024 * 1024 + 1024);
      check();
      const entry = JSON.parse(serialized) as CacheEntry;
      const decipher = createDecipheriv(
        "aes-256-gcm",
        key,
        Buffer.from(entry.iv, "base64")
      );
      decipher.setAAD(Buffer.from(cacheKey));
      decipher.setAuthTag(Buffer.from(entry.tag, "base64"));
      const value = Buffer.concat([
        decipher.update(Buffer.from(entry.data, "base64")),
        decipher.final()
      ]);
      check();
      this.remember(id, value);
      return value;
    } catch {
      check();
      return null;
    }
  }
  async set(cacheKey: string, value: Buffer, ctx?: ReferenceContext) {
    const { dir, check, id, path } = await this.context(cacheKey, ctx);
    check();
    const key = await this.sessionKey(dir, check);
    check();
    if (key) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(cacheKey));
      const data = Buffer.concat([cipher.update(value), cipher.final()]);
      const entry: CacheEntry = {
        iv: iv.toString("base64"),
        tag: cipher.getAuthTag().toString("base64"),
        data: data.toString("base64")
      };
      const temp = `${path}.${randomBytes(8).toString("hex")}.tmp`;
      const objects = join(dir, "objects");
      await safeDirectory(this.userDataPath, objects, false);
      check();
      try {
        await writeFile(temp, JSON.stringify(entry), {
          mode: 0o600,
          flag: "wx"
        });
        check();
        await safeDirectory(this.userDataPath, objects, false);
        check();
        await rename(temp, path);
        check();
      } finally {
        await unlink(temp).catch(() => undefined);
      }
      check();
      await this.evict(objects, check);
      check();
    }
    this.remember(id, value);
  }
  private async evict(objects: string, check: () => void) {
    const entries = [];
    const names = await readdir(objects);
    check();
    for (const name of names) {
      if (!/^[a-f0-9]{64}\.bin$/u.test(name)) continue;
      const path = join(objects, name);
      const info = await lstat(path).catch(() => null);
      check();
      if (info?.isFile())
        entries.push({ path, bytes: info.size, modifiedAt: info.mtimeMs });
    }
    let total = entries.reduce((sum, e) => sum + e.bytes, 0);
    for (const entry of entries.sort((a, b) => a.modifiedAt - b.modifiedAt)) {
      if (total <= MAX_CACHE_BYTES) break;
      await rm(entry.path, { force: true });
      check();
      total -= entry.bytes;
    }
  }
}

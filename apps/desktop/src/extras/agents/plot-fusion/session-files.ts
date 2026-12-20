import { createHash, randomUUID } from "node:crypto";
import {
  constants,
  lstat,
  open,
  mkdir,
  rename,
  unlink,
  writeFile,
  realpath
} from "node:fs/promises";
import { join, relative, sep, isAbsolute, dirname } from "node:path";
import { MAX_PLOT_FUSION_SESSION_BYTES as MAX_SESSION_BYTES } from "@maomaoxiezuo/contracts";
import { withConfigurationLock } from "../../../main/configuration-lock";

export function missing(error: unknown) {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}
// Trust only the application's userData root. Never recursively create through
// an unchecked intermediate directory (including the configuration lock path).
export async function safeDirectory(root: string, path: string, create = true) {
  const base = await realpath(root);
  const suffix = relative(root, path);
  if (!suffix || isAbsolute(suffix) || suffix.split(sep).includes(".."))
    throw new Error("融梗目录越界。");
  let current = root;
  for (const name of suffix.split(sep)) {
    current = join(current, name);
    if (create)
      await mkdir(current, { mode: 0o700 }).catch((error) => {
        if (error.code !== "EEXIST") throw error;
      });
    const info = await lstat(current);
    if (
      !info.isDirectory() ||
      info.isSymbolicLink() ||
      relative(base, await realpath(current)) !== relative(root, current)
    )
      throw new Error("融梗目录不允许使用符号链接。");
  }
}
export async function readRegular(path: string, limit: number) {
  const before = await lstat(path);
  if (!before.isFile() || before.nlink !== 1)
    throw new Error("只允许读取普通融梗文件。");
  const handle = await open(
    path,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)
  );
  try {
    const stat = await handle.stat();
    if (
      !stat.isFile() ||
      stat.nlink !== 1 ||
      before.dev !== stat.dev ||
      before.ino !== stat.ino
    )
      throw new Error("只允许读取普通融梗文件。");
    if (stat.size > limit) throw new Error("融梗文件超过大小限制。");
    return await handle.readFile("utf8");
  } finally {
    await handle.close();
  }
}
export class FusionFiles {
  readonly root: string;
  readonly index: string;
  readonly sessions: string;
  readonly slices: string;
  constructor(
    private readonly userDataPath: string,
    readonly accountKey: string,
    readonly check: () => void
  ) {
    const safeAccountKey =
      accountKey === "local"
        ? accountKey
        : createHash("sha256").update(accountKey, "utf8").digest("hex");
    this.root = join(userDataPath, "plot-fusion", "accounts", safeAccountKey);
    this.index = join(this.root, "index.json");
    this.sessions = join(this.root, "sessions");
    this.slices = join(this.root, "slices");
  }
  async readJson(path: string, limit = MAX_SESSION_BYTES): Promise<unknown> {
    await safeDirectory(this.userDataPath, dirname(path), false);
    this.check();
    const raw = await readRegular(path, limit);
    this.check();
    return JSON.parse(raw);
  }
  async atomicJson(path: string, value: unknown, limit = MAX_SESSION_BYTES) {
    const raw = JSON.stringify(value);
    if (Buffer.byteLength(raw) > limit)
      throw new Error("融梗文件超过大小限制。");
    const temp = `${path}.${randomUUID()}.tmp`;
    await safeDirectory(this.userDataPath, dirname(path), false);
    this.check();
    try {
      await writeFile(temp, raw, { mode: 0o600, flag: "wx", flush: true });
      await safeDirectory(this.userDataPath, dirname(path), false);
      this.check();
      await rename(temp, path);
    } finally {
      await unlink(temp).catch(() => undefined);
    }
    this.check();
  }
  async locked<T>(fn: () => Promise<T>) {
    this.check();
    await safeDirectory(
      this.userDataPath,
      join(this.root, ".locks", "index.json")
    );
    this.check();
    const result = await withConfigurationLock(this.index, async () => {
      this.check();
      await safeDirectory(this.userDataPath, this.sessions);
      await safeDirectory(this.userDataPath, this.slices);
      this.check();
      const value = await fn();
      this.check();
      return value;
    });
    this.check();
    return result;
  }
}

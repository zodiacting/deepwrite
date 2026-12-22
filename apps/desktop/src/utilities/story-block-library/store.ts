import { createHash } from "node:crypto";
import { join, relative, resolve, sep } from "node:path";
import { lstat, readdir, realpath, rmdir } from "node:fs/promises";
import {
  StoryBlockPackChapterSnapshotFileSchema,
  StoryBlockPackIdSchema,
  StoryBlockPackSchema,
  StoryBlockPackSummarySchema,
  type StoryBlockPack,
  type StoryBlockPackChapter,
  type StoryBlockPackSummary
} from "@maomaoxiezuo/contracts";
import {
  commitProjectTransaction,
  recoverProjectTransaction
} from "../project-transaction";
import {
  ensureSecureDirectory,
  readNoFollowFile,
  secureDirectory
} from "../long-project-store/io";

const MAX_BYTES = 64 * 1024 * 1024;
const workspaceQueues = new Map<string, Promise<unknown>>();
export interface StoredChapter extends StoryBlockPackChapter {
  text: string;
}
interface Index {
  schemaVersion: 1;
  packs: StoryBlockPackSummary[];
}

function parseIndex(value: unknown): Index {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("剧情块索引格式无效。");
  const record = value as Record<string, unknown>;
  if (record.schemaVersion !== 1 || !Array.isArray(record.packs))
    throw new Error("剧情块索引格式无效。");
  return {
    schemaVersion: 1,
    packs: StoryBlockPackSummarySchema.array().parse(record.packs)
  };
}

export class StoryBlockLibraryStore {
  readonly root: string;
  readonly packsRoot: string;
  private readonly workspaceKey: string;
  constructor(workspaceDirectory: string) {
    this.workspaceKey = resolve(workspaceDirectory);
    this.root = join(this.workspaceKey, "story-block-library");
    this.packsRoot = join(this.root, "packs");
  }
  async withWorkspaceLock<T>(fn: () => Promise<T>): Promise<T> {
    const previous =
      workspaceQueues.get(this.workspaceKey) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(fn);
    workspaceQueues.set(this.workspaceKey, current);
    try {
      return await current;
    } finally {
      if (workspaceQueues.get(this.workspaceKey) === current)
        workspaceQueues.delete(this.workspaceKey);
    }
  }
  private packRoot(packId: string) {
    const safePackId = StoryBlockPackIdSchema.parse(packId);
    const root = resolve(this.packsRoot);
    const target = resolve(root, safePackId);
    const relativePath = relative(root, target);
    if (
      relativePath !== safePackId ||
      relativePath.startsWith(`..${sep}`) ||
      relativePath === ".."
    ) {
      throw new Error("剧情块包路径无效。");
    }
    return target;
  }
  private async ensurePackDirectory(packId: string): Promise<string> {
    const root = await secureDirectory(this.packsRoot, "剧情块包目录");
    const safePackId = StoryBlockPackIdSchema.parse(packId);
    const target = resolve(root, safePackId);
    if (relative(root, target) !== safePackId)
      throw new Error("剧情块包路径无效。");
    const details = await lstat(target).catch(
      (error: NodeJS.ErrnoException) => {
        if (error.code === "ENOENT") return undefined;
        throw error;
      }
    );
    if (!details) throw new Error("剧情块包不存在。");
    if (details.isSymbolicLink() || !details.isDirectory())
      throw new Error("剧情块包目录不能是符号链接。");
    const resolvedTarget = await realpath(target);
    if (relative(root, resolvedTarget) !== safePackId)
      throw new Error("剧情块包目录超出存储范围。");
    return target;
  }
  private async assertPackIndexed(packId: string): Promise<void> {
    const index = await this.readIndex();
    if (!index.packs.some((pack) => pack.packId === packId))
      throw new Error("剧情块包不存在。");
  }
  private async ensure() {
    await ensureSecureDirectory(this.root, "剧情块库目录");
    await ensureSecureDirectory(this.packsRoot, "剧情块包目录");
  }
  private async readJson<T>(path: string, label: string): Promise<T> {
    const root = await secureDirectory(this.root, "剧情块库目录");
    const { bytes } = await readNoFollowFile(path, MAX_BYTES, label, root);
    return JSON.parse(bytes.toString("utf8")) as T;
  }
  async readIndex(): Promise<Index> {
    await this.ensure();
    await recoverProjectTransaction(this.root, MAX_BYTES);
    try {
      return parseIndex(
        await this.readJson<unknown>(
          join(this.root, "index.json"),
          "剧情块索引"
        )
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      return { schemaVersion: 1, packs: [] };
    }
  }
  async readPack(packId: string): Promise<StoryBlockPack> {
    await this.ensure();
    const packDirectory = await this.ensurePackDirectory(packId);
    await recoverProjectTransaction(this.root, MAX_BYTES);
    await this.assertPackIndexed(packId);
    return StoryBlockPackSchema.parse(
      await this.readJson(join(packDirectory, "pack.json"), "剧情块包")
    );
  }
  async readChapters(packId: string): Promise<StoredChapter[]> {
    const packDirectory = await this.ensurePackDirectory(packId);
    await this.assertPackIndexed(packId);
    const snapshot = StoryBlockPackChapterSnapshotFileSchema.parse(
      await this.readJson<unknown>(
        join(packDirectory, "chapters.json"),
        "剧情块章节快照"
      )
    );
    if (snapshot.packId !== packId)
      throw new Error("剧情块章节快照标识不一致。");
    return snapshot.chapters;
  }
  async writePack(
    pack: StoryBlockPack,
    chapters: readonly StoredChapter[],
    summary: StoryBlockPackSummary
  ): Promise<void> {
    const parsedPack = StoryBlockPackSchema.parse(pack);
    const snapshot = StoryBlockPackChapterSnapshotFileSchema.parse({
      schemaVersion: 1,
      packId: parsedPack.packId,
      chapters
    });
    const packContent = `${JSON.stringify(parsedPack, null, 2)}\n`;
    const chapterContent = `${JSON.stringify(snapshot, null, 2)}\n`;
    const checkBytes = (content: string, label: string) => {
      const bytes = Buffer.byteLength(content, "utf8");
      if (bytes > MAX_BYTES)
        throw new Error(`${label}超过剧情块库单文件上限。`);
    };
    checkBytes(packContent, "剧情块包");
    checkBytes(chapterContent, "剧情块章节快照");
    await this.ensure();
    await recoverProjectTransaction(this.root, MAX_BYTES);
    const root = await secureDirectory(this.root, "剧情块库目录");
    let indexBytes: Buffer | undefined;
    try {
      indexBytes = (
        await readNoFollowFile(
          join(root, "index.json"),
          MAX_BYTES,
          "剧情块索引",
          root
        )
      ).bytes;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    const index = indexBytes
      ? parseIndex(JSON.parse(indexBytes.toString("utf8")) as unknown)
      : { schemaVersion: 1 as const, packs: [] };
    const next = {
      schemaVersion: 1 as const,
      packs: [
        ...index.packs.filter((item) => item.packId !== parsedPack.packId),
        StoryBlockPackSummarySchema.parse(summary)
      ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    };
    const indexContent = `${JSON.stringify(next, null, 2)}\n`;
    checkBytes(indexContent, "剧情块索引");
    await ensureSecureDirectory(this.packRoot(parsedPack.packId), "剧情块包");
    await commitProjectTransaction({
      projectRoot: await secureDirectory(this.root, "剧情块库目录"),
      maxFileBytes: MAX_BYTES,
      operations: [
        {
          path: `packs/${parsedPack.packId}/pack.json`,
          content: packContent
        },
        {
          path: `packs/${parsedPack.packId}/chapters.json`,
          content: chapterContent
        },
        {
          path: "index.json",
          content: indexContent,
          expectedSha256: indexBytes
            ? createHash("sha256").update(indexBytes).digest("hex")
            : null
        }
      ]
    });
  }
  async removePack(packId: string, expectedRevision: number): Promise<void> {
    await this.ensure();
    const safePackId = StoryBlockPackIdSchema.parse(packId);
    const packDirectory = await this.ensurePackDirectory(safePackId);
    const root = await secureDirectory(this.root, "剧情块库目录");
    const packFile = join(packDirectory, "pack.json");
    const chapterFile = join(packDirectory, "chapters.json");
    const packBytes = (
      await readNoFollowFile(packFile, MAX_BYTES, "剧情块包", root)
    ).bytes;
    const pack = StoryBlockPackSchema.parse(
      JSON.parse(packBytes.toString("utf8")) as unknown
    );
    if (pack.revision !== expectedRevision)
      throw new Error(`剧情块包版本冲突，当前为 ${pack.revision}。`);
    const chapterBytes = (
      await readNoFollowFile(chapterFile, MAX_BYTES, "剧情块章节快照", root)
    ).bytes;
    const indexBytes = (
      await readNoFollowFile(
        join(root, "index.json"),
        MAX_BYTES,
        "剧情块索引",
        root
      )
    ).bytes;
    const index = parseIndex(
      JSON.parse(indexBytes.toString("utf8")) as unknown
    );
    if (!index.packs.some((item) => item.packId === safePackId))
      throw new Error("剧情块包不存在。");
    await commitProjectTransaction({
      projectRoot: root,
      maxFileBytes: MAX_BYTES,
      operations: [
        {
          action: "delete",
          path: `packs/${safePackId}/pack.json`,
          expectedSha256: createHash("sha256").update(packBytes).digest("hex")
        },
        {
          action: "delete",
          path: `packs/${safePackId}/chapters.json`,
          expectedSha256: createHash("sha256")
            .update(chapterBytes)
            .digest("hex")
        },
        {
          path: "index.json",
          content: `${JSON.stringify({ schemaVersion: 1, packs: index.packs.filter((item) => item.packId !== safePackId) }, null, 2)}\n`,
          expectedSha256: createHash("sha256").update(indexBytes).digest("hex")
        }
      ]
    });
    const details = await lstat(packDirectory).catch(() => undefined);
    if (details?.isDirectory() && !details.isSymbolicLink()) {
      const resolvedRoot = await realpath(this.packsRoot);
      const resolvedPack = await realpath(packDirectory);
      if (relative(resolvedRoot, resolvedPack) === safePackId) {
        try {
          await rmdir(packDirectory);
        } catch {
          // The transactional file deletion is already committed.
        }
      }
    }
  }
  async listPackIds(): Promise<string[]> {
    await this.ensure();
    return (await readdir(this.packsRoot, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink())
      .map((entry) => entry.name);
  }
}

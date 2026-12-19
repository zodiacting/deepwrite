import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  FusionProgressSchema,
  FusionProgressRequestSchema,
  type FusionProgress,
  FusionIdeaShelfSchema,
  fusionFork,
  type FusionDecision,
  type FusionIdeaDraft,
  FusionIdeaChangeSchema,
  type FusionIdeaShelf,
  type FusionIdeaResult,
  FUSION_LIBRARY_MAX_BOOKS,
  FusionLibraryRemoveSchema,
  FusionLibrarySaveSchema,
  FusionLibrarySnapshotSchema,
  type FusionLibraryApi,
  type FusionLibraryRemove,
  type FusionLibrarySave,
  type FusionLibrarySnapshot
} from "@maomaoxiezuo/contracts";
import { withConfigurationLock } from "./configuration-lock";

function snapshot(draft: FusionIdeaDraft, decisions?: FusionDecision[]) {
  return { draft, ...(decisions?.length ? { decisions } : {}) };
}
function fingerprint(value: {
  draft: FusionIdeaDraft;
  decisions?: FusionDecision[] | undefined;
}) {
  return JSON.stringify(snapshot(value.draft, value.decisions));
}
const EMPTY: FusionLibrarySnapshot = { version: 1, personal: [], books: {} };
const MAX_DISK_BYTES = 8 * 1024 * 1024;
interface Cipher {
  encrypt(value: string): Promise<Buffer>;
  decrypt(value: Buffer): Promise<string>;
}

/**
 * Account-keyed, atomic private store. Desktop callers supply OS-key encryption;
 * the Web worker supplies its already-authenticated, per-account directory.
 */
export class FusionLibraryStore implements Pick<
  FusionLibraryApi,
  "progress" | "list" | "save" | "remove" | "listIdeas" | "changeIdea"
> {
  readonly filePath: string;
  readonly ideasPath: string;
  private readonly shelfKey: string;

  constructor(
    userDataPath: string,
    accountId: string,
    private readonly cipher?: Cipher
  ) {
    if (!accountId.trim() || accountId.length > 200)
      throw new Error("无法确认创意收藏的账号归属。");
    const accountKey = createHash("sha256").update(accountId).digest("hex");
    const directory = join(userDataPath, "config", "fusion-library");
    this.ideasPath = join(directory, `${accountKey}.ideas.json`);
    this.shelfKey = createHash("sha256")
      .update(`ideas:${accountKey}`)
      .digest("hex");
    this.filePath = join(directory, `${accountKey}.json`);
  }

  async progress(raw: unknown): Promise<FusionProgress> {
    const req = FusionProgressRequestSchema.parse(raw);
    if (req.shelfKey !== this.shelfKey)
      throw new Error("账号已变更，请重新打开智能融梗。");
    const id = createHash("sha256")
      .update(
        JSON.stringify([
          this.shelfKey,
          req.sourceId,
          req.revision,
          req.fingerprint
        ])
      )
      .digest("hex");
    const path = join(dirname(this.ideasPath), `${id}.progress.json`);
    return withConfigurationLock(path, async () => {
      const empty: FusionProgress = {
        version: 1,
        head: null,
        completed: 0,
        findings: []
      };
      const state = await this.readFileSnapshot(
        path,
        FusionProgressSchema,
        empty
      );
      if (req.action === "read") return state;
      if (
        req.expectedHead !== state.head ||
        (req.action === "append" && req.ordinal !== state.completed)
      )
        throw new Error("拆解进度已变更，请重新读取。");
      if (req.action === "clear") {
        // Keep a fresh generation so an old pending response cannot undo a reset.
        empty.head = randomUUID();
        await this.write(empty, path);
        return empty;
      }
      if (req.finding)
        state.findings.push({ ...req.finding, ordinal: req.ordinal });
      state.completed++;
      state.head = randomUUID();
      const next = FusionProgressSchema.parse(state);
      await this.write(next, path);
      return next;
    });
  }

  async listIdeas(): Promise<FusionIdeaShelf> {
    return withConfigurationLock(this.ideasPath, () => this.readIdeas());
  }

  async changeIdea(raw: unknown): Promise<FusionIdeaResult> {
    const input = FusionIdeaChangeSchema.parse(raw);
    if (input.shelfKey !== this.shelfKey)
      throw new Error("账号已变更，请重新打开孵化器。");
    return withConfigurationLock(this.ideasPath, async () => {
      const shelf = await this.readIdeas();
      const { ideas } = shelf;
      if (input.action === "create") {
        if (
          ideas.some(
            (i) => fingerprint(i.versions.at(-1)!) === fingerprint(input)
          )
        )
          return { status: "duplicate", shelf };
        if (ideas.length >= 200) return { status: "full", shelf };
        ideas.unshift({
          id: randomUUID(),
          versions: [
            {
              id: randomUUID(),
              parentId: null,
              savedAt: Date.now(),
              ...snapshot(input.draft, input.decisions)
            }
          ]
        });
      } else {
        const index = ideas.findIndex((i) => i.id === input.ideaId);
        const current = ideas[index];
        if (!current || current.versions.at(-1)?.id !== input.expectedHead)
          return { status: "conflict", shelf };
        if (input.action === "append") {
          const versions = current.versions;
          const parent = versions.find((v) => v.id === input.parentId);
          if (!parent) return { status: "conflict", shelf };
          // Older callers that know only the text fields must inherit memory.
          const rows = input.decisions ?? parent.decisions ?? [];
          const next = snapshot(input.draft, rows);
          const exists = (content: typeof next) =>
            versions.some((v) => fingerprint(v) === fingerprint(content));
          if (exists(next)) return { status: "duplicate", shelf };
          const additions = [next];
          if (input.branchIndex !== undefined) {
            const fork = fusionFork(rows, input.branchIndex);
            if (!fork) throw new Error("无效的备选分支。");
            const alternate = snapshot(parent.draft, fork);
            if (!exists(alternate)) additions.unshift(alternate);
          }
          if (versions.length + additions.length > 100)
            return { status: "full", shelf };
          for (const content of additions)
            versions.push({
              id: randomUUID(),
              parentId: parent.id,
              savedAt: Date.now(),
              ...content
            });
        }
        ideas.splice(index, 1);
        if (input.action === "append") ideas.unshift(current);
      }
      await this.write(FusionIdeaShelfSchema.parse(shelf), this.ideasPath);
      return { status: input.action === "delete" ? "deleted" : "saved", shelf };
    });
  }

  private async readIdeas(): Promise<FusionIdeaShelf> {
    const shelf = await this.readFileSnapshot(
      this.ideasPath,
      FusionIdeaShelfSchema,
      { version: 1, shelfKey: this.shelfKey, ideas: [] }
    );
    if (shelf.shelfKey !== this.shelfKey)
      throw new Error("无法确认孵化器的账号归属。");
    return shelf;
  }

  async list(): Promise<FusionLibrarySnapshot> {
    return withConfigurationLock(this.filePath, () => this.read());
  }

  async save(raw: FusionLibrarySave) {
    const input = FusionLibrarySaveSchema.parse(raw);
    return withConfigurationLock(this.filePath, async () => {
      const snapshot = await this.read();
      const shelf = this.shelf(snapshot, input.scope, input.bookId);
      if (shelf.includes(input.text))
        return { changed: false, snapshot } as const;
      if (shelf.length >= 100)
        throw new Error("单个创意收藏夹最多保存 100 条，请先整理后再添加。");
      if (input.scope === "personal") snapshot.personal.unshift(input.text);
      else {
        if (
          !snapshot.books[input.bookId] &&
          Object.keys(snapshot.books).length >= FUSION_LIBRARY_MAX_BOOKS
        )
          throw new Error("作品收藏数量已达上限，请先整理旧作品收藏。");
        (snapshot.books[input.bookId] ??= []).unshift(input.text);
      }
      const parsed = FusionLibrarySnapshotSchema.parse(snapshot);
      await this.write(parsed);
      return { changed: true, snapshot: parsed } as const;
    });
  }

  async remove(raw: FusionLibraryRemove): Promise<FusionLibrarySnapshot> {
    const input = FusionLibraryRemoveSchema.parse(raw);
    return withConfigurationLock(this.filePath, async () => {
      const snapshot = await this.read();
      const shelf = this.shelf(snapshot, input.scope, input.bookId);
      const remaining = shelf.filter((text) => text !== input.text);
      if (remaining.length === shelf.length) return snapshot;
      if (input.scope === "personal") snapshot.personal = remaining;
      else if (remaining.length) snapshot.books[input.bookId] = remaining;
      else delete snapshot.books[input.bookId];
      const parsed = FusionLibrarySnapshotSchema.parse(snapshot);
      await this.write(parsed);
      return parsed;
    });
  }

  private shelf(
    snapshot: FusionLibrarySnapshot,
    scope: FusionLibrarySave["scope"],
    bookId: string
  ): string[] {
    return scope === "personal"
      ? snapshot.personal
      : (snapshot.books[bookId] ?? []);
  }

  private async read(): Promise<FusionLibrarySnapshot> {
    return this.readFileSnapshot(
      this.filePath,
      FusionLibrarySnapshotSchema,
      EMPTY
    );
  }

  private async readFileSnapshot<T>(
    path: string,
    schema: { parse(raw: unknown): T },
    empty: T
  ): Promise<T> {
    let raw: string;
    try {
      raw = await readFile(path, "utf8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT")
        return structuredClone(empty);
      throw error;
    }
    if (Buffer.byteLength(raw) > MAX_DISK_BYTES)
      throw new Error("创意收藏文件超过安全读取上限。");
    const envelope = JSON.parse(raw) as Record<string, unknown>;
    if (envelope.version !== 1) throw new Error("创意收藏格式版本不兼容。");
    if (envelope.encrypted === true) {
      if (!this.cipher || typeof envelope.payload !== "string")
        throw new Error("此设备无法安全解锁该账号的创意收藏。");
      const plain = await this.cipher.decrypt(
        Buffer.from(envelope.payload, "base64")
      );
      return schema.parse(JSON.parse(plain));
    }
    if (this.cipher || envelope.encrypted !== false)
      throw new Error("创意收藏加密状态异常，已停止读取。");
    return schema.parse(envelope.snapshot);
  }

  private async write(
    snapshot: FusionLibrarySnapshot | FusionIdeaShelf | FusionProgress,
    path = this.filePath
  ): Promise<void> {
    const encrypted = this.cipher
      ? await this.cipher.encrypt(JSON.stringify(snapshot))
      : undefined;
    const envelope = encrypted
      ? { version: 1, encrypted: true, payload: encrypted.toString("base64") }
      : { version: 1, encrypted: false, snapshot };
    const serialized = `${JSON.stringify(envelope)}\n`;
    if (Buffer.byteLength(serialized) > MAX_DISK_BYTES)
      throw new Error("创意收藏已达到安全存储上限。");
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
    const temporary = `${path}.${randomUUID()}.tmp`;
    try {
      await writeFile(temporary, serialized, {
        encoding: "utf8",
        mode: 0o600,
        flag: "wx"
      });
      await rename(temporary, path);
    } catch (error) {
      await unlink(temporary).catch(() => undefined);
      throw error;
    }
  }
}

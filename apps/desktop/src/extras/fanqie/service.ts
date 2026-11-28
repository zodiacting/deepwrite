import { randomUUID } from "node:crypto";
import {
  FANQIE_MAX_SEARCH_CANDIDATES,
  type FanqieBook,
  type FanqieLibraryResult,
  type FanqieSearchCandidate,
  type FanqieSearchResult,
  type FanqieTaskSnapshot
} from "@maomaoxiezuo/contracts";
import { FanqieClient } from "./client";
import { createEmptyManifest, runFanqieDownload } from "./download";
import { FanqieError } from "./page-parsers";
import {
  bookFolderPath,
  ensureDirectory,
  findBookDir,
  listLibrary,
  manifestPath,
  readManifest,
  removeBookDirectory,
  writeJsonAtomic
} from "./storage";

export interface FanqieServiceOptions {
  client: FanqieClient;
  rootDir: string;
  onProgress?: (snapshot: FanqieTaskSnapshot) => void;
  now?: () => Date;
}

/** 单本、限速的番茄资料下载服务。同一时间只允许一个任务。 */
export class FanqieService {
  private readonly client: FanqieClient;
  private readonly rootDir: string;
  private readonly onProgress: (snapshot: FanqieTaskSnapshot) => void;
  private readonly now: () => Date;
  private task: FanqieTaskSnapshot | null = null;
  private cancelRequested = false;

  constructor(options: FanqieServiceOptions) {
    this.client = options.client;
    this.rootDir = options.rootDir;
    this.onProgress = options.onProgress ?? (() => undefined);
    this.now = options.now ?? (() => new Date());
  }

  async search(query: string): Promise<FanqieSearchResult> {
    const directId = extractBookId(query);
    if (directId) {
      const meta = await this.client.bookMeta(directId);
      return {
        candidates: [
          {
            bookId: directId,
            title: meta.title,
            author: meta.author,
            coverUrl: meta.coverUrl,
            chapterCount: meta.chapterCount,
            abstract: meta.abstract.slice(0, 400)
          }
        ]
      };
    }

    try {
      const official = await this.client.searchOfficial(
        query,
        FANQIE_MAX_SEARCH_CANDIDATES
      );
      if (official.length > 0) return { candidates: official };
    } catch {
      // 站内搜索不可用时回退到搜索引擎取书籍链接。
    }

    const ids = await this.client.searchBookIds(
      query,
      FANQIE_MAX_SEARCH_CANDIDATES
    );
    const candidates: FanqieSearchCandidate[] = [];
    for (const bookId of ids) {
      try {
        const meta = await this.client.bookMeta(bookId);
        candidates.push({
          bookId,
          title: meta.title,
          author: meta.author,
          coverUrl: meta.coverUrl,
          chapterCount: meta.chapterCount,
          abstract: meta.abstract.slice(0, 400)
        });
      } catch {
        // 单本解析失败不影响其它候选。
      }
    }
    if (candidates.length === 0) {
      throw new FanqieError(
        "fanqie.search_empty",
        "没有找到可用的书籍，请直接粘贴番茄书籍链接。"
      );
    }
    return {
      candidates: candidates.sort(
        (left, right) =>
          titleRelevance(query, right.title) - titleRelevance(query, left.title)
      )
    };
  }

  async book(bookId: string): Promise<FanqieBook> {
    return this.client.book(bookId);
  }

  async start(
    bookId: string,
    chapterIds: readonly string[]
  ): Promise<FanqieTaskSnapshot> {
    if (this.task && this.task.status === "running") {
      throw new FanqieError(
        "fanqie.busy",
        "已有下载任务正在进行，请先取消或等待完成。"
      );
    }
    const wanted = new Set(chapterIds);
    const book = await this.client.book(bookId);
    const selected = book.volumes
      .flatMap((volume) => volume.chapters)
      .filter((chapter) => wanted.has(chapter.itemId));
    if (selected.length === 0) {
      throw new FanqieError(
        "fanqie.empty_selection",
        "没有找到所选章节，请重新解析目录。"
      );
    }
    const outputDir = await ensureDirectory(
      bookFolderPath(this.rootDir, book.title, book.bookId)
    );
    const manifest =
      (await readManifest(outputDir)) ??
      createEmptyManifest(book, this.now().toISOString());
    manifest.title = book.title;
    manifest.author = book.author;
    manifest.abstract = book.abstract;
    manifest.coverUrl = book.coverUrl;
    manifest.bookChapterCount = book.chapterCount;
    manifest.updatedAt = this.now().toISOString();
    await writeJsonAtomic(manifestPath(outputDir), manifest);

    const downloaded = new Set(
      manifest.chapters.map((chapter) => chapter.itemId)
    );
    const completed = selected.filter((chapter) =>
      downloaded.has(chapter.itemId)
    ).length;
    const snapshot: FanqieTaskSnapshot = {
      taskId: randomUUID(),
      bookId: book.bookId,
      title: book.title,
      status: "running",
      total: selected.length,
      completed,
      failed: 0,
      currentTitle: "",
      message: "",
      needsLogin: false,
      outputDir,
      startedAt: this.now().toISOString(),
      finishedAt: null
    };
    this.task = snapshot;
    this.cancelRequested = false;
    this.emit();
    void runFanqieDownload({
      client: this.client,
      snapshot,
      book,
      selected,
      outputDir,
      manifest,
      now: this.now,
      isCancelled: () => this.cancelRequested,
      onChange: () => this.emit()
    }).catch((error: unknown) => {
      snapshot.status = "failed";
      snapshot.finishedAt = this.now().toISOString();
      snapshot.message = error instanceof Error ? error.message : "下载中断。";
      this.emit();
    });
    return { ...snapshot };
  }

  cancel(): FanqieTaskSnapshot | null {
    if (!this.task || this.task.status !== "running") return this.snapshot();
    this.cancelRequested = true;
    this.task.message = "正在停止…";
    this.emit();
    return this.snapshot();
  }

  snapshot(): FanqieTaskSnapshot | null {
    return this.task ? { ...this.task } : null;
  }

  async library(): Promise<FanqieLibraryResult> {
    return { books: await listLibrary(this.rootDir), rootDir: this.rootDir };
  }

  async removeBook(bookId: string): Promise<void> {
    if (this.task?.status === "running" && this.task.bookId === bookId) {
      throw new FanqieError("fanqie.busy", "这本书正在下载，请先等待或取消。");
    }
    const directory = await findBookDir(this.rootDir, bookId);
    if (directory) await removeBookDirectory(this.rootDir, directory);
  }

  async resolveBookDir(bookId: string): Promise<string | null> {
    return findBookDir(this.rootDir, bookId);
  }

  get outputRoot(): string {
    return this.rootDir;
  }

  private emit(): void {
    if (this.task) this.onProgress({ ...this.task });
  }
}

/** 书名匹配度：完全同名优先，其次前缀、包含与逐字覆盖。 */
export function titleRelevance(query: string, title: string): number {
  const normalizedQuery = normalizeTitle(query);
  const normalizedTitle = normalizeTitle(title);
  if (!normalizedQuery || !normalizedTitle) return 0;
  if (normalizedQuery === normalizedTitle) return 100;
  if (normalizedTitle.startsWith(normalizedQuery)) return 90;
  if (normalizedTitle.includes(normalizedQuery)) return 80;
  if (normalizedQuery.includes(normalizedTitle)) return 70;
  const unique = new Set(normalizedQuery);
  let common = 0;
  for (const char of unique) {
    if (normalizedTitle.includes(char)) common += 1;
  }
  return Math.min(60, Math.round((common / unique.size) * 60));
}

function normalizeTitle(value: string): string {
  return value
    .toLowerCase()
    .replace(/[\s\p{P}\p{S}]/gu, "")
    .trim();
}

export function extractBookId(input: string): string | null {
  const trimmed = input.trim();
  if (/^\d{10,24}$/u.test(trimmed)) return trimmed;
  const match =
    /(?:fanqienovel\.com\/(?:page|reader)\/|book[_-]?id=)(\d{10,24})/iu.exec(
      trimmed
    );
  if (match?.[1]) return match[1];
  return null;
}

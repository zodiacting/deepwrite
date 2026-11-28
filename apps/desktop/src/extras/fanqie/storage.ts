import {
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import type { FanqieLibraryBook } from "@maomaoxiezuo/contracts";
import { bookDirectoryName } from "./format";

export interface FanqieChapterRecord {
  itemId: string;
  title: string;
  order: number;
  file: string;
  words: number;
}

export interface FanqieBookManifest {
  bookId: string;
  title: string;
  author: string;
  abstract: string;
  coverUrl: string | null;
  bookChapterCount: number;
  updatedAt: string;
  chapters: FanqieChapterRecord[];
}

export async function ensureDirectory(directory: string): Promise<string> {
  await mkdir(directory, { recursive: true });
  return directory;
}

export async function writeTextAtomic(
  filePath: string,
  content: string
): Promise<void> {
  await ensureDirectory(path.dirname(filePath));
  const temp = `${filePath}.tmp-${process.pid}-${Date.now()}`;
  await writeFile(temp, content, "utf8");
  await rename(temp, filePath);
}

export async function writeJsonAtomic(
  filePath: string,
  value: unknown
): Promise<void> {
  await writeTextAtomic(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

export async function readJsonFile<T>(filePath: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(filePath, "utf8")) as T;
  } catch {
    return null;
  }
}

export function manifestPath(bookDir: string): string {
  return path.join(bookDir, "book.json");
}

export async function readManifest(
  bookDir: string
): Promise<FanqieBookManifest | null> {
  const raw = await readJsonFile<unknown>(manifestPath(bookDir));
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<FanqieBookManifest>;
  if (typeof value.bookId !== "string" || !Array.isArray(value.chapters)) {
    return null;
  }
  const chapters = value.chapters.filter(
    (chapter): chapter is FanqieChapterRecord =>
      Boolean(chapter) &&
      typeof chapter.itemId === "string" &&
      typeof chapter.file === "string" &&
      typeof chapter.order === "number"
  );
  return {
    bookId: value.bookId,
    title: typeof value.title === "string" ? value.title : "未命名书籍",
    author: typeof value.author === "string" ? value.author : "",
    abstract: typeof value.abstract === "string" ? value.abstract : "",
    coverUrl: typeof value.coverUrl === "string" ? value.coverUrl : null,
    bookChapterCount:
      typeof value.bookChapterCount === "number" ? value.bookChapterCount : 0,
    updatedAt:
      typeof value.updatedAt === "string"
        ? value.updatedAt
        : new Date(0).toISOString(),
    chapters: chapters.map((chapter) => ({
      itemId: chapter.itemId,
      title: typeof chapter.title === "string" ? chapter.title : "未命名章节",
      order: chapter.order,
      file: chapter.file,
      words: typeof chapter.words === "number" ? chapter.words : 0
    }))
  };
}

export async function listLibrary(
  rootDir: string
): Promise<FanqieLibraryBook[]> {
  let entries: string[];
  try {
    entries = await readdir(rootDir);
  } catch {
    return [];
  }
  const books: FanqieLibraryBook[] = [];
  for (const entry of entries) {
    const dir = path.join(rootDir, entry);
    if (!existsSync(dir)) continue;
    const manifest = await readManifest(dir);
    if (!manifest) continue;
    books.push({
      bookId: manifest.bookId,
      title: manifest.title,
      author: manifest.author,
      chapterCount: manifest.bookChapterCount || manifest.chapters.length,
      downloadedCount: manifest.chapters.length,
      wordCount: manifest.chapters.reduce(
        (sum, chapter) => sum + chapter.words,
        0
      ),
      outputDir: dir,
      updatedAt: manifest.updatedAt
    });
  }
  return books.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function findBookDir(
  rootDir: string,
  bookId: string
): Promise<string | null> {
  const books = await listLibrary(rootDir);
  const match = books.find((book) => book.bookId === bookId);
  return match?.outputDir ?? null;
}

export async function removeBookDirectory(
  rootDir: string,
  bookDir: string
): Promise<void> {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedBook = path.resolve(bookDir);
  if (
    resolvedBook === resolvedRoot ||
    !resolvedBook.startsWith(`${resolvedRoot}${path.sep}`)
  ) {
    throw new Error("拒绝删除资料库目录之外的路径。");
  }
  await rm(resolvedBook, { recursive: true, force: true });
}

export function bookFolderPath(
  rootDir: string,
  title: string,
  bookId: string
): string {
  return path.join(rootDir, bookDirectoryName(title, bookId));
}

export function chapterFileName(order: number, title: string): string {
  const prefix = String(Math.max(order, 1)).padStart(4, "0");
  return `${prefix}-${sanitizeFileName(title)}.md`;
}

function sanitizeFileName(value: string): string {
  return (
    value
      .replace(/[\\/:*?"<>|]/gu, " ")
      .replace(/\s+/gu, " ")
      .trim()
      .slice(0, 80) || "未命名章节"
  );
}

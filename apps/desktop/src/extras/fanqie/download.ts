import { readFile } from "node:fs/promises";
import path from "node:path";
import type {
  FanqieBook,
  FanqieChapter,
  FanqieTaskSnapshot
} from "@maomaoxiezuo/contracts";
import type { FanqieClient } from "./client";
import { chapterMarkdown } from "./format";
import { FanqieError } from "./page-parsers";
import {
  chapterFileName,
  manifestPath,
  writeJsonAtomic,
  writeTextAtomic,
  type FanqieBookManifest
} from "./storage";

export interface FanqieDownloadInput {
  client: FanqieClient;
  snapshot: FanqieTaskSnapshot;
  book: FanqieBook;
  selected: readonly FanqieChapter[];
  outputDir: string;
  manifest: FanqieBookManifest;
  now: () => Date;
  isCancelled: () => boolean;
  onChange: () => void;
}

export function createEmptyManifest(
  book: FanqieBook,
  updatedAt: string
): FanqieBookManifest {
  return {
    bookId: book.bookId,
    title: book.title,
    author: book.author,
    abstract: book.abstract,
    coverUrl: book.coverUrl,
    bookChapterCount: book.chapterCount,
    updatedAt,
    chapters: []
  };
}

/** 串行下载所选章节：写单章 Markdown、更新清单、必要时合并全文。 */
export async function runFanqieDownload(
  input: FanqieDownloadInput
): Promise<void> {
  const { snapshot, book, selected, outputDir, manifest } = input;
  const downloaded = new Set(
    manifest.chapters.map((chapter) => chapter.itemId)
  );
  const failures: string[] = [];
  try {
    for (const chapter of selected) {
      if (input.isCancelled()) {
        finish(
          snapshot,
          "cancelled",
          input.now(),
          "已停止下载，已完成的章节会保留。"
        );
        break;
      }
      if (downloaded.has(chapter.itemId)) continue;
      snapshot.currentTitle = chapter.title;
      input.onChange();
      try {
        const parsed = await input.client.chapter(chapter.itemId);
        if (parsed.requiresLogin) {
          finish(
            snapshot,
            "login-required",
            input.now(),
            `《${chapter.title}》需要番茄登录后才能阅读，已下载的章节会保留。`
          );
          snapshot.needsLogin = true;
          break;
        }
        if (parsed.paragraphs.length === 0) {
          throw new FanqieError("fanqie.chapter_empty", "正文为空。");
        }
        const words =
          parsed.wordCount > 0
            ? parsed.wordCount
            : parsed.paragraphs.join("").length;
        const file = chapterFileName(
          chapter.order,
          parsed.title || chapter.title
        );
        await writeTextAtomic(
          path.join(outputDir, file),
          chapterMarkdown(book.title, chapter, parsed)
        );
        manifest.chapters.push({
          itemId: chapter.itemId,
          title: parsed.title || chapter.title,
          order: chapter.order,
          file,
          words
        });
        manifest.chapters.sort((left, right) => left.order - right.order);
        manifest.updatedAt = input.now().toISOString();
        await writeJsonAtomic(manifestPath(outputDir), manifest);
        downloaded.add(chapter.itemId);
        snapshot.completed += 1;
        snapshot.message = "";
      } catch (error) {
        if (
          error instanceof FanqieError &&
          error.code === "fanqie.obfuscation"
        ) {
          finish(snapshot, "failed", input.now(), error.message);
          break;
        }
        failures.push(
          `${chapter.title}：${error instanceof Error ? error.message : "下载失败"}`
        );
        snapshot.failed += 1;
        snapshot.message = failures.at(-1) ?? "";
        if (snapshot.failed >= 3) {
          finish(
            snapshot,
            "failed",
            input.now(),
            `连续失败：${snapshot.message}`
          );
          break;
        }
      }
      input.onChange();
    }
    if (snapshot.status === "running") {
      await writeFullBook(outputDir, book.title, manifest);
      finish(
        snapshot,
        "completed",
        input.now(),
        failures.length > 0
          ? `完成，其中 ${failures.length} 章失败，可稍后重试。`
          : "全部完成。"
      );
    }
  } catch (error) {
    finish(
      snapshot,
      "failed",
      input.now(),
      error instanceof Error ? error.message : "下载中断。"
    );
  }
  snapshot.currentTitle = "";
  await writeJsonAtomic(manifestPath(outputDir), manifest).catch(
    () => undefined
  );
  input.onChange();
}

async function writeFullBook(
  outputDir: string,
  bookTitle: string,
  manifest: FanqieBookManifest
): Promise<void> {
  if (manifest.chapters.length === 0) return;
  const parts = [`# ${bookTitle}`, ""];
  const root = path.resolve(outputDir);
  for (const chapter of manifest.chapters) {
    const filePath = path.resolve(root, chapter.file);
    if (!filePath.startsWith(`${root}${path.sep}`)) continue;
    try {
      parts.push(await readFile(filePath, "utf8"));
      parts.push("\n---\n");
    } catch {
      // 文件缺失时跳过，不阻断整本合并。
    }
  }
  await writeTextAtomic(path.join(outputDir, "全文.md"), parts.join("\n"));
}

function finish(
  snapshot: FanqieTaskSnapshot,
  status: FanqieTaskSnapshot["status"],
  now: Date,
  message: string
): void {
  snapshot.status = status;
  snapshot.finishedAt = now.toISOString();
  if (message) snapshot.message = message;
}

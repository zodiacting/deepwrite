import type { FanqieChapter } from "@maomaoxiezuo/contracts";
import type { ParsedChapter } from "./page-parsers";

export function sanitizeFileName(value: string): string {
  const cleaned = value
    .replace(/[\\/:*?"<>|]/gu, " ")
    .replace(/[\u0000-\u001f]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  return cleaned.slice(0, 80) || "未命名";
}

export function bookDirectoryName(title: string, bookId: string): string {
  return `${sanitizeFileName(title)}_${bookId.slice(-6)}`;
}

export function chapterMarkdown(
  bookTitle: string,
  chapter: Pick<FanqieChapter, "title" | "itemId">,
  parsed: ParsedChapter
): string {
  const heading = parsed.title || chapter.title;
  return [
    `# ${heading}`,
    "",
    `> 来源：番茄小说《${bookTitle}》 · ${chapter.itemId}`,
    "",
    ...parsed.paragraphs,
    ""
  ].join("\n");
}

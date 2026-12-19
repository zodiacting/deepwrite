import type { DeskBook, DeskSignal } from "@maomaoxiezuo/contracts/renderer";
import { parseFinding } from "./fusionProgress";
import { extractionPrompt } from "./smartFusion";

export const deskLimit = 50;
export interface DeskStep {
  book: DeskBook;
  ordinal: number;
}
export function suggested(book: DeskBook) {
  return (
    book.completed < book.pages.length &&
    book.findings.some((f) => f.verdict !== "reject" && f.follow)
  );
}
// Recompute from the durable prefix, never from a transient batch counter.
export function planDesk(books: DeskBook[], deep: boolean, limit: number) {
  if (!Number.isInteger(limit) || limit < 1 || limit > deskLimit) return [];
  const result: DeskStep[] = [];
  for (let ordinal = 0; ordinal < (deep ? 30 : 1); ordinal++) {
    for (const book of books) {
      if (
        (deep && !book.deep) ||
        ordinal < book.completed ||
        !book.pages[ordinal]
      )
        continue;
      result.push({ book, ordinal });
      if (result.length === limit) return result;
    }
  }
  return result;
}
export function deskPrompt(content: string, en: boolean) {
  return [
    en
      ? "Extend each non-empty JSON result below with these required strings (up to 240 characters each): setup (an observed seed), payoff (its effect on this page, not a future outcome), follow (one concrete question worth checking later; empty string if not warranted). Return {} if the page does not support both setup and effect."
      : "下面的非空 JSON 必须再加三个字符串字段，各限240字：setup（本段先埋下的条件），payoff（本段已经发生的变化，不是推测的结局），follow（有必要继续读才能验证的一个具体问题，不值得深挖则填空字符串）。本段看不出铺垫和效果时只返回 {}。",
    extractionPrompt(content, en, true)
  ].join("\n");
}
export function deskResult(
  raw: string,
  { book, ordinal }: DeskStep,
  content: string
): DeskSignal | null {
  const { order, chapter, offset } = book.pages[ordinal]!;
  const finding = parseFinding(raw, {
    book: {
      kind: "saved",
      key: `desk:${book.id}`,
      id: book.id,
      title: book.name,
      version: "V1",
      fingerprint: book.id
    },
    chapterId: String(order),
    chapter,
    offset,
    content,
    nextOffset: null
  });
  if (!finding) return null;
  const { setup, payoff, follow } = JSON.parse(
    raw.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/iu, "$1")
  );
  if (
    [setup, payoff, follow].some(
      (s) => typeof s !== "string" || s.length > 240
    ) ||
    !setup.trim() ||
    !payoff.trim()
  )
    throw new Error("Incomplete analysis");
  return {
    ...finding,
    setup: setup.trim(),
    payoff: payoff.trim(),
    follow: follow.trim()
  };
}

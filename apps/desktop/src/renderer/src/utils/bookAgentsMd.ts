import {
  upsertStyleAnchorInAgentsMd,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";

export interface WritableBook {
  id: string;
  title: string;
  workspaceType: "short" | "script" | "long";
}
export function writableBookKey(book: WritableBook): string {
  return `${book.workspaceType}:${book.id}`;
}
type MergeResult =
  { ok: true; content: string } | { ok: false; reason: string };
const pending = new Map<string, Promise<unknown>>();
const t = createScopedTranslator("extras.webnovelPolish");

/** Serialize both UI entry points per book; Core owns the atomic file write. */
export async function mergeBookAgentsMd<T extends MergeResult>(
  api: MaomaoxiezuoApi,
  book: WritableBook,
  merge: (content: string) => T
): Promise<T> {
  const key = writableBookKey(book);
  const previous = pending.get(key);
  const operation = (async () => {
    await previous?.catch(() => {});
    const result = await (book.workspaceType === "long"
      ? api.long.readAgentsMd({ bookId: book.id })
      : api.catalog.readWritingContext({ bookId: book.id }));
    if (result.bookId !== book.id || result.truncated)
      throw new Error(t("incompleteContext"));
    const merged = merge(result.content);
    if (merged.ok) {
      const input = { bookId: book.id, content: merged.content };
      if (book.workspaceType === "long") await api.long.writeAgentsMd(input);
      else await api.catalog.writeWritingContext(input);
    }
    return merged;
  })();
  pending.set(key, operation);
  try {
    return await operation;
  } finally {
    if (pending.get(key) === operation) pending.delete(key);
  }
}

export function saveBookStyleAnchor(
  api: MaomaoxiezuoApi,
  book: WritableBook,
  excerpt: string
) {
  return mergeBookAgentsMd(api, book, (content) =>
    upsertStyleAnchorInAgentsMd(content, excerpt)
  );
}

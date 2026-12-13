import { shallowReactive } from "vue";
import type {
  BookStyleAnchorChapter,
  InitialStyleAnchor
} from "@maomaoxiezuo/contracts/renderer";

export const bookInitialStyleAnchors = shallowReactive(
  new Map<string, InitialStyleAnchor>()
);

/** UI projection only; AGENTS.md remains the persistent source of truth. */
export const bookStyleAnchorSelections = shallowReactive(
  new Map<string, BookStyleAnchorChapter[]>()
);

export function isStyleAnchorDocument(
  documentId: string | undefined,
  bookId?: string
): boolean {
  if (!documentId) return false;
  return [...bookStyleAnchorSelections].some(
    ([key, chapters]) =>
      (!bookId || key.endsWith(`:${bookId}`)) &&
      chapters.some((chapter) => chapter.documentId === documentId)
  );
}

export const booksWithStyleAnchor = shallowReactive(new Set<string>());

export const booksWithLegacyAutoAnchor = shallowReactive(new Set<string>());

import {
  extractBookChapterStyleAnchorExcerpt,
  parseProseGenreTier,
  upsertStyleAnchorInAgentsMd,
  styleAnchorSourceFromAgentsMd,
  STYLE_ANCHOR_MAX_CHARACTERS,
  type BookStyleAnchorChapter
} from "@maomaoxiezuo/contracts/renderer";
import {
  mergeBookAgentsMd,
  removeStyleAnchorFromAgentsMd,
  type WritableBook,
  type BookAgentsMdApi
} from "./bookAgentsMd";

export interface AcceptedProse {
  accepted: boolean;
  documentId: string;
  content: string;
}

/** Compatibility only. Accepting AI prose must never promote it to a style anchor. */
export async function saveDerivedBookStyleAnchor(
  _api: BookAgentsMdApi,
  _book: WritableBook,
  _accepted: AcceptedProse
) {
  return { ok: false as const, reason: "manual_selection_required" };
}

/** Resolve IDs from the saved book, never trust IDs or titles supplied by the UI. */
export async function listBookStyleAnchorChapters(
  api: BookAgentsMdApi,
  book: WritableBook
): Promise<BookStyleAnchorChapter[]> {
  if (book.workspaceType === "script") return [];
  if (book.workspaceType === "short") {
    const index = await api.catalog!.index();
    const source = index.books.find(
      (item) => item.id === book.id && item.bookType === "short"
    );
    if (!source) throw new Error("book_not_found");
    return source.draft.sections.map((section) => ({
      id: section.id,
      kind: "section",
      documentId: section.body.id,
      title: section.title
    }));
  }
  const { workspaceIndex: index, bookId } = await api.long.getWorkspaceIndex({
    bookId: book.id
  });
  if (bookId !== book.id || index.bookId !== book.id)
    throw new Error("book_mismatch");
  const volumes = new Map(
    index.plot.volumes.map((volume) => [volume.id, volume.order])
  );
  return [...index.plot.chapterCards]
    .sort(
      (a, b) =>
        (volumes.get(a.volumeId) ?? Infinity) -
          (volumes.get(b.volumeId) ?? Infinity) ||
        a.narrativeOrder - b.narrativeOrder
    )
    .flatMap((card) => {
      const file = index.chapters.find(
        (chapter) => chapter.chapterCardId === card.id
      )?.body;
      return file
        ? [
            {
              id: card.id,
              kind: "chapter" as const,
              documentId: file.id,
              title: card.title
            }
          ]
        : [];
    });
}

export async function saveSelectedBookStyleAnchor(
  api: BookAgentsMdApi,
  book: WritableBook,
  selectedIds: readonly string[]
) {
  if (book.workspaceType === "script")
    return { ok: false as const, reason: "unsupported" };
  try {
    return await mergeBookAgentsMd(
      api,
      book,
      async (content) => {
        if (!selectedIds.length)
          return {
            ok: true as const,
            content: removeStyleAnchorFromAgentsMd(content)
          };
        const available = await listBookStyleAnchorChapters(api, book);
        const ids = new Set(selectedIds);
        const selected = available.filter((chapter) => ids.has(chapter.id));
        if (selected.length !== ids.size || selected.length > 50)
          return { ok: false as const, reason: "chapter_not_found" };
        const excerpts: string[] = [];
        // Fair allocation ensures the last selected chapter cannot be silently clipped.
        const max = Math.floor(
          (STYLE_ANCHOR_MAX_CHARACTERS - selected.length * 2) / selected.length
        );
        for (const chapter of selected) {
          let text: string;
          if (book.workspaceType === "long") {
            const page = await api.long.readDocument({
              bookId: book.id,
              fileId: chapter.documentId,
              offset: 0,
              maxCharacters: 50_000
            });
            if (
              page.bookId !== book.id ||
              page.file.id !== chapter.documentId ||
              page.nextOffset !== null
            )
              return { ok: false as const, reason: "incomplete_chapter" };
            text = page.content;
          } else {
            const page = await api.catalog!.readDocument({
              target: "document",
              projectId: book.id,
              documentId: chapter.documentId
            });
            if (
              page.target !== "document" ||
              page.projectId !== book.id ||
              page.documentId !== chapter.documentId
            )
              return { ok: false as const, reason: "incomplete_chapter" };
            text = page.content;
          }
          const excerpt = extractBookChapterStyleAnchorExcerpt(
            text,
            parseProseGenreTier(content),
            { min: Math.min(120, Math.floor(max * 0.6)), max }
          );
          if (!excerpt)
            return { ok: false as const, reason: "no_clean_excerpt" };
          excerpts.push(excerpt);
        }
        const result = upsertStyleAnchorInAgentsMd(
          content,
          excerpts.join("\n\n"),
          "book_chapters",
          selected
        );
        if (result.ok && result.truncatedExcerpt)
          return { ok: false as const, reason: "excerpt_too_long" };
        if (
          result.ok &&
          styleAnchorSourceFromAgentsMd(result.content) !== "book_chapters"
        )
          return { ok: false as const, reason: "protected_anchor" };
        return result;
      },
      true
    );
  } catch {
    return { ok: false as const, reason: "read_or_save_failed" };
  }
}

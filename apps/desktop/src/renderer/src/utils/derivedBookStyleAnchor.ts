import {
  auditProseAiSignals,
  auditProseFastGate,
  extractBookChapterStyleAnchorExcerpt,
  parseProseGenreTier,
  styleAnchorSourceFromAgentsMd,
  isUserStyleSample,
  upsertStyleAnchorInAgentsMd
} from "@maomaoxiezuo/contracts/renderer";
import {
  mergeBookAgentsMd,
  type WritableBook,
  type BookAgentsMdApi
} from "./bookAgentsMd";

export interface AcceptedProse {
  /** Only the post-save acceptance path creates this input. */
  accepted: boolean;
  documentId: string;
  content: string;
}

/** Read back the saved first chapter, never a pending proposal or editor draft. */
async function readFirstChapter(
  api: BookAgentsMdApi,
  book: WritableBook,
  documentId: string
): Promise<{ content: string; bindings: string[] } | null> {
  if (book.workspaceType === "script") return null;
  if (book.workspaceType === "short") {
    if (!api.catalog) return null;
    const index = await api.catalog.index();
    const source = index.books.find(
      (item) => item.id === book.id && item.bookType === "short"
    );
    if (source?.draft.sections[0]?.body.id !== documentId) return null;
    const page = await api.catalog.readDocument({
      target: "document",
      projectId: book.id,
      documentId
    });
    return page.target === "document" &&
      page.documentId === documentId &&
      page.projectId === book.id
      ? {
          content: page.content,
          bindings: Object.values(
            source.linkedMaterialIdsByKind ?? {}
          ).flat() as string[]
        }
      : null;
  }
  const response = await api.long.getWorkspaceIndex({ bookId: book.id });
  const index = response.workspaceIndex;
  if (
    response.bookId !== book.id ||
    index.bookId !== book.id ||
    !response.metadata ||
    response.metadata.id !== book.id
  )
    return null;
  const volumes = new Map(
    index.plot.volumes.map((volume) => [volume.id, volume.order])
  );
  const first = [...index.plot.chapterCards].sort(
    (a, b) =>
      (volumes.get(a.volumeId) ?? Infinity) -
        (volumes.get(b.volumeId) ?? Infinity) ||
      a.narrativeOrder - b.narrativeOrder
  )[0];
  const file = index.chapters.find(
    (chapter) => chapter.chapterCardId === first?.id
  )?.body;
  if (!file || file.id !== documentId) return null;
  const page = await api.long.readDocument({
    bookId: book.id,
    fileId: documentId,
    offset: 0,
    maxCharacters: 50_000
  });
  return page.bookId === book.id &&
    page.file.id === documentId &&
    page.nextOffset === null
    ? {
        content: page.content,
        bindings: Object.values(
          response.metadata.linkedMaterialIdsByKind
        ).flat() as string[]
      }
    : null;
}

/** Failure leaves the accepted prose intact and never overwrites an author anchor. */
export async function saveDerivedBookStyleAnchor(
  api: BookAgentsMdApi,
  book: WritableBook,
  accepted: AcceptedProse
) {
  if (
    !accepted.accepted ||
    !accepted.content.trim() ||
    book.workspaceType === "script"
  )
    return { ok: false as const, reason: "not_accepted" };
  try {
    return await mergeBookAgentsMd(
      api,
      book,
      async (content) => {
        const source = styleAnchorSourceFromAgentsMd(content);
        if (source !== "none" && source !== "initial_preset")
          return { ok: false as const, reason: "protected_anchor" };
        const saved = await readFirstChapter(api, book, accepted.documentId);
        if (saved === null || saved.content !== accepted.content)
          return { ok: false as const, reason: "not_current_first_chapter" };
        if (saved.bindings.length) {
          if (!api.catalog)
            return { ok: false as const, reason: "user_material_unverified" };
          const catalog = await api.catalog.index();
          const libraries = new Set(saved.bindings);
          for (const group of catalog.materialGroups ?? [])
            if (libraries.has(group.id))
              for (const id of Object.values(group.members))
                if (id) libraries.add(id);
          const linked = (catalog.materials ?? []).filter((item) =>
            libraries.has(item.id)
          );
          if (
            linked.some(
              (item) =>
                isUserStyleSample(item) ||
                item.entries.some((entry) => isUserStyleSample(entry))
            )
          )
            return { ok: false as const, reason: "user_sample" };
          if (
            [...libraries].some(
              (id) =>
                !linked.some((item) => item.id === id) &&
                !(catalog.materialGroups ?? []).some((group) => group.id === id)
            )
          )
            return { ok: false as const, reason: "user_material_unverified" };
        }
        const tier = parseProseGenreTier(content);
        if (
          auditProseAiSignals(saved.content, tier).hits.some(
            (hit) => hit.needsEdit
          ) ||
          auditProseFastGate(saved.content, undefined, tier)?.status === "ALERT"
        )
          return { ok: false as const, reason: "audit_failed" };
        const excerpt = extractBookChapterStyleAnchorExcerpt(
          saved.content,
          tier
        );
        if (!excerpt) return { ok: false as const, reason: "no_clean_excerpt" };
        return upsertStyleAnchorInAgentsMd(content, excerpt, "book_chapter_1");
      },
      true
    );
  } catch {
    return { ok: false as const, reason: "read_or_save_failed" };
  }
}

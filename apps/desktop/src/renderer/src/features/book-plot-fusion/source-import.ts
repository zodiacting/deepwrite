import type {
  MaomaoxiezuoApi,
  PlotFusionBlock,
  PlotFusionRequest,
  PlotFusionResponse
} from "@maomaoxiezuo/contracts/renderer";
import { sha256Text } from "../../composables/continuityStateConfirmation";
import { createScopedTranslator } from "../../i18n";

const t = createScopedTranslator("components.bookPlotFusion");
type PlotFusionSourceSummary = PlotFusionResponse<"listSources">[number];
type PlotFusionPreviewBlockInput = PlotFusionRequest<"previewBlock">;

type ChapterCatalog = PlotFusionResponse<"listChapters">;

// A local choice, not a new source kind sent to Main. Only an explicit preview
// reads selected, saved episode bodies. The tree keeps an immutable excerpt.
type CatalogReader = Pick<MaomaoxiezuoApi["catalog"], "index" | "readDocument">;
type ScriptSource = {
  kind: "script";
  id: string;
  title: string;
  editionId?: never;
  projectRevision: number;
  chapters: Array<ChapterCatalog["chapters"][number] & { stamp: string }>;
};
export type ShelfSource = PlotFusionSourceSummary | ScriptSource;

export async function listScriptSources(
  reader: CatalogReader,
  targetId: string
): Promise<ScriptSource[]> {
  const { books } = await reader.index();
  return books.flatMap((book) => {
    if (
      book.bookType !== "script" ||
      book.id === targetId ||
      book.projectRevision === undefined
    )
      return [];
    const chapters = book.draft.sections.flatMap(({ body, title }, index) =>
      body.contentBytes
        ? [
            {
              id: body.id,
              index,
              title,
              charCount: 0,
              stamp: body.contentStamp
            }
          ]
        : []
    );
    return chapters.length
      ? [
          {
            kind: "script" as const,
            id: book.id,
            title: book.title,
            projectRevision: book.projectRevision,
            chapters
          }
        ]
      : [];
  });
}

export async function scriptRangePreviewRequest(
  reader: CatalogReader,
  source: ScriptSource,
  selectedIds: readonly string[],
  current: () => boolean
): Promise<PlotFusionPreviewBlockInput | undefined> {
  const ids = new Set(selectedIds);
  const chapters = source.chapters.filter((chapter) => ids.has(chapter.id));
  if (!chapters.length || chapters.length !== ids.size) return;
  const parts: string[] = [];
  let length = 0;
  for (const chapter of chapters) {
    if (!current()) return;
    const page = await reader.readDocument({
      projectId: source.id,
      target: "document",
      documentId: chapter.id
    });
    if (!current()) return;
    if (
      page.projectId !== source.id ||
      page.projectRevision !== source.projectRevision ||
      page.target !== "document" ||
      page.documentId !== chapter.id ||
      !page.content.trim()
    ) {
      throw new Error(t("scriptChanged"));
    }
    const part = `${chapter.title}\n${page.content}`;
    length += part.length + (parts.length ? 2 : 0);
    if (length > 2_000_000) throw new Error(t("scriptRangeTooLong"));
    parts.push(part);
  }
  const latest = (await reader.index()).books.find(
    (b) => b.id === source.id && b.bookType === "script"
  );
  if (!current()) return;
  if (
    !latest ||
    latest.projectRevision !== source.projectRevision ||
    chapters.some(({ index, id, stamp }) => {
      const body = latest.draft.sections[index]?.body;
      return body?.id !== id || body.contentStamp !== stamp;
    })
  )
    throw new Error(t("scriptChanged"));
  const chapterLabel = chapterLabelFor(chapters);
  const label =
    chapterLabel.length <= 950
      ? chapterLabel
      : t("selectedEpisodes", { count: chapters.length });
  return {
    sourceRef: {
      kind: "paste",
      pasteId: `script:${source.projectRevision}:${await sha256Text(source.id)}`,
      title: source.title,
      chapterLabel: t("scriptSnapshot", {
        label,
        revision: source.projectRevision
      }),
      text: parts.join("\n\n")
    },
    title: `${source.title} · ${label}`.slice(0, 1024),
    summary: ""
  };
}

function chapterLabelFor(chapters: ChapterCatalog["chapters"]): string {
  const first = chapters[0];
  const last = chapters.at(-1);
  if (!first || !last) return "";
  const isContiguous = last.index - first.index + 1 === chapters.length;
  return isContiguous
    ? first.id === last.id
      ? first.title
      : `${first.title}–${last.title}`
    : chapters.map(({ title }) => title).join("、");
}

export function chapterRangePreviewRequest(
  source: PlotFusionSourceSummary,
  catalog: ChapterCatalog,
  selectedIds: readonly string[]
): PlotFusionPreviewBlockInput | null {
  const chapters = catalog.chapters
    .filter(({ id }) => selectedIds.includes(id))
    .sort((left, right) => left.index - right.index);
  if (chapters.length === 0) return null;
  const first = chapters[0];
  const last = chapters.at(-1);
  if (!first || !last) return null;
  const chapterLabel = chapterLabelFor(chapters);

  if (source.kind === "reference") {
    if (!source.catalogBookId || !source.editionId) return null;
    const ranges = chapters.map((chapter) => {
      if (
        chapter.codePointLength === undefined ||
        chapter.textSha256 === undefined
      ) {
        throw new Error(t("missingVerification"));
      }
      return {
        chapterId: chapter.id,
        startCodePoint: 0,
        endCodePoint: chapter.codePointLength,
        sha256: chapter.textSha256
      };
    });
    return {
      sourceRef: {
        kind: "reference",
        catalogBookId: source.catalogBookId,
        editionId: source.editionId,
        bookTitle: source.title,
        chapterLabel,
        ranges
      },
      title: `${source.title} · ${chapterLabel}`.slice(0, 1024),
      summary: ""
    };
  }

  if (source.kind === "long") {
    if (!catalog.bookUpdatedAt) return null;
    const ids = chapters.map(({ id }) => id);
    if (last.index - first.index + 1 !== ids.length) {
      throw new Error(t("longRangeRequired"));
    }
    return {
      sourceRef: {
        kind: "long",
        bookId: source.id,
        bookTitle: source.title,
        bookUpdatedAt: catalog.bookUpdatedAt,
        chapterCardIds: ids,
        startChapterIndex: first.index,
        endChapterIndex: last.index,
        chapterLabel
      },
      title: `${source.title} · ${chapterLabel}`.slice(0, 1024),
      summary: ""
    };
  }

  if (source.kind === "saved") {
    if (!catalog.revision || !catalog.fingerprint) return null;
    const ids = chapters.map(({ id }) => id);
    if (last.index - first.index + 1 !== ids.length) {
      throw new Error(t("savedRangeRequired"));
    }
    return {
      sourceRef: {
        kind: "saved",
        sourceId: source.id,
        sourceName: source.title,
        revision: catalog.revision,
        fingerprint: catalog.fingerprint,
        startChapterIndex: first.index,
        endChapterIndex: last.index,
        chapterIds: ids,
        chapterLabel
      },
      title: `${source.title} · ${chapterLabel}`.slice(0, 1024),
      summary: ""
    };
  }
  return null;
}

export async function persistSelectedFusionBlocks(
  blocks: readonly PlotFusionBlock[],
  input: {
    addBlocks(blocks: readonly PlotFusionBlock[]): Promise<boolean>;
    onFailure(): void;
    onAdded(): void;
  }
): Promise<boolean> {
  if (!blocks.length) return false;
  const succeeded = await input.addBlocks(blocks);
  if (succeeded) input.onAdded();
  else input.onFailure();
  return succeeded;
}

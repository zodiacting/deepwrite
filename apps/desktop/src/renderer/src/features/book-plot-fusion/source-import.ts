import type {
  PlotFusionBlock,
  PlotFusionRequest,
  PlotFusionResponse
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";

const t = createScopedTranslator("components.bookPlotFusion");
type PlotFusionSourceSummary = PlotFusionResponse<"listSources">[number];
type PlotFusionPreviewBlockInput = PlotFusionRequest<"previewBlock">;

type ChapterCatalog = PlotFusionResponse<"listChapters">;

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

import type {
  PlotFusionRequest,
  PlotFusionResponse,
  PlotFusionSliceItem
} from "@maomaoxiezuo/contracts/renderer";

import { t } from "./messages";

export function plotFusionPasteRequest(
  title: string,
  summary: string,
  label: string,
  text: string
): PlotFusionRequest<"previewBlock"> {
  if (!text.trim() || !title.trim()) throw new Error(t("pasteMissing"));
  return {
    title,
    summary,
    sourceRef: {
      kind: "paste",
      pasteId: crypto.randomUUID(),
      title,
      chapterLabel: label.trim() || t("paste"),
      text
    }
  };
}

export function plotFusionChapterRequest({
  book,
  data,
  start,
  end,
  title,
  summary,
  item
}: {
  book: PlotFusionResponse<"listSources">[number];
  data: PlotFusionResponse<"listChapters">;
  start: number;
  end: number;
  title: string;
  summary: string;
  item: PlotFusionSliceItem | undefined;
}): PlotFusionRequest<"previewBlock"> {
  const startChapterIndex = item?.startChapterIndex ?? start,
    endChapterIndex = item?.endChapterIndex ?? end;
  const selected = data.chapters.slice(startChapterIndex, endChapterIndex + 1);
  const ids = selected.map((c) => c.id);
  const chapterLabel =
    item?.chapterLabel ?? t("range", { first: start + 1, last: end + 1 });
  const sourceRef =
    book.kind === "reference"
      ? {
          kind: "reference" as const,
          catalogBookId: book.catalogBookId!,
          editionId: book.editionId!,
          bookTitle: book.title,
          chapterLabel,
          ranges: selected.map((chapter) => {
            if (chapter.codePointLength === undefined || !chapter.textSha256)
              throw new Error("参考书章节索引缺少完整性信息，请刷新目录。");
            return {
              chapterId: chapter.id,
              startCodePoint: 0,
              endCodePoint: chapter.codePointLength,
              sha256: chapter.textSha256
            };
          })
        }
      : book.kind === "long"
        ? {
            kind: "long" as const,
            bookId: book.id,
            bookTitle: book.title,
            bookUpdatedAt: data.bookUpdatedAt!,
            chapterCardIds: ids,
            startChapterIndex,
            endChapterIndex,
            chapterLabel
          }
        : {
            kind: "saved" as const,
            sourceId: book.id,
            sourceName: book.title,
            revision: data.revision!,
            fingerprint: data.fingerprint!,
            startChapterIndex,
            endChapterIndex,
            chapterIds: ids,
            chapterLabel
          };
  return {
    sourceRef,
    title:
      item?.title ??
      (title.trim() || `${book.title} · ${chapterLabel}`.slice(0, 1024)),
    summary: item?.summary ?? summary.trim()
  };
}

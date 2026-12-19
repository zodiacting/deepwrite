import {
  longChapterBodyFileId,
  type FusionCase,
  type LongBookAnalysisSource,
  type MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import { orderedGuideCards } from "./longWritingGuide";
import { fusionBodyLimit } from "./longFusionTrial";
import { verifyCaseClips, type CaseChannel } from "./fusionCases";
import { readFusionPage } from "./longFusionReading";

export type Reference = {
  key: string;
  title: string;
  version: string;
} & (
  | { kind: "saved"; id: string; fingerprint: string }
  | { kind: "long"; id: string }
  | { kind: "case"; entry: FusionCase; channel: CaseChannel }
  | { kind: "paste"; chapter: string; text: string }
);
export type Chapter = { id: string; title: string } & (
  { text: string } | { fileId: string; updatedAt: string }
);
export type ReadingPage = {
  book: Reference;
  chapterId: string;
  chapter: string;
  offset: number;
  content: string;
  nextOffset: number | null;
};
export type Clip = { page: ReadingPage; start: number; text: string };

export function savedReference(source: LongBookAnalysisSource): Reference {
  const { id, name, revision, fingerprint } = source;
  if (!revision || !fingerprint) throw new Error("Unversioned source");
  return {
    kind: "saved",
    id,
    key: `saved:${id}`,
    title: name,
    version: `V${revision}`,
    fingerprint
  };
}

export async function openReference(
  api: MaomaoxiezuoApi,
  book: Reference,
  imported?: LongBookAnalysisSource
): Promise<Chapter[]> {
  if (book.kind === "case") throw new Error("Use verified editorial evidence");
  if (book.kind === "paste")
    return [{ id: book.key, title: book.chapter, text: book.text }];
  if (book.kind === "saved") {
    const source =
      imported ?? (await api.longBookAnalysis.sources.load(book.id));
    if (
      source.id !== book.id ||
      source.name !== book.title ||
      source.fingerprint !== book.fingerprint ||
      `V${source.revision}` !== book.version
    )
      throw new Error("Source changed");
    return source.chapters.map(({ id, title, volume, text }) => ({
      id,
      title: volume ? `${volume} · ${title}` : title,
      text
    }));
  }
  const { bookId, workspaceIndex: index } = await api.long.getWorkspaceIndex({
    bookId: book.id
  });
  if (
    bookId !== book.id ||
    index.bookId !== book.id ||
    index.updatedAt !== book.version
  )
    throw new Error("Book changed");
  const entries = new Map(index.chapters.map((c) => [c.chapterCardId, c]));
  return orderedGuideCards(index.plot.volumes, index.plot.chapterCards).flatMap(
    ({ id, title }) => {
      const entry = entries.get(id);
      if (entry?.bodyStatus !== "written") return [];
      if (!entry.body.updatedAt || entry.body.id !== longChapterBodyFileId(id))
        throw new Error("Invalid chapter");
      return [
        { id, title, fileId: entry.body.id, updatedAt: entry.body.updatedAt }
      ];
    }
  );
}

// All persisted positions are code points. DOM selection offsets are UTF-16.
export async function readReference(
  api: MaomaoxiezuoApi,
  book: Reference,
  chapter: Chapter,
  offset: number
): Promise<ReadingPage> {
  const base = { book, chapterId: chapter.id, chapter: chapter.title, offset };
  if (!("text" in chapter)) {
    if (book.kind !== "long") throw new Error("Missing manuscript");
    const { content, nextOffset } = await readFusionPage(
      api.long,
      book.id,
      chapter,
      offset
    );
    return { ...base, content, nextOffset };
  }
  // Avoid expanding a multi-million-character chapter into a temporary array.
  let position = 0,
    content = "";
  for (const point of chapter.text) {
    if (position === offset + fusionBodyLimit)
      return { ...base, content, nextOffset: position };
    if (position++ >= offset) content += point;
  }
  if (!content) throw new Error("Invalid source range");
  return { ...base, content, nextOffset: null };
}

export function clipFromSelection(
  page: ReadingPage,
  start = 0,
  end = page.content.length
): Clip {
  const range = page.content.slice(start, end);
  const prefix =
    page.content.slice(0, start) +
    range.slice(0, range.length - range.trimStart().length);
  return { page, start: page.offset + [...prefix].length, text: range.trim() };
}

/** Re-read each selected edition once, sequentially. Keep no second multi-book text cache. */
export async function verifyClips(api: MaomaoxiezuoApi, clips: Clip[]) {
  if (!(await verifyCaseClips(api, clips))) return false;
  for (const book of new Map(
    clips
      .filter((c) => c.page.book.kind !== "case")
      .map((c) => [c.page.book.key, c.page.book])
  ).values()) {
    const chapters = await openReference(api, book);
    for (const { page, start, text } of clips.filter(
      (c) => c.page.book.key === book.key
    )) {
      const chapter = chapters.find((c) => c.id === page.chapterId);
      if (
        !chapter ||
        chapter.title !== page.chapter ||
        !text ||
        start < page.offset
      )
        return false;
      const actual = await readReference(api, book, chapter, page.offset);
      if (
        actual.content !== page.content ||
        ![...actual.content]
          .slice(start - page.offset)
          .join("")
          .startsWith(text)
      )
        return false;
    }
  }
  return clips.length > 0;
}

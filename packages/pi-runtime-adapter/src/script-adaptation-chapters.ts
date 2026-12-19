import {
  orderedLongChapterIds,
  type LongReadDocumentResult,
  type LongWorkspaceIndexSnapshot
} from "@maomaoxiezuo/contracts";

// Per tool run only. Keep offsets, never manuscript text or a claim of comprehension.
export function createAdaptationChapterReader() {
  const reads = new Map<
    string,
    {
      version: string;
      length: number;
      ranges: [number, number][];
    }
  >();
  function record({
    file,
    offset,
    content,
    totalCharacters
  }: LongReadDocumentResult) {
    const last = reads.get(file.id);
    const ranges =
      last?.version === file.updatedAt && last.length === totalCharacters
        ? last.ranges
        : [];
    ranges.push([offset, offset + Array.from(content).length]);
    const merged: [number, number][] = [];
    for (const range of ranges.sort((a, b) => a[0] - b[0])) {
      const end = merged.at(-1);
      if (end && end[1] >= range[0]) end[1] = Math.max(end[1], range[1]);
      else merged.push(range);
    }
    reads.set(file.id, {
      version: file.updatedAt,
      length: totalCharacters,
      ranges: merged
    });
  }
  function nextUnread(file: LongReadDocumentResult["file"] | undefined) {
    const read = file && reads.get(file.id);
    const first = read?.ranges[0];
    if (
      !read ||
      read.version !== file?.updatedAt ||
      !first ||
      first[0] ||
      !read.length
    )
      return 0;
    return first[1] === read.length ? null : first[1];
  }
  function page(index: LongWorkspaceIndexSnapshot, offset: number) {
    const ids = orderedLongChapterIds(index);
    if (offset > ids.length)
      throw new Error("章序偏移超过原著范围，请重新核对目录。");
    const volumes = new Map(index.plot.volumes.map((v) => [v.id, v.title]));
    const cards = new Map(index.plot.chapterCards.map((c) => [c.id, c]));
    const files = new Map(index.chapters.map((c) => [c.chapterCardId, c]));
    const entries = ids.slice(offset, offset + 40).map((id, i) => {
      const card = cards.get(id)!;
      const chapter = files.get(id);
      return {
        position: offset + i + 1,
        volume: volumes.get(card.volumeId),
        title: card.title,
        cardId: id,
        cardFileId: chapter?.card.id,
        bodyFileId: chapter?.body.id,
        bodyStatus: chapter?.bodyStatus ?? "missing",
        updatedAt: chapter?.body.updatedAt,
        nextUnreadOffset: nextUnread(chapter?.body)
      };
    });
    return {
      sourceUpdatedAt: index.updatedAt,
      total: ids.length,
      written: index.chapters.filter((c) => c.bodyStatus === "written").length,
      fullTextsReturnedThisRun: index.chapters.filter(
        (c) => nextUnread(c.body) === null
      ).length,
      entries,
      nextOffset:
        offset + entries.length < ids.length ? offset + entries.length : null
    };
  }
  return { page, record };
}

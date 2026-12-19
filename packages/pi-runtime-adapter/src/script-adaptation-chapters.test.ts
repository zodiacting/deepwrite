import { describe, expect, it } from "vitest";
import { createAdaptationChapterReader } from "./script-adaptation-chapters";
import {
  fixtureIndex,
  twoWrittenChaptersIndex
} from "./long-agent-tools.test-support";

describe("adaptation chapter reader", () => {
  it("keeps a stable global position across volumes, including absent and empty chapters", () => {
    const index = twoWrittenChaptersIndex();
    index.plot.volumes.push({
      id: "last",
      order: 2,
      title: "尾卷",
      summary: ""
    });
    index.plot.chapterCards[1]!.volumeId = "last";
    index.plot.chapterCards.reverse();
    for (let n = 2; n <= 41; n++)
      index.plot.chapterCards.push({
        ...index.plot.chapterCards[1]!,
        id: `card_${n}`,
        narrativeOrder: n
      });
    const reader = createAdaptationChapterReader();
    const first = reader.page(index, 0);
    expect(first.entries).toHaveLength(40);
    expect(first.entries[1]!.bodyStatus).toBe("missing");
    expect(reader.page(index, first.nextOffset!)).toMatchObject({
      total: 42,
      nextOffset: null,
      entries: [{ position: 41 }, { position: 42, title: "第二章" }]
    });
    expect(() => reader.page(index, 43)).toThrow();
  });
  it("does not count out-of-order tails, holes, repeated pages, source changes or new runs as complete", () => {
    const index = fixtureIndex();
    const file = index.chapters[0]!.body;
    const reader = createAdaptationChapterReader();
    const read = (offset: number, content: string) =>
      reader.record({
        bookId: index.bookId,
        file,
        content,
        offset,
        totalCharacters: 6,
        nextOffset: null
      });
    read(4, "结局");
    read(4, "结局");
    read(0, "起因");
    expect(reader.page(index, 0).entries[0]!.nextUnreadOffset).toBe(2);
    read(2, "转折");
    expect(reader.page(index, 0).fullTextsReturnedThisRun).toBe(1);
    expect(
      createAdaptationChapterReader().page(index, 0).fullTextsReturnedThisRun
    ).toBe(0);
    file.updatedAt = "2026-12-15T12:00:00.000Z";
    expect(reader.page(index, 0).fullTextsReturnedThisRun).toBe(0);
    reader.record({
      bookId: index.bookId,
      file,
      content: "",
      offset: 0,
      totalCharacters: 0,
      nextOffset: null
    });
    expect(reader.page(index, 0).fullTextsReturnedThisRun).toBe(0);
  });
  it("pages source chapters in volume and narrative order", () => {
    const index = fixtureIndex();
    index.plot.chapterCards.push({
      id: "chapter_two",
      volumeId: "volume_one",
      primaryArcId: "arc_one",
      title: "第二章",
      narrativeOrder: 2
    });
    const reader = createAdaptationChapterReader();
    expect(reader.page(index, 0)).toMatchObject({
      total: 2,
      entries: [
        { position: 1, title: "第一章" },
        { position: 2, title: "第二章" }
      ]
    });
  });

  it("tracks a complete Unicode read only after the returned pages cover the file", () => {
    const index = fixtureIndex();
    const file = index.chapters[0]!.body;
    const reader = createAdaptationChapterReader();
    reader.record({
      bookId: index.bookId,
      file,
      content: "😀前",
      offset: 0,
      totalCharacters: 3,
      nextOffset: 2
    });
    expect(reader.page(index, 0).entries[0]!.nextUnreadOffset).toBe(2);
    reader.record({
      bookId: index.bookId,
      file,
      content: "文",
      offset: 2,
      totalCharacters: 3,
      nextOffset: null
    });
    expect(reader.page(index, 0).entries[0]!.nextUnreadOffset).toBeNull();
  });
});

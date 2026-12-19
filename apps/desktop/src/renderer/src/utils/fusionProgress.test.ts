import { it, expect } from "vitest";
import type { LongBookAnalysisSource } from "@maomaoxiezuo/contracts/renderer";
import {
  segmentsOf,
  previewPage,
  planBatch,
  parseFinding,
  reconstruct,
  suggestPair,
  readingPrompt,
  type Track,
  type SavedBook
} from "./fusionProgress";
function make(id: string, completed = 0): Track {
  const source = {
    diagnostics: [{ code: "preface_detected" }],
    chapters: [
      { id: "pre", title: "正文前内容", text: "私有信息绝对不能发送" },
      {
        id: "a",
        title: "楔子",
        text: "🍀".repeat(1200) + "她把最后一张票交给仇人。"
      },
      { id: "b", title: "来访", text: "这是一段来自中间的章节。" },
      { id: "c", title: "离开", text: "这是一段来自末尾的章节。" },
      { id: "d", title: "短段", text: "七个字不足一段" }
    ]
  } as LongBookAnalysisSource;
  const book: SavedBook = {
    kind: "saved",
    key: "saved:" + id,
    id,
    title: "书名" + id,
    fingerprint: "a".repeat(64),
    version: "V1"
  };
  const segments = segmentsOf(source);
  return {
    book,
    segments,
    progress: { version: 1, head: null, completed, findings: [] },
    preview: new Map(segments.map((s, i) => [i, previewPage(book, source, s)]))
  };
}
it("rotates fairly across incomplete editions, including smaller rounds and Unicode tails", () => {
  const a = make("A"),
    b = make("B");
  expect(a.segments.map((x) => x.title)).toEqual([
    "楔子",
    "来访",
    "离开",
    "楔子"
  ]);
  expect(a.preview.get(3)).toMatchObject({
    offset: 1200,
    content: "她把最后一张票交给仇人。"
  });
  expect(planBatch([a, b], 5).map((s) => s.track.book.id + s.ordinal)).toEqual([
    "A0",
    "B0",
    "A1",
    "B1",
    "A2"
  ]);
  expect(planBatch([make("A", 1), b], 1)[0]?.track.book.id).toBe("B");
  expect(planBatch([make("A", 4), b], 20)).toHaveLength(4);
  for (const n of [0, 1.5, 21, NaN])
    expect(planBatch([a, b], n)).toHaveLength(0);
  const prompt = readingPrompt(a.preview.get(0)!, false);
  expect(prompt).not.toMatch(/私有信息|书名A|章节原文/);
  expect(prompt).toContain("🍀");
});
it("accepts only grounded spans or explicit abstention and reconstructs offsets without storing the quotation", () => {
  const track = make("A");
  const page = {
    ...track.preview.get(3)!,
    content: "🪁她把最后一张票交给仇人。"
  };
  const item = {
    kind: "bond",
    quote: "把最后一张票交给仇人",
    event: "她救了对方",
    appeal: "意外的选择",
    focus: "旧敌掌握救命之恩"
  };
  const finding = parseFinding(JSON.stringify(item), page)!;
  expect(finding).not.toHaveProperty("quote");
  expect(finding.start).toBe(2);
  expect(reconstruct(finding, page).clip).toMatchObject({
    text: item.quote,
    start: 1202
  });
  expect(parseFinding("```json\n{}\n```", page)).toBeNull();
  for (const invalid of [
    "[]",
    "bad",
    "null",
    ...[
      { quote: "不存在的引文需要拦截" },
      { kind: "error" },
      { focus: item.quote }
    ].map((v) => JSON.stringify({ ...item, ...v }))
  ])
    expect(() => parseFinding(invalid, page)).toThrow();
  expect(() =>
    parseFinding(JSON.stringify(item), {
      ...page,
      content: page.content.repeat(2)
    })
  ).toThrow();
  const first = { track, finding: { ...finding, ordinal: 0 } };
  const second = {
    track: make("B"),
    finding: { ...finding, focus: "两难并存", ordinal: 0 }
  };
  const third = {
    track: make("C"),
    finding: {
      ...finding,
      kind: "growth" as const,
      focus: "付出代价",
      ordinal: 0
    }
  };
  expect(suggestPair([first, first])).toBeUndefined();
  expect(suggestPair([first, second, third])).toEqual([first, third]);
});

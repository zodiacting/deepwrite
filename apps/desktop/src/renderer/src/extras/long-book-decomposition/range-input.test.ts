import { describe, expect, it } from "vitest";
import { normalizeChapterRange, sampleChapterRange } from "./range-input";

describe("normalizeChapterRange", () => {
  it("clamps typed values into the book", () => {
    expect(normalizeChapterRange({ start: 0, end: 5000 }, 1200, "end")).toEqual(
      { start: 1, end: 1200 }
    );
    expect(
      normalizeChapterRange({ start: 3.6, end: 9 }, 1200, "start")
    ).toEqual({ start: 4, end: 9 });
  });

  it("falls back to the first chapter for empty or invalid input", () => {
    expect(
      normalizeChapterRange({ start: "", end: "abc" }, 50, "start")
    ).toEqual({ start: 1, end: 1 });
  });

  it("moves the opposite side so the pair stays ordered", () => {
    expect(normalizeChapterRange({ start: 40, end: 10 }, 100, "start")).toEqual(
      {
        start: 40,
        end: 40
      }
    );
    expect(normalizeChapterRange({ start: 40, end: 10 }, 100, "end")).toEqual({
      start: 10,
      end: 10
    });
  });

  it("tolerates an empty book", () => {
    expect(normalizeChapterRange({ start: 5, end: 9 }, 0, "end")).toEqual({
      start: 1,
      end: 1
    });
  });
});

it("前 50 章只跳过导入器明确保留的前置资料，不跳过作者序章或已校对的第一章", () => {
  const chapters = Array.from({ length: 79 }, (_, i) => ({
    title: `第${i + 1}章`
  }));
  const diagnostics = [{ code: "preface_detected" }];
  expect(sampleChapterRange({ chapters, diagnostics: [] })).toEqual({
    start: 1,
    end: 50
  });
  const source = {
    chapters: [{ title: "正文前内容" }, ...chapters],
    diagnostics
  };
  const range = sampleChapterRange(source);
  expect(range).toEqual({ start: 2, end: 51 });
  expect(source.chapters[range.end - 1]?.title).toBe("第50章");
  source.chapters[0]!.title = "序章";
  expect(sampleChapterRange(source)).toEqual({ start: 1, end: 50 });
  expect(
    sampleChapterRange({ chapters: chapters.slice(0, 3), diagnostics })
  ).toEqual({ start: 1, end: 3 });
});

import { describe, expect, it } from "vitest";
import {
  FanqieError,
  assertKnownFontAsset,
  decodeFanqieText,
  parseBookPage,
  parseChapterPage,
  parseDirectory,
  parseOfficialSearch,
  parseSearchBookIds
} from "./page-parsers";

const BOOK_HTML = `
<html><head>
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"NewsArticle","headline":"测试书","author":[{"@type":"Person","name":"测试作者"}],"image":["https://img.example.test/cover.jpg"]}
</script></head>
<body>
<div class="info-name"><h1>测试书</h1></div>
<div class="page-abstract-content"><p>第一段简介</p><p>第二段简介</p></div>
<a href="/reader/7000000000000000001">第1章</a>
<a href="/reader/7000000000000000002">第2章</a>
<a href="/reader/7000000000000000002">重复</a>
</body></html>`;

const DIRECTORY_PAYLOAD = {
  data: {
    allItemIds: ["7000000000000000001", "7000000000000000002"],
    chapterListWithVolume: [
      [
        {
          itemId: "7000000000000000001",
          title: "第1章 开始",
          realChapterOrder: "1",
          volume_name: "第一卷",
          needPay: 0
        },
        {
          itemId: "7000000000000000002",
          title: "第2章 继续",
          realChapterOrder: "2",
          volume_name: "第一卷",
          needPay: 1
        }
      ]
    ]
  }
};

const CHAPTER_HTML = `
<html><head>
<link rel="preload" href="https://cdn.example.test/awesome-font/c/dc027189e0ba4cd.woff2" />
</head><body>
<h1 class="muye-reader-title">第1章 开始</h1>
<span>本章字数：2345</span>
<div class="muye-reader-content noselect"><div>
<p>\uE3E9\uE3E8</p>
<p>第二段</p>
</div></div>
</body></html>`;

describe("decodeFanqieText", () => {
  it("restores private-use glyphs", () => {
    expect(decodeFanqieText("\uE3E9\uE3E8")).toBe("在D");
    expect(decodeFanqieText("普通文本")).toBe("普通文本");
  });

  it("throws a clear error when the mapping no longer covers the font", () => {
    expect(() => decodeFanqieText("\uF8FF")).toThrowError(FanqieError);
    try {
      decodeFanqieText("\uF8FF");
    } catch (error) {
      expect((error as FanqieError).code).toBe("fanqie.obfuscation");
    }
  });
});

describe("parseBookPage", () => {
  it("reads metadata and counts rendered chapter links", () => {
    const meta = parseBookPage(BOOK_HTML);
    expect(meta.title).toBe("测试书");
    expect(meta.author).toBe("测试作者");
    expect(meta.abstract).toBe("第一段简介\n第二段简介");
    expect(meta.coverUrl).toBe("https://img.example.test/cover.jpg");
    expect(meta.chapterCount).toBe(2);
  });
});

describe("parseDirectory", () => {
  it("groups chapters by volume and keeps lock flags", () => {
    const book = parseDirectory(DIRECTORY_PAYLOAD, "7000000000000000000");
    expect(book.chapterCount).toBe(2);
    expect(book.volumes).toHaveLength(1);
    expect(book.volumes[0]?.name).toBe("第一卷");
    expect(book.volumes[0]?.chapters[1]).toMatchObject({
      itemId: "7000000000000000002",
      title: "第2章 继续",
      order: 2,
      locked: true
    });
  });

  it("rejects unknown payloads", () => {
    expect(() => parseDirectory({}, "7000000000000000000")).toThrowError(
      FanqieError
    );
  });
});

describe("parseChapterPage", () => {
  it("decodes paragraphs, title and word count", () => {
    const chapter = parseChapterPage(CHAPTER_HTML);
    expect(chapter.title).toBe("第1章 开始");
    expect(chapter.wordCount).toBe(2345);
    expect(chapter.requiresLogin).toBe(false);
    expect(chapter.paragraphs[0]).toBe("在D");
    expect(chapter.paragraphs).toHaveLength(2);
  });

  it("detects the login wall on a short locked preview", () => {
    const locked = CHAPTER_HTML.replace(
      "</div></div>",
      "</div></div><div>会员登录后，可在网页畅读全文</div>"
    );
    const chapter = parseChapterPage(locked);
    expect(chapter.requiresLogin).toBe(true);
  });

  it("rejects an unknown obfuscation font", () => {
    expect(() =>
      parseChapterPage(
        CHAPTER_HTML.replace("dc027189e0ba4cd", "ffffffffffffffff")
      )
    ).toThrowError(FanqieError);
  });
});

describe("parseOfficialSearch", () => {
  it("maps the station search payload and skips unusable rows", () => {
    const candidates = parseOfficialSearch({
      code: 0,
      data: {
        ret_data: [
          {
            book_id: "7000000000000000001",
            title: "  测试书  ",
            author: "测试作者",
            abstract: "简介",
            thumb_url: "https://img.example.test/cover.jpg"
          },
          { book_id: "bad", title: "坏 ID" },
          { book_id: "7000000000000000002", title: "" },
          {
            book_id: "7000000000000000001",
            title: "重复"
          }
        ]
      }
    });
    expect(candidates).toEqual([
      {
        bookId: "7000000000000000001",
        title: "测试书",
        author: "测试作者",
        coverUrl: "https://img.example.test/cover.jpg",
        chapterCount: 0,
        abstract: "简介"
      }
    ]);
  });

  it("returns an empty list for malformed payloads", () => {
    expect(parseOfficialSearch(null)).toEqual([]);
    expect(parseOfficialSearch({ data: {} })).toEqual([]);
  });
});

describe("parseSearchBookIds", () => {
  it("dedupes and keeps order, accepting www hosts", () => {
    const html = `
      <a href="https://fanqienovel.com/page/7000000000000000001">a</a>
      <a href="https://www.fanqienovel.com/page/7000000000000000002">b</a>
      <a href="https://fanqienovel.com/page/7000000000000000001">dup</a>`;
    expect(parseSearchBookIds(html, 5)).toEqual([
      "7000000000000000001",
      "7000000000000000002"
    ]);
  });
});

describe("assertKnownFontAsset", () => {
  it("ignores pages without a font reference", () => {
    expect(() => assertKnownFontAsset("<html></html>")).not.toThrow();
  });
});

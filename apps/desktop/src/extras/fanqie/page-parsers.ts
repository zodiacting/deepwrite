import type {
  FanqieBook,
  FanqieChapter,
  FanqieSearchCandidate,
  FanqieVolume
} from "@maomaoxiezuo/contracts";
import { FANQIE_FONT_ASSET_HASH, FANQIE_FONT_MAP } from "./font-map";

export class FanqieError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "FanqieError";
    this.code = code;
  }
}

const LOGIN_MARKERS = [
  "会员登录后",
  "登录后继续阅读",
  "扫码下载APP",
  "下载番茄小说APP",
  "SVIP网页畅读",
  "本章为付费章节",
  "购买后可阅读"
];

/** 把番茄字体混淆后的私用区码位还原成汉字。 */
export function decodeFanqieText(text: string): string {
  let out = "";
  let unknown = 0;
  for (const char of text) {
    const codePoint = char.codePointAt(0) ?? 0;
    if (codePoint < 0xe000 || codePoint > 0xf8ff) {
      out += char;
      continue;
    }
    const mapped = FANQIE_FONT_MAP[`U+${codePoint.toString(16).toUpperCase()}`];
    if (mapped) out += mapped;
    else {
      unknown += 1;
      out += char;
    }
  }
  if (unknown > 0) {
    throw new FanqieError(
      "fanqie.obfuscation",
      `番茄的字体混淆已更新（${FANQIE_FONT_ASSET_HASH} 映射表未覆盖 ${unknown} 个字），请先更新字体映射。`
    );
  }
  return out;
}

export function assertKnownFontAsset(html: string): void {
  const match = /awesome-font\/c\/([a-z0-9]+)\.woff2/iu.exec(html);
  if (match && match[1] !== FANQIE_FONT_ASSET_HASH) {
    throw new FanqieError(
      "fanqie.obfuscation",
      "番茄的正文混淆字体已更换，请先更新字体映射后再下载。"
    );
  }
}

export function stripTags(value: string): string {
  return decodeEntities(value.replace(/<[^>]*>/gu, ""));
}

export function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/giu, (_, hex: string) =>
      String.fromCodePoint(Number.parseInt(hex, 16))
    )
    .replace(/&#(\d+);/gu, (_, dec: string) =>
      String.fromCodePoint(Number.parseInt(dec, 10))
    )
    .replace(/&nbsp;/gu, " ")
    .replace(/&quot;/gu, '"')
    .replace(/&apos;/gu, "'")
    .replace(/&#39;/gu, "'")
    .replace(/&lt;/gu, "<")
    .replace(/&gt;/gu, ">")
    .replace(/&amp;/gu, "&");
}

/** 从搜索结果页里按出现顺序取番茄书籍 ID。 */
export function parseSearchBookIds(html: string, limit: number): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const pattern = /fanqienovel\.com\/page\/(\d{10,24})/giu;
  for (const match of html.matchAll(pattern)) {
    const id = match[1];
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    if (ids.length >= limit) break;
  }
  return ids;
}

interface OfficialSearchItem {
  book_id?: unknown;
  title?: unknown;
  author?: unknown;
  abstract?: unknown;
  thumb_url?: unknown;
}

/** 站内搜索接口（api-lf.fanqiesdk.com）的结果；字段名与网页版不同。 */
export function parseOfficialSearch(payload: unknown): FanqieSearchCandidate[] {
  const list = (payload as { data?: { ret_data?: unknown } } | null)?.data
    ?.ret_data;
  if (!Array.isArray(list)) return [];
  const candidates: FanqieSearchCandidate[] = [];
  const seen = new Set<string>();
  for (const raw of list as OfficialSearchItem[]) {
    const bookId = String(raw.book_id ?? "").trim();
    const title = typeof raw.title === "string" ? raw.title.trim() : "";
    if (!/^\d{10,24}$/u.test(bookId) || !title || seen.has(bookId)) continue;
    seen.add(bookId);
    const thumb = typeof raw.thumb_url === "string" ? raw.thumb_url : "";
    candidates.push({
      bookId,
      title: title.slice(0, 200),
      author: typeof raw.author === "string" ? raw.author.slice(0, 120) : "",
      coverUrl: /^https?:\/\//u.test(thumb) ? thumb : null,
      chapterCount: 0,
      abstract:
        typeof raw.abstract === "string" ? raw.abstract.slice(0, 400) : ""
    });
  }
  return candidates;
}

export interface BookPageMeta {
  title: string;
  author: string;
  abstract: string;
  coverUrl: string | null;
  chapterCount: number;
}

export function parseBookPage(html: string): BookPageMeta {
  const ld = [
    ...html.matchAll(
      /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/giu
    )
  ]
    .map((match) => {
      try {
        return JSON.parse(match[1] ?? "") as Record<string, unknown>;
      } catch {
        return null;
      }
    })
    .find((value) => value?.["@type"] === "NewsArticle");

  const nameMatch = /<div class="info-name">\s*<h1>([\s\S]*?)<\/h1>/iu.exec(
    html
  );
  const authorFromLd = Array.isArray(ld?.author)
    ? (ld?.author as Array<{ name?: string }>)
        .map((v) => v.name)
        .filter(Boolean)
        .join("、")
    : "";
  const authorMatch = /class="[^"]*info-author[^"]*"[^>]*>([\s\S]*?)<\//iu.exec(
    html
  );
  const abstractMatch =
    /<div class="page-abstract-content">([\s\S]*?)<\/div>/iu.exec(html);
  const cover = Array.isArray(ld?.image) ? (ld.image[0] as string) : null;

  const chapterIds = new Set<string>();
  for (const match of html.matchAll(/\/reader\/(\d{10,24})/gu)) {
    if (match[1]) chapterIds.add(match[1]);
  }

  return {
    title: stripTags(nameMatch?.[1] ?? "").trim() || "未命名书籍",
    author:
      authorFromLd ||
      stripTags(authorMatch?.[1] ?? "")
        .replace(/^作者[:：]/u, "")
        .trim(),
    abstract: stripTags((abstractMatch?.[1] ?? "").replace(/<\/p>/gu, "\n"))
      .replace(/\n{3,}/gu, "\n\n")
      .trim(),
    coverUrl: cover && /^https?:\/\//u.test(cover) ? cover : null,
    chapterCount: chapterIds.size
  };
}

interface DirectoryChapter {
  itemId?: unknown;
  title?: unknown;
  needPay?: unknown;
  isChapterLock?: unknown;
  realChapterOrder?: unknown;
  volume_name?: unknown;
}

export function parseDirectory(payload: unknown, bookId: string): FanqieBook {
  const data = (payload as { data?: Record<string, unknown> } | null)?.data;
  if (!data) throw new FanqieError("fanqie.directory", "目录数据为空。");
  const volumes = data["chapterListWithVolume"];
  if (!Array.isArray(volumes)) {
    throw new FanqieError("fanqie.directory", "目录结构不兼容，请稍后重试。");
  }
  const parsed: FanqieVolume[] = [];
  let index = 0;
  let chapterCount = 0;
  for (const [volumeIndex, rawVolume] of volumes.entries()) {
    if (!Array.isArray(rawVolume)) continue;
    const chapters: FanqieChapter[] = [];
    for (const raw of rawVolume as DirectoryChapter[]) {
      const itemId = typeof raw.itemId === "string" ? raw.itemId : "";
      if (!/^\d{10,24}$/u.test(itemId)) continue;
      index += 1;
      const orderNumber = Number(raw.realChapterOrder);
      chapters.push({
        itemId,
        title:
          typeof raw.title === "string" && raw.title.trim()
            ? raw.title.trim()
            : `第${index}章`,
        order:
          Number.isFinite(orderNumber) && orderNumber > 0 ? orderNumber : index,
        locked: Number(raw.needPay) === 1 || raw.isChapterLock === true
      });
    }
    if (chapters.length === 0) continue;
    const name =
      typeof (rawVolume as DirectoryChapter[])[0]?.volume_name === "string"
        ? ((rawVolume as DirectoryChapter[])[0]?.volume_name as string)
        : `第${volumeIndex + 1}卷`;
    chapterCount += chapters.length;
    parsed.push({ name, chapters });
  }
  return {
    bookId,
    title: "",
    author: "",
    abstract: "",
    coverUrl: null,
    chapterCount,
    volumes: parsed
  };
}

export interface ParsedChapter {
  title: string;
  paragraphs: string[];
  wordCount: number;
  requiresLogin: boolean;
}

export function parseChapterPage(html: string): ParsedChapter {
  assertKnownFontAsset(html);
  const titleMatch = /<h1 class="muye-reader-title">([\s\S]*?)<\/h1>/iu.exec(
    html
  );
  const contentIndex = html.search(/<div class="muye-reader-content[^"]*"/iu);
  if (contentIndex < 0) {
    throw new FanqieError(
      "fanqie.chapter_empty",
      "没有找到正文，可能该章需要登录或已下架。"
    );
  }
  const contentHtml = sliceDiv(html, contentIndex);
  const paragraphs = contentHtml
    .replace(/<br\s*\/?>/giu, "\n")
    .replace(/<\/p>/giu, "\n")
    .split("\n")
    .map((line) =>
      decodeFanqieText(stripTags(line)).replace(/\s+$/u, "").trim()
    )
    .filter((line) => line.length > 0);

  const wordMatch = /本章字数[:：]\s*([\d,]+)/u.exec(html);
  const wordCount = wordMatch ? Number(wordMatch[1]?.replace(/,/gu, "")) : 0;
  const text = paragraphs.join("\n");
  const requiresLogin =
    text.length < 300 && LOGIN_MARKERS.some((marker) => html.includes(marker));

  return {
    title:
      stripTags(titleMatch?.[1] ?? "").trim() ||
      (text.length > 0 ? "正文" : "未命名章节"),
    paragraphs,
    wordCount,
    requiresLogin
  };
}

function sliceDiv(html: string, startIndex: number): string {
  const tagPattern = /<div\b[^>]*>|<\/div>/giu;
  tagPattern.lastIndex = startIndex;
  let depth = 0;
  let contentStart = -1;
  let match: RegExpExecArray | null;
  while ((match = tagPattern.exec(html))) {
    if (match[0].startsWith("</div")) {
      depth -= 1;
      if (depth === 0) {
        return html.slice(contentStart, match.index);
      }
      continue;
    }
    depth += 1;
    if (depth === 1) {
      const openEnd = match.index + match[0].length;
      contentStart = openEnd;
    }
  }
  return html.slice(contentStart);
}

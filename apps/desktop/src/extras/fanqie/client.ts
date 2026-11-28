import {
  FANQIE_CHAPTER_INTERVAL_MS,
  type FanqieBook,
  type FanqieSearchCandidate
} from "@maomaoxiezuo/contracts";
import {
  FanqieError,
  parseBookPage,
  parseChapterPage,
  parseDirectory,
  parseOfficialSearch,
  parseSearchBookIds,
  type BookPageMeta,
  type ParsedChapter
} from "./page-parsers";

export const FANQIE_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const HOST = "https://fanqienovel.com";
const SEARCH_ENGINES = [
  (query: string) =>
    `https://so.toutiao.com/search?keyword=${encodeURIComponent(`${query} 番茄小说`)}`,
  (query: string) =>
    `https://www.so.com/s?q=${encodeURIComponent(`${query} 番茄小说`)}`
];

export interface FanqieClientOptions {
  fetchImpl?: typeof fetch;
  cookieHeader?: () => Promise<string>;
  sleep?: (ms: number) => Promise<void>;
  minIntervalMs?: number;
  timeoutMs?: number;
}

/** 只读的番茄网页客户端：统一 UA、Cookie、超时、重试与请求间隔。 */
export class FanqieClient {
  private readonly fetchImpl: typeof fetch;
  private readonly cookieHeader: () => Promise<string>;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly minIntervalMs: number;
  private readonly timeoutMs: number;
  private nextRequestAt = 0;
  private readonly installId = createInstallId();

  constructor(options: FanqieClientOptions = {}) {
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.cookieHeader = options.cookieHeader ?? (async () => "");
    this.sleep =
      options.sleep ??
      ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.minIntervalMs = options.minIntervalMs ?? FANQIE_CHAPTER_INTERVAL_MS;
    this.timeoutMs = options.timeoutMs ?? 20_000;
  }

  /** 番茄站内搜索；返回的候选已带标题、作者、简介与封面。 */
  async searchOfficial(
    query: string,
    limit: number
  ): Promise<FanqieSearchCandidate[]> {
    const url =
      "https://api-lf.fanqiesdk.com/api/novel/channel/homepage/search/" +
      `search/v1/?offset=0&aid=1967&q=${encodeURIComponent(query)}`;
    const raw = await this.request(
      url,
      "application/json",
      `install_id=${this.installId}`
    );
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      throw new FanqieError(
        "fanqie.search_official",
        "站内搜索返回了无法解析的数据。"
      );
    }
    const candidates = parseOfficialSearch(payload);
    if (candidates.length === 0) {
      throw new FanqieError("fanqie.search_empty", "没有搜到这本书。");
    }
    return candidates.slice(0, limit);
  }

  async searchBookIds(query: string, limit: number): Promise<string[]> {
    const perEngine: string[][] = [];
    let lastError: unknown = null;
    for (const buildUrl of SEARCH_ENGINES) {
      try {
        const html = await this.request(buildUrl(query), "text/html");
        perEngine.push(parseSearchBookIds(html, limit));
      } catch (error) {
        lastError = error;
        perEngine.push([]);
      }
    }
    // 两个搜索源交替取结果，避免单一来源的前几条把另一来源的正确结果挤掉。
    const merged: string[] = [];
    const seen = new Set<string>();
    for (let index = 0; merged.length < limit; index += 1) {
      let added = false;
      for (const ids of perEngine) {
        const id = ids[index];
        if (!id || seen.has(id)) continue;
        seen.add(id);
        merged.push(id);
        added = true;
        if (merged.length >= limit) break;
      }
      if (!added) break;
    }
    if (merged.length > 0) return merged;
    if (lastError instanceof FanqieError) throw lastError;
    throw new FanqieError(
      "fanqie.search_empty",
      "没有搜到这本书。可以直接粘贴番茄书籍链接或书籍 ID。"
    );
  }

  async bookMeta(bookId: string): Promise<BookPageMeta> {
    const html = await this.request(`${HOST}/page/${bookId}`, "text/html");
    return parseBookPage(html);
  }

  async book(bookId: string): Promise<FanqieBook> {
    const [meta, directory] = await Promise.all([
      this.bookMeta(bookId),
      this.directory(bookId)
    ]);
    return {
      ...directory,
      title: meta.title,
      author: meta.author,
      abstract: meta.abstract,
      coverUrl: meta.coverUrl
    };
  }

  async directory(bookId: string): Promise<FanqieBook> {
    const raw = await this.request(
      `${HOST}/api/reader/directory/detail?bookId=${bookId}`,
      "application/json"
    );
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      throw new FanqieError(
        "fanqie.directory",
        "目录接口返回了无法解析的数据。"
      );
    }
    return parseDirectory(payload, bookId);
  }

  async chapter(itemId: string): Promise<ParsedChapter> {
    const html = await this.request(`${HOST}/reader/${itemId}`, "text/html");
    return parseChapterPage(html);
  }

  private async request(
    url: string,
    accept: string,
    extraCookie = "",
    attempt = 0
  ): Promise<string> {
    await this.gate();
    const cookie = [await this.cookieHeader(), extraCookie]
      .filter(Boolean)
      .join("; ");
    const headers: Record<string, string> = {
      "User-Agent": FANQIE_USER_AGENT,
      Accept: accept,
      "Accept-Language": "zh-CN,zh;q=0.9",
      Referer: `${HOST}/`
    };
    if (cookie) headers["Cookie"] = cookie;
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        headers,
        redirect: "follow",
        signal: AbortSignal.timeout(this.timeoutMs)
      });
    } catch (error) {
      if (attempt < 2) {
        await this.sleep(1_500 * (attempt + 1));
        return this.request(url, accept, extraCookie, attempt + 1);
      }
      throw new FanqieError(
        "fanqie.network",
        `访问番茄失败：${error instanceof Error ? error.message : "网络错误"}`
      );
    }
    if (!response.ok) {
      if (response.status >= 500 && attempt < 2) {
        await this.sleep(1_500 * (attempt + 1));
        return this.request(url, accept, extraCookie, attempt + 1);
      }
      throw new FanqieError(
        "fanqie.http",
        `番茄返回了 ${response.status}，请稍后再试。`
      );
    }
    const text = await response.text();
    if (!text.trim()) {
      throw new FanqieError(
        "fanqie.empty_response",
        "番茄返回了空内容，可能触发了访问限制，请稍后再试。"
      );
    }
    if (looksLikeVerification(text)) {
      throw new FanqieError(
        "fanqie.verification",
        "搜索被番茄的验证拦截了，可以稍后重试，或直接粘贴书籍链接。"
      );
    }
    return text;
  }

  private async gate(): Promise<void> {
    const now = Date.now();
    const wait = this.nextRequestAt - now;
    if (wait > 0) await this.sleep(wait);
    this.nextRequestAt = Date.now() + this.minIntervalMs;
  }
}

function looksLikeVerification(html: string): boolean {
  return (
    html.length < 6_000 &&
    (html.includes("验证码") ||
      html.includes("人机验证") ||
      html.includes("安全验证") ||
      html.includes("bdturing"))
  );
}

function createInstallId(): string {
  const first = String(1 + Math.floor(Math.random() * 9));
  const rest = Array.from({ length: 18 }, () =>
    Math.floor(Math.random() * 10)
  ).join("");
  return `${first}${rest}`;
}

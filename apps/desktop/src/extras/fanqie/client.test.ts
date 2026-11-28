import { describe, expect, it, vi } from "vitest";
import { FanqieClient } from "./client";
import { FanqieError } from "./page-parsers";

function response(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/html" }
  });
}

const SEARCH_HTML = `
<a href="https://fanqienovel.com/page/7000000000000000001">a</a>
<a href="https://fanqienovel.com/page/7000000000000000002">b</a>`;

describe("FanqieClient", () => {
  it("searches through the first engine that returns book links", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(response("nothing here"))
      .mockResolvedValueOnce(response(SEARCH_HTML));
    const client = new FanqieClient({
      fetchImpl,
      sleep: async () => undefined,
      minIntervalMs: 0
    });

    await expect(client.searchBookIds("测试书", 5)).resolves.toEqual([
      "7000000000000000001",
      "7000000000000000002"
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(String(fetchImpl.mock.calls[1]?.[0])).toContain("so.com");
  });

  it("interleaves both search engines so one source cannot crowd out the other", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        response(
          '<a href="https://fanqienovel.com/page/7000000000000000001">1</a>' +
            '<a href="https://fanqienovel.com/page/7000000000000000002">2</a>'
        )
      )
      .mockResolvedValueOnce(
        response(
          '<a href="https://fanqienovel.com/page/7000000000000000003">3</a>' +
            '<a href="https://fanqienovel.com/page/7000000000000000001">dup</a>'
        )
      );
    const client = new FanqieClient({
      fetchImpl,
      sleep: async () => undefined,
      minIntervalMs: 0
    });

    await expect(client.searchBookIds("测试书", 4)).resolves.toEqual([
      "7000000000000000001",
      "7000000000000000003",
      "7000000000000000002"
    ]);
  });

  it("reports when no engine finds a book", async () => {
    const client = new FanqieClient({
      fetchImpl: async () => response("<html>无结果</html>"),
      sleep: async () => undefined,
      minIntervalMs: 0
    });
    await expect(client.searchBookIds("测试书", 5)).rejects.toMatchObject({
      code: "fanqie.search_empty"
    });
  });

  it("uses the station search API with a generated install id", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(String(input)).toContain("api-lf.fanqiesdk.com");
      expect(String(input)).toContain("q=%E6%B5%8B%E8%AF%95");
      const cookie = new Headers(init?.headers).get("Cookie") ?? "";
      expect(cookie).toMatch(/install_id=\d{19}/u);
      return new Response(
        JSON.stringify({
          code: 0,
          data: {
            ret_data: [
              {
                book_id: "7000000000000000001",
                title: "测试书",
                author: "作者",
                abstract: "简介",
                thumb_url: "https://img.example.test/c.jpg"
              }
            ]
          }
        }),
        { status: 200 }
      );
    });
    const client = new FanqieClient({
      fetchImpl,
      sleep: async () => undefined,
      minIntervalMs: 0
    });
    await expect(client.searchOfficial("测试", 6)).resolves.toEqual([
      expect.objectContaining({
        bookId: "7000000000000000001",
        title: "测试书"
      })
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("reports an empty station search result", async () => {
    const client = new FanqieClient({
      fetchImpl: async () =>
        new Response(JSON.stringify({ code: 0, data: { ret_data: [] } })),
      sleep: async () => undefined,
      minIntervalMs: 0
    });
    await expect(client.searchOfficial("测试", 6)).rejects.toMatchObject({
      code: "fanqie.search_empty"
    });
  });

  it("sends the session cookie and a desktop user agent", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (_input, init) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("Cookie")).toBe("sessionid=abc123def456");
      expect(headers.get("User-Agent")).toContain("Mozilla/5.0");
      return response("<html>ok</html>");
    });
    const client = new FanqieClient({
      fetchImpl,
      cookieHeader: async () => "sessionid=abc123def456",
      sleep: async () => undefined,
      minIntervalMs: 0
    });
    await client.bookMeta("7000000000000000001");
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("rejects empty bodies and verification interstitials", async () => {
    const empty = new FanqieClient({
      fetchImpl: async () => response("   "),
      sleep: async () => undefined,
      minIntervalMs: 0
    });
    await expect(empty.bookMeta("7000000000000000001")).rejects.toMatchObject({
      code: "fanqie.empty_response"
    });

    const blocked = new FanqieClient({
      fetchImpl: async () => response("<html>请完成安全验证</html>"),
      sleep: async () => undefined,
      minIntervalMs: 0
    });
    await expect(
      blocked.bookMeta("7000000000000000001")
    ).rejects.toBeInstanceOf(FanqieError);
  });
});

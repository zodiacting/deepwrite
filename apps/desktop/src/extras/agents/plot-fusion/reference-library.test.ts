import { createHash } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { vi, afterEach, describe, expect, it } from "vitest";
import type { PlotFusionReferenceRange } from "@maomaoxiezuo/contracts";
import { ReferenceTransport, signBatches } from "./reference-transport";
import {
  PlotFusionReferenceLibrary,
  mergeReferenceTextSegments
} from "./reference-library";
import {
  PlotFusionReferenceCache,
  type PlotFusionSecureStorage
} from "./reference-cache";

const sha = (value: Uint8Array | string) =>
  createHash("sha256").update(value).digest("hex");
let root: string;
afterEach(async () => {
  if (root) await rm(root, { recursive: true, force: true });
});

it("merges duplicate and overlapping ranges without repeating event evidence", () => {
  const merged = mergeReferenceTextSegments(
    [
      { chapterId: "c2", startCodePoint: 0, endCodePoint: 3, text: "乙丙丁" },
      { chapterId: "c1", startCodePoint: 1, endCodePoint: 3, text: "一二三" },
      { chapterId: "c1", startCodePoint: 1, endCodePoint: 3, text: "一二三" },
      { chapterId: "c1", startCodePoint: 2, endCodePoint: 5, text: "三四五" }
    ],
    [{ chapterId: "c1" }, { chapterId: "c2" }]
  );
  expect(merged).toEqual([
    { chapterId: "c1", startCodePoint: 1, endCodePoint: 5, text: "一二三四五" },
    { chapterId: "c2", startCodePoint: 0, endCodePoint: 3, text: "乙丙丁" }
  ]);
});

function fixture(
  count = 2,
  options: { immutable?: boolean; badCatalog?: boolean; badBlob?: boolean } = {}
) {
  const prefix = "private/fusion-reference-library/v1";
  const chapterText = Array.from(
    { length: count },
    (_, index) => `第${index + 1}章 🌱\n渡口与选择 ${index + 1}。`
  );
  const objects = new Map<string, Buffer>();
  const chapters = chapterText.map((text, index) => {
    const plain = Buffer.from(text, "utf8");
    const compressed = gzipSync(plain, { level: 9 });
    const blobKey = `${prefix}/blobs/ch/${sha(plain)}.txt.gz`;
    objects.set(
      blobKey,
      options.badBlob && index === 0
        ? gzipSync(Buffer.from("替换内容"))
        : compressed
    );
    return {
      chapterId: `chapter-${index + 1}`,
      order: index + 1,
      title: `第${index + 1}章`,
      charCount: Array.from(text).length,
      codePointLength: Array.from(text).length,
      blobKey,
      blobSha256: sha(compressed),
      textSha256: sha(plain),
      blobBytes: compressed.byteLength
    };
  });
  const index = {
    schemaVersion: 1,
    catalogBookId: "book-test",
    editionId: "edition-test",
    title: "测试书",
    author: "测试作者",
    genre: "测试",
    chapters,
    cards: []
  };
  const indexBytes = gzipSync(Buffer.from(JSON.stringify(index)), { level: 9 });
  const indexKey = `${prefix}/books/book-test/edition-test/index${options.immutable ? `-${sha(indexBytes)}` : ""}.json.gz`;
  objects.set(indexKey, indexBytes);
  const book = {
    catalogBookId: "book-test",
    legacyWorkIds: [],
    editionId: "edition-test",
    title: "测试书",
    author: "测试作者",
    genre: "测试",
    chapterCount: count,
    totalChars: chapters.reduce(
      (total, chapter) => total + chapter.charCount,
      0
    ),
    cardCount: 0,
    indexKey,
    indexSha256: sha(indexBytes),
    indexBytes: indexBytes.byteLength
  };
  const catalog = {
    schemaVersion: 1,
    releaseSeq: 9,
    version: "1.0.0",
    publishedAt: "2026-12-18T00:00:00.000Z",
    books: [book]
  };
  const catalogPlain = Buffer.from(JSON.stringify(catalog));
  const catalogBytes = gzipSync(catalogPlain, { level: 9 });
  const manifest = {
    schemaVersion: 1,
    releaseSeq: 9,
    version: "1.0.0",
    publishedAt: catalog.publishedAt,
    catalogKey: `${prefix}/catalogs/9-${sha(catalogBytes)}.json.gz`,
    catalogSha256: options.badCatalog ? "0".repeat(64) : sha(catalogBytes),
    catalogUncompressedSha256: sha(catalogPlain),
    catalogBytes: catalogBytes.byteLength,
    bookCount: 1
  };
  objects.set(manifest.catalogKey, catalogBytes);
  const authCalls: boolean[] = [];
  let activeBlobDownloads = 0;
  let peakBlobDownloads = 0;
  let blobDownloadCount = 0;
  const auth = {
    async getBootstrapCredential({ forceRefresh }: { forceRefresh?: boolean }) {
      authCalls.push(!!forceRefresh);
      return {
        accessToken: "invalid-fixture-token",
        baseUrl: "https://example.test",
        headers: {}
      };
    }
  };
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === "example.test") {
      if (url.pathname === "/api/desktop/fusion-library/manifest") {
        return Response.json({
          manifest,
          catalogUrl: `https://cdn.example.test/${encodeURIComponent(manifest.catalogKey)}?fixture-signature=invalid`,
          catalogExpiresAt: new Date(Date.now() + 60_000).toISOString()
        });
      }
      if (url.pathname === "/api/desktop/fusion-library/sign") {
        expect(new Headers(init?.headers).get("authorization")).toBe(
          "Bearer invalid-fixture-token"
        );
        const body = JSON.parse(String(init?.body)) as { keys: string[] };
        if (body.keys.some((key) => key.includes("/blobs/ch/")))
          expect(body).toMatchObject({ bookIds: ["book-test"] });
        return Response.json({
          releaseSeq: 9,
          urls: Object.fromEntries(
            body.keys.map((key) => [
              key,
              {
                url: `https://cdn.example.test/${encodeURIComponent(key)}?fixture-signature=invalid`,
                expiresAt: new Date(Date.now() + 60_000).toISOString()
              }
            ])
          )
        });
      }
      return new Response(null, { status: 404 });
    }
    const key = decodeURIComponent(url.pathname.slice(1));
    if (!objects.has(key)) return new Response(null, { status: 404 });
    if (key.includes("/blobs/ch/")) {
      blobDownloadCount += 1;
      activeBlobDownloads += 1;
      peakBlobDownloads = Math.max(peakBlobDownloads, activeBlobDownloads);
      await new Promise((resolve) => setTimeout(resolve, 8));
      activeBlobDownloads -= 1;
    }
    return new Response(new Uint8Array(objects.get(key) ?? []), {
      status: 200
    });
  };
  const memory = new Map<string, Buffer>();
  const cache = {
    async get(key: string) {
      const value = memory.get(key);
      return value ? Buffer.from(value) : null;
    },
    async set(key: string, value: Buffer) {
      memory.set(key, Buffer.from(value));
    },
    invalidateRuntimeCache() {
      memory.clear();
    }
  };
  return {
    objects,
    auth,
    chapterText,
    chapters,
    authCalls,
    fetcher,
    cache,
    metrics: () => ({ peakBlobDownloads, blobDownloadCount })
  };
}

function reference(ranges: PlotFusionReferenceRange[]) {
  return {
    kind: "reference" as const,
    catalogBookId: "book-test",
    editionId: "edition-test",
    bookTitle: "测试书",
    chapterLabel: "选中章节",
    ranges
  };
}

it("refreshes the current login token once after a manifest 401", async () => {
  root = await mkdtemp(join(tmpdir(), "pf-reference-refresh-"));
  const f = fixture(1);
  const authCalls: Array<{
    forceRefresh?: boolean;
    rejectedAccessToken?: string;
  }> = [];
  const auth = {
    async getBootstrapCredential(options: {
      forceRefresh?: boolean;
      rejectedAccessToken?: string;
    }) {
      authCalls.push(options);
      const accessToken = options.forceRefresh
        ? "fresh-token"
        : "expired-token";
      return {
        accessToken,
        baseUrl: "https://example.test",
        sessionId: "fixture-session",
        userId: "fixture-account",
        headers: {}
      };
    }
  };
  const manifestTokens: string[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/desktop/fusion-library/manifest") {
      manifestTokens.push(
        new Headers(init?.headers).get("authorization") || ""
      );
      if (manifestTokens.length === 1)
        return Response.json(
          { code: "DESKTOP_AUTH_REAUTH_REQUIRED" },
          { status: 401 }
        );
    }
    return f.fetcher(input, init);
  };
  const client = new PlotFusionReferenceLibrary(root, {
    auth,
    fetcher,
    getAccountId: () => "fixture-account",
    cache: f.cache
  });

  expect((await client.refreshCatalog(true)).ready).toBe(true);
  expect(manifestTokens).toEqual([
    "Bearer expired-token",
    "Bearer fresh-token"
  ]);
  expect(authCalls).toEqual([
    { forceRefresh: false },
    { forceRefresh: true, rejectedAccessToken: "expired-token" }
  ]);
});

it("verifies gzip and SHA-256 for index and chapter text", async () => {
  root = await mkdtemp(join(tmpdir(), "pf-reference-client-"));
  const f = fixture(2);

  const client = new PlotFusionReferenceLibrary(root, {
    auth: f.auth as never,
    fetcher: f.fetcher,
    getAccountId: () => "fixture-account",
    cache: f.cache
  });
  const catalog = await client.refreshCatalog(true);
  expect(catalog.ready).toBe(true);
  expect(f.authCalls).toEqual([false]);
  expect(await client.listSources()).toMatchObject([
    { kind: "reference", catalogBookId: "book-test" }
  ]);
  const index = await client.getBookIndex("book-test", "edition-test");
  const first = index.chapters[0]!;
  const text = f.chapterText[0]!;
  const ref = reference([
    {
      chapterId: first.chapterId,
      startCodePoint: 0,
      endCodePoint: Array.from(text).length,
      sha256: sha(text)
    }
  ]);
  expect((await client.readBlock(ref)).text).toBe(text);
  expect(JSON.stringify(catalog)).not.toContain("cdn.example.test");
  expect(JSON.stringify(await client.prefetch([ref]))).not.toContain(
    "fixture-signature"
  );
});

it("shares prefetched chapters with concurrent and subsequent full-event reads in chapter order", async () => {
  root = await mkdtemp(join(tmpdir(), "pf-reference-full-arc-"));
  const f = fixture(3);
  const client = new PlotFusionReferenceLibrary(root, {
    auth: f.auth as never,
    fetcher: f.fetcher,
    getAccountId: () => "fixture-account",
    cache: f.cache
  });
  await client.refreshCatalog(true);
  const index = await client.getBookIndex("book-test", "edition-test");
  const ranges = [...index.chapters]
    .sort((a, b) => a.order - b.order)
    .map((chapter) => {
      const text = f.chapterText[chapter.order - 1]!;
      return {
        chapterId: chapter.chapterId,
        startCodePoint: 0,
        endCodePoint: Array.from(text).length,
        sha256: sha(text)
      };
    });
  const ref = reference(ranges);
  const [status, result] = await Promise.all([
    client.prefetch([ref]),
    client.readBlock(ref)
  ]);
  expect(status.readyChapters).toBe(3);
  expect((await client.readBlock(ref)).text).toBe(f.chapterText.join("\n\n"));
  expect(f.metrics().blobDownloadCount).toBe(3);
  expect(result.segments.map((segment) => segment.chapterId)).toEqual(
    ranges.map((range) => range.chapterId)
  );
  expect(result.text).toBe(f.chapterText.join("\n\n"));
});

it("reports corrupt catalogs and missing chapter blobs instead of returning partial text", async () => {
  root = await mkdtemp(join(tmpdir(), "pf-reference-integrity-"));
  const badCatalog = fixture(1, { badCatalog: true });
  const catalogClient = new PlotFusionReferenceLibrary(root, {
    auth: badCatalog.auth as never,
    fetcher: badCatalog.fetcher,
    cache: badCatalog.cache
  });
  await expect(catalogClient.refreshCatalog(true)).resolves.toMatchObject({
    ready: false,
    message: expect.stringMatching(/目录完整性/)
  });

  const f = fixture(1, { badBlob: true });
  const client = new PlotFusionReferenceLibrary(root, {
    auth: f.auth as never,
    fetcher: f.fetcher,
    cache: f.cache
  });
  const loaded = await client.refreshCatalog(true);
  expect(loaded.ready).toBe(true);
  const index = await client.getBookIndex("book-test", "edition-test");
  const chapter = index.chapters[0]!;
  const ref = reference([
    {
      chapterId: chapter.chapterId,
      startCodePoint: 0,
      endCodePoint: chapter.codePointLength,
      sha256: chapter.textSha256
    }
  ]);
  await expect(client.readBlock(ref)).rejects.toThrow(/原文压缩包校验失败/);
  expect(await client.prefetch([ref])).toMatchObject({
    readyChapters: 0,
    totalChapters: 1,
    missingChapters: [{ title: "测试书 · 第1章" }]
  });
});

it("deduplicates chapter downloads and enforces a four-object concurrency ceiling", async () => {
  root = await mkdtemp(join(tmpdir(), "pf-reference-pool-"));
  const f = fixture(8);
  const client = new PlotFusionReferenceLibrary(root, {
    auth: f.auth as never,
    fetcher: f.fetcher,
    cache: f.cache
  });
  await client.refreshCatalog(true);
  const index = await client.getBookIndex("book-test", "edition-test");
  const ranges = index.chapters.map((chapter) => ({
    chapterId: chapter.chapterId,
    startCodePoint: 0,
    endCodePoint: chapter.codePointLength,
    sha256: chapter.textSha256
  }));
  const ref = reference(ranges);
  const statuses = await Promise.all([
    client.prefetch([ref]),
    client.prefetch([ref])
  ]);
  expect(statuses.map((status) => status.readyChapters)).toEqual([8, 8]);
  expect(f.metrics()).toMatchObject({
    peakBlobDownloads: 4,
    blobDownloadCount: 8
  });
});

describe("encrypted per-account reference cache", () => {
  it("stores encrypted values separately by account and wipes memory on switch", async () => {
    root = await mkdtemp(join(tmpdir(), "pf-reference-cache-"));
    let accountId: string | null = "account-a";
    const secure: PlotFusionSecureStorage = {
      async isAvailable() {
        return true;
      },
      async encrypt(value) {
        return Buffer.from(`cipher:${value}`).toString("base64");
      },
      async decrypt(value) {
        return Buffer.from(value, "base64").toString().slice("cipher:".length);
      }
    };
    const cache = new PlotFusionReferenceCache(root, () => accountId, secure);
    await cache.set("chapter-key", Buffer.from("private chapter text"));
    accountId = "account-b";
    expect(await cache.get("chapter-key")).toBeNull();
    accountId = "account-a";
    cache.invalidateRuntimeCache();
    expect((await cache.get("chapter-key"))?.toString()).toBe(
      "private chapter text"
    );
    const accountDir = join(root, "plot-fusion", "ref-cache", sha("account-a"));
    const files = await readdir(join(accountDir, "objects"));
    const stored = await readFile(
      join(accountDir, "objects", files[0]!),
      "utf8"
    );
    expect(stored).not.toContain("private chapter text");
    expect(
      await readFile(join(accountDir, "data-key.enc"), "utf8")
    ).not.toContain("cipher:");
  });

  it("rebuilds a cache whose safe-storage key belongs to an older app instance", async () => {
    root = await mkdtemp(join(tmpdir(), "pf-reference-cache-key-rotation-"));
    const accountId = "account-a";
    const firstSecure: PlotFusionSecureStorage = {
      async isAvailable() {
        return true;
      },
      async encrypt(value) {
        return Buffer.from(`old:${value}`).toString("base64");
      },
      async decrypt(value) {
        return Buffer.from(value, "base64").toString().slice("old:".length);
      }
    };
    const oldCache = new PlotFusionReferenceCache(
      root,
      () => accountId,
      firstSecure
    );
    await oldCache.set("chapter-key", Buffer.from("old private chapter"));

    const rotatedSecure: PlotFusionSecureStorage = {
      async isAvailable() {
        return true;
      },
      async encrypt(value) {
        return Buffer.from(`new:${value}`).toString("base64");
      },
      async decrypt() {
        throw new Error(
          "Error while decrypting the ciphertext provided to safeStorage.decryptStringAsync."
        );
      }
    };
    const cache = new PlotFusionReferenceCache(
      root,
      () => accountId,
      rotatedSecure
    );

    expect(await cache.get("chapter-key")).toBeNull();
    await cache.set("chapter-key", Buffer.from("new private chapter"));
    expect((await cache.get("chapter-key"))?.toString()).toBe(
      "new private chapter"
    );
  });

  it("degrades to process-memory-only storage when safe storage is unavailable", async () => {
    root = await mkdtemp(join(tmpdir(), "pf-reference-memory-only-"));
    const secure: PlotFusionSecureStorage = {
      async isAvailable() {
        return false;
      },
      async encrypt(value) {
        return value;
      },
      async decrypt(value) {
        return value;
      }
    };
    const cache = new PlotFusionReferenceCache(root, () => null, secure);
    await cache.set("key", Buffer.from("memory only"));
    expect((await cache.get("key"))?.toString()).toBe("memory only");
    cache.invalidateRuntimeCache();
    expect(await cache.get("key")).toBeNull();
  });
});

function barrier() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
const fakeSecure: PlotFusionSecureStorage = {
  isAvailable: async () => true,
  encrypt: async (value) => Buffer.from(value).toString("base64"),
  decrypt: async (value) => Buffer.from(value, "base64").toString()
};
it.each([401, 403, "UNAUTHORIZED", "FORBIDDEN_REFERENCE_KEY"])(
  "purges offline access on %s and never reads last-manifest after denial",
  async (denial) => {
    root = await mkdtemp(join(tmpdir(), "pf-denied-"));
    const f = fixture(1, { immutable: true });
    const cache = new PlotFusionReferenceCache(root, () => "test", fakeSecure);
    const fetcher = vi.fn(f.fetcher);
    const client = new PlotFusionReferenceLibrary(root, {
      getAccountId: () => "test",
      auth: f.auth as never,
      fetcher,
      cache
    });
    const c = f.chapters[0]!;
    const ref = reference([
      {
        chapterId: c.chapterId,
        startCodePoint: 0,
        endCodePoint: c.codePointLength,
        sha256: c.textSha256
      }
    ]);
    expect((await client.readBlock(ref)).text).toBe(f.chapterText[0]);
    const reads = vi.spyOn(cache, "get");
    const deniedResponse =
      typeof denial === "number"
        ? new Response(null, { status: denial })
        : Response.json({ error: { code: denial } });
    fetcher.mockResolvedValueOnce(deniedResponse);
    if (denial === 401)
      fetcher.mockResolvedValueOnce(new Response(null, { status: 401 }));
    expect(await client.refreshCatalog(true)).toMatchObject({
      ready: false,
      message: expect.stringMatching(/UNAUTHORIZED/)
    });
    expect(reads).not.toHaveBeenCalled();
    expect(await readdir(join(root, "plot-fusion", "ref-cache"))).toEqual([]);
    fetcher.mockRejectedValue(new TypeError("offline"));
    await expect(client.readBlock(ref)).rejects.toThrow();
    expect(reads).not.toHaveBeenCalled();
  }
);
it("limits offline fallback to a valid grant and checks catalog integrity even with cached state", async () => {
  const f = fixture(),
    fetcher = vi.fn(f.fetcher);
  const client = new PlotFusionReferenceLibrary("unused", {
    auth: f.auth as never,
    fetcher,
    cache: f.cache
  });
  expect((await client.refreshCatalog()).ready).toBe(true);
  fetcher.mockRejectedValueOnce(new TypeError("offline"));
  expect((await client.refreshCatalog(true)).ready).toBe(true);
  const now = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 61000);
  try {
    fetcher.mockRejectedValueOnce(new TypeError("offline"));
    expect((await client.refreshCatalog(true)).ready).toBe(false);
  } finally {
    now.mockRestore();
  }
  fetcher.mockImplementationOnce(fixture(1, { badCatalog: true }).fetcher);
  expect((await client.refreshCatalog(true)).ready).toBe(false);
});
it("aborts a catalog publish suspended in cache.set and rejects stale completion", async () => {
  const f = fixture();
  let signal: AbortSignal | undefined;
  const entered = barrier(),
    release = barrier();
  const client = new PlotFusionReferenceLibrary("unused", {
    auth: f.auth as never,
    fetcher: (input, init) => {
      signal = init?.signal ?? undefined;
      return f.fetcher(input, init);
    },
    cache: {
      ...f.cache,
      async set(key, value) {
        if (key.startsWith("catalog:")) {
          entered.resolve();
          await release.promise;
        }
        await f.cache.set(key, value);
      }
    }
  });
  const pending = client.refreshCatalog(true);
  await entered.promise;
  client.invalidateRuntimeCache();
  expect(signal?.aborted).toBe(true);
  release.resolve();
  await expect(pending).rejects.toThrow(/账号已切换/);
  expect(client).not.toHaveProperty("catalog");
  expect(await f.cache.get("last-manifest")).toBeNull();
});
it("drops stale decrypted keys and plaintext across an account epoch", async () => {
  root = await mkdtemp(join(tmpdir(), "pf-key-switch-"));
  const entered = barrier(),
    release = barrier();
  const cache = new PlotFusionReferenceCache(root, () => "before", {
    ...fakeSecure,
    async decrypt(value) {
      entered.resolve();
      await release.promise;
      return fakeSecure.decrypt(value);
    }
  });
  await cache.set("object", Buffer.from("private"));
  cache.invalidateRuntimeCache();
  const pending = cache.get("object");
  await entered.promise;
  cache.invalidateRuntimeCache();
  release.resolve();
  await expect(pending).rejects.toThrow(/账号已切换/);
  expect(cache["keys"].size).toBe(0);
  expect(cache["memory"].size).toBe(0);
});
it("batches chapter keys by distinct books and enforces the 64-key bound", () => {
  const rows = Array.from({ length: 18 }, (_, i) => ({
    key: `prefix/blobs/ch/${i}`,
    bookId: `book${Math.floor(i / 2)}`
  }));
  const batches = signBatches([...rows, rows.at(-1)!]);
  expect(batches.map((row) => row.bookIds.length)).toEqual([8, 1]);
  expect(batches.flatMap((b) => b.keys)).toEqual(rows.map((row) => row.key));
  expect(
    signBatches(Array.from({ length: 65 }, (_, i) => ({ key: String(i) }))).map(
      (b) => b.keys.length
    )
  ).toEqual([64, 1]);
});
it("uses true LRU ordering for memory-only objects", async () => {
  root = await mkdtemp(join(tmpdir(), "pf-lru-"));
  const cache = new PlotFusionReferenceCache(root, () => null, {
    ...fakeSecure,
    isAvailable: async () => false
  });
  for (let i = 0; i < 200; i++)
    await cache.set(String(i), Buffer.from(String(i)));
  await cache.get("0");
  await cache.set("200", Buffer.from("last"));
  expect(await cache.get("1")).toBeNull();
  expect((await cache.get("0"))?.toString()).toBe("0");
  expect(cache["memory"].size).toBe(200);
});
it("does not let a cancelled blob completion remove the next account's same-key flight", async () => {
  const f = fixture(1);
  const started = [barrier(), barrier()],
    release = [barrier(), barrier()];
  let downloads = 0;
  let account = "A";
  const client = new PlotFusionReferenceLibrary("unused", {
    auth: f.auth as never,
    getAccountId: () => account,
    cache: f.cache,
    fetcher: async (input, init) => {
      if (decodeURIComponent(String(input)).includes("/blobs/ch/")) {
        const index = downloads++;
        started[index]!.resolve();
        await release[index]!.promise;
      }
      return f.fetcher(input, init);
    }
  });
  const c = f.chapters[0]!;
  const ref = reference([
    {
      chapterId: c.chapterId,
      startCodePoint: 0,
      endCodePoint: c.codePointLength,
      sha256: c.textSha256
    }
  ]);
  const stale = client.readBlock(ref);
  await started[0]!.promise;
  account = "B";
  client.invalidateRuntimeCache();
  const fresh = client.readBlock(ref);
  await started[1]!.promise;
  release[0]!.resolve();
  await expect(stale).rejects.toThrow(/账号已切换/);
  expect(client["inFlight"].size).toBe(1);
  release[1]!.resolve();
  expect((await fresh).text).toBe(f.chapterText[0]);
  expect(downloads).toBe(2);
});
it("posts distinct owning bookIds on the actual sign endpoint, splitting the ninth book", async () => {
  const posted: { keys: string[]; bookIds: string[] }[] = [];
  const transport = new ReferenceTransport(
    fixture().auth as never,
    async (url, init) => {
      expect(new URL(String(url)).pathname).toBe(
        "/api/desktop/fusion-library/sign"
      );
      expect(init?.method).toBe("POST");
      const body = JSON.parse(String(init?.body)) as (typeof posted)[number];
      posted.push(body);
      return Response.json({
        urls: Object.fromEntries(
          body.keys.map((key) => [
            key,
            {
              url: "https://cdn.example.test/object",
              expiresAt: new Date(Date.now() + 60_000).toISOString()
            }
          ])
        )
      });
    },
    () => {},
    async () => {
      throw new Error("unexpected");
    }
  );
  const inputs = Array.from({ length: 18 }, (_, i) => ({
    key: `fixture/blobs/ch/${i}`,
    bookId: `book${Math.floor(i / 2)}`
  }));
  const signed = await transport.sign(
    Object.freeze({
      accountId: "account",
      epoch: 0,
      signal: new AbortController().signal
    }),
    inputs
  );
  expect(signed.size).toBe(18);
  expect(posted).toHaveLength(2);
  for (const batch of posted) {
    expect(batch.bookIds.length).toBeLessThanOrEqual(8);
    expect(batch.bookIds).toEqual([
      ...new Set(
        inputs
          .filter((item) => batch.keys.includes(item.key))
          .map((item) => item.bookId)
      )
    ]);
  }
});
it("purges access after a chapter signing denial even when catalog and index are cached", async () => {
  const f = fixture(1);
  const fetcher = vi.fn(f.fetcher);
  const client = new PlotFusionReferenceLibrary("unused", {
    auth: f.auth as never,
    cache: f.cache,
    fetcher
  });
  const index = await client.getBookIndex("book-test", "edition-test");
  const chapter = index.chapters[0]!;
  fetcher.mockResolvedValueOnce(
    Response.json({ code: "FORBIDDEN_REFERENCE_KEY" }, { status: 403 })
  );
  await expect(
    client.prefetch([
      reference([
        {
          chapterId: chapter.chapterId,
          startCodePoint: 0,
          endCodePoint: chapter.codePointLength,
          sha256: chapter.textSha256
        }
      ])
    ])
  ).rejects.toThrow(/UNAUTHORIZED/);
  expect(await f.cache.get("last-manifest")).toBeNull();
  expect(client).not.toHaveProperty("catalog");
});

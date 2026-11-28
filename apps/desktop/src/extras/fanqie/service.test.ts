import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FanqieBook, FanqieTaskSnapshot } from "@maomaoxiezuo/contracts";
import type { FanqieClient } from "./client";
import { FanqieService, extractBookId, titleRelevance } from "./service";

const BOOK: FanqieBook = {
  bookId: "7000000000000000000",
  title: "测试书",
  author: "测试作者",
  abstract: "简介",
  coverUrl: null,
  chapterCount: 2,
  volumes: [
    {
      name: "第一卷",
      chapters: [
        {
          itemId: "7000000000000000001",
          title: "第1章",
          order: 1,
          locked: false
        },
        {
          itemId: "7000000000000000002",
          title: "第2章",
          order: 2,
          locked: false
        }
      ]
    }
  ]
};

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))
  );
});

async function createService(
  chapter: (itemId: string) => Promise<{
    title: string;
    paragraphs: string[];
    wordCount: number;
    requiresLogin: boolean;
  }>,
  onProgress?: (snapshot: FanqieTaskSnapshot) => void
) {
  const rootDir = await mkdtemp(path.join(os.tmpdir(), "fanqie-test-"));
  tempDirs.push(rootDir);
  const client = {
    book: vi.fn(async () => BOOK),
    chapter: vi.fn(chapter)
  } as unknown as FanqieClient;
  const service = new FanqieService({
    client,
    rootDir,
    ...(onProgress ? { onProgress } : {})
  });
  return { service, rootDir, client };
}

async function waitForSettled(service: FanqieService) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const snapshot = service.snapshot();
    if (snapshot && snapshot.status !== "running") return snapshot;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  throw new Error("download did not settle");
}

describe("FanqieService search", () => {
  it("uses station search before the web engines", async () => {
    const rootDir = await mkdtemp(path.join(os.tmpdir(), "fanqie-test-"));
    tempDirs.push(rootDir);
    const official = [
      {
        bookId: BOOK.bookId,
        title: BOOK.title,
        author: "作者",
        coverUrl: null,
        chapterCount: 0,
        abstract: "简介"
      }
    ];
    const searchBookIds = vi.fn(async () => ["7000000000000000099"]);
    const client = {
      searchOfficial: vi.fn(async () => official),
      searchBookIds
    } as unknown as FanqieClient;
    const service = new FanqieService({ client, rootDir });

    await expect(service.search("测试书")).resolves.toEqual({
      candidates: official
    });
    expect(searchBookIds).not.toHaveBeenCalled();
  });

  it("falls back to web engines when station search fails", async () => {
    const rootDir = await mkdtemp(path.join(os.tmpdir(), "fanqie-test-"));
    tempDirs.push(rootDir);
    const client = {
      searchOfficial: vi.fn(async () => {
        throw new Error("station search unavailable");
      }),
      searchBookIds: vi.fn(async () => [BOOK.bookId]),
      bookMeta: vi.fn(async () => ({
        title: BOOK.title,
        author: BOOK.author,
        abstract: BOOK.abstract,
        coverUrl: null,
        chapterCount: 2
      }))
    } as unknown as FanqieClient;
    const service = new FanqieService({ client, rootDir });

    const result = await service.search("测试书");
    expect(result.candidates[0]).toMatchObject({
      bookId: BOOK.bookId,
      title: BOOK.title,
      chapterCount: 2
    });
  });
});

describe("FanqieService", () => {
  it("downloads selected chapters into markdown plus a combined book", async () => {
    const progress: FanqieTaskSnapshot[] = [];
    const { service, rootDir } = await createService(
      async (itemId) => ({
        title: `第${itemId.slice(-1)}章 标题`,
        paragraphs: ["第一段", "第二段"],
        wordCount: 12,
        requiresLogin: false
      }),
      (snapshot) => progress.push(snapshot)
    );

    await service.start(
      BOOK.bookId,
      BOOK.volumes[0]!.chapters.map((c) => c.itemId)
    );
    const snapshot = await waitForSettled(service);

    expect(snapshot.status).toBe("completed");
    expect(snapshot.completed).toBe(2);
    expect(snapshot.failed).toBe(0);
    expect(progress.length).toBeGreaterThan(1);

    const bookDir = snapshot.outputDir;
    const files = await readdir(bookDir);
    expect(files.some((file) => file.startsWith("0001-"))).toBe(true);
    expect(files).toContain("全文.md");
    expect(files).toContain("book.json");
    const full = await readFile(path.join(bookDir, "全文.md"), "utf8");
    expect(full).toContain("测试书");
    expect(full).toContain("第一段");
    expect(rootDir).toBeTruthy();
  });

  it("stops with login-required and keeps the finished chapters", async () => {
    const { service } = await createService(async (itemId) => ({
      title: "第2章 锁章",
      paragraphs: itemId.endsWith("2") ? [] : ["可见正文"],
      wordCount: 4,
      requiresLogin: itemId.endsWith("2")
    }));

    await service.start(
      BOOK.bookId,
      BOOK.volumes[0]!.chapters.map((c) => c.itemId)
    );
    const snapshot = await waitForSettled(service);

    expect(snapshot.status).toBe("login-required");
    expect(snapshot.needsLogin).toBe(true);
    expect(snapshot.completed).toBe(1);
    expect(snapshot.message).toContain("第2章");
  });

  it("keeps the library total at the book's chapter count for partial downloads", async () => {
    const { service } = await createService(async () => ({
      title: "第1章",
      paragraphs: ["正文"],
      wordCount: 2,
      requiresLogin: false
    }));
    await service.start(BOOK.bookId, ["7000000000000000001"]);
    await waitForSettled(service);
    const shelf = await service.library();
    expect(shelf.books[0]).toMatchObject({
      chapterCount: 2,
      downloadedCount: 1
    });
  });

  it("resumes without downloading existing chapters twice", async () => {
    let calls = 0;
    const { service } = await createService(async () => {
      calls += 1;
      return {
        title: "第1章 标题",
        paragraphs: ["正文"],
        wordCount: 2,
        requiresLogin: false
      };
    });

    const ids = BOOK.volumes[0]!.chapters.map((c) => c.itemId);
    await service.start(BOOK.bookId, ids);
    await waitForSettled(service);
    expect(calls).toBe(2);

    await service.start(BOOK.bookId, ids);
    const second = await waitForSettled(service);
    expect(second.completed).toBe(2);
    expect(calls).toBe(2);
  });

  it("rejects starting a second task while one is running", async () => {
    const { service } = await createService(
      () =>
        new Promise((resolve) =>
          setTimeout(
            () =>
              resolve({
                title: "第1章",
                paragraphs: ["正文"],
                wordCount: 2,
                requiresLogin: false
              }),
            50
          )
        )
    );
    await service.start(BOOK.bookId, ["7000000000000000001"]);
    await expect(
      service.start(BOOK.bookId, ["7000000000000000002"])
    ).rejects.toThrow(/已有下载任务/u);
    await service.cancel();
    await waitForSettled(service);
  });
});

describe("titleRelevance", () => {
  it("ranks exact and prefix matches above loose ones", () => {
    expect(titleRelevance("诡秘之主", "诡秘之主")).toBe(100);
    expect(titleRelevance("诡秘之主", "诡秘之主（命运途径）")).toBe(90);
    expect(titleRelevance("十日终焉", "十日终焉 第2部")).toBe(90);
    expect(titleRelevance("诡秘之主", "诡秘之主（命运途径）")).toBeGreaterThan(
      titleRelevance("诡秘之主", "一花只为一树开")
    );
  });
});

describe("extractBookId", () => {
  it("accepts ids, page links and reader links", () => {
    expect(extractBookId("7000000000000000001")).toBe("7000000000000000001");
    expect(
      extractBookId("https://fanqienovel.com/page/7000000000000000001?x=1")
    ).toBe("7000000000000000001");
    expect(
      extractBookId(
        "看看这本 https://fanqienovel.com/reader/7000000000000000001"
      )
    ).toBe("7000000000000000001");
    expect(extractBookId("十日终焉")).toBeNull();
  });
});

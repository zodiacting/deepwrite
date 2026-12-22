import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import {
  assertObjectAclPrivate,
  assertAnonymous403,
  orderPublishObjects,
  parseArgs,
  publishFusionReference
} from "../../../../scripts/maomao-release/publish-fusion-reference-cos.mjs";
import { assertBucketPrivateForWrites } from "../../../../scripts/maomao-release/publish-fusion-library-cos.mjs";
import { buildBookObject } from "../../../../scripts/maomao-release/fusion-reference-package.mjs";

import { scenePassage } from "../../../../scripts/maomao-release/fusion-reference-passages.mjs";

let root;
afterEach(async () => {
  vi.unstubAllEnvs();
  if (root) await rm(root, { recursive: true, force: true });
});

async function fixture() {
  root = await mkdtemp(join(tmpdir(), "fusion-reference-publish-test-"));
  const booksDir = join(root, "books");
  await mkdir(booksDir);
  await writeFile(join(booksDir, "测试书.txt"), "fixture book");
  const sourceScenes = { books: [] };
  const runtime = {
    readSource: async (path) => ({
      name: path.split("/").at(-1),
      chapters: [
        {
          order: 1,
          title: "第一章",
          text: "一段用于测试的书稿。",
          charCount: 11
        }
      ]
    }),
    getEditionId: () => "edition-test"
  };
  return { booksDir, sourceScenes, runtime };
}

it("dry-run builds and validates the package without constructing COS", async () => {
  const f = await fixture();
  const createCos = vi.fn(() => {
    throw new Error("dry-run must not construct COS");
  });
  const loadCosEnv = vi.fn();
  const output = vi.fn();
  vi.stubEnv(
    "MAOMAO_FUSION_REFERENCE_COS_PREFIX",
    "private/fusion-reference-library/v1"
  );

  const result = await publishFusionReference(
    ["--books-dir", f.booksDir, "--version", "1.0.0", "--dry-run"],
    {
      sourceScenes: f.sourceScenes,
      runtime: f.runtime,
      createCos,
      loadCosEnv,
      log: output
    }
  );

  expect(result.stats).toMatchObject({
    bookCount: 1,
    chapters: 1,
    uniqueBlobs: 1
  });
  expect(result.manifest).toMatchObject({
    schemaVersion: 1,
    releaseSeq: 1,
    bookCount: 1
  });
  expect(
    result.objects.every((object) => object.key.startsWith("private/"))
  ).toBe(true);
  expect(createCos).not.toHaveBeenCalled();
  expect(loadCosEnv).not.toHaveBeenCalled();
  expect(output).toHaveBeenCalledOnce();
});

it("rejects public or unsafe prefixes and orders immutable uploads by dependency", () => {
  expect(() => parseArgs(["--books-dir"])).toThrow();
  expect(parseArgs(["--concurrency", "1"]).concurrency).toBe(1);
  expect(() => parseArgs(["--concurrency", "33"])).toThrow(/1 到 32/);
  vi.stubEnv("MAOMAO_FUSION_REFERENCE_COS_PREFIX", "updates/public");
  expect(() => parseArgs(["--dry-run"])).not.toThrow();
  const objects = [
    { key: "private/fusion-reference-library/v1/catalogs/1-a.json.gz" },
    { key: "private/fusion-reference-library/v1/books/b/e/index.json.gz" },
    { key: "private/fusion-reference-library/v1/blobs/ch/a.txt.gz" }
  ];
  expect(
    orderPublishObjects(objects, "private/fusion-reference-library/v1").map(
      (row) => row.key
    )
  ).toEqual([objects[2].key, objects[1].key, objects[0].key]);
  expect(() => orderPublishObjects(objects, "updates/public")).toThrow(/私有/);
});

it("rejects anonymous bucket writes in lowercase policy fields and private-prefix escapes", async () => {
  expect(() =>
    assertBucketPrivateForWrites(
      { ACL: "private", Grants: [] },
      JSON.stringify({
        statement: [
          {
            effect: "Allow",
            principal: "*",
            action: "cos:PutObject",
            resource: "*"
          }
        ]
      }),
      "fixture-bucket"
    )
  ).toThrow(/anonymous write/);
  expect(() =>
    assertBucketPrivateForWrites(
      { ACL: "private", Grants: [] },
      "not-json",
      "fixture-bucket"
    )
  ).toThrow(/JSON/);
  expect(() =>
    assertObjectAclPrivate(
      { Grants: [{ Grantee: { URI: "http://.../AllUsers" } }] },
      "private/key"
    )
  ).toThrow(/公开 ACL/);
  vi.stubEnv("MAOMAO_FUSION_REFERENCE_COS_PREFIX", "private/other/v1");
  const f = await fixture();
  await expect(
    publishFusionReference(
      ["--books-dir", f.booksDir, "--version", "1.0.0", "--dry-run"],
      {
        sourceScenes: f.sourceScenes,
        runtime: f.runtime,
        log: vi.fn()
      }
    )
  ).rejects.toThrow(/必须位于 private/);
});

it("requires an anonymous GET to fail with exactly 403", async () => {
  const fetcher = vi.fn(async () => new Response(null, { status: 403 }));
  await expect(
    assertAnonymous403("https://example.test/private/object", fetcher)
  ).resolves.toBe(true);
  expect(fetcher).toHaveBeenCalledWith(
    "https://example.test/private/object",
    expect.objectContaining({
      method: "GET",
      redirect: "error",
      cache: "no-store"
    })
  );
  await expect(
    assertAnonymous403(
      "https://example.test/private/object",
      async () => new Response(null, { status: 200 })
    )
  ).rejects.toThrow(/403/);
});

it("uploads blobs, indexes and catalog as private objects, then switches the manifest last", async () => {
  const f = await fixture();
  vi.stubEnv(
    "MAOMAO_FUSION_REFERENCE_COS_PREFIX",
    "private/fusion-reference-library/v1"
  );
  const stored = new Map();
  const putOrder = [];
  let deleteCalls = 0;
  let transientHeadFailures = 1;
  const missing = () =>
    Object.assign(new Error("missing"), { statusCode: 404, code: "NoSuchKey" });
  const cos = {
    getBucketAcl(_params, callback) {
      callback(null, { ACL: "private", Grants: [] });
    },
    getBucketPolicy(_params, callback) {
      callback(null, { Policy: { Statement: [] } });
    },
    getObject({ Key }, callback) {
      const body = stored.get(Key);
      callback(body ? null : missing(), body ? { Body: body } : undefined);
    },
    headObject({ Key }, callback) {
      if (transientHeadFailures-- > 0) {
        callback(
          Object.assign(new Error("temporary network reset"), {
            code: "ECONNRESET"
          })
        );
        return;
      }
      callback(
        stored.has(Key) ? null : missing(),
        stored.has(Key) ? {} : undefined
      );
    },
    putObject({ Key, Body, ACL, Headers }, callback) {
      putOrder.push({ key: Key, acl: ACL, headers: Headers });
      if (Headers?.["If-None-Match"] === "*" && stored.has(Key)) {
        callback(
          Object.assign(new Error("precondition failed"), {
            statusCode: 412,
            code: "PreconditionFailed"
          })
        );
        return;
      }
      stored.set(Key, Buffer.from(Body));
      callback(null, {});
    },
    deleteObject({ Key }, callback) {
      deleteCalls += 1;
      stored.delete(Key);
      callback(null, {});
    }
  };
  const result = await publishFusionReference(
    ["--books-dir", f.booksDir, "--version", "1.0.0"],
    {
      sourceScenes: f.sourceScenes,
      runtime: f.runtime,
      credentials: {
        secretId: "invalid-test-id",
        secretKey: "invalid-test-key"
      },
      config: { bucket: "fixture-bucket", region: "test-region" },
      createCos: () => cos,
      fetcher: async () => new Response(null, { status: 403 }),
      concurrency: 1,
      log: vi.fn()
    }
  );

  expect(putOrder.at(-1)?.key).toBe(
    "private/fusion-reference-library/v1/manifest.json"
  );
  expect(putOrder.every((row) => row.acl === "private")).toBe(true);
  const claimRow = putOrder.find((row) =>
    row.key.endsWith("/releases/1.claim.json")
  );
  expect(claimRow).toMatchObject({
    acl: "private",
    headers: { "If-None-Match": "*" }
  });
  expect(JSON.parse(stored.get(claimRow.key).toString("utf8"))).toMatchObject({
    releaseSeq: 1,
    version: "1.0.0",
    catalogKey: expect.stringContaining("/catalogs/"),
    catalogSha256: expect.any(String),
    claimToken: expect.any(String),
    claimedAt: expect.any(String)
  });
  expect(
    putOrder.find((row) => row.key.endsWith("/manifest.json"))?.headers
  ).toEqual({ "If-None-Match": "*" });
  expect(deleteCalls).toBe(0);
  const immutable = putOrder
    .map((row) => row.key)
    .filter(
      (key) =>
        key.includes("/blobs/ch/") ||
        key.includes("/books/") ||
        key.includes("/catalogs/")
    );
  expect(immutable.findIndex((key) => key.includes("/books/"))).toBeGreaterThan(
    immutable.findIndex((key) => key.includes("/blobs/ch/"))
  );
  expect(immutable.at(-1)).toContain("/catalogs/");
  expect(
    JSON.parse(
      stored.get("private/fusion-reference-library/v1/manifest.json").toString()
    ).catalogSha256
  ).toBe(result.manifest.catalogSha256);
});

it("atomically claims a release sequence so a concurrent publisher cannot overwrite the manifest", async () => {
  const f = await fixture();
  vi.stubEnv(
    "MAOMAO_FUSION_REFERENCE_COS_PREFIX",
    "private/fusion-reference-library/v1"
  );
  const stored = new Map();
  const missing = () =>
    Object.assign(new Error("missing"), { statusCode: 404, code: "NoSuchKey" });
  let firstManifestStarted;
  const manifestStarted = new Promise((resolvePromise) => {
    firstManifestStarted = resolvePromise;
  });
  let releaseManifest;
  const manifestGate = new Promise((resolvePromise) => {
    releaseManifest = resolvePromise;
  });
  let gatedManifest = false;
  let claimAttempts = 0;
  let deleteCalls = 0;
  const cos = {
    getBucketAcl(_p, cb) {
      cb(null, { ACL: "private", Grants: [] });
    },
    getBucketPolicy(_p, cb) {
      cb(null, { Policy: { Statement: [] } });
    },
    getObject({ Key }, cb) {
      const body = stored.get(Key);
      cb(body ? null : missing(), body ? { Body: body } : undefined);
    },
    headObject({ Key }, cb) {
      cb(stored.has(Key) ? null : missing(), stored.has(Key) ? {} : undefined);
    },
    getObjectAcl(_p, cb) {
      cb(null, { Grants: [] });
    },
    putObject({ Key, Body, Headers }, cb) {
      if (Key.endsWith(".claim.json")) claimAttempts += 1;
      if (Headers?.["If-None-Match"] === "*" && stored.has(Key)) {
        cb(
          Object.assign(new Error("precondition failed"), {
            statusCode: 412,
            code: "PreconditionFailed"
          })
        );
        return;
      }
      if (Key.endsWith("/manifest.json") && !gatedManifest) {
        gatedManifest = true;
        firstManifestStarted();
        void manifestGate.then(() => {
          stored.set(Key, Buffer.from(Body));
          cb(null, {});
        });
        return;
      }
      stored.set(Key, Buffer.from(Body));
      cb(null, {});
    },
    deleteObject({ Key }, cb) {
      deleteCalls += 1;
      stored.delete(Key);
      cb(null, {});
    }
  };
  const dependencies = {
    sourceScenes: f.sourceScenes,
    runtime: f.runtime,
    credentials: { secretId: "invalid-test-id", secretKey: "invalid-test-key" },
    config: { bucket: "fixture-bucket", region: "test-region" },
    createCos: () => cos,
    fetcher: async () => new Response(null, { status: 403 }),
    concurrency: 1,
    log: vi.fn()
  };
  const first = publishFusionReference(
    ["--books-dir", f.booksDir, "--version", "1.0.0"],
    dependencies
  );
  await manifestStarted;
  const second = publishFusionReference(
    ["--books-dir", f.booksDir, "--version", "2.0.0"],
    dependencies
  );
  await expect(second).rejects.toThrow(/并发发布冲突.*releaseSeq.*认领/);
  releaseManifest();
  const firstResult = await first;
  const manifestKey = "private/fusion-reference-library/v1/manifest.json";
  expect(JSON.parse(stored.get(manifestKey).toString("utf8"))).toMatchObject({
    releaseSeq: firstResult.manifest.releaseSeq,
    version: "1.0.0"
  });
  expect(claimAttempts).toBe(2);
  expect(
    stored.has("private/fusion-reference-library/v1/releases/1.claim.json")
  ).toBe(true);
  expect(deleteCalls).toBe(0);
});

it("refuses to switch the manifest when a skipped object has a public ACL", async () => {
  const f = await fixture();
  vi.stubEnv(
    "MAOMAO_FUSION_REFERENCE_COS_PREFIX",
    "private/fusion-reference-library/v1"
  );
  const missing = Object.assign(new Error("missing"), {
    statusCode: 404,
    code: "NoSuchKey"
  });
  const puts = [];
  const cos = {
    getBucketAcl(_p, cb) {
      cb(null, { ACL: "private", Grants: [] });
    },
    getBucketPolicy(_p, cb) {
      cb(null, { Policy: { Statement: [] } });
    },
    getObject({ Key }, cb) {
      cb(Key.endsWith("manifest.json") ? missing : null, {});
    },
    headObject(_p, cb) {
      cb(null, {});
    },
    getObjectAcl(_p, cb) {
      cb(null, { Grants: [{ Grantee: { URI: "http://.../AllUsers" } }] });
    },
    putObject({ Key }, cb) {
      puts.push(Key);
      cb(null, {});
    }
  };
  await expect(
    publishFusionReference(["--books-dir", f.booksDir, "--version", "1.0.0"], {
      sourceScenes: f.sourceScenes,
      runtime: f.runtime,
      credentials: {
        secretId: "invalid-test-id",
        secretKey: "invalid-test-key"
      },
      config: { bucket: "fixture-bucket", region: "test-region" },
      createCos: () => cos,
      log: vi.fn()
    })
  ).rejects.toThrow(/公开 ACL/);
  expect(puts).not.toContain(
    "private/fusion-reference-library/v1/manifest.json"
  );
});

it("matches scene cards only to the same edition and verifies code-point ranges", async () => {
  root = await mkdtemp(join(tmpdir(), "fusion-reference-scenes-test-"));
  const editionId = "edition-test";
  const workId = `src-${createHash("sha256").update(`shelf:${editionId}`).digest("hex").slice(0, 20)}`;
  const text = "🐈前置行动和账本。尾声";
  const quote = "行动和账本";
  const start = Array.from(text.slice(0, text.indexOf(quote))).length;
  const scenes = {
    books: [
      {
        workId,
        title: "测试书",
        chapters: 3,
        traces: [
          {
            label: "拆账",
            move: "分清收入和成本",
            steps: [
              { n: 1, quote, event: "分账", start },
              { n: 3, quote: "末章证据", event: "收束", start: 0 }
            ]
          }
        ],
        episodes: {
          label: "末章兑现",
          steps: [{ n: 3, quote: "末章证据", event: "落账", start: 0 }]
        }
      }
    ]
  };
  const book = {
    title: "测试书",
    author: "测试作者",
    genre: "测试",
    editionId,
    chapters: [
      { order: 1, title: "第一章", text, charCount: Array.from(text).length },
      { order: 2, title: "第二章", text: "中间", charCount: 3 },
      { order: 3, title: "末章", text: "末章证据", charCount: 4 }
    ]
  };
  await mkdir(join(root, "objects"), { recursive: true });
  await mkdir(join(root, "other"), { recursive: true });
  await mkdir(join(root, "misaligned"), { recursive: true });
  const built = await buildBookObject(
    book,
    "private/fusion-reference-library/v1",
    join(root, "objects"),
    scenes
  );
  expect(built.cardCount).toBe(2);
  const indexObject = built.objectRows.find((object) =>
    object.key.includes("/books/")
  );
  const index = JSON.parse(
    gunzipSync(await readFile(indexObject.path)).toString("utf8")
  );
  expect(index.cards[0].ranges).toEqual(
    [0, 2].map((chapterIndex) => {
      const chapter = index.chapters[chapterIndex];
      return {
        chapterId: chapter.chapterId,
        startCodePoint: 0,
        endCodePoint: chapter.codePointLength,
        sha256: chapter.textSha256
      };
    })
  );
  expect(index.cards[0].chapterLabel).toBe("第1、3章 · 跨2章 · 整章全文");
  expect(index.cards[1].ranges[0].chapterId).toBe(index.chapters[2].chapterId);
  await mkdir(join(root, "repeat"), { recursive: true });
  const repeated = await buildBookObject(
    book,
    "private/fusion-reference-library/v1",
    join(root, "repeat"),
    scenes
  );
  const repeatedIndex = repeated.objectRows.find((object) =>
    object.key.includes("/books/")
  );
  expect(repeatedIndex.sha256).toBe(indexObject.sha256);
  const wrongEdition = await buildBookObject(
    { ...book, editionId: "other-edition" },
    "private/fusion-reference-library/v1",
    join(root, "other"),
    scenes
  );
  expect(wrongEdition.cardCount).toBe(0);

  const sourceBook = scenes.books[0];
  const sourceTrace = sourceBook.traces[0];
  const misaligned = {
    books: [
      {
        ...sourceBook,
        traces: [
          {
            ...sourceTrace,
            steps: [{ n: 1, quote, event: "分账", start: start + 1 }]
          }
        ]
      }
    ]
  };
  const rejected = await buildBookObject(
    book,
    "private/fusion-reference-library/v1",
    join(root, "misaligned"),
    misaligned
  );
  expect(rejected.cardCount).toBe(1);
  expect(rejected.unmatchedCards).toBe(1);
});

it("publishes run-derived auto events across every chapter in the run", async () => {
  root = await mkdtemp(join(tmpdir(), "fusion-reference-auto-test-"));
  const editionId = "edition-auto";
  const workId = `src-${createHash("sha256").update(`shelf:${editionId}`).digest("hex").slice(0, 20)}`;
  const scenes = {
    books: [
      {
        workId,
        title: "自动书",
        chapters: 3,
        scenes: [],
        traces: [],
        episodes: {
          label: "基础",
          steps: [],
          acts: {},
          checks: {},
          extra: [],
          auto: [
            {
              label: "第1–3章：连续推进",
              summary: "从起因推进到结果",
              completeRange: true,
              steps: [
                { n: 1, quote: "第一章证据", event: "起因", start: 0 },
                { n: 3, quote: "第三章证据", event: "结果", start: 0 }
              ]
            }
          ]
        }
      }
    ]
  };
  const book = {
    title: "自动书",
    author: "测试作者",
    genre: "测试",
    editionId,
    chapters: [1, 2, 3].map((order) => ({
      order,
      title: `第${order}章`,
      text: `${order === 1 ? "第一章证据" : order === 3 ? "第三章证据" : "第二章正文"}`,
      charCount: 5
    }))
  };
  await mkdir(join(root, "objects"), { recursive: true });
  const built = await buildBookObject(
    book,
    "private/fusion-reference-library/v1",
    join(root, "objects"),
    scenes
  );
  const indexObject = built.objectRows.find((object) =>
    object.key.includes("/books/")
  );
  const index = JSON.parse(
    gunzipSync(await readFile(indexObject.path)).toString("utf8")
  );
  expect(index.cards).toHaveLength(1);
  expect(index.cards[0].chapterLabel).toBe("第1–3章 · 共3章 · 整章全文");
  expect(
    index.cards[0].ranges.map((range) => [
      range.startCodePoint,
      range.endCodePoint
    ])
  ).toEqual([
    [0, 5],
    [0, 5],
    [0, 5]
  ]);
});

it("maps one-based printed chapters across an explicit synthetic preface", async () => {
  root = await mkdtemp(join(tmpdir(), "fusion-reference-preface-test-"));
  const editionId = "edition-preface";
  const workId = `src-${createHash("sha256").update(`shelf:${editionId}`).digest("hex").slice(0, 20)}`;
  const quote = "第1章里的唯一证据";
  const text = `开头${quote}结尾`;
  const start = Array.from(text.slice(0, text.indexOf(quote))).length;
  await mkdir(join(root, "objects"), { recursive: true });
  const chapters = [
    { order: 1, title: "正文前内容", text: "前言内容", charCount: 4 },
    ...Array.from({ length: 17 }, (_, index) => {
      const printedOrder = index + 1;
      const arcQuote = `第${printedOrder}章里的弧线证据`;
      const chapterText =
        printedOrder >= 15 && printedOrder <= 17
          ? `前${arcQuote}后`
          : printedOrder === 1
            ? text
            : `第${printedOrder}章正文`;
      return {
        order: printedOrder + 1,
        title: `第${printedOrder}章 正文`,
        text: chapterText,
        charCount: Array.from(chapterText).length
      };
    })
  ];
  const built = await buildBookObject(
    {
      title: "带前言的测试书",
      author: "测试作者",
      genre: "测试",
      editionId,
      chapters
    },
    "private/fusion-reference-library/v1",
    join(root, "objects"),
    {
      books: [
        {
          workId,
          title: "带前言的测试书",
          chapters: 17,
          traces: [
            {
              label: "十五至十七章事件弧",
              move: "短",
              steps: [15, 17, 16].map((n) => ({
                n,
                quote: `第${n}章里的弧线证据`,
                start: 1,
                event: `转折${n}`
              }))
            }
          ],
          scenes: [
            ["1", "第1章 正文", start, quote, 0, 0, 0, 1, "early", "测试卡"]
          ],
          words: []
        }
      ]
    }
  );
  const indexObject = built.objectRows.find((object) =>
    object.key.includes("/books/")
  );
  const index = JSON.parse(
    gunzipSync(await readFile(indexObject.path)).toString("utf8")
  );
  expect(
    index.cards.filter((card) => card.kind === "reviewed-arc")
  ).toHaveLength(1);
  const arc = index.cards.find((card) => card.kind === "reviewed-arc");
  expect(arc.chapterLabel).toBe("第15–17章 · 共3章 · 整章全文");
  expect(arc.blockRevision).toBe(2);
  expect(arc.ranges).toHaveLength(3);
  expect(
    arc.ranges.map((range) => {
      const chapter = index.chapters.find(
        (item) => item.chapterId === range.chapterId
      );
      return {
        order: chapter.order,
        startCodePoint: range.startCodePoint,
        endCodePoint: range.endCodePoint,
        sha256: range.sha256,
        textSha256: chapter.textSha256,
        codePointLength: chapter.codePointLength
      };
    })
  ).toEqual(
    [16, 17, 18].map((order) => {
      const chapter = index.chapters.find((item) => item.order === order);
      return {
        order,
        startCodePoint: 0,
        endCodePoint: chapter.codePointLength,
        sha256: chapter.textSha256,
        textSha256: chapter.textSha256,
        codePointLength: chapter.codePointLength
      };
    })
  );
  expect(arc.charCount).toBe(
    arc.ranges.reduce(
      (total, range) => total + range.endCodePoint - range.startCodePoint,
      0
    )
  );
});

it("sorts official cards by chapter and labels spans clearly", async () => {
  root = await mkdtemp(join(tmpdir(), "fusion-reference-order-test-"));
  const editionId = "edition-order";
  const workId = `src-${createHash("sha256").update(`shelf:${editionId}`).digest("hex").slice(0, 20)}`;
  const chapterOrders = [53, 15, 1, 17, 4, 16];
  const chapters = chapterOrders.map((order) => {
    const quote = `第${order}章证据`;
    return {
      order,
      title: `第${order}章 标题${order}`,
      text: `前${quote}后`,
      charCount: Array.from(`前${quote}后`).length
    };
  });
  const startFor = () => 1;
  const scenes = {
    books: [
      {
        workId,
        title: "测试书",
        chapters: 53,
        traces: [
          {
            label: "十五至十七章事件弧",
            move: "短",
            steps: [15, 17, 16].map((n) => ({
              n,
              quote: `第${n}章证据`,
              start: startFor(),
              event: `转折${n}`
            }))
          }
        ],
        episodes: {
          label: "第五十三章兑现",
          steps: [{ n: 53, quote: "第53章证据", start: 1, event: "兑现" }]
        },
        scenes: [53, 1, 4].map((n) => [
          String(n),
          `第${n}章 标题${n}`,
          1,
          `第${n}章证据`,
          0,
          0,
          0,
          n,
          "",
          `场景${n}`
        ]),
        words: ["具体事件"]
      }
    ]
  };
  await mkdir(join(root, "objects"), { recursive: true });
  const built = await buildBookObject(
    { title: "测试书", author: "测试作者", genre: "测试", editionId, chapters },
    "private/fusion-reference-library/v1",
    join(root, "objects"),
    scenes
  );
  const indexObject = built.objectRows.find((object) =>
    object.key.includes("/books/")
  );
  const index = JSON.parse(
    gunzipSync(await readFile(indexObject.path)).toString("utf8")
  );
  const grouped = index.cards.filter((card) => card.kind !== "scene-event");
  expect(grouped.map((card) => card.ranges[0].chapterId)).toEqual(
    [15, 53].map(
      (n) => index.chapters.find((chapter) => chapter.order === n).chapterId
    )
  );
  expect(grouped.map((card) => card.title)).toEqual([
    "十五至十七章事件弧",
    "第五十三章兑现"
  ]);
  expect(grouped.map((card) => card.chapterLabel)).toEqual([
    "第15–17章 · 共3章 · 整章全文",
    "第53章 标题53（共1章） · 事件原文"
  ]);
  expect(
    index.cards.filter((card) => card.kind === "scene-event")
  ).toHaveLength(2);
  await expect(
    buildBookObject(
      {
        title: "测试书",
        author: "测试作者",
        genre: "测试",
        editionId,
        chapters: [chapters[0], { ...chapters[1], order: chapters[0].order }]
      },
      "private/fusion-reference-library/v1",
      join(root, "objects"),
      scenes
    )
  ).rejects.toThrow("章节序号重复");
  await expect(
    buildBookObject(
      {
        title: "测试书",
        author: "测试作者",
        genre: "测试",
        editionId,
        chapters: [{ ...chapters[0], order: 0 }]
      },
      "private/fusion-reference-library/v1",
      join(root, "objects"),
      scenes
    )
  ).rejects.toThrow("章节序号必须为正整数");
});

it("keeps verified event ranges distinct from automatically selected context", () => {
  const text = [
    "🐈前因落定" + "甲".repeat(110) + "。",
    "主角作出选择。" + "乙".repeat(120),
    "结果当场兑现。" + "丙".repeat(110),
    "---",
    "另一场开始。"
  ].join("\n");
  const quote = "主角作出选择。";
  const start = Array.from(text.slice(0, text.indexOf(quote))).length;
  const anchor = {
    startCodePoint: start,
    endCodePoint: start + Array.from(quote).length
  };
  const scene = [
    "scene-1",
    "第一章",
    start,
    quote,
    0,
    0,
    0,
    1,
    "early",
    "选择"
  ];
  const context = scenePassage(text, anchor, scene);
  expect(context.scope).toBe("context");
  const passage = Array.from(text)
    .slice(context.startCodePoint, context.endCodePoint)
    .join("");
  expect(passage).toContain("主角作出选择。");
  expect(passage).toContain("结果当场兑现。");
  expect(passage).not.toContain("另一场开始。");
  const event = scenePassage(text, anchor, scene, {
    chapter: 1,
    start: 3,
    end: Array.from(text.slice(0, text.indexOf("---"))).length,
    sha256: "verified-by-the-package-builder"
  });
  expect(event.scope).toBe("event");
  expect(event.startCodePoint).toBeLessThanOrEqual(anchor.startCodePoint);
  expect(event.endCodePoint).toBeGreaterThanOrEqual(anchor.endCodePoint);
  expect(() =>
    scenePassage(text, anchor, scene, { chapter: 2, start: 3, end: 20 })
  ).toThrow(/不包含/);
});

it("publishes one event card instead of chapter-local scene cards", async () => {
  const f = await fixture();
  const chapterTexts = [
    "开头。第一事件锚点。结尾。",
    "开头。第二事件锚点。结尾。",
    "开头。第三事件锚点。结尾。"
  ];
  const editionId = "edition-event-test";
  const workId = `src-${createHash("sha256")
    .update(`shelf:${editionId}`)
    .digest("hex")
    .slice(0, 20)}`;
  f.runtime.readSource = async () => ({
    name: "测试书.txt",
    chapters: chapterTexts.map((text, index) => ({
      order: index + 1,
      title: `第${index + 1}章`,
      text,
      charCount: Array.from(text).length
    }))
  });
  f.runtime.getEditionId = () => editionId;
  f.sourceScenes.books = [
    {
      workId,
      title: "测试书",
      traces: [
        {
          label: "同一件事从试探到兑现",
          move: "先试探，再兑现，最后让旁观者看见结果。",
          steps: [
            { n: 1, quote: "第一事件锚点。", start: 3, event: "先试探" },
            { n: 2, quote: "第二事件锚点。", start: 3, event: "再推进" },
            { n: 3, quote: "第三事件锚点。", start: 3, event: "兑现结果" }
          ]
        }
      ],
      episodes: {
        label: "不应出现的章节场景",
        steps: [{ n: 1, quote: "第一事件锚点。", start: 3 }],
        extra: [],
        threads: []
      },
      scenes: [
        [
          "scene-1",
          "第1章",
          3,
          "第一事件锚点。",
          0,
          0,
          0,
          1,
          "early",
          "人物动机",
          null,
          "章节锚点",
          "章节锚点不应独立成为官方事件卡。"
        ]
      ]
    }
  ];
  const book = await buildBookObject(
    {
      title: "测试书",
      author: "测试作者",
      genre: "测试",
      chapters: chapterTexts.map((text, index) => ({
        order: index + 1,
        title: `第${index + 1}章`,
        text,
        charCount: Array.from(text).length
      })),
      editionId
    },
    "private/test",
    root,
    f.sourceScenes
  );
  const index = JSON.parse(
    (await gunzipSync(await readFile(book.objectRows.at(-1).path))).toString(
      "utf8"
    )
  );
  expect(index.cards).toHaveLength(2);
  expect(index.cards.map((card) => card.title)).toEqual([
    "不应出现的章节场景",
    "同一件事从试探到兑现"
  ]);
  const event = index.cards.find(
    (card) => card.title === "同一件事从试探到兑现"
  );
  expect(event.chapterLabel).toBe("第1–3章 · 共3章 · 整章全文");
  expect(event.ranges).toHaveLength(3);
  expect(event.ranges.map((range) => range.startCodePoint)).toEqual([0, 0, 0]);
  expect(event.ranges.map((range) => range.endCodePoint)).toEqual(
    chapterTexts.map((text) => Array.from(text).length)
  );
  expect(index.cards.some((card) => card.title.includes("第1章"))).toBe(false);
});

it("keeps a contiguous full-book event timeline for every official book", async () => {
  const source = JSON.parse(
    await readFile(
      join(process.cwd(), "resources/creative-library/source-scenes.json"),
      "utf8"
    )
  );
  expect(source.books).toHaveLength(45);
  for (const book of source.books) {
    let next = 1;
    const labels = new Set();
    expect(book.episodes?.timeline?.length).toBeGreaterThan(0);
    for (const event of book.episodes.timeline) {
      expect(event.from).toBe(next);
      expect(event.to).toBeGreaterThanOrEqual(event.from);
      expect(event.to).toBeLessThanOrEqual(book.chapters);
      expect(labels.has(event.label)).toBe(false);
      labels.add(event.label);
      next = event.to + 1;
    }
    expect(next).toBe(book.chapters + 1);
  }
});

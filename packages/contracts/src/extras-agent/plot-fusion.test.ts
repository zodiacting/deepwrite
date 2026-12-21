import { it, expect } from "vitest";
import {
  CommandEnvelopeSchema,
  createEnvelope,
  ExtrasAgentRunRequestSchema,
  PlotFusionKeySchema,
  PlotFusionSessionSchema,
  PlotFusionSourceRefSchema,
  PlotFusionPatchSchema,
  PlotFusionSliceCatalogSchema,
  assertExtrasAgentBudget,
  PlotFusionRequests,
  PlotFusionResponses,
  PlotFusionReferenceBookIndexSchema,
  PlotFusionReferenceCatalogBookSchema,
  PlotFusionReferenceCatalogSchema,
  EXTRAS_AGENT_USAGE_MODULES
} from "../index";
const sessionId = "pf-test";
const date = "2026-01-01T00:00:00.000Z";
const ref = {
  kind: "paste",
  title: "样本",
  pasteId: "paste",
  chapterLabel: "片段",
  text: "原文"
};
const block = {
  blockId: "b",
  sourceRef: ref,
  title: "开篇",
  summary: "登船",
  estimatedTokens: 40000,
  charCount: 8
};
const node = {
  nodeId: "n",
  blockId: "b",
  order: 1,
  relation: "sequence",
  parentId: null,
  enabled: true,
  styleAnchor: false,
  rawTextOverride: "inherit",
  instruction: ""
};
const input = { sessionId, tree: [node], blocks: { b: block } };
const session = {
  ...input,
  title: "融梗",
  createdAt: date,
  updatedAt: date,
  turns: [],
  treeVersion: 0,
  corpusRootHash: null,
  schemaVersion: 1
};
const task = { agentId: "plot-fusion", profileId: "default", input };
const request = { sessionId, task, conversation: { message: "继续" } };
it("strict topology, defaults and writable metadata exclude turns and wire state", () => {
  expect(PlotFusionSessionSchema.parse(session)).toMatchObject({
    contextGeneration: 0,
    profilePromptHash: null,
    drafts: [],
    activeDraftId: null,
    cacheRetention: "long",
    includeRawText: false
  });
  expect(PlotFusionPatchSchema.parse({ title: "改名" })).toEqual({
    title: "改名"
  });
  for (const tree of [
    [node, node],
    [{ ...node, parentId: "n" }],
    [{ ...node, parentId: "absent" }],
    [{ ...node, blockId: "missing" }],
    [
      { ...node, styleAnchor: true },
      { ...node, nodeId: "m", styleAnchor: true }
    ]
  ])
    expect(
      PlotFusionSessionSchema.safeParse({ ...session, tree }).success
    ).toBe(false);
  for (const key of [
    "contextGeneration",
    "profilePromptHash",
    "turns",
    "corpusRootHash",
    "userWireBlocks",
    "treeVersion"
  ])
    expect(PlotFusionPatchSchema.safeParse({ [key]: [] }).success).toBe(false);
  expect(Object.keys(PlotFusionRequests)).toHaveLength(14);
  expect(Object.keys(PlotFusionResponses)).toEqual(
    Object.keys(PlotFusionRequests)
  );
});
it("accepts only reference source identities and verified range metadata, never signed URLs", () => {
  const range = {
    chapterId: "chapter-1",
    startCodePoint: 0,
    endCodePoint: 2,
    sha256: "a".repeat(64)
  };
  const ref = {
    kind: "reference",
    catalogBookId: "book",
    editionId: "edition",
    bookTitle: "甲",
    chapterLabel: "一",
    ranges: [range]
  };
  const prefetch = PlotFusionRequests.prefetchReferenceBlocks;
  expect(prefetch.parse({ blocks: [ref] })).toEqual({ blocks: [ref] });
  for (const change of [
    { url: "https://example.test/private" },
    { ranges: [] },
    { ranges: [{ ...range, endCodePoint: 0 }] },
    { ranges: [{ ...range, sha256: "bad" }] }
  ])
    expect(
      prefetch.safeParse({ blocks: [{ ...ref, ...change }] }).success
    ).toBe(false);
  expect(
    PlotFusionRequests.refreshReferenceCatalog.parse({ force: true })
  ).toEqual({ force: true });
  expect(
    PlotFusionResponses.refreshReferenceCatalog.safeParse({ ready: true })
      .success
  ).toBe(false);
  expect(
    PlotFusionResponses.prefetchReferenceBlocks.safeParse({
      readyChapters: -1,
      totalChapters: 1,
      missingChapters: []
    }).success
  ).toBe(false);
  const catalog = {
    sourceId: "one",
    revision: 1,
    startChapterIndex: 0,
    endChapterIndex: 1,
    items: [],
    rawText: "仅分析"
  };
  expect(PlotFusionRequests.saveSlices.parse(catalog)).toEqual(catalog);
});
it("accepts official catalog coverage metrics while keeping them optional", async () => {
  const book = {
    catalogBookId: "book",
    legacyWorkIds: [],
    editionId: "edition",
    title: "测试书",
    author: "测试作者",
    genre: "测试题材",
    chapterCount: 1,
    totalChars: 10,
    cardCount: 2,
    fullChapterCardCount: 1,
    fullChapterRangeCount: 1,
    indexKey: "books/book/edition/index.json.gz",
    indexSha256: "a".repeat(64),
    indexBytes: 1
  };
  const catalog = {
    schemaVersion: 1,
    releaseSeq: 1,
    version: "1.0.0",
    publishedAt: date,
    books: [book]
  };
  expect(PlotFusionReferenceCatalogBookSchema.safeParse(book).success).toBe(
    true
  );
  expect(PlotFusionReferenceCatalogSchema.safeParse(catalog).success).toBe(
    true
  );
  const { fullChapterCardCount, fullChapterRangeCount, ...legacyBook } = book;
  expect(
    PlotFusionReferenceCatalogBookSchema.safeParse(legacyBook).success
  ).toBe(true);
});

it("requires positive, unique chapter orders in reference book indexes", () => {
  const chapter = (chapterId: string, order: number) => ({
    chapterId,
    order,
    title: `第${order}章`,
    charCount: 1,
    codePointLength: 1,
    blobKey: "chapter",
    blobSha256: "a".repeat(64),
    textSha256: "b".repeat(64),
    blobBytes: 1
  });
  const index = {
    schemaVersion: 1,
    catalogBookId: "book",
    editionId: "edition",
    title: "测试书",
    author: "测试作者",
    genre: "测试题材",
    chapters: [chapter("one", 1), chapter("two", 2)],
    cards: []
  };
  expect(
    PlotFusionReferenceBookIndexSchema.safeParse({
      ...index,
      chapters: [chapter("zero", 0)]
    }).success
  ).toBe(false);
  expect(
    PlotFusionReferenceBookIndexSchema.safeParse({
      ...index,
      chapters: [chapter("one", 1), chapter("two", 2), chapter("duplicate", 2)]
    }).success
  ).toBe(false);
  expect(PlotFusionReferenceBookIndexSchema.safeParse(index).success).toBe(
    true
  );
});

it("only main resolves history, profile and injected corpus; slice is not conversational", () => {
  const parsed = ExtrasAgentRunRequestSchema.parse(request);
  expect(parsed.task.input).toMatchObject({
    cacheRetention: "long",
    includeRawText: false
  });
  const slice = {
    agentId: "plot-fusion-slice",
    profileId: "default",
    input: {
      sourceId: "s",
      revision: 1,
      startChapterIndex: 1,
      endChapterIndex: 4
    }
  };
  expect(
    ExtrasAgentRunRequestSchema.parse({ sessionId, task: slice }).task
  ).toEqual(slice);
  for (const value of [
    { sessionId, task },
    { ...request, task: slice },
    { ...request, sessionId: "another" },
    { ...request, conversation: { message: "x", history: [] } },
    { ...request, task: { ...task, input: { ...input, wireHistory: [] } } }
  ])
    expect(ExtrasAgentRunRequestSchema.safeParse(value).success).toBe(false);
  expect(EXTRAS_AGENT_USAGE_MODULES["plot-fusion-slice"]).toBe(
    "assistant-chat"
  );
  expect(
    CommandEnvelopeSchema.safeParse(
      createEnvelope("extrasAgent.run", request, {
        id: "c",
        context: { sessionId: "wrong" }
      })
    ).success
  ).toBe(false);
});
it("blocks unsafe file keys, missing version fingerprints and overlapping ranges", () => {
  for (const key of [
    "../p",
    "x/y",
    "x\\y",
    "..",
    "CON",
    "__proto__",
    "a.b",
    "/path",
    "a\0b"
  ])
    expect(PlotFusionKeySchema.safeParse(key).success).toBe(false);
  expect(
    PlotFusionSourceRefSchema.safeParse({
      kind: "saved",
      sourceId: "s",
      sourceName: "书",
      revision: 1,
      chapterLabel: "1",
      startChapterIndex: 0,
      endChapterIndex: 0,
      chapterIds: ["c"]
    }).success
  ).toBe(false);
  const item = {
    title: "一",
    summary: "试",
    chapterLabel: "一",
    charCount: 1,
    startChapterIndex: 0,
    endChapterIndex: 1
  };
  expect(
    PlotFusionSliceCatalogSchema.safeParse({
      sourceId: "s",
      revision: 1,
      startChapterIndex: 0,
      endChapterIndex: 3,
      items: [item, { ...item, startChapterIndex: 1, endChapterIndex: 2 }],
      rawText: "自然语言分析"
    }).success
  ).toBe(true);
  expect(
    PlotFusionSliceCatalogSchema.safeParse({
      sourceId: "s",
      revision: 1,
      startChapterIndex: 2,
      endChapterIndex: 3,
      items: [{ ...item, startChapterIndex: 1 }]
    }).success
  ).toBe(false);
});
it("preflights raw overrides against the available model window", () => {
  const check = (rawTextOverride: string) => {
    const { task: t } = ExtrasAgentRunRequestSchema.parse({
      ...request,
      task: {
        ...task,
        input: { ...input, tree: [{ ...node, rawTextOverride }] }
      }
    });
    if (t.agentId === "plot-fusion")
      assertExtrasAgentBudget(t, { contextWindow: 16000 });
  };
  expect(() => check("inherit")).not.toThrow();
  expect(() => check("force_on")).toThrow(/超过模型窗口/);
});
it("charges only the first enabled alternative and its enabled descendants", () => {
  const alt = { ...node, relation: "alt_branch" };
  const tree = [
    { ...alt, nodeId: "later", order: 2, rawTextOverride: "force_on" },
    alt,
    { ...node, nodeId: "child", parentId: "later", rawTextOverride: "force_on" }
  ];
  const check = (enabled: boolean) => {
    const parsed = ExtrasAgentRunRequestSchema.parse({
      ...request,
      task: {
        ...task,
        input: {
          ...input,
          tree: tree.map((n) => (n.nodeId === "n" ? { ...n, enabled } : n))
        }
      }
    }).task;
    if (parsed.agentId !== "plot-fusion") throw new Error("unexpected");
    assertExtrasAgentBudget(parsed, { contextWindow: 16000 });
  };
  expect(() => check(true)).not.toThrow();
  expect(() => check(false)).toThrow(/超过模型窗口/);
});

import { it, expect } from "vitest";
import {
  PlotFusionSessionSchema,
  PlotFusionSourceRefSchema
} from "@maomaoxiezuo/contracts/renderer";
import { moveNode, editNode, treeRows, incubatorSeed } from "./plotFusionTree";
import { corpusState } from "./plotFusionBudget";
import { session, hash, turn, raw, block } from "./plotFusion.test-support";

it("moves whole subtrees between siblings, promotes on removal and refuses ancestor drops", () => {
  const s = session("s", ["A", "B", "C", "D"]);
  const [a, b, c, d] = s.tree.map((n) => n.nodeId) as [
    string,
    string,
    string,
    string
  ];
  const check = (expected: string) => {
    expect(PlotFusionSessionSchema.safeParse(s).success).toBe(true);
    expect(
      treeRows(s.tree)
        .map((r) => `${r.number}${r.node.blockId}`)
        .join(" ")
    ).toBe(expected);
  };
  expect(moveNode(s.tree, a, "indent")).toBe(s.tree);
  expect(moveNode(s.tree, a, "outdent")).toBe(s.tree);
  s.tree = moveNode(s.tree, c, "indent");
  s.tree = moveNode(s.tree, b, "indent");
  check("1A 1.1B 1.1.1C 2D");
  expect(moveNode(s.tree, a, { target: c })).toBe(s.tree);
  expect(moveNode(s.tree, b, { target: b })).toBe(s.tree);
  s.tree = moveNode(s.tree, b, "outdent");
  s.tree = moveNode(s.tree, b, "up");
  check("1B 1.1C 2A 3D");
  s.tree = moveNode(s.tree, b, "down");
  s.tree = moveNode(s.tree, d, { target: c });
  check("1A 2B 2.1D 2.2C");
  s.tree = moveNode(s.tree, b, "remove");
  check("1A 2D 3C");
});
it("keeps a single anchor; only enabled nodes and the selected answer reach incubation", () => {
  const s = session("s", ["First", "Second"]);
  const first = s.tree[0]!.nodeId,
    second = s.tree[1]!.nodeId;
  s.tree = editNode(s.tree, first, { styleAnchor: true, enabled: false });
  s.tree = editNode(s.tree, second, {
    styleAnchor: true,
    relation: "parallel_thread",
    instruction: "换船"
  });
  expect(s.tree.map((n) => n.styleAnchor)).toEqual([false, true]);
  expect(PlotFusionSessionSchema.safeParse(s).success).toBe(true);
  const seed = incubatorSeed(s, "归航");
  expect(seed.synopsis).toBe("归航");
  expect(seed.elements).toContain("并行暗线 · Second：换船");
  expect(JSON.stringify(seed)).not.toContain(raw);
  expect(seed.elements).not.toContain("First");
  expect(() => incubatorSeed(s, "字".repeat(12001))).toThrow();
});
it("derives the last committed mode, upgrade and strictly greater than 35% unused cache", () => {
  const s = session("s", ["A", "B", "C"]);
  s.turns = [turn()];
  const sent = s.turns[0]!.injectedBlocks;
  sent.push(
    { blockId: "A", mode: "summary", contentHash: hash, corpusTag: "B1" },
    {
      blockId: "B",
      mode: "fulltext",
      rawTextChars: 65,
      contentHash: hash,
      corpusTag: "B2"
    },
    {
      blockId: "removed",
      mode: "fulltext",
      rawTextChars: 35,
      contentHash: hash,
      corpusTag: "B3"
    }
  );
  expect([...corpusState(s).states.values()]).toEqual([
    "cached_summary",
    "cached_fulltext",
    "pending_new"
  ]);
  expect(corpusState(s).suggestRebuild).toBe(false);
  s.includeRawText = true;
  expect(corpusState(s).states.get("A")).toBe("pending_upgrade");
  s.tree[1]!.enabled = false;
  expect(corpusState(s).suggestRebuild).toBe(true);
  s.turns.push({
    ...turn("two"),
    injectedBlocks: [{ ...sent[0]!, mode: "fulltext", rawTextChars: 90 }]
  });
  expect(corpusState(s).states.get("A")).toBe("cached_fulltext");
  expect(corpusState(s, true).history).toBe(0);
  expect(corpusState(s, true).states.get("A")).toBe("pending_new");
});
it("shares mutually exclusive branches and ancestor disabling with the budget and incubator", () => {
  const s = session("exclusive", ["left", "right", "child"]);
  s.includeRawText = true;
  const [left, right, child] = s.tree;
  left!.relation = "alt_branch";
  right!.relation = "alt_branch";
  child!.parentId = right!.nodeId;
  expect(corpusState(s).rawCount).toBe(1);
  expect(incubatorSeed(s, "reply").elements).not.toMatch(/right|child/u);
  s.tree = editNode(s.tree, right!.nodeId, { enabled: true });
  expect(s.tree[0]!.enabled).toBe(false);
  expect(corpusState(s).rawCount).toBe(2);
  expect(incubatorSeed(s, "reply").elements).toContain("child");
  s.tree = editNode(s.tree, right!.nodeId, { enabled: false });
  expect(corpusState(s).rawCount).toBe(0);
  expect(incubatorSeed(s, "reply").elements).toBe("");
});

it("supports precise before, child, after placement and child relation defaults", async () => {
  const { addBlock, describeBlockChapters } = await import("./plotFusionTree");
  const s = session("place", ["Parent", "Tail"]);
  const [parent, tail] = s.tree;
  const source = s.blocks[parent!.blockId]!;
  const inserted = (id: string) => ({ ...source, blockId: id, title: id });
  let result = addBlock(s, inserted("child"), {
    targetNodeId: parent!.nodeId,
    position: "child"
  });
  s.tree = result.tree;
  s.blocks = result.blocks;
  expect(treeRows(s.tree).map((row) => row.number)).toEqual(["1", "1.1", "2"]);
  expect(s.tree.find((node) => node.blockId === "child")).toMatchObject({
    parentId: parent!.nodeId,
    relation: "sub_arc"
  });
  result = addBlock(s, inserted("before"), {
    targetNodeId: tail!.nodeId,
    position: "before"
  });
  s.tree = result.tree;
  s.blocks = result.blocks;
  result = addBlock(s, inserted("after"), {
    targetNodeId: tail!.nodeId,
    position: "after"
  });
  s.tree = result.tree;
  expect(treeRows(s.tree).map((row) => row.node.blockId)).toEqual([
    "Parent",
    "child",
    "before",
    "Tail",
    "after"
  ]);
  expect(describeBlockChapters(source).count).toBeGreaterThanOrEqual(1);
});

it("makes an official event carry its verified source text by default", async () => {
  const { addBlock } = await import("./plotFusionTree");
  const s = session("official", []);
  const official = {
    ...block("official-event"),
    title: "渡口封锁",
    sourceRef: PlotFusionSourceRefSchema.parse({
      kind: "reference",
      catalogBookId: "book",
      editionId: "edition",
      bookTitle: "测试书",
      cardId: "event-1",
      blockRevision: 1,
      chapterLabel: "第12–13章 · 共2章 · 整章全文",
      ranges: [
        {
          chapterId: "c12",
          startCodePoint: 0,
          endCodePoint: 2,
          sha256: "a".repeat(64)
        },
        {
          chapterId: "c13",
          startCodePoint: 0,
          endCodePoint: 2,
          sha256: "b".repeat(64)
        }
      ]
    })
  };
  const result = addBlock(s, official);
  expect(result.tree[0]?.rawTextOverride).toBe("force_on");
});

it("keeps drag placement when crossing card descendants and clears when leaving the card", async () => {
  const { isLeavingPlotFusionDropTarget } = await import("./plotFusionDrag");
  const inside = {} as Node;
  const outside = {} as Node;
  const target = { contains: (node: Node | null) => node === inside };
  expect(isLeavingPlotFusionDropTarget(target, inside)).toBe(false);
  expect(isLeavingPlotFusionDropTarget(target, outside)).toBe(true);
  expect(isLeavingPlotFusionDropTarget(null, outside)).toBe(true);
});

it("describes chapter ranges from source-specific metadata without title-number pollution", async () => {
  const { describeBlockChapters, isExcerptBlock } =
    await import("./plotFusionTree");
  const describe = (sourceRef: unknown) =>
    describeBlockChapters({
      sourceRef: PlotFusionSourceRefSchema.parse(sourceRef)
    });
  const reference = (chapterLabel: string, chapterIds: string[]) => ({
    kind: "reference",
    catalogBookId: "book",
    editionId: "edition",
    bookTitle: "测试书",
    chapterLabel,
    ranges: chapterIds.map((chapterId) => ({
      chapterId,
      startCodePoint: 0,
      endCodePoint: 1,
      sha256: "a".repeat(64)
    }))
  });
  const single = describe(reference("第53章 标题53（共1章）", ["ch53"]));
  expect(single.count).toBe(1);
  expect(single.chapterCount).toBe(1);
  expect(single.range).toBe("第53章 标题53（共1章）");
  expect(single.badge).toBe(single.range);
  expect(single.type).toBe("单章素材");
  const eventCard = describe({
    ...reference("第53章 标题53（共1章）", ["ch53"]),
    cardId: "official-event-1"
  });
  expect(eventCard.type).toBe("官方事件卡");
  expect(
    isExcerptBlock({
      sourceRef: PlotFusionSourceRefSchema.parse(
        reference("第53章（共1章）", ["ch53"])
      )
    })
  ).toBe(false);
  expect(
    isExcerptBlock({
      sourceRef: PlotFusionSourceRefSchema.parse({
        ...reference("第53章（共1章）", ["ch53"]),
        cardId: "official-event-1"
      })
    })
  ).toBe(true);
  expect(
    isExcerptBlock({
      sourceRef: PlotFusionSourceRefSchema.parse({
        ...reference("第53章（共1章）", ["ch53"]),
        cardId: "official-event-2",
        chapterLabel: "第53章（共1章） · 事件原文"
      })
    })
  ).toBe(false);
  expect(
    isExcerptBlock({
      sourceRef: PlotFusionSourceRefSchema.parse({
        ...reference("第15–17章 · 共3章", ["ch15", "ch16", "ch17"]),
        cardId: "official-arc-1",
        chapterLabel: "第15–17章 · 共3章 · 整章全文"
      })
    })
  ).toBe(false);
  const consecutive = describe(
    reference("第15–17章 · 共3章", ["ch15", "ch16", "ch17"])
  );
  expect(consecutive.count).toBe(3);
  expect(consecutive.chapterCount).toBe(3);
  expect(consecutive.range).toBe("第15–17章 · 共3章");
  const cross = describe(reference("跨3章", ["ch15", "ch16", "ch17"]));
  expect(cross.count).toBe(3);
  expect(cross.range).toBe("跨3章");
  const long = describe({
    kind: "long",
    bookId: "book",
    bookTitle: "长篇",
    bookUpdatedAt: "2026-12-18T10:00:00.000Z",
    chapterCardIds: ["15", "16", "17"],
    startChapterIndex: 14,
    endChapterIndex: 16,
    chapterLabel: "第15章 标题53"
  });
  expect(long.count).toBe(3);
  expect(long.chapterCount).toBe(3);
  expect(long.range).toBe("第15–17章");
  expect(long.type).toBe("多章素材");
  const saved = describe({
    kind: "saved",
    sourceId: "source",
    sourceName: "导入小说",
    revision: 1,
    fingerprint: "a".repeat(64),
    startChapterIndex: 0,
    endChapterIndex: 0,
    chapterIds: ["chapter-1"],
    chapterLabel: "第1章"
  });
  expect(saved.type).toBe("单章素材");
});

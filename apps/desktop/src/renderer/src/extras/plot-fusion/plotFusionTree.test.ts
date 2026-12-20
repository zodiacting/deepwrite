import { it, expect } from "vitest";
import { PlotFusionSessionSchema } from "@maomaoxiezuo/contracts/renderer";
import { moveNode, editNode, treeRows, incubatorSeed } from "./plotFusionTree";
import { corpusState } from "./plotFusionBudget";
import { session, hash, turn, raw } from "./plotFusion.test-support";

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

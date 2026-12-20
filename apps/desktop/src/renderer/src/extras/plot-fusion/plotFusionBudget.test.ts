import { it, expect, vi } from "vitest";
import { session, raw, turn, hash, block } from "./plotFusion.test-support";
import { addBlock } from "./plotFusionTree";
import {
  budgetWarning,
  corpusState,
  estimateBudget,
  requireBudget
} from "./plotFusionBudget";

it("defaults to summaries, honors independent overrides, deduplicates repeated blocks and skips disabled nodes", () => {
  const s = session("s", ["a", "b"]);
  expect(s.includeRawText).toBe(false);
  const base = corpusState(s);
  expect(base.rawCount).toBe(0);
  Object.assign(s, addBlock(s, block("a")));
  s.tree[2]!.rawTextOverride = "force_on";
  s.tree[1]!.rawTextOverride = "force_off";
  expect(corpusState(s).rawCount).toBe(1);
  s.includeRawText = true;
  const next = corpusState(s);
  expect(next.rawCount).toBe(1);
  expect(next.rawChars).toBe(raw.length);
  expect(next.additions).toBeGreaterThan(base.additions);
  s.tree[2]!.enabled = false;
  s.includeRawText = false;
  expect(corpusState(s).additions).toBe(base.additions);
});
it("counts wire history once and adds only the new message for cached blocks", () => {
  const s = session("s", ["a"]);
  s.includeRawText = true;
  s.turns = [
    {
      ...turn(),
      injectedBlocks: [
        {
          blockId: "a",
          mode: "fulltext",
          corpusTag: "B1",
          contentHash: hash,
          rawTextChars: raw.length
        }
      ]
    }
  ];
  const model = { contextWindow: 128000 };
  expect(corpusState(s).additions).toBe(0);
  expect(corpusState(s).history).toBeGreaterThan(raw.length);
  expect(
    estimateBudget(s, model, "继续").total - estimateBudget(s, model, "").total
  ).toBe(3);
  expect(corpusState(s, true).additions).toBeGreaterThan(0);
});
it("warns once per crossing above 75%, permits the exact limit and blocks overflow or an unknown window", () => {
  const s = session(),
    warn = vi.fn(),
    notify = budgetWarning(warn);
  const at = (window: number) =>
    estimateBudget(s, { contextWindow: window, maxTokens: 4096 }, "abcdabcd");
  const total = at(1).total;
  expect(at((total * 4) / 3).high).toBe(false);
  for (const w of [total + 1, total, total - 1]) notify(at(w).high);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]![0]).toContain("75%");
  expect(() => requireBudget(at(total))).not.toThrow();
  expect(() => requireBudget(at(total - 1))).toThrow(/超过/);
  expect(() => requireBudget(at(0))).toThrow(/窗口/);
  notify(false);
  notify(true);
  expect(warn).toHaveBeenCalledTimes(2);
});
it("ignores withdrawn corpus and token estimates from earlier generations", () => {
  const s = session("s", ["a"]);
  s.contextGeneration = 2;
  const fresh = corpusState(s);
  s.turns = [
    {
      ...turn(),
      wireTokens: 500000,
      injectedBlocks: [
        {
          blockId: "a",
          corpusTag: "B1",
          mode: "fulltext",
          contentHash: hash,
          rawTextChars: 200000
        }
      ]
    }
  ];
  expect(corpusState(s)).toEqual(fresh);
  expect(estimateBudget(s, { contextWindow: 128000 }, "").blocked).toBe(false);
});

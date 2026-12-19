import { expect, it } from "vitest";
import { editions, outline, startLineup } from "./fusionLineup";
import {
  addRelationship,
  removeRelationship,
  relationshipsFor,
  relationshipLayout
} from "./fusionRelationships";
import { episodeFor, threadReceipt, validWeaves } from "./fusionEpisodes";
import { chapterPace, placeEpisode } from "./fusionRuns";
import {
  chapterJob,
  type ChapterBook,
  type ChapterBatch
} from "./fusionChapters";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import { continuationJob, planKey } from "./fusionContinuation";
import { lineupPrompt, lineupSeed } from "./fusionLineupDraft";
import {
  companionChoices,
  useCompanion,
  companionLinks
} from "./fusionCompanions";
const main = editions.find((b) => b.title.startsWith("人在八零"))!.workId;
const make = (id = main): ChapterBook => {
  const plan = startLineup(id);
  return {
    plan,
    story: {
      title: "新书",
      synopsis: "试排两个人物",
      hook: "送菜",
      next: "接一份新的差事",
      units: plan.units.map((_, i) => ({
        n: i + 1,
        setup: "上门帮一回忙",
        scene: "两人把小车推上坡" + String.fromCharCode(0x5500 + i).repeat(8),
        payoff: "给他留了工钱" + i
      }))
    },
    start: 1,
    tracks: []
  };
};
const load = (v: unknown) => readCheckpoint(JSON.stringify(v), "local");
it("borrows choices, never the two source identities, in each edition and fails closed on older shelves", () => {
  for (const { workId: id, genre } of editions) {
    const v = make(id),
      p = v.plan;
    const choices = relationshipsFor(p);
    expect(choices.map((c) => c.book).sort()).toEqual(
      editions
        .filter((e) => e.genre === genre)
        .map((e) => e.workId)
        .sort()
    );
    const { book, e } = choices[0]!;
    expect(book).toBe(id);
    expect(e.people).toHaveLength(2);
    expect(new Set(e.people).size).toBe(2);
    expect(e.steps).toHaveLength(3);
    expect(e.since).toBe("1.12.0");
    const { arcs } = relationshipLayout(p, book)!;
    expect(arcs).toHaveLength(3);
    expect(addRelationship(p, book, arcs)).toBeDefined();
    expect(
      outline(p)
        .filter((x) => x.relationship)
        .map((x) => x.n)
    ).toEqual(arcs);
    const file = checkpoint(v);
    expect(() => load({ ...file, shelf: "1.11.0" })).toThrow();
    const copy = load(file);
    expect(episodeFor(copy.plan.units[0]!.bridge)).toBe(e);
    const q = chapterJob(copy, false)!.prompt;
    expect(JSON.parse(q.split("\n").at(-1)!).method.relationship).toBe(true);
    const draft = lineupPrompt(p, false),
      handoff = lineupSeed(p, false)!;
    expect(draft).toContain("同一对人物");
    expect(handoff.arc).toContain("同一对人物");
    const sent = [
      draft,
      handoff.arc,
      handoff.elements,
      q,
      JSON.stringify(file)
    ].join("\n");
    for (const s of e.steps) {
      expect(sent).not.toContain(s.quote);
      expect(sent).not.toContain(s.event);
      expect(draft).toContain(s.act);
      for (const term of e.people!) expect(s.quote).toContain(term);
    }
    for (const term of e.people!)
      for (const t of [
        e.thread!,
        e.label,
        e.check,
        ...e.steps.map((s) => s.act)
      ])
        expect(t).not.toContain(term);
    expect(JSON.parse(q.split("\n").at(-1)!).method.people).toBeUndefined();
  }
});
it("protects all three prior handoffs, including a 3rd source, restores the exact board and does not steal existing slots", () => {
  let together = 0,
    spaced = 0;
  for (const { workId: id } of editions)
    for (const { idea } of companionChoices(id)) {
      const p = startLineup(id);
      const source =
        relationshipsFor(p).find((r) => r.book !== id && r.book !== idea.book)
          ?.book ?? id;
      const stale = relationshipLayout(p, source)!.arcs;
      const receipt = useCompanion(p, idea.book)!;
      expect(receipt.length).toBeGreaterThan(0);
      const key = planKey(p);
      const saved = companionLinks(p);
      expect(saved.size).toBe(3);
      expect(addRelationship(p, source, stale)).toBeUndefined();
      const { arcs } = relationshipLayout(p, source)!;
      expect(addRelationship(p, source, arcs)).toBeDefined();
      if (arcs.length === 1) together++;
      else spaced++;
      expect(companionLinks(p)).toEqual(saved);
      expect(validWeaves(p.units)).toBe(true);
      expect(receipt.every((r) => r.unit.bridge === r.bridge)).toBe(true);
      expect(addRelationship(p, source, arcs)).toBeUndefined();
      removeRelationship(p, source);
      expect(planKey(p)).toBe(key);
    }
  expect([spaced, together]).toEqual([78, 9]);
});
it("respects genre, preserves user notes and appended arcs and passes the same relationship rule to continuation", () => {
  const p = startLineup(main);
  const cross = editions.find((b) => b.genre === "历史权谋")!.workId;
  expect(relationshipLayout(p, cross)).toBeUndefined();
  const { arcs, e } = relationshipLayout(p, main)!;
  addRelationship(p, main, arcs);
  p.units[0]!.note = "留住母亲的围裙";
  removeRelationship(p, main);
  expect(p.units[0]!.note).toBe("留住母亲的围裙");
  const v = make(),
    longer = startLineup(main);
  placeEpisode(longer, main, e.to);
  const last = longer.units.at(-1)!;
  removeRelationship(longer, main);
  expect(longer.units.at(-1)).toBe(last);
  expect(continuationJob(v, longer, false)!.prompt).toContain("同一对人物");
  const used = startLineup(main);
  for (const u of used.units) u.onlyMove = true;
  expect(relationshipLayout(used, main)?.arcs).toEqual([]);
  expect(addRelationship(used, main, [])).toBeUndefined();
});
it("returns the change actually played mid-arc, not the later recap, and never invents an omitted opening", () => {
  const p = startLineup(main);
  const { arcs } = relationshipLayout(p, main)!;
  addRelationship(p, main, arcs);
  const rows: ChapterBatch[] = arcs.flatMap((arc, i) =>
    [1, 2, 3].map((part) => ({
      arc,
      part,
      closes: part === 3,
      model: "test",
      chapters: [
        {
          n: i * 3 + part,
          action: "动作" + part,
          result: "结果" + part,
          hook: "未发生"
        }
      ],
      ledger: { ties: "已改口" + part, assets: "零", owed: "无", next: "无" }
    }))
  );
  const pace = () => ({ ...chapterPace(p, arcs[1]!), rounds: 3 });
  const last = arcs[2]!;
  const receipt = threadReceipt(p, rows, last, pace)!;
  expect(receipt.turn).toMatchObject({ n: 5, ties: "已改口2" });
  expect(JSON.stringify(receipt)).not.toContain("未发生");
  expect(threadReceipt(p, rows.slice(3), last, pace)).toBeUndefined();
});

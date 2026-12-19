import { expect, it } from "vitest";
import { playbooks } from "./fusionPlaybooks";
import {
  startLineup,
  editions,
  moveUnit,
  outline,
  proof,
  addUnit,
  maxUnits,
  type Lineup
} from "./fusionLineup";
import { pairSource, placePair, bridgeLabel } from "./fusionRuns";
import {
  pairFor,
  pairMove,
  pairPositions,
  removePair,
  validPairs
} from "./fusionPairs";
import { lineupPrompt, lineupSeed } from "./fusionLineupDraft";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import { chapterJob, chapterBasis, type ChapterBook } from "./fusionChapters";
import { continuationJob, continueLineup, planKey } from "./fusionContinuation";

const lead = editions.find((e) => e.title.startsWith("重生：回到1983"))!;
const support = editions.find((e) => e.title.startsWith("八零猎户"))!;
const book = support.workId;
const row = playbooks[book]!.pairs.find((r) => r[0] === 157 && r[1] === 159)!;
const move = pairMove(book, row, 1);
const plan = () => startLineup(lead.workId);
const action = (i: number) => ({
  n: i + 1,
  setup: "守在河边",
  scene: Array.from({ length: 14 }, (_, j) =>
    String.fromCharCode(0x6400 + i * 14 + j)
  ).join(""),
  payoff: "挣得取水资格" + i
});
function version(p: Lineup): ChapterBook {
  return {
    plan: p,
    story: {
      title: "学徒",
      anchors: [],
      synopsis: "村里打井",
      hook: "开荒",
      next: "量一量河宽",
      units: p.units.map((_, i) => action(i))
    },
    start: 1,
    tracks: []
  };
}
const load = (d: unknown) => readCheckpoint(JSON.stringify(d), "offline");
it("has one editorial pair per real core dependency, with two distinct reviewed endpoints in the right edition", () => {
  const labels = new Set<string>(),
    anchors = new Set<string>();
  let count = 0;
  for (const e of editions) {
    const id = e.workId,
      p = playbooks[id]!;
    const core = Object.entries(p.path!).flatMap(([to, v]) =>
      v.extra ? [] : (v.uses ?? []).map((from) => `${from}:${to}`)
    );
    expect(p.pairs.map(([f, t]) => `${f}:${t}`).sort()).toEqual(core.sort());
    for (const r of p.pairs) {
      count++;
      labels.add(r[2]);
      expect(r[0]).toBeLessThan(r[1]);
      for (const part of [1, 2] as const) {
        const b = pairMove(id, r, part),
          src = pairSource(b)!;
        expect(src.workId).toBe(id);
        expect(src.origin?.automatic).toBeFalsy();
        expect(src.origin?.chapterIndex).toBe(r[part - 1]);
        expect(bridgeLabel(b)).toContain(src.chapter.split(" ")[0]);
        expect(b.move).not.toContain(src.quote);
        expect(b.move).not.toContain(e.title);
        anchors.add(src.id);
      }
    }
  }
  expect([editions.length, count, labels.size, anchors.size]).toEqual([
    45, 290, 290, 389
  ]);
});
it("keeps source evidence local and ties two new arcs together across intervening moves, never inventing a dependency", () => {
  const p = plan(),
    n = p.units.length;
  const a = placePair(p, book, row)!;
  expect(placePair(p, book, row)).toBeUndefined();
  expect(p.units.length).toBe(n + 2);
  expect(moveUnit(p, a, n + 1)).toBe(false);
  expect(moveUnit(p, a, n - 1)).toBe(true);
  expect(pairPositions(p.units, move)).toEqual([n - 1, n + 1]);
  const steps = outline(p);
  expect(steps[n - 1]).toMatchObject({
    nextArc: n + 2,
    bridge: row[3],
    uses: [],
    standalone: true
  });
  expect(steps[n + 1]).toMatchObject({
    priorArc: n,
    bridge: row[4],
    uses: [],
    standalone: true
  });
  const prompt = lineupPrompt(p, false),
    seed = lineupSeed(p, false)!;
  for (const i of [1, 2] as const) {
    const b = pairMove(book, row, i),
      src = pairSource(b)!;
    expect(
      proof(p).some(
        (k) =>
          "entry" in k.clip.page.book && k.clip.page.book.entry?.id === src.id
      )
    ).toBe(true);
    for (const text of [prompt, seed.elements]) {
      expect(text).toContain(b.move);
      expect(text).not.toContain(src.quote);
      expect(text).not.toContain(src.title);
      expect(text).not.toContain(book);
    }
  }
  expect(seed.elements).toContain(`接住第${n}段`);
  expect(removePair(p, move)).toBe(true);
  expect(p).toEqual(plan());
});
it("assigns both moves atomically, preserves existing beats, and refuses to overwrite any chosen move", () => {
  const p = plan();
  p.units[0]!.note = "用夜班";
  const previous = structuredClone(p);
  expect(placePair(p, book, row, [2, 0])).toBeUndefined();
  expect(placePair(p, book, row, [0, 3])).toBe(p.units[0]!.id);
  expect(
    placePair(p, book, playbooks[book]!.pairs[0]!, [1, 3])
  ).toBeUndefined();
  expect(p.units[1]!.bridge).toBeUndefined();
  expect(outline(p).map((x) => x.uses)).toEqual(
    outline(previous).map((x) => x.uses)
  );
  expect(addUnit(p, 3, lead, 17, true)).toBeUndefined();
  expect(addUnit(p, 0, lead, 17, false, true)).toBeUndefined();
  expect(moveUnit(p, p.units[3]!.id, 0)).toBe(false);
  expect(load(checkpoint(version(p))).plan).toEqual(p);
  expect(removePair(p, p.units[3]!.bridge!)).toBe(true);
  expect(p).toEqual(previous);
  p.units[0]!.bridge = { book, to: 2, move: "之前选的单场" };
  expect(placePair(p, book, row, [0, 1])).toBeUndefined();
  expect(p.units[0]!.bridge.move).toBe("之前选的单场");
  expect(p.units[1]!.bridge).toBeUndefined();
});
it("supports two real prerequisites of the same scene independently, without guessing or partially appending", () => {
  const [id, profile] = Object.entries(playbooks).find(
    ([, b]) => new Set(b.pairs.map((r) => r[1])).size < b.pairs.length
  )!;
  const x = profile.pairs.find((r) =>
      profile.pairs.some((t) => t[1] === r[1] && t[0] !== r[0])
    )!,
    y = profile.pairs.find((t) => t[1] === x[1] && t[0] !== x[0])!;
  const p = plan();
  placePair(p, id, x, [0, 2]);
  placePair(p, id, y, [1, 3]);
  expect(validPairs(p.units)).toBe(true);
  expect(
    outline(p)
      .slice(2, 4)
      .map((t) => t.priorArc)
  ).toEqual([1, 2]);
  expect(removePair(p, p.units[0]!.bridge!)).toBe(true);
  expect(outline(p)[3]!.priorArc).toBe(2);
  while (p.units.length < maxUnits - 1)
    addUnit(p, p.units.length - 1, lead, p.units.length + 1);
  expect(placePair(p, book, row)).toBeUndefined();
  expect(p.units.length).toBe(maxUnits - 1);
  expect(pairFor({ ...move, book: "__proto__" })).toBeUndefined();
});
it("rejects orphaned, altered, reversed, downgraded or wrong-edition linked files while leaving old plain files portable", () => {
  const p = plan();
  const legacy = checkpoint(version(p));
  expect(legacy.version).toBe(1);
  expect(load({ ...legacy, shelf: "1.6.0" }).plan).toEqual(p);
  placePair(p, book, row);
  const saved = checkpoint(version(p));
  expect(saved.version).toBe(2);
  const reopened = load(saved);
  expect(planKey(reopened.plan)).toEqual(planKey(p));
  expect(checkpoint(reopened).story).toEqual(saved.story);
  expect(() => load({ ...saved, version: 1 })).toThrow();
  expect(() => load({ ...saved, shelf: "1.6.0" })).toThrow();
  for (const change of [
    "orphan",
    "reverse",
    "repeat",
    "entry",
    "edition",
    "claim",
    "type"
  ]) {
    const d = structuredClone(saved),
      units = d.plan.units,
      first = units.at(-2)!,
      last = units.at(-1)!;
    if (change === "orphan") delete first.bridge;
    if (change === "reverse") units.splice(-2, 2, last, first);
    if (change === "repeat") Object.assign(last, first);
    if (change === "entry") first.entry = lead.id;
    if (change === "edition") last.bridge!.book = lead.workId;
    if (change === "claim") last.bridge!.move += "另送一辆车";
    if (change === "type") delete first.onlyMove;
    expect(() => load(d)).toThrow();
  }
});
it("continues only a matching prefix, preserving its story and showing the correct pair in the new version", () => {
  const p = plan(),
    v = version(plan()),
    n = p.units.length;
  placePair(p, book, row);
  const job = continuationJob(v, p, false)!;
  expect(job.count).toBe(2);
  expect(job.prompt).toContain(row[4]);
  expect(job.prompt).not.toContain(support.title);
  const result = continueLineup(
    JSON.stringify({
      genre: lead.genre,
      units: [action(n), action(n + 1)],
      next: "请来村里的老人"
    }),
    v,
    p,
    "offline"
  );
  if ("error" in result) throw Error(result.error);
  expect(result.story.units.slice(0, n)).toEqual(v.story.units);
  expect(outline(result.plan).at(-1)?.priorArc).toBe(n + 1);
  expect(v.story.units.length).toBe(n);
  p.units[0]!.note = "换个开头";
  expect(continuationJob(v, p, false)).toBeUndefined();
});
it("uses the last actual setup round and earlier ties, not the intervening arc or a fictional past balance", () => {
  const p = plan();
  placePair(p, book, row, [0, 2]);
  const v = version(p);
  expect(chapterJob(v, false)!.prompt).toContain(row[3]);
  const batches = [1, 1, 2].map((arc, i) => ({
    arc,
    part: i === 1 ? 2 : 1,
    closes: i > 0,
    chapters: [
      { n: i + 1, action: "请人", result: `试穿${i}`, hook: "明天再来" }
    ],
    ledger: {
      assets: "",
      owed: `欠款${i}`,
      ties: `认师父${i}`,
      next: "明天再来"
    },
    model: "offline"
  }));
  v.tracks = [{ basis: chapterBasis(v.story), start: 1, batches }];
  const job = chapterJob(v, false)!;
  expect(job.arc).toBe(3);
  const data = JSON.parse(job.prompt.split("\n").at(-1)!);
  expect(data.method.priorArc).toBe(1);
  expect(data.reference).toContainEqual(
    expect.objectContaining({
      arc: 1,
      actual: "试穿1",
      ties: "认师父1",
      owed: "欠款1",
      choice: action(0).scene
    })
  );
  expect(job.prompt).toContain(row[4]);
  expect(job.prompt).not.toContain(support.title);
});
it("carries the earlier choice even for default growth without ever claiming skipped chapters were written", () => {
  let edges = 0,
    targets = 0;
  for (const e of editions) {
    const p = startLineup(e.workId),
      v = version(p);
    for (const step of outline(p)) {
      if (!step.uses.length) continue;
      targets++;
      v.start = step.n;
      const data = JSON.parse(chapterJob(v, false)!.prompt.split("\n").at(-1)!);
      for (const n of step.uses) {
        edges++;
        expect(data.reference).toContainEqual({
          arc: n,
          choice: action(n - 1).scene,
          earned: action(n - 1).payoff
        });
      }
    }
  }
  expect([targets, edges]).toEqual([273, 290]);
});
it("picks up the latest edited ledger for a default growth link, without introducing a paired tactic", () => {
  const p = plan(),
    v = version(p),
    step = outline(p).find((x) => x.uses.length)!;
  const arc = step.uses[0]!;
  const batches = Array.from({ length: step.n - 1 }, (_, i) => ({
    arc: i + 1,
    part: 1,
    closes: true,
    chapters: [{ n: i + 1, action: "做活", result: "重新排班", hook: "量脚" }],
    ledger: {
      assets: "",
      owed: "已结清",
      ties: `第${i + 1}组肯顶班`,
      next: "请老同事"
    },
    model: "offline"
  }));
  v.tracks = [{ basis: chapterBasis(v.story), start: 1, batches }];
  const job = chapterJob(v, false)!;
  const data = JSON.parse(job.prompt.split("\n").at(-1)!);
  expect(data.method.priorArc).toBeUndefined();
  expect(data.method.bridge).toBeUndefined();
  expect(data.reference).toContainEqual(
    expect.objectContaining({
      arc,
      actual: "重新排班",
      ties: `第${arc}组肯顶班`,
      owed: "已结清"
    })
  );
});

import { expect, it } from "vitest";
import {
  editions,
  entriesFor,
  firstBoard,
  maxUnits,
  outline,
  startLineup,
  volumeLimit,
  type Lineup
} from "./fusionLineup";
import {
  chapterBasis,
  chapterJob,
  readBatch,
  trackFor,
  reviseRound,
  type ChapterBook,
  type ChapterJob
} from "./fusionChapters";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import {
  continuationJob,
  continueLineup,
  planKey,
  priorRounds,
  resumeBeforeEdit,
  throughVolume
} from "./fusionContinuation";
import { volumeMenu, volumePlan } from "./fusionVolumes";
import { routeFor, placeEpisode, placePair, pairSource } from "./fusionRuns";
import { episodesForBook } from "./fusionEpisodes";
import { playbooks } from "./fusionPlaybooks";
import { lineupSeed } from "./fusionLineupDraft";
import { readLineup, reviewLineup } from "./fusionLineupReview";
const book = (title: string) =>
  editions.find((e) => e.title.startsWith(title))!.workId;
const lead = book("重生：回到1983"),
  support = book("身怀武力");
// Synthetic distinct tokens for testing structural validation, never example stories.
const unique = (n: number) =>
  Array.from({ length: 14 }, (_, i) =>
    String.fromCharCode(0x4e00 + 14 * n + i)
  ).join("");
function version(id = lead, start = 1): ChapterBook {
  const plan = startLineup(id);
  return {
    plan,
    story: {
      title: "新书名",
      synopsis: "女工与女儿在矿区补鞋",
      hook: "第一笔工钱",
      next: "找一双合适的鞋",
      units: plan.units.map((_, i) => ({
        n: i + 1,
        setup: "小摊开张",
        scene: unique(i),
        payoff: "领到工具" + i
      }))
    },
    start,
    tracks: []
  };
}
function reply(job: ChapterJob) {
  return {
    arc: job.arc,
    genre: job.genre,
    chapters: Array.from({ length: job.count }, (_, i) => ({
      n: i + job.first,
      action: unique(i + job.first) + job.terms.join("，"),
      result: "当场结清工钱",
      hook: "鞋带还短一截"
    })),
    ledger: {
      assets: "余三元",
      ties: "女儿帮忙",
      owed: "欠邻居一双鞋",
      next: "寻找废布"
    }
  };
}
function advance(v: ChapterBook) {
  const job = chapterJob(v, false)!;
  const result = readBatch(JSON.stringify(reply(job)), job, v, "fixture");
  if (typeof result === "string" || result.absent.length)
    throw Error(JSON.stringify(result));
  const run = trackFor(v);
  if (run) run.batches.push(result);
  else
    v.tracks.push({
      basis: chapterBasis(v.story),
      start: v.start,
      batches: [result]
    });
  v.finishNow = false;
  return result;
}

const load = (v: unknown) => readCheckpoint(JSON.stringify(v), "local");

function grow(n: number) {
  return {
    n,
    setup: "租一间铺子",
    scene: unique(n + 150),
    payoff: "帮手上门" + n
  };
}
function payload(v: ChapterBook, p: Lineup) {
  return {
    genre: entriesFor(p.book)[0]!.genre,
    units: p.units
      .slice(v.plan.units.length)
      .map((_, i) => grow(v.plan.units.length + i + 1)),
    next: "门口来了一车散客" + p.units.length
  };
}
function append(v: ChapterBook, p: Lineup) {
  const out = continueLineup(JSON.stringify(payload(v, p)), v, p, "second");
  if ("error" in out) throw Error(out.error);
  return out;
}
function data(job: { prompt: string }) {
  return JSON.parse(job.prompt.split("\n").at(-1)!);
}
function fill(v: ChapterBook) {
  while (v.story.units.length < v.plan.units.length)
    v.story.units.push(grow(v.story.units.length + 1));
}

it("provides a genuine opening + consequence for all 45 books without borrowing an unselected world", () => {
  expect(editions.length).toBe(45);
  for (const { workId: id, title } of editions) {
    const v = version(id),
      menu = volumeMenu(v)!,
      d = volumePlan(v, menu)!;
    expect(menu.books.size).toBe(1);
    expect(menu.pairs).toHaveLength(290);
    expect(menu.episodes).toHaveLength(517);
    expect(menu.episodes.filter((o) => !o.e.thread)).toHaveLength(353);
    expect(d.tail.every((u) => u.onlyMove && u.bridge?.book === id)).toBe(true);
    expect(d.pair.row).toBe(playbooks[id]!.pairs.find((x) => x === d.pair.row));
    if (d.middle) {
      expect(d.middle.e.thread).toBeUndefined();
      expect(d.middle.used).toBe(false);
      expect(d.middle.score).toBeGreaterThanOrEqual(2);
      expect(
        d.middle.e.steps.some((s) =>
          [d.pair.row[0], d.pair.row[1]].includes(s.n)
        )
      ).toBe(false);
    }
    const job = continuationJob(v, d.plan, false)!,
      input = data(job);
    expect(input.volume).toBe(2);
    expect(input.previous).toEqual(v.story.units.slice(-5));
    expect(input.atEnd).toBe(false);
    expect(input.progress).toBeUndefined();
    expect(input.callback.actual).toBeUndefined();
    expect(input.units.map((u: { n: number }) => u.n)).toEqual(
      d.tail.map((_, i) => d.from + i)
    );
    expect(input.units.at(-1).uses).toEqual([d.until - 1, d.recall.n]);
    expect(input.units[0].nextArc).toBe(d.until);
    expect(input.units.at(-1).priorArc).toBe(d.from);
    for (const text of [
      title,
      id,
      pairSource(d.tail[0]!.bridge!)!.quote,
      ...(d.middle?.e.steps.map((s) => s.quote) ?? [])
    ])
      expect(job.prompt).not.toContain(text);
    const out = append(v, d.plan);
    expect(planKey(firstBoard(out.plan))).toBe(planKey(v.plan));
    expect(out.story.units.slice(0, d.from - 1)).toEqual(v.story.units);
  }
});
it("distinguishes single moves from sequences, and explicit choices from automatic matching", () => {
  const v = version(),
    unit = v.plan.units[0]!;
  const menu = volumeMenu(v)!,
    seq = menu.episodes.find((x) => x.book === lead && x.e.to === 158)!;
  const move = routeFor(lead).find((r) => r.to === 158)!.move!;
  unit.bridge = { book: lead, to: 158, move };
  const after = volumeMenu(v)!;
  expect(after.episodes.find((o) => o.key === seq.key)?.used).toBe(true);
  expect(volumePlan(v, after)!.middle?.key).not.toBe(seq.key);
  const alt = after.pairs.find((o) => o.book === support)!;
  const manual = volumePlan(v, after, {
    pair: alt.key,
    middle: seq.key,
    recall: 1
  })!;
  expect(manual.middle!.key).toBe(seq.key);
  expect(manual.pair.book).toBe(support);
  const next = volumeMenu(append(v, manual.plan))!;
  expect(next.books.has(support)).toBe(true);
  expect(next.pairs.some((o) => o.key === alt.key)).toBe(false);
  expect(next.episodes.some((o) => o.key === seq.key)).toBe(false);
  expect(volumePlan(v, menu, { middle: "" })!.tail.length).toBe(2);
  expect(volumePlan(v, menu, { middle: "bogus" })).toBeUndefined();
  expect(volumePlan(v, menu, { recall: v.story.units.length })).toBeUndefined();
});
it("does not force unrelated source examples into the middle on weak matches", () => {
  const v = version();
  const last = v.story.units.at(-1)!;
  last.scene = "家里一个人回来，自己想起来一件事";
  last.payoff = "怎么让他自己系上鞋带";
  v.story.next = "明天在家里试一次";
  const cross = editions.find(
    (b) => b.genre !== entriesFor(lead)[0]!.genre
  )!.workId;
  expect(
    placeEpisode(v.plan, cross, episodesForBook(cross)[0]!.to, 0)
  ).toBeTruthy();
  const menu = volumeMenu(v)!;
  expect(menu.books.has(cross)).toBe(true);
  expect(menu.preferred.has(cross)).toBe(false);
  const pick = volumePlan(v, menu)!;
  expect(pick.pair.book).toBe(lead);
  expect(pick.middle).toBeUndefined();
  const other = menu.pairs.find((o) => o.book === cross)!;
  expect(volumePlan(v, menu, { pair: other.key })!.pair.book).toBe(cross);
  const used = { ...menu, pairs: menu.pairs.filter((o) => o.book !== lead) };
  expect(volumePlan(v, used)).toBeUndefined();
  expect(volumePlan(v, used, { pair: other.key })).toBeDefined();
});
it("extends a full board twice and keeps the current track, locks, and truth about unfinished arcs", () => {
  const v = version();
  expect(
    placePair(v.plan, support, playbooks[support]!.pairs[0]!)
  ).toBeTruthy();
  fill(v);
  expect(v.plan.units.length).toBe(maxUnits);
  v.plan.settings[2]!.value = "迟到三十年的系统";
  v.plan.settings[2]!.locked = true;
  v.plan.keep = "学徒作业";
  v.story.units[0]!.scene += "迟到三十年的系统交回学徒作业";
  v.finishNow = true;
  const done = advance(v);
  advance(v);
  const m = volumeMenu(v)!,
    p = volumePlan(v, m, { middle: m.episodes[0]!.key, recall: 1 })!.plan;
  const input = data(continuationJob(v, p, true)!);
  expect(input.atEnd).toBe(false);
  expect(input.progress.arc).toBe(2);
  expect(input.callback.actual.ledger).toEqual(done.ledger);
  expect(input.locks[0].value).toBe(v.plan.settings[2]!.value);
  expect(input.keep).toContain("学徒作业");
  const two = append(v, p);
  expect(two.plan.units.length).toBe(19);
  expect(checkpoint(two).batches).toEqual(checkpoint(v).batches);
  expect(trackFor(two)!.batches[0]!.model).toBe("fixture");
  const m2 = volumeMenu(two)!;
  const three = append(
    two,
    volumePlan(two, m2, { middle: m2.episodes[0]!.key })!.plan
  );
  expect(three.plan.units.length).toBe(22);
  const back = throughVolume(three, 1, "edit");
  if ("error" in back) throw Error(back.error);
  expect(checkpoint(back)).toEqual(checkpoint(load(checkpoint(v))));
  expect(three.plan.volumes).toHaveLength(2);
  expect(throughVolume(three, 3, "edit")).toHaveProperty("error");
});
it("continues at 16 after five beats, carries the last real ledger and never invents a skipped callback", () => {
  const v = version();
  const e = episodesForBook(support).find((e) => e.steps.length === 5)!;
  expect(placeEpisode(v.plan, support, e.to)).toBeTruthy();
  fill(v);
  v.start = v.plan.units.length;
  for (let i = 0; i < 5; i++) advance(v);
  expect(checkpoint(v).version).toBe(3);
  const menu = volumeMenu(v)!;
  const d = volumePlan(v, menu, {
    pair: menu.pairs.find((p) => p.book === lead)!.key,
    middle: "",
    recall: 1
  })!;
  const input = data(continuationJob(v, d.plan, false)!);
  expect(input.atEnd).toBe(true);
  expect(input.progress.ending.n).toBe(15);
  expect(input.callback.actual).toBeUndefined();
  const two = append(v, d.plan);
  expect(checkpoint(two).version).toBe(4);
  const job = chapterJob(two, false)!;
  expect(job.first).toBe(16);
  expect(data(job).previousEnding).toEqual(input.progress.ending);
  expect(data(job).carry).toEqual(input.progress.ledger);
  expect(data(job).previousHook).toBe(v.story.next);
  const paid = advance(two),
    closing = data(chapterJob(two, true)!);
  expect(closing.returnFrom).toBe(1);
  expect(
    closing.reference.find((s: { arc: number }) => s.arc === 1).actual
  ).toBeUndefined();
  expect(closing.reference[0].actual).toBe(paid.chapters.at(-1)!.result);
  advance(two);
  expect(chapterJob(two, false)).toBeUndefined();
  const reopened = load(checkpoint(two));
  expect(checkpoint(reopened)).toEqual(checkpoint(two));
  const early = trackFor(two)!.batches[4]!,
    draft = structuredClone(early);
  draft.ledger.assets = "只剩一双";
  const revised = reviseRound(two, early, draft, "hand");
  if (typeof revised === "string" || "absent" in revised) throw Error();
  const branch = throughVolume(revised, 1, "hand");
  if ("error" in branch) throw Error();
  expect(volumeMenu(branch)!.actual!.ledger.assets).toBe("只剩一双");
  expect(volumeMenu(two)!.actual!.ledger.assets).toBe("余三元");
});
it("replays only unchanged arcs when the author edits the rest of a volume", () => {
  const v = version();
  v.finishNow = true;
  advance(v);
  advance(v);
  const two = append(v, volumePlan(v, volumeMenu(v))!.plan);
  two.story.units.at(-1)!.scene += "外县发来订单";
  expect(trackFor(two)).toBeUndefined();
  expect(priorRounds(two)).toHaveLength(2);
  const fork = resumeBeforeEdit(two, "hand");
  if ("error" in fork) throw Error();
  expect(checkpoint(fork).batches).toEqual(checkpoint(v).batches);
  two.story.units[1]!.setup += "借钱";
  expect(priorRounds(two)).toHaveLength(1);
  two.story.units[0]!.setup += "失物";
  expect(priorRounds(two)).toBeUndefined();
  expect(resumeBeforeEdit(two, "hand")).toHaveProperty("error");
});
it("rejects rewritten prefixes, invented coordinates, repeated arcs and unsafe version downgrades", () => {
  const v = version(),
    m = volumeMenu(v)!,
    p = volumePlan(v, m, { middle: m.episodes[0]!.key })!.plan;
  const base = payload(v, p);
  const send = (o: unknown) =>
    continueLineup(JSON.stringify(o), v, p, "second");
  for (const change of [
    { genre: "changed" },
    { units: base.units.slice(1) },
    { units: [...base.units].reverse() },
    { units: [...v.story.units, ...base.units] },
    { next: "" },
    { units: base.units.map((u) => ({ ...u, scene: base.units[0]!.scene })) },
    { next: pairSource(p.units.at(-1)!.bridge!)!.quote }
  ])
    expect(send({ ...base, ...change })).toHaveProperty("error");
  expect(continuationJob(v, { ...p, direction: "魔法" }, true)).toBeUndefined();
  expect(
    continuationJob(
      v,
      { ...p, volumes: [{ ...p.volumes![0]!, hook: "换开头" }] },
      true
    )
  ).toBeUndefined();
  const file = checkpoint(append(v, p));
  for (const version of [1, 2, 3])
    expect(() => load({ ...file, version })).toThrow();
  for (const damage of [
    { from: 3 },
    { from: 2.5 },
    { recall: 0 },
    { recall: v.story.units.length },
    { hook: "" },
    { hook: "x".repeat(301) }
  ])
    expect(() =>
      load({
        ...file,
        plan: { ...file.plan, volumes: [{ ...p.volumes![0], ...damage }] }
      })
    ).toThrow();
  for (const change of [
    { mode: "A" },
    { note: "trick" },
    { onlyMove: false },
    { bridge: p.units.at(-2)!.bridge },
    { entry: "missing" }
  ]) {
    const bad = structuredClone(file);
    Object.assign(bad.plan.units.at(-1)!, change);
    expect(() => load(bad)).toThrow();
  }
  expect(() => load({ ...file, shelf: "1.7.0" })).toThrow();
  expect(() => load({ ...file, story: [] })).toThrow();
});
it("keeps the 20k model guard separate from long merged stories, across 25 volumes", () => {
  let v = version();
  for (let n = 2; n <= volumeLimit; n++) {
    const m = volumeMenu(v)!;
    const p = volumePlan(v, m, {
      pair: m.pairs[0]!.key,
      middle: m.episodes[0]!.key,
      recall: 1
    })!.plan;
    const answer = payload(v, p);
    answer.units.forEach((u) => {
      u.setup = "一起想办法".repeat(28);
      u.payoff = "吃了亏换个人帮忙".repeat(19);
    });
    const next = continueLineup(JSON.stringify(answer), v, p, "next");
    if ("error" in next) throw Error(n + next.error);
    v = next;
  }
  expect(volumeMenu(v)).toBeUndefined();
  expect(v.plan.units.length).toBe(14 + 24 * 3);
  const file = checkpoint(v);
  expect(JSON.stringify(file.story).length).toBeGreaterThan(20000);
  expect(readLineup(JSON.stringify(file.story), v.plan)).toHaveProperty(
    "error"
  );
  expect(checkpoint(load(file))).toEqual(file);
  const review = reviewLineup(v.plan, v.story);
  expect(lineupSeed(v.plan, false, review)).toBeUndefined();
  const seed = lineupSeed(v.plan, false, review, "latest")!;
  expect(seed.arc).toContain(v.story.units[0]!.scene);
  expect(seed.arc).toContain(v.story.units.at(-1)!.scene);
  expect(seed.arc).not.toContain(v.story.units[1]!.scene);
  expect(seed.arc).toContain("仅第25卷");
  expect(outline(v.plan).at(-1)!.volume).toBe(25);
});

it("reuses the chosen thread in a distant volume from actual chapters only", () => {
  const v = version();
  const e = episodesForBook(lead).find((e) => e.thread)!;
  expect(placeEpisode(v.plan, lead, e.to, 0)).toBeDefined();
  const first = advance(v);
  expect(volumeMenu(v)!.recalls.find((r) => r.n === 1)!.thread).toBeUndefined();
  for (let i = 1; i < e.steps.length; i++) advance(v);
  const m = volumeMenu(v)!;
  const other = m.episodes.find((o) => o.book === support && o.e.thread)!;
  const d = volumePlan(v, m, { middle: other.key, recall: 1 })!;
  const history = d.recall.thread!;
  expect(history.opening.action).toBe(first.chapters.at(-1)!.action);
  const input = data(continuationJob(v, d.plan, true)!);
  expect(input.callback.actual.thread).toEqual(history);
  expect(input.units[1].thread).toBe(other.e.thread);
  const two = append(v, d.plan);
  while (chapterJob(two, false)!.arc < d.until) advance(two);
  expect(data(chapterJob(two, false)!).threadHistory).toContainEqual(history);
  const saved = checkpoint(two);
  expect(() => load({ ...saved, shelf: "1.9.0" })).toThrow();
  expect(checkpoint(load(saved))).toEqual(saved);
});

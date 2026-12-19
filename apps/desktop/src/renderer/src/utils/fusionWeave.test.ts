import { expect, it } from "vitest";
import {
  editions,
  startLineup,
  outline,
  moveUnit,
  addUnit,
  copiesTrace,
  firstBoard
} from "./fusionLineup";
import {
  episodesForBook,
  episodeMove,
  placeWeave,
  spreadArcs,
  weaveAt,
  clearWeave,
  shiftWeave,
  validWeaves,
  threadReceipt,
  weaveTargets
} from "./fusionEpisodes";
import { lineupPrompt, lineupSeed } from "./fusionLineupDraft";
import { placeEpisode, placePair, chapterPace } from "./fusionRuns";
import { playbooks } from "./fusionPlaybooks";
import {
  chapterBasis,
  chapterJob,
  readBatch,
  trackFor,
  reviseRound,
  type ChapterBook
} from "./fusionChapters";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import {
  planKey,
  continuationJob,
  continueLineup,
  throughVolume
} from "./fusionContinuation";
import {
  companionChoices,
  companionLinks,
  previewCompanion,
  useCompanion,
  canUndoCompanion,
  undoCompanion
} from "./fusionCompanions";
import { volumeMenu, volumePlan } from "./fusionVolumes";
const source = (s: string) =>
  editions.find((b) => b.title.startsWith(s))!.workId;
const main = source("人在八零"),
  other = source("重生：回到1983"),
  court = source("大明：冒名");
const threads = (book: string) => episodesForBook(book).filter((e) => e.thread);
const a = threads(main)[0]!,
  b = threads(other)[0]!;
const tokens = (n: number) =>
  Array.from({ length: 12 }, (_, k) =>
    String.fromCharCode(0x5200 + 12 * n + k)
  ).join("");
const unit = (n: number) => ({
  n,
  setup: "想带家里人挣钱",
  scene: tokens(n),
  payoff: "挣回一份工钱" + n
});
function make(id = main, start = 1): ChapterBook {
  const plan = startLineup(id);
  placeWeave(plan, id, threads(id)[0]!.to);
  if (id === main) placeWeave(plan, other, b.to);
  return {
    plan,
    story: {
      title: "补锅摊",
      synopsis: "母女一起学手艺",
      hook: "旧锅漏水",
      units: plan.units.map((_, i) => unit(i + 1)),
      next: "接下一份活"
    },
    tracks: [],
    start
  };
}
const load = (p: unknown) => readCheckpoint(JSON.stringify(p), "local");
const data = (v: ChapterBook) =>
  JSON.parse(chapterJob(v, false)!.prompt.split("\n").at(-1)!);
function write(v: ChapterBook) {
  const job = chapterJob(v, false)!;
  const reply = {
    genre: job.genre,
    arc: job.arc,
    chapters: Array.from({ length: job.count }, (_, i) => ({
      n: job.first + i,
      action: tokens(job.first + i + 50),
      result: "攒足了买料钱" + (job.first + i),
      hook: "这个没发生的结局不能进回看"
    })),
    ledger: {
      assets: "还有零钱" + job.arc,
      ties: "学徒帮忙看摊" + job.arc,
      owed: "欠两根针" + job.arc,
      next: "明天的事没发生"
    }
  };
  const batch = readBatch(JSON.stringify(reply), job, v, "fixture");
  if (typeof batch === "string" || batch.absent.length)
    throw Error(JSON.stringify(batch));
  if (!trackFor(v))
    v.tracks.push({
      start: v.start,
      basis: chapterBasis(v.story),
      batches: []
    });
  trackFor(v)!.batches.push(batch);
  v.finishNow = false;
  v.more = false;
  return batch;
}
it("spreads every real source thread without changing the lead book, chapter counts or locks", () => {
  let count = 0;
  for (const book of editions)
    for (const e of threads(book.workId)) {
      const p = startLineup(book.workId),
        original = planKey(p);
      const pace = p.units.map((_, i) => chapterPace(p, i + 1));
      const targets = spreadArcs(p, e.steps.length);
      expect(targets[0]).toBe(1);
      expect(targets.at(-1)).toBe(p.units.length);
      expect(placeWeave(p, book.workId, e.to)).toBe(p.units[0]!.id);
      expect(placeEpisode(p, book.workId, e.to)).toBeUndefined();
      expect(validWeaves(p.units)).toBe(true);
      expect(p.units.map((_, i) => chapterPace(p, i + 1))).toEqual(pace);
      const all = outline(p).filter((x) => x.weave);
      expect(all.map((x) => x.bridge)).toEqual(e.steps.map((s) => s.act));
      expect(all.map((x) => x.n)).toEqual(targets);
      expect(all.filter((x) => x.turnTest).map((x) => x.turnTest)).toEqual([
        e.check
      ]);
      const text = lineupPrompt(p, false);
      expect(text).not.toContain(book.workId);
      for (const step of e.steps) {
        expect(text).not.toContain(step.quote);
        expect(copiesTrace(p, step.quote)).toBe(true);
      }
      clearWeave(p, p.units[0]!.bridge!);
      expect(planKey(p)).toBe(original);
      count++;
    }
  expect(count).toBe(164);
});
it("schedules multiple books without replacing others; supports a single-beat move and whole-card reorder", () => {
  const v = make(),
    p = v.plan,
    rows = p.units;
  expect(weaveAt(rows, 0)?.arcs).toEqual([1, 4, 7, 11, 14]);
  expect(weaveAt(rows, 1)?.arcs).toEqual([2, 8, 13]);
  expect(weaveAt(rows, 7)?.relay).toBe(7);
  expect(weaveAt(rows, 13)?.relay).toBe(13);
  expect(weaveTargets(rows, 3)).toEqual([3, 5, 6]);
  const original = planKey(p);
  const ids = rows.map((u) => u.id);
  expect(moveUnit(p, rows[3]!.id, 7)).toBe(false);
  expect(shiftWeave(p, 3, 8)).toBeUndefined();
  expect(shiftWeave(p, 3, 10)).toBeUndefined();
  expect(shiftWeave(p, 3, 2)).toBeUndefined();
  expect(placeWeave(p, main, a.to)).toBeUndefined();
  expect(addUnit(p, 0, rows[1]!.entry, 21, true)).toBeUndefined();
  expect(planKey(p)).toBe(original);
  expect(shiftWeave(p, 3, 5)).toBe(rows[4]!.id);
  expect(weaveAt(rows, 0)?.arcs[1]).toBe(5);
  expect(rows.map((u) => u.id)).toEqual(ids);
  expect(moveUnit(p, rows[4]!.id, 2)).toBe(true);
  expect(weaveAt(rows, 0)?.arcs[1]).toBe(3);
  expect(weaveAt(rows, 2)?.relay).toBe(2);
  clearWeave(p, rows[1]!.bridge!);
  expect(weaveAt(rows, 2)?.relay).toBeUndefined();
  expect(validWeaves(rows)).toBe(true);
  expect(rows.filter((u) => u.bridge)).toHaveLength(5);
});
it("does not steal pairs, single sequences or standalone arcs when space runs out", () => {
  const p = startLineup(main);
  placePair(p, main, playbooks[main]!.pairs[0]!, [0, 5]);
  placeEpisode(p, main, episodesForBook(main)[0]!.to, 1);
  placeEpisode(p, other, episodesForBook(other)[0]!.to);
  expect(placeWeave(p, main, a.to)).toBeDefined();
  expect(placeWeave(p, other, b.to)).toBeDefined();
  const before = planKey(p);
  expect(placeWeave(p, court, threads(court)[0]!.to)).toBeUndefined();
  expect(planKey(p)).toBe(before);
  expect(p.units[0]?.bridge?.pair?.part).toBe(1);
  expect(p.units[1]?.bridge?.weave).toBeUndefined();
  expect(p.units.at(-1)?.onlyMove).toBe(true);
});
it("carries actual actions, not plans or future beats, across a fork, a restart and two interleaved threads", () => {
  const v = make();
  v.plan.settings[2]!.locked = true;
  v.plan.settings[2]!.value = "迟到三十年的系统";
  const payload = JSON.parse(lineupPrompt(v.plan, false).split("\n").at(-1)!);
  expect(payload.locks[0].value).toBe("迟到三十年的系统");
  const seed = lineupSeed(v.plan, false)!;
  expect(seed.arc).toContain("#1→#4→#7→#11→#14");
  expect(seed.arc).toContain(b.steps[1]!.act);
  const first = write(v);
  const earlier = first.chapters.at(-1)!;
  expect(data(v).weave.actual[0].result).toBe(earlier.result);
  expect(data(v).weave.relay).toBe(1);
  const second = write(v);
  expect(data(v).weave).toBeUndefined();
  write(v);
  const saved = checkpoint(v);
  expect(saved.version).toBe(5);
  const copy = load(saved);
  expect(planKey(copy.plan)).toBe(planKey(v.plan));
  const req = data(copy);
  expect(req.weave.actual.map((r: { arc: number }) => r.arc)).toEqual([1, 2]);
  expect(req.method.bridge).toBe(a.steps[1]!.act);
  expect(req.weave.actual[1].n).toBe(second.chapters.at(-1)!.n);
  expect(JSON.stringify(req.weave)).not.toContain("不能进回看");
  expect(req.method.turnTest).toBeUndefined();
  expect(JSON.stringify(req)).not.toContain(a.steps.at(-1)!.act);
  const revised = structuredClone(first);
  revised.chapters.at(-1)!.result = "女儿只收了炭钱";
  const fork = reviseRound(v, first, revised, "test");
  if (typeof fork === "string" || "absent" in fork) throw Error("edit failed");
  expect(data(fork).weave.actual[0].result).toBe("女儿只收了炭钱");
  expect(data(v).weave.actual[0].result).toBe(earlier.result);
  copy.start = 4;
  expect(data(copy).weave.actual).toEqual([]);
  expect(data(copy).weave.skipped).toEqual([1, 2]);
  while (chapterJob(copy, false)) write(copy);
  expect(
    threadReceipt(copy.plan, trackFor(copy)!.batches, 14, chapterPace)
  ).toBeUndefined();
});
it("only cues the middle action once in a 27-round arc, even across a save, extra rounds or early finish", () => {
  const v = make(court, 9),
    e = threads(court)[0]!;
  delete v.plan.rhythm; // Legacy mid-arc cue must not move.
  expect(chapterJob(v, false)!.rounds).toBe(27);
  expect(data(v).weave.phase).toBe("before");
  expect(data(v).method.bridge).toBeUndefined();
  v.finishNow = true;
  expect(data(v).weave.phase).toBe("now");
  v.finishNow = false;
  let fired = 0;
  for (let j = 1; j <= 27; j++) {
    const req = data(v);
    if (req.method.bridge) {
      expect(j).toBe(14);
      expect(req.method.bridge).toBe(e.steps[3]!.act);
      fired++;
    }
    if (j === 27) v.more = true;
    write(v);
  }
  const copy = load(checkpoint(v));
  expect(fired).toBe(1);
  expect(data(copy).weave.phase).toBe("after");
  expect(data(copy).weave.played.n).toBe(
    trackFor(v)!.batches[13]!.chapters.at(-1)!.n
  );
  expect(data(copy).method.bridge).toBeUndefined();
  write(copy);
  copy.finishNow = true;
  write(copy);
  const next = data(copy);
  expect(next.weave.actual[0].played.n).toBe(
    trackFor(v)!.batches[13]!.chapters.at(-1)!.n
  );
  expect(next.weave.actual[0].n).toBe(
    trackFor(copy)!.batches[27]!.chapters.at(-1)!.n
  );
  expect(next.weave.skipped).toEqual([1, 4, 6]);
});
it("only cues the last act when closing, and allows volume callbacks only to a complete thread", () => {
  const v = make();
  while (chapterJob(v, false)!.arc < 13) write(v);
  v.more = true;
  expect(data(v).method.bridge).toBeUndefined();
  expect(data(v).method.turnTest).toBeUndefined();
  write(v);
  expect(data(v).method.bridge).toBe(b.steps.at(-1)!.act);
  expect(data(v).method.turnTest).toBe(b.check);
  write(v);
  const job = data(v);
  expect(job.weave.actual.map((r: { arc: number }) => r.arc)).toEqual([
    1, 4, 7, 11, 13
  ]);
  expect(job.weave.actual[3].played).toBeDefined();
  expect(job.weave.actual[3].n).toBeGreaterThan(job.weave.actual[3].played.n);
  write(v);
  const m = volumeMenu(v)!;
  expect(
    m.episodes.find((o) => o.book === main && o.e.to === a.to)
  ).toBeUndefined();
  const extra = volumePlan(v, m, { recall: 13, middle: "" })!;
  expect(extra.recall.thread?.ending.n).toBe(
    trackFor(v)!.batches.at(-2)!.chapters.at(-1)!.n
  );
  const q = continuationJob(v, extra.plan, false)!;
  expect(
    JSON.parse(q.prompt.split("\n").at(-1)!).callback.actual.thread.arc
  ).toBe(13);
  const response = continueLineup(
    JSON.stringify({
      genre: editions[0]!.genre,
      units: extra.tail.map((_, i) => unit(extra.from + i)),
      next: "第二次开门"
    }),
    v,
    extra.plan,
    "mock"
  );
  if ("error" in response) throw Error(response.error);
  expect(checkpoint(response).version).toBe(5);
  const copy = load(checkpoint(response));
  expect(planKey(firstBoard(copy.plan))).toBe(planKey(v.plan));
  const prior = throughVolume(copy, 1, "old");
  if ("error" in prior) throw Error(prior.error);
  expect(checkpoint(prior)).toEqual(checkpoint(load(checkpoint(v))));
});
it("keeps a saved round bound to its source even if a moved beat is still in order", () => {
  const v = make();
  for (let i = 0; i < 4; i++) write(v);
  const file = checkpoint(v);
  const copy = load(file);
  expect(shiftWeave(copy.plan, 3, 5)).toBeTruthy();
  expect(validWeaves(copy.plan.units)).toBe(true);
  expect(() => load({ ...file, plan: checkpoint(copy).plan })).toThrow();
  file.batches[3]!.beat = file.batches[0]!.beat!;
  expect(() => load(file)).toThrow();
});
it("rejects forged moves, partial threads, out-of-order cards, duplicate or mixed whole/partial forms, and older formats", () => {
  const v = make(),
    file = checkpoint(v);
  expect(checkpoint(load(file)).plan).toEqual(file.plan);
  for (const version of [1, 2, 3, 4, 6])
    expect(() => load({ ...file, version })).toThrow();
  expect(() => load({ ...file, shelf: "1.9.0" })).toThrow();
  for (const patch of [
    { move: "把书名放进输入" },
    { weave: 2 },
    { weave: null },
    { weave: 0 },
    { weave: 0.5 },
    { weave: 25 },
    { pair: { from: 1, part: 1 } },
    { episode: false },
    { weave: undefined }
  ]) {
    const x = structuredClone(file);
    Object.assign(x.plan.units[0]!.bridge!, patch);
    expect(() => load(x)).toThrow();
  }
  const duplicate = structuredClone(file);
  duplicate.plan.units[2]!.bridge = episodeMove(main, a);
  expect(() => load(duplicate)).toThrow();
  const missing = structuredClone(file);
  delete missing.plan.units[0]!.bridge;
  expect(() => load(missing)).toThrow();
  const reverse = structuredClone(file);
  const units = reverse.plan.units;
  [units[0], units[3]] = [units[3]!, units[0]!];
  expect(() => load(reverse)).toThrow();
  const old = make();
  clearWeave(old.plan, old.plan.units[0]!.bridge!);
  clearWeave(old.plan, old.plan.units[1]!.bridge!);
  placeEpisode(old.plan, main, a.to, 1);
  expect(checkpoint(load(checkpoint(old))).version).toBe(3);
});

it("previews every verified pairing without changing the author's board; only its three relevant hints enter the prompt", () => {
  let total = 0,
    cross = 0;
  for (const { workId: id, title, genre } of editions) {
    const choices = companionChoices(id);
    expect(choices.length).toBeGreaterThanOrEqual(1);
    expect(choices.length).toBe(playbooks[id]!.companions!.length);
    expect(new Set(choices.map((c) => c.idea.book)).size).toBe(choices.length);
    for (const { idea, lead, guest } of choices) {
      const side = editions.find((b) => b.workId === idea.book)!;
      expect(side.workId).not.toBe(id);
      expect(side.genre !== genre).toBe(!!idea.crossGenre);
      if (idea.crossGenre) {
        cross++;
        expect(genre).toBe("都市");
      }
      const p = startLineup(id),
        original = planKey(p);
      const draft = previewCompanion(p, idea.book)!;
      expect(planKey(p)).toBe(original);
      const changes = useCompanion(p, idea.book)!;
      expect(changes.length).toBe(lead.steps.length + guest.steps.length);
      expect(draft.middle?.from).toBe(draft.guest[idea.via - 1]);
      const rules = outline(p),
        first = rules[draft.guest[0]! - 1]!,
        last = rules[draft.lead.at(-1)! - 1]!;
      expect(first.weave?.relay).toBe(draft.lead[0]);
      expect(last.weave?.relay).toBe(draft.guest.at(-1));
      expect(
        rules.filter((r) => r.connection).map((r) => r.connection)
      ).toEqual([idea.first, idea.middle, idea.last]);
      const text = lineupPrompt(p, total % 2 === 0),
        seed = lineupSeed(p, false)!;
      expect(seed.genre).toBe(genre);
      for (const link of [idea.first, idea.middle, idea.last]) {
        expect(text).toContain(link);
        expect(seed.arc).toContain(link);
      }
      for (const raw of [
        title,
        id,
        side.title,
        idea.book,
        ...[...lead.steps, ...guest.steps].map((s) => s.quote)
      ]) {
        expect(text).not.toContain(raw);
        expect(seed.arc).not.toContain(raw);
      }
      expect(useCompanion(p, idea.book)).toBeUndefined();
      expect(undoCompanion(p, changes)).toBe(true);
      expect(planKey(p)).toBe(original);
      total++;
    }
  }
  expect([total, cross]).toEqual([87, 1]);
});
it("respects moved bookends and notes, avoids occupied cards, and never undoes a later re-add", () => {
  const { idea, lead, guest } = companionChoices(main)[0]!;
  const p = startLineup(main);
  placeWeave(p, main, lead.to);
  expect(shiftWeave(p, 13, 12)).toBe(12);
  expect(shiftWeave(p, 0, 2)).toBe(2);
  const before = planKey(p);
  const draft = previewCompanion(p, idea.book)!;
  expect(draft.leadPresent).toBe(true);
  expect(draft.guest[0]).toBe(3);
  expect(draft.guest.at(-1)).toBe(11);
  const changes = useCompanion(p, idea.book)!;
  expect(changes.length).toBe(guest.steps.length);
  expect(undoCompanion(p, changes)).toBe(true);
  expect(planKey(p)).toBe(before);
  const next = useCompanion(p, idea.book)!;
  expect(canUndoCompanion(p, changes)).toBe(false);
  expect(undoCompanion(p, changes)).toBe(false);
  next[0]!.unit.note = "别拿孩子的学费";
  expect(undoCompanion(p, next)).toBe(true);
  expect(p.units[2]!.note).toBe("别拿孩子的学费");
});
it("leaves a busy board untouched and drops link hints when the sequence or other edition changes", () => {
  const { idea, lead } = companionChoices(main)[0]!;
  const p = startLineup(main);
  p.units.length = lead.steps.length + 1;
  const before = planKey(p);
  expect(useCompanion(p, idea.book)).toBeUndefined();
  expect(planKey(p)).toBe(before);
  const full = startLineup(main);
  placeEpisode(full, main, lead.to, 0);
  expect(previewCompanion(full, idea.book)).toBeUndefined();
  expect(companionLinks(full).size).toBe(0);
  const plan = startLineup(main);
  useCompanion(plan, idea.book);
  expect(moveUnit(plan, 1, 1)).toBe(true);
  expect(companionLinks(plan).size).toBe(0);
  expect(lineupPrompt(plan, false)).not.toContain(idea.last);
  expect(moveUnit(plan, 1, 0)).toBe(true);
  expect(companionLinks(plan).size).toBe(3);
  clearWeave(plan, plan.units[1]!.bridge!);
  placeWeave(plan, other, threads(other)[0]!.to);
  expect(companionLinks(plan).size).toBe(0);
  expect(useCompanion(plan, main)).toBeUndefined();
});
it("links only at the current cue after a real handoff, never on a skipped start or after a new version", () => {
  const v = make();
  v.plan = startLineup(main);
  const { idea } = companionChoices(main)[0]!;
  useCompanion(v.plan, idea.book);
  expect(data(v).method.connection).toBeUndefined();
  while (chapterJob(v, false)!.arc === 1) write(v);
  const copy = load(checkpoint(v));
  expect(data(copy).method.connection).toBe(idea.first);
  expect(data(copy).weave.actual[0].result).toBe(
    trackFor(copy)!.batches.at(-1)!.chapters.at(-1)!.result
  );
  expect(data({ ...copy, start: 2 }).method.connection).toBeUndefined();
  expect(data({ ...copy, start: 14 }).method.connection).toBeUndefined();
  let lastCue = 0;
  while (chapterJob(copy, false)) {
    const step = data(copy);
    if (step.method.connection === idea.last) {
      expect(step.arc).toBe(14);
      expect(step.weave.phase).toBe("now");
      lastCue++;
    }
    write(copy);
  }
  expect(lastCue).toBe(1);
  expect(JSON.stringify(checkpoint(copy))).not.toContain(idea.first);
});

it("fires a moved mid-arc cue exactly once in a compact growth arc and refuses a legacy reader downgrade", () => {
  const v = make(court, 9);
  const actions = [
    "裴六把一张空白差票递给码头脚夫",
    "班头把自家侄子的名字从名册上划了",
    "四名脚夫当堂轮流签押只领一天的工钱"
  ];
  const row = v.story.units[8]!;
  row.scene = actions.join("→");
  row.payoff = "渡口有了四个轮班的脚夫";
  const saved = checkpoint(v);
  expect(saved.version).toBe(6);
  expect(() => load({ ...saved, version: 5 })).toThrow();
  expect(lineupPrompt(v.plan, false)).toContain('"n":9,"count":3,"bridgeAt":2');
  expect(chapterJob(v, false)?.choice?.action).toBeUndefined();
  const copy = load({
    ...saved,
    story: {
      ...saved.story,
      landings: [
        { n: 9, kind: "bridge", action: actions[1], result: row.payoff }
      ]
    }
  });
  expect(chapterJob(copy, false)).toMatchObject({
    choice: { action: actions[0] },
    count: 5,
    rounds: 3
  });
  expect(data(copy).weave.phase).toBe("before");
  expect(data(copy).method.bridge).toBeUndefined();
  write(copy);
  const mid = load(checkpoint(copy));
  expect(data(mid).method.bridge).toBe(actions[1]);
  expect(data(mid).weave.phase).toBe("now");
  expect(data(mid).goal.payoff).toBeUndefined();
  const played = write(mid);
  const end = load(checkpoint(mid));
  expect(data(end).weave).toMatchObject({
    phase: "after",
    played: { n: 10, result: played.chapters.at(-1)!.result }
  });
  expect(data(end).method.bridge).toBeUndefined();
  expect(data(end).goal.scene).toBe(actions[2]);
  write(end);
  expect(chapterJob(load(checkpoint(end)), true)).toMatchObject({
    arc: 10,
    first: 16
  });
  const invalid = checkpoint(end);
  invalid.batches[1]!.beat = invalid.batches[0]!.beat!;
  expect(() => load(invalid)).toThrow();
});

import { expect, it } from "vitest";
import {
  editions,
  insetFor,
  insetsFor,
  addUnit,
  entriesFor,
  moveUnit,
  startLineup,
  outline,
  proof,
  unitTitle,
  maxUnits,
  copiesTrace
} from "./fusionLineup";
import { episodeTerms, sourceRoute } from "./fusionCases";
import {
  chapterPace,
  batchPace,
  insertInset,
  undoInset,
  placeEpisode,
  placePair,
  appendedAt,
  bridgeLabel
} from "./fusionRuns";
import { rewriteJob } from "./fusionRewrite";
import { reviewLineup } from "./fusionLineupReview";
import { playbooks } from "./fusionPlaybooks";
import {
  episodeFor,
  episodesForBook,
  episodeAt,
  placeWeave
} from "./fusionEpisodes";
import {
  chapterBasis,
  chapterJob,
  readBatch,
  reviseRound,
  trackFor,
  type ChapterBook,
  type ChapterJob
} from "./fusionChapters";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import { continuationJob, continueLineup, planKey } from "./fusionContinuation";
import { lineupPrompt, lineupSeed } from "./fusionLineupDraft";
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
const e = episodesForBook(support)[0]!;
const attached = () => {
  const v = version();
  placeEpisode(v.plan, support, e.to, 0);
  return v;
};
const priorityGenres = ["年代文", "历史权谋", "古风言情"];
const fromGap = (e: { since: string }) =>
  ["1.13.0", "1.14.0", "1.15.0", "1.16.0", "1.17.0"].includes(e.since);
it("binds each step to the local source but sends only a new writing technique", () => {
  const checks = new Set<string>();
  let added = 0,
    newSteps = 0,
    expanded = 0;
  let groups = 0,
    steps = 0;
  for (const { workId: id, title } of editions) {
    const items = episodesForBook(id),
      route = sourceRoute(id)!;
    const original = 1 + route.traces.filter((t) => t.steps.length >= 3).length;
    const sequences = items.filter((e) => !e.thread && !fromGap(e));
    expect(sequences.length).toBe(Math.max(3, original));
    if (sequences.length > original) expanded++;
    const cited = new Set(
      [...items[0]!.steps, ...route.traces.flatMap((t) => t.steps)].map(
        (s) => s.n
      )
    );
    expect(new Set(items.map((e) => e.to)).size).toBe(items.length);
    expect(startLineup(id).units.some((u) => u.bridge?.episode)).toBe(false);
    for (const [idx, ep] of items.entries()) {
      expect(ep.check).toMatch(/？$/u);
      checks.add(ep.check);
      if (ep.thread) {
        expect(idx).toBeGreaterThanOrEqual(
          items.filter((e) => !e.thread).length
        );
        expect(ep.since).toBe(
          ep.people ? "1.12.0" : ep.focus ? "1.11.0" : "1.10.0"
        );
        expect(ep.steps.some((s) => s.skipped > 0)).toBe(true);
      } else if (idx < sequences.length) {
        expect(ep.since).toBe(idx < original ? "1.8.0" : "1.9.0");
      } else expect(fromGap(ep)).toBe(true);
      if (idx >= original) {
        if (ep.since === "1.9.0") added++;
        for (const { n } of ep.steps) {
          expect(cited.has(n)).toBe(false);
          cited.add(n);
          if (ep.since === "1.9.0") newSteps++;
        }
      }
      const p = startLineup(id === lead ? support : lead),
        n = p.units.length;
      expect(placeEpisode(p, id, ep.to)).toBeDefined();
      const u = p.units[n]!,
        b = u.bridge!;
      expect(unitTitle(p, u)).toBe(ep.label);
      expect(episodeFor(b)).toBe(ep);
      expect(ep.steps.length).toBeGreaterThanOrEqual(3);
      expect(ep.steps.length).toBeLessThanOrEqual(6);
      expect(chapterPace(p, n + 1)).toEqual({
        rounds: ep.steps.length,
        count: 3
      });
      const text = [lineupPrompt(p, false), lineupSeed(p, true)!.arc];
      expect(outline(p)[n]?.turnTest).toBe(ep.check);
      for (const t of text) {
        expect(t).toContain(ep.check);
        if (ep.thread) expect(t).toContain(ep.thread);
      }
      const local = proof(p);
      for (const [i, s] of ep.steps.entries()) {
        expect(s.n).toBeGreaterThan(ep.steps[i - 1]?.n ?? -1);
        const anchor = entriesFor(id).find(
          (c) => c.origin?.chapterIndex === s.n
        )!;
        expect(s.chapter).toBe(anchor.chapter);
        expect(
          local.some(
            (k) =>
              "entry" in k.clip.page.book &&
              k.clip.page.book.entry?.id === anchor.id
          )
        ).toBe(true);
        expect(copiesTrace(p, s.quote)).toBe(true);
        for (const t of text) {
          expect(t).toContain(s.act);
          expect(t).not.toContain(s.quote);
          expect(t).not.toContain(s.event);
          expect(t).not.toContain(id);
          expect(t).not.toContain(title);
        }
        steps++;
      }
      for (const s of [ep.steps[0]!, ep.steps.at(-1)!])
        expect(bridgeLabel(b)).toContain(s.chapter.split(" ")[0]);
      groups++;
    }
  }
  expect([editions.length, groups, steps]).toEqual([45, 517, 1780]);
  expect([expanded, added, newSteps, checks.size]).toEqual([31, 43, 169, 517]);
});
it("places one slot only and never overwrites another technique, changes growth or loses the link when reordered", () => {
  const p = startLineup(lead),
    baseline = structuredClone(p);
  const id = placeEpisode(p, support, e.to, 0)!;
  expect(id).toBe(p.units[0]!.id);
  expect(planKey(p)).not.toBe(planKey(baseline));
  expect(outline(p).map((s) => [s.uses, s.gain])).toEqual(
    outline(baseline).map((s) => [s.uses, s.gain])
  );
  expect(placeEpisode(p, support, e.to)).toBeUndefined();
  expect(
    placeEpisode(p, support, episodesForBook(support)[1]!.to, 0)
  ).toBeUndefined();
  expect(
    placePair(p, lead, playbooks[lead]!.pairs[0]!, [0, 2])
  ).toBeUndefined();
  expect(addUnit(p, 0, editions[0]!, 50, true)).toBeUndefined();
  expect(moveUnit(p, id, 1)).toBe(true);
  expect(episodeAt(p, support, e.to)).toBe(1);
  expect(appendedAt(p, support, e.to)).toBe(-1);
  moveUnit(p, id, 0);
  delete p.units[0]!.bridge;
  expect(p).toEqual(baseline);
  while (p.units.length < maxUnits)
    addUnit(p, 0, editions[0]!, p.units.length + 1);
  expect(placeEpisode(p, support, e.to)).toBeUndefined();
  expect(placeEpisode(p, support, e.to, 1)).toBeDefined();
  expect(placeEpisode(p, support, -1, 2)).toBeUndefined();
});
it("appends only the new arc and restores earlier work and attribution", () => {
  const old = version(),
    p = structuredClone(old.plan);
  advance(old);
  const n = p.units.length + 1;
  placeEpisode(p, support, e.to);
  const job = continuationJob(old, p, false)!;
  expect(job.count).toBe(1);
  expect(job.prompt).toContain(e.check);
  for (const s of e.steps) expect(job.prompt).toContain(s.act);
  const v = continueLineup(
    JSON.stringify({
      genre: entriesFor(lead)[0]!.genre,
      units: [
        {
          n,
          setup: "从返修票开始",
          scene: "她把每个工种的磨损位置画在挂历背面，找人试穿",
          payoff: "留下一份底样"
        }
      ],
      next: "女儿来量脚"
    }),
    old,
    p,
    "next"
  );
  if ("error" in v) throw Error(v.error);
  expect(trackFor(v)).toMatchObject({ batches: trackFor(old)!.batches });
  expect(v.story.units.slice(0, -1)).toEqual(old.story.units);
  expect(load(checkpoint(v)).story).toEqual(v.story);
  expect(continuationJob(old, attached().plan, false)).toBeUndefined();
});
it("serves exactly one beat per request; no premature payoff, extra round or invented memory after a restart or revision", () => {
  let v = attached();
  for (const [i, s] of e.steps.entries()) {
    v.finishNow = true;
    v.more = true;
    const job = chapterJob(v, false)!,
      input = JSON.parse(job.prompt.split("\n").at(-1)!);
    expect(job).toMatchObject({
      part: i + 1,
      rounds: 5,
      canExtend: false,
      closes: i === 4,
      beat: s.act
    });
    expect(input.method.bridge).toBe(s.act);
    expect(input.method.turnTest).toBe(e.check);
    expect(input.alreadyDone).toHaveLength(i);
    expect(input.previousEnding).toEqual(
      trackFor(v)?.batches.at(-1)?.chapters.at(-1)
    );
    for (const o of e.steps) {
      if (o !== s) expect(job.prompt).not.toContain(o.act);
      expect(job.prompt).not.toContain(o.quote);
    }
    advance(v);
    v = load(checkpoint(v));
  }
  expect(chapterJob(v, false)).toMatchObject({ arc: 2, part: 1 });
  const base = trackFor(v)!.batches[1]!,
    draft = structuredClone(base);
  draft.chapters.at(-1)!.action = "桂芝把最后一卷边料装上自行车送到理发铺";
  draft.ledger.ties = "女儿替师父收下废料";
  const branch = reviseRound(v, base, draft, "edited");
  if (typeof branch === "string" || "absent" in branch)
    throw Error("revision rejected");
  const job = chapterJob(load(checkpoint(branch)), true)!;
  expect(job.part).toBe(3);
  expect(job.prompt).toContain(draft.ledger.ties);
  expect(job.prompt).toContain(draft.chapters.at(-1)!.action);
  expect(trackFor(v)?.batches).toHaveLength(5);
  expect(trackFor(branch)?.batches).toHaveLength(2);
});
it("replays old formats but rejects downgraded, altered, duplicate, skipped or crossed sequences", () => {
  const v = version();
  expect(load({ ...checkpoint(v), shelf: "1.7.0" }).plan).toEqual(v.plan);
  placePair(v.plan, lead, playbooks[lead]!.pairs[0]!, [2, 3]);
  expect(load({ ...checkpoint(v), shelf: "1.7.0" }).plan).toEqual(v.plan);
  placeEpisode(v.plan, support, e.to, 0);
  advance(v);
  const saved = checkpoint(v);
  expect(saved.version).toBe(3);
  expect(load({ ...saved, shelf: "1.8.0" }).plan).toEqual(v.plan);
  expect(load(saved).plan).toEqual(v.plan);
  for (const bad of [
    { version: 1 },
    { version: 2 },
    { version: 4 },
    { shelf: "1.6.0" },
    { shelf: "1.7.0" }
  ])
    expect(() => load({ ...saved, ...bad })).toThrow();
  for (const change of [
    "book",
    "move",
    "to",
    "flag",
    "double",
    "pair",
    "closes",
    "part",
    "entry"
  ]) {
    const x = structuredClone(saved),
      a = x.plan.units[0]!,
      b = a.bridge!;
    if (change === "book") b.book = lead;
    if (change === "move") b.move += "换一个";
    if (change === "to") b.to++;
    if (change === "flag") delete b.episode;
    if (change === "double") x.plan.units[1]!.bridge = b;
    if (change === "pair") b.pair = { from: 1, part: 1 };
    if (change === "closes") x.batches[0]!.closes = true;
    if (change === "part") x.batches[0]!.part = 2;
    if (change === "entry") {
      a.onlyMove = true;
      delete a.slot;
    }
    expect(() => load(x)).toThrow();
  }
});

it("checks the first choice against the actual ending without accepting 1.9 episodes in an older shelf", () => {
  const id = book("大明：冒名"),
    v = version(id),
    p = v.plan;
  const ep = episodesForBook(id).find((e) => e.to === 833)!;
  expect(ep.since).toBe("1.9.0");
  expect(placeEpisode(p, id, ep.to, 0)).toBeDefined();
  const first = advance(v).chapters.at(-1)!;
  for (let i = 1; i < ep.steps.length - 1; i++) advance(v);
  const raw = checkpoint(v);
  expect(() => load({ ...raw, shelf: "1.8.0" })).toThrow();
  const job = chapterJob(load(raw), false)!;
  expect(job.closes).toBe(true);
  const input = JSON.parse(job.prompt.split("\n").at(-1)!);
  expect(input.alreadyDone[0]).toMatchObject({
    action: first.action,
    last: first.result
  });
  expect(input.method.turnTest).toBe(ep.check);
  for (const s of ep.steps) {
    expect(job.prompt).not.toContain(s.quote);
    expect(job.prompt).not.toContain(s.event);
  }
});
it("counts literal actions once in their true scope, not in a skipped chapter, a hook or an abandoned future", () => {
  const v = attached(),
    term = "迟到三十年的系统";
  v.plan.keep = term;
  v.story.units[0]!.scene += term;
  v.story.units[1]!.scene += term;
  const first = advance(v);
  first.chapters[1]!.action += term;
  for (let i = 1; i < 4; i++) advance(v);
  expect(chapterJob(v, false)!.terms).toEqual([]);
  const branch = structuredClone(first);
  branch.chapters[1]!.action = unique(2);
  branch.chapters[1]!.hook += term;
  branch.ledger.next += term;
  const revised = reviseRound(v, first, branch, "local");
  if (typeof revised === "string" || "absent" in revised)
    throw Error("invalid revision");
  for (let i = 1; i < 4; i++) advance(revised);
  expect(chapterJob(revised, false)!.terms).toEqual([term]);
  v.plan.units[0]!.keep = term;
  expect(chapterJob(v, false)!.terms).toEqual([]);
  advance(v);
  v.finishNow = true;
  expect(chapterJob(load(checkpoint(v)), false)?.arc).toBe(2);
  expect(chapterJob(v, false)!.terms).toEqual([]);
  v.plan.units[1]!.keep = term;
  expect(chapterJob(v, false)!.terms).toEqual([term]);
  v.plan.units[1]!.keep = "";
  v.start = 2;
  expect(chapterJob(v, false)!.terms).toEqual([term]);
});

it("covers every third with distinct episode evidence, not just index cards", () => {
  const ideas = new Set();
  let count = 0;
  for (const { workId: id } of editions) {
    const episodes = episodesForBook(id);
    const positions = [
      ...new Set(entriesFor(id).map((c) => c.origin!.chapterIndex))
    ].sort((a, b) => a - b);
    const cited = new Set(episodes.flatMap((e) => e.steps.map((s) => s.n)));
    const threads = episodes.filter((e) => e.thread);
    expect(threads.length).toBeGreaterThan(0);
    for (const e of threads) {
      ideas.add(e.thread);
      count += e.steps.length;
    }
    let gap = 0;
    const zones = new Set();
    positions.forEach((n, i) => {
      if (cited.has(n)) {
        zones.add(Math.floor((i * 3) / positions.length));
        gap = 0;
      } else if (++gap >= 100) throw Error(`${id} lost coverage before ${n}`);
    });
    expect(zones.size).toBe(3);
  }
  expect([ideas.size, count]).toEqual([164, 578]);
});
it("shows a repeated source clue in every book without requiring it verbatim or accepting it in 1.10", () => {
  let found = 0;
  for (const { workId: id } of editions) {
    const all = episodesForBook(id).filter((e) => e.thread);
    const additional = all.filter((e) => e.focus);
    expect(all.length).toBeGreaterThanOrEqual(2);
    expect(additional).toHaveLength(1);
    expect(all.filter((e) => e.people)).toHaveLength(1);
    const ep = additional[0]!;
    expect(ep.since).toBe("1.11.0");
    for (const step of ep.steps) {
      expect(step.quote).toContain(ep.focus);
      found++;
    }
    const v = version(id);
    expect(placeWeave(v.plan, id, ep.to)).toBeDefined();
    const file = checkpoint(v);
    expect(() => load({ ...file, shelf: "1.10.0" })).toThrow();
    const copy = load({ ...file, shelf: "1.11.0" });
    const input = JSON.parse(
      chapterJob(copy, false)!.prompt.split("\n").at(-1)!
    );
    expect(input.method.bridge).toBe(ep.steps[0]!.act);
    expect(input.method.focus).toBeUndefined();
    expect(input.terms).toEqual([]);
    expect(input.locks).toEqual([]);
    expect(JSON.stringify(file)).not.toContain(ep.steps[0]!.quote);
    expect(episodeFor(copy.plan.units[0]!.bridge)?.focus).toBe(ep.focus);
  }
  expect(found).toBe(151);
});
it("keeps the actual thread through a save and its next handoff, not in earlier editions or skipped arcs", () => {
  const v = version(),
    id = book("大明：冒名");
  const e = episodesForBook(id).find((e) => e.thread && e.to === 518)!;
  expect(placeEpisode(v.plan, id, e.to, 0)).toBeDefined();
  const first = advance(v);
  first.ledger.assets = "三艘借来的渡船";
  const saved = checkpoint(v);
  for (const shelf of ["1.8.0", "1.9.0", "999.0.0"])
    expect(() => load({ ...saved, shelf })).toThrow();
  const copy = load({ ...saved, shelf: "1.10.0" });
  expect(checkpoint(load(saved))).toEqual(checkpoint(copy));
  const data = (v: ChapterBook) =>
    JSON.parse(chapterJob(v, false)!.prompt.split("\n").at(-1)!);
  expect(data(copy).alreadyDone[0]).toMatchObject({
    opening: first.chapters[0]!.action,
    assets: first.ledger.assets
  });
  expect(data(copy).method.thread).toBe(e.thread);
  for (let i = 1; i < e.steps.length; i++) advance(copy);
  expect(data(copy).method.thread).toBeUndefined();
  const history = data(copy).threadHistory;
  expect(history[0].opening.action).toBe(first.chapters.at(-1)!.action);
  expect(history[0].ending.n).toBe(18);
  expect(JSON.stringify(history)).not.toContain(first.chapters.at(-1)!.hook);
  copy.start = 2;
  expect(data(copy).threadHistory).toBeUndefined();
});

it.each([
  { limit: 50, totals: [17, 87, 295], groupEdition: null },
  { limit: 40, totals: [10, 42, 134], groupEdition: null },
  { limit: 50, totals: [12, 32, 101], groupEdition: "1.16.0" },
  { limit: 50, totals: [9, 51, 157], groupEdition: "1.17.0" }
])(
  "fills $limit-chapter gaps (groups edition: $groupEdition) with edition-checked, reorderable choices",
  ({ limit, totals, groupEdition }) => {
    const focused = limit === 40;
    const otherGenres = groupEdition === "1.17.0";
    let longestBefore = 0,
      longestAfter = 0;
    let books = 0,
      scenes = 0,
      groups = 0;
    for (const { workId: id, genre } of editions) {
      const cases = entriesFor(id),
        route = sourceRoute(id)!;
      const priority = priorityGenres.includes(genre);
      // Reconstruct each baseline without crediting scenes from later shelves.
      const previous = route.episodes.filter(
        (e) => e.since !== "1.17.0" && (otherGenres || e.since !== "1.16.0")
      );
      const fresh = groupEdition
        ? route.episodes.filter((e) => e.since === groupEdition)
        : previous.filter(
            (e) => fromGap(e) && (e.since === "1.15.0") === focused
          );
      if ((focused || groupEdition) && priority === otherGenres) {
        expect(fresh).toHaveLength(0);
        continue;
      }
      const singles = new Set([
        ...cases
          .filter((c) => !c.origin!.automatic)
          .map((c) => c.origin!.chapterIndex),
        ...route.traces.flatMap((t) => t.steps.map((s) => s.n))
      ]);
      const covered = new Set([
        ...(groupEdition ? [] : singles),
        ...previous
          .filter(
            (e) =>
              groupEdition || (focused ? e.since !== "1.15.0" : !fromGap(e))
          )
          .flatMap((e) => e.steps.map((s) => s.n))
      ]);
      const positions = [
        ...new Set(cases.map((c) => c.origin!.chapterIndex))
      ].sort((a, b) => a - b);
      const gaps = new Map<number, number>();
      let start = 0;
      for (let i = 0; i <= positions.length; i++) {
        if (i < positions.length && !covered.has(positions[i]!)) continue;
        longestBefore = Math.max(longestBefore, i - start);
        if (i - start >= limit)
          for (const n of positions.slice(start, i)) gaps.set(n, start);
        start = i + 1;
      }
      if (fresh.length) books++;
      const missing = new Set(gaps.values());
      for (const ep of fresh) {
        expect(ep.since).toBe(
          groupEdition ?? (focused ? "1.15.0" : priority ? "1.13.0" : "1.14.0")
        );
        if (groupEdition) expect(episodeTerms(id, ep.to)).toHaveLength(1);
        if (otherGenres) {
          expect(ep.steps.every((s) => !s.skipped)).toBe(true);
          const nodes = startLineup(id).units.map((u) => u.slot!);
          const left = nodes.filter((n) => n < ep.steps[0]!.n).at(-1)!;
          const next = nodes.find((n) => n > left);
          const link = playbooks[id]!.insets.find((p) => p.episode === ep.to);
          if (next === undefined) {
            expect(left).toBe(nodes.at(-1));
            expect(link).toBeUndefined();
          } else {
            expect(ep.to).toBeLessThan(next);
            expect(link).toMatchObject({ left, right: next });
          }
        }
        const gap = gaps.get(ep.steps[0]!.n)!;
        expect(missing.delete(gap)).toBe(true);
        for (const s of ep.steps) {
          expect(gaps.get(s.n)).toBe(gap);
          expect(covered.has(s.n)).toBe(false);
          expect(singles.has(s.n)).toBe(false);
          covered.add(s.n);
          scenes++;
        }
        groups++;
        const v = version(id);
        expect(placeEpisode(v.plan, id, ep.to, 1)).toBeDefined();
        expect(moveUnit(v.plan, v.plan.units[1]!.id, 0)).toBe(true);
        for (const step of outline(v.plan))
          v.story.units[step.n - 1]!.setup += step.unmet.join("、");
        const saved = checkpoint(v);
        expect(() =>
          load({
            ...saved,
            shelf: otherGenres
              ? "1.16.0"
              : groupEdition
                ? "1.15.1"
                : focused
                  ? "1.14.0"
                  : priority
                    ? "1.12.0"
                    : "1.13.0"
          })
        ).toThrow();
        // Restore both versions before comparing: transient row IDs follow the new order.
        const restored = load(saved);
        if (!focused)
          expect(checkpoint(load({ ...saved, shelf: ep.since }))).toEqual(
            checkpoint(restored)
          );
        expect(episodeFor(restored.plan.units[0]!.bridge)).toBe(ep);
        const first = chapterJob(restored, false)!.prompt;
        expect(first).toContain(ep.steps[0]!.act);
        for (const step of ep.steps) expect(first).not.toContain(step.quote);
      }
      expect(missing.size).toBe(0);
      let skipped = 0;
      for (const n of positions) {
        if (covered.has(n)) skipped = 0;
        else if (++skipped >= limit)
          throw Error(`${id} has an evidence gap before ${n}`);
        longestAfter = Math.max(longestAfter, skipped);
      }
    }
    if (groupEdition)
      expect([longestBefore, longestAfter]).toEqual([
        otherGenres ? 82 : 77,
        49
      ]);
    expect([books, groups, scenes]).toEqual(totals);
  }
);

it.each(priorityGenres)(
  "keeps %s, the delayed gift and each round's result when borrowing from the expanded shelf",
  (genre) => {
    const main = editions.find((b) => b.genre === genre)!;
    const gift = { kind: "gift", value: "迟到三十年的系统" };
    let groups = 0,
      steps = 0;
    for (const { workId, title } of editions) {
      for (const ep of episodesForBook(workId).filter((e) =>
        ["1.14.0", "1.15.0", "1.16.0", "1.17.0"].includes(e.since)
      )) {
        let v = version(main.workId);
        const lock = v.plan.settings.find((item) => item.kind === gift.kind)!;
        Object.assign(lock, gift, { locked: true });
        v.story.units[0]!.setup += gift.value;
        const loop = v.plan.loop;
        const id = placeEpisode(v.plan, workId, ep.to, 1)!;
        expect(moveUnit(v.plan, id, 0)).toBe(true);
        for (const step of outline(v.plan))
          v.story.units[step.n - 1]!.setup += step.unmet.join("、");
        for (const [i, beat] of ep.steps.entries()) {
          v = load(checkpoint(v));
          const job = chapterJob(v, false)!;
          const input = JSON.parse(job.prompt.split("\n").at(-1)!);
          expect(input).toMatchObject({
            genre,
            loop,
            locks: [gift],
            part: i + 1,
            method: { bridge: beat.act, turnTest: ep.check }
          });
          expect(input.previousEnding).toEqual(
            trackFor(v)?.batches.at(-1)?.chapters.at(-1)
          );
          expect(input.alreadyDone).toHaveLength(i);
          expect(job.prompt).not.toContain(title);
          expect(job.prompt).not.toContain(workId);
          for (const s of ep.steps) {
            if (s !== beat) expect(job.prompt).not.toContain(s.act);
            expect(job.prompt).not.toContain(s.quote);
            expect(job.prompt).not.toContain(s.event);
          }
          advance(v);
          steps++;
        }
        expect(chapterJob(load(checkpoint(v)), false)).toMatchObject({
          arc: 2,
          part: 1
        });
        groups++;
      }
    }
    expect([groups, steps]).toEqual([173, 551]);
  }
);

function insetVersion(book: string) {
  const v = version(book),
    pick = insetFor(v.plan)!;
  const receipt = insertInset(v.plan, pick)!;
  v.story.units.push({
    ...v.story.units[0]!,
    n: v.plan.units.length,
    scene: unique(v.plan.units.length),
    payoff: "另有约定"
  });
  v.start = pick.at;
  return { v, pick, receipt };
}
it("fits one verified episode per edition without overwriting either milestone, changing pace or exporting quotes", () => {
  const ideas = new Set<string>();
  let scenes = 0;
  for (const { workId: id } of editions) {
    const original = startLineup(id),
      before = outline(original);
    expect(before.some((s) => s.handoff)).toBe(false);
    const { v, pick, receipt } = insetVersion(id),
      { plan } = v;
    const { left, right, at, episode, idea } = pick;
    expect(episode.thread).toBeUndefined();
    expect(
      episode.steps.every((s) => left.slot! < s.n && s.n < right.slot!)
    ).toBe(true);
    expect(episode.steps.at(-1)!.n).toBe(episode.to);
    expect(episodeFor(receipt.unit.bridge)).toBe(episode);
    expect(plan.units.slice(at - 1, at + 2)).toEqual([
      left,
      receipt.unit,
      right
    ]);
    const steps = outline(plan),
      middle = steps[at]!,
      next = steps[at + 1]!;
    expect(steps.filter((s) => s.handoff).map((s) => s.handoff)).toEqual([
      { from: at, idea },
      { from: at + 1 }
    ]);
    expect(next.uses).toEqual(before[at]!.uses);
    expect(next.gain).toBe(right.gain);
    expect(batchPace(plan, middle.n, middle.uses.length)).toEqual({
      rounds: episode.steps.length,
      count: 3
    });
    expect(batchPace(plan, next.n, next.uses.length)).toEqual(
      batchPace(original, at + 1, before[at]!.uses.length)
    );
    const prompt = lineupPrompt(plan, false);
    expect(prompt).toContain(idea);
    expect(prompt).not.toContain(id);
    for (const s of episode.steps) expect(prompt).not.toContain(s.quote);
    const saved = checkpoint(v);
    expect(JSON.stringify(saved)).not.toContain(idea);
    expect(outline(load(saved).plan)).toEqual(steps);
    expect(insertInset(plan, pick)).toBeUndefined();
    expect(undoInset(plan, receipt)).toBe(true);
    expect(plan).toEqual(original);
    ideas.add(idea);
    scenes += episode.steps.length;
  }
  expect([ideas.size, scenes]).toEqual([45, 172]);
}, 20000);

it("invalidates stale placements, never undoing an edited or independently re-added card", () => {
  const { v, pick, receipt } = insetVersion(lead),
    { plan } = v;
  receipt.unit.note = "按我的收尾";
  expect(insetFor(plan)).toBeUndefined();
  expect(undoInset(plan, receipt)).toBe(false);
  expect(lineupPrompt(plan, false)).not.toContain(pick.idea);
  expect(lineupPrompt(plan, false)).toContain("按我的收尾");
  receipt.unit.note = "";
  moveUnit(plan, receipt.unit.id, 0);
  expect(undoInset(plan, receipt)).toBe(false);
  expect(outline(plan).some((s) => s.handoff)).toBe(false);
  plan.units.shift();
  const fresh = insertInset(plan, pick)!;
  expect(receipt.unit.id).toBe(fresh.unit.id);
  expect(undoInset(plan, receipt)).toBe(false);
  expect(undoInset(plan, fresh)).toBe(true);
  plan.units.forEach((u) => (u.mode = "A"));
  expect(insertInset(plan, pick)).toBeUndefined();
  plan.units.forEach((u) => (u.mode = "C"));
  plan.keep = "迟到三十年的系统";
  const c = insertInset(plan, insetFor(plan)!)!;
  expect(c.unit.mode).toBe("C");
  expect(lineupPrompt(plan, false)).toContain(plan.keep);
  expect(undoInset(plan, c)).toBe(true);
  moveUnit(plan, pick.right.id, pick.at - 1);
  expect(insertInset(plan, pick)).toBeUndefined();
  moveUnit(plan, pick.right.id, pick.at);
  pick.left.gain = "改开旅社";
  expect(insetFor(plan)).toBeUndefined();
  pick.left.gain = playbooks[lead]!.gains[pick.left.slot!]!;
  placeEpisode(plan, lead, pick.episode.to, 0);
  expect(insetFor(plan)).toBeUndefined();
  delete plan.units[0]!.bridge;
  expect(insetFor(plan)).toBeDefined();
  placePair(plan, lead, playbooks[lead]!.pairs[0]!, [0, pick.at]);
  expect(insetFor(plan)).toBeUndefined();
  const full = startLineup(lead);
  while (full.units.length < maxUnits)
    addUnit(full, full.units.length - 1, editions[0]!, full.units.length + 1);
  expect(insetFor(full)).toBeUndefined();
  const swapped = startLineup(lead);
  addUnit(swapped, pick.at, editions[0]!, 111, true);
  expect(insetFor(swapped)).toBeUndefined();
});

it("carries only actual outcomes to the next arc, and uses the new arc numbers in rewrites and handoff", () => {
  const { v, pick } = insetVersion(lead),
    { at, idea, episode } = pick;
  v.start = at + 1;
  const input = () =>
    JSON.parse(chapterJob(v, false)!.prompt.split("\n").at(-1)!);
  expect(input().reference).toContainEqual({
    arc: at,
    choice: v.story.units[at - 1]!.scene,
    earned: v.story.units[at - 1]!.payoff
  });
  for (const beat of episode.steps) {
    expect(input().method.bridge).toBe(beat.act);
    expect(input().method.handoff).toEqual({ from: at });
    expect(chapterJob(v, false)!.prompt).not.toContain(idea);
    advance(v);
  }
  const restored = load(checkpoint(v));
  const job = chapterJob(restored, false)!;
  expect(job.arc).toBe(at + 2);
  expect(JSON.parse(job.prompt.split("\n").at(-1)!).reference).toContainEqual(
    expect.objectContaining({
      arc: at + 1,
      closed: true,
      actual: "当场结清工钱",
      n: episode.steps.length * 3
    })
  );
  const one = rewriteJob(
    restored,
    { n: at + 1, scope: "join", note: "" },
    false
  )!;
  expect(one.arcs).toEqual([at, at + 1]);
  expect(one.prompt).not.toContain(idea);
  const data = JSON.parse(one.prompt.split("\n").at(-1)!);
  expect(data.rewrite.at(-1).dependsOn).toContain(at);
  expect(
    data.fixed.find((x: { n: number }) => x.n === at + 2).reliesOn
  ).toContain(at + 1);
  const seed = lineupSeed(
    restored.plan,
    false,
    reviewLineup(restored.plan, restored.story)
  )!;
  expect(seed.arc).not.toContain(idea);
  expect(seed.arc).toContain(`接住这段的结果 #${at + 1}`);
});

it("keeps the transition, its actual new arc numbers and a later pair when the author adds more tactics", () => {
  const { v, pick, receipt } = insetVersion(lead),
    { plan } = v;
  const pair = playbooks[lead]!.pairs[0]!;
  expect(placePair(plan, lead, pair, [0, pick.at + 1])).toBeDefined();
  expect(moveUnit(plan, plan.units[1]!.id, plan.units.length - 1)).toBe(true);
  const at = pick.at - 1;
  expect(outline(plan)[at]!.handoff).toEqual({ from: at, idea: pick.idea });
  expect(outline(plan)[at + 1]!.handoff).toEqual({ from: at + 1 });
  expect(undoInset(plan, receipt)).toBe(true);
  expect(plan.units[at]!.bridge?.pair?.part).toBe(2);
  expect(outline(plan).some((s) => s.handoff)).toBe(false);
});

it("offers exactly the reviewed sequences strictly inside consecutive milestones and reopens every choice", () => {
  const ideas = new Set<string>();
  let gaps = 0,
    scenes = 0,
    multiple = 0;
  for (const { workId } of editions) {
    const v = version(workId),
      { plan } = v,
      key = planKey(plan);
    const picks = insetsFor(plan);
    const expected = episodesForBook(workId).filter(
      (e) =>
        !e.thread &&
        plan.units.some(
          (left, i) =>
            left.slot! < e.steps[0]!.n && (plan.units[i + 1]?.slot ?? -1) > e.to
        )
    );
    expect(picks.map((p) => p.episode.to).sort()).toEqual(
      expected.map((e) => e.to).sort()
    );
    expect(picks[0]!.episode).toBe(insetFor(plan)!.episode);
    expect(planKey(plan)).toBe(key);
    const positions = new Set(picks.map((p) => p.at));
    gaps += positions.size;
    if (positions.size > 1) multiple++;
    v.story.units.push({
      ...v.story.units[0]!,
      n: plan.units.length + 1,
      scene: unique(plan.units.length + 1),
      payoff: "另有约定"
    });
    for (const pick of picks) {
      const { episode, idea, at } = pick;
      expect(ideas.has(idea)).toBe(false);
      ideas.add(idea);
      scenes += episode.steps.length;
      const r = insertInset(plan, pick)!;
      expect(
        insetsFor(plan)
          .filter((x) => x.at === at)
          .map((x) => x.episode.to)
      ).toEqual([episode.to]);
      const prompt = lineupPrompt(plan, false);
      expect(prompt).toContain(idea);
      for (const other of picks)
        if (other !== pick) expect(prompt).not.toContain(other.idea);
      for (const step of episode.steps)
        expect(prompt).not.toContain(step.quote);
      const restored = load(checkpoint(v));
      expect(
        outline(restored.plan)
          .filter((u) => u.handoff)
          .map((u) => u.handoff)
      ).toEqual([{ from: at, idea }, { from: at + 1 }]);
      expect(undoInset(restored.plan, r)).toBe(false);
      expect(undoInset(plan, r)).toBe(true);
      expect(planKey(plan)).toBe(key);
    }
  }
  expect([ideas.size, gaps, scenes, multiple]).toEqual([289, 140, 990, 35]);
}, 30000);

it("joins two consecutive gaps in reverse insertion order, retaining the actual earnings at both joins", () => {
  const v = version(book("大明：冒名")),
    { plan } = v;
  const one = insetFor(plan, 65)!,
    two = insetFor(plan, 176)!,
    alt = insetFor(plan, 565)!;
  expect(two.left).toBe(one.right);
  const later = insertInset(plan, two)!;
  expect(insertInset(plan, alt)).toBeUndefined();
  const earlier = insertInset(plan, one)!;
  expect(plan.units.length).toBe(maxUnits);
  expect(insetsFor(plan).map((x) => x.episode.to)).toEqual([65, 176]);
  const both = outline(plan);
  expect(both.flatMap((t) => t.handoff ?? [])).toEqual([
    { from: 7, idea: one.idea },
    { from: 8 },
    { from: 9, idea: two.idea },
    { from: 10 }
  ]);
  for (let n = 15; n <= 16; n++)
    v.story.units.push({
      ...v.story.units[0]!,
      n,
      scene: unique(n),
      payoff: "另有约定"
    });
  v.start = 8;
  for (const n of [8, 9, 10, 11]) {
    const job = chapterJob(v, false)!;
    expect(job.arc).toBe(n);
    expect(job.prompt).not.toContain(one.idea);
    expect(job.prompt).not.toContain(two.idea);
    const inputs = JSON.parse(job.prompt.split("\n").at(-1)!);
    expect(inputs.method.handoff).toEqual({ from: n - 1 });
    if (n > 8)
      expect(inputs.reference).toContainEqual(
        expect.objectContaining({
          arc: n - 1,
          closed: true,
          actual: "当场结清工钱"
        })
      );
    if (n === 11) break;
    do {
      advance(v);
    } while (!trackFor(v)!.batches.at(-1)!.closes);
  }
  const saved = checkpoint(v);
  expect(outline(load(saved).plan)).toEqual(both);
  expect(undoInset(plan, earlier)).toBe(true);
  expect(
    outline(plan)
      .filter((u) => u.handoff)
      .map((u) => u.handoff)
  ).toEqual([{ from: 8, idea: two.idea }, { from: 9 }]);
  expect(undoInset(plan, later)).toBe(true);
  expect(plan).toEqual(startLineup(plan.book));
});

it("won't retarget an old preview or undo a manually changed sequence while undoing another", () => {
  const plan = startLineup(lead),
    first = insetFor(plan, 450)!,
    next = insetFor(plan, 528)!;
  const a = insertInset(plan, first)!;
  expect(insertInset(plan, next)).toBeUndefined();
  const b = insertInset(plan, insetFor(plan, 528)!)!;
  a.unit.bridge!.move = "另写";
  expect(undoInset(plan, a)).toBe(false);
  expect(undoInset(plan, b)).toBe(true);
  expect(insetFor(plan, 368)).toBeUndefined();
  expect(insetFor(plan, 450)).toBeUndefined();
  expect(plan.units[first.at]!.bridge!.move).toBe("另写");
  expect(outline(plan).some((s) => s.handoff)).toBe(false);
  expect(insetFor(plan, 528)?.placed).toBe(false);
  expect(insetFor(plan, -1)).toBeUndefined();
});

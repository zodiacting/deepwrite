import { expect, it } from "vitest";
import { editions, startLineup, outline } from "./fusionLineup";
import { companionChoices, useCompanion } from "./fusionCompanions";
import {
  relationshipLayout,
  addRelationship,
  relationshipsFor
} from "./fusionRelationships";
import {
  compareImported,
  rewriteScopes,
  rewriteJob,
  applyRewrite,
  type RewriteJob,
  type RewriteChoice
} from "./fusionRewrite";
import {
  type ChapterBook,
  trackFor,
  chapterBasis,
  chapterJob,
  readBatch
} from "./fusionChapters";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import { reviewLineup } from "./fusionLineupReview";
import { confirmArc, locateSettings } from "./fusionInheritance";
import { lineupSeed, lineupPrompt } from "./fusionLineupDraft";
import { placePair } from "./fusionRuns";
import { playbooks } from "./fusionPlaybooks";
import { volumeMenu, volumePlan } from "./fusionVolumes";
import { continueLineup } from "./fusionContinuation";
const id = editions.find((b) => b.title.startsWith("人在八零"))!.workId;
const unique = (n: number) =>
  Array.from({ length: 14 }, (_, i) =>
    String.fromCharCode(0x5100 + n * 14 + i)
  ).join("");
const unit = (n: number, offset = 0) => ({
  n,
  setup: "下山进货",
  scene: unique(offset + n),
  payoff: "柜上少了几匹布" + (n + offset)
});
function make(book = id): ChapterBook {
  const plan = startLineup(book);
  return {
    plan,
    story: {
      title: "开店",
      hook: "谁挨家送货",
      next: "到省城去",
      synopsis: "街坊互相帮忙",
      units: plan.units.map((_, i) => unit(i + 1))
    },
    tracks: [],
    start: 1
  };
}
function advance(v: ChapterBook) {
  const j = chapterJob(v, false)!;
  const data = {
    genre: j.genre,
    arc: j.arc,
    chapters: Array.from({ length: j.count }, (_, i) => ({
      n: j.first + i,
      action: unique(100 + j.first + i),
      result: "分完这笔账" + j.first,
      hook: "下次谁去送货"
    })),
    ledger: {
      assets: "红布" + j.first,
      ties: "许嫂带我进门" + j.first,
      owed: "欠两匹白布",
      next: "同行进货"
    }
  };
  const batch = readBatch(JSON.stringify(data), j, v, "first");
  if (typeof batch === "string" || batch.absent.length)
    throw Error("test setup");
  const t = trackFor(v);
  if (t) t.batches.push(batch);
  else
    v.tracks.push({
      start: v.start,
      basis: chapterBasis(v.story),
      batches: [batch]
    });
  return batch;
}
const build = (
  v: ChapterBook,
  n: number,
  scope: RewriteChoice["scope"] = "one"
) => rewriteJob(v, { n, scope, note: "让她自己拿主意" }, false)!;
const unpack = (j: RewriteJob) => JSON.parse(j.prompt.split("\n").at(-1)!);
const revised = (j: RewriteJob) => ({
  genre: j.genre,
  units: j.arcs.map((n) => unit(n, 30))
});
function ok(v: ChapterBook, j: RewriteJob, reply = revised(j)) {
  const next = applyRewrite(JSON.stringify(reply), v, j, "second");
  if ("error" in next) throw Error(JSON.stringify(next));
  return next;
}
it("repairs a missing literal only in the chosen action and never approves negation or a model confirmation", () => {
  const v = make(),
    term = "迟到三十年的系统";
  Object.assign(
    v.plan.settings.find((s) => s.kind === "gift")!,
    { value: term, locked: true }
  );
  const j = rewriteJob(
    v,
    { n: 2, scope: "one", lock: "gift", note: "" },
    false
  )!;
  expect(j.pin).toEqual([{ n: 2, value: term }]);
  expect(unpack(j).locks[0].value).toBe(term);
  for (const scene of ["并没有得到机会", "没有" + term + "，全靠母亲照应"]) {
    const wrong = {
      genre: j.genre,
      units: [{ ...unit(2, 30), scene, payoff: "拿到" + term }],
      confirmations: { gift: { n: 2 } }
    };
    expect(applyRewrite(JSON.stringify(wrong), v, j, "test")).toMatchObject({
      error: "rewritePin"
    });
  }
  const reply = revised(j);
  reply.units[0]!.scene = term + "催她开口叫儿子自己挣路费";
  const copy = ok(v, j, reply);
  expect(locateSettings(copy.plan, copy.story)[0]?.n).toBe(2);
  expect(build(copy, 2).pin).toEqual(j.pin);
  expect(reviewLineup(v.plan, v.story).issues[0]?.key).toBe("lockIssue");
  expect(
    lineupSeed(copy.plan, false, reviewLineup(copy.plan, copy.story))?.arc
  ).toContain(reply.units[0]!.scene);
});
it("rejects reordered, partial, copied, near-identical or wrong genre repairs without changing the parent", () => {
  const v = make();
  const { arcs, e } = relationshipLayout(v.plan, id)!;
  addRelationship(v.plan, id, arcs);
  const j = build(v, arcs[1]!, "line"),
    r = revised(j),
    before = JSON.stringify(checkpoint(v));
  const first = r.units[0]!,
    other = r.units.slice(1);
  const old = v.story.units[first.n - 1]!;
  const bad = (units: unknown) =>
    applyRewrite(JSON.stringify({ genre: j.genre, units }), v, j, "test");
  for (const rows of [
    other,
    r.units.slice().reverse(),
    [first, first, ...other],
    [other[0], ...other]
  ])
    expect(bad(rows)).toMatchObject({ error: "rewriteOrder" });
  for (const change of [
    { scene: old.scene + "。" },
    { scene: old.scene + "出门" },
    { payoff: old.payoff + "！" }
  ])
    expect(bad([{ ...first, ...change }, ...other])).toMatchObject({
      error: "rewriteSame"
    });
  expect(bad([{ ...first, scene: e.steps[0]!.quote }, ...other])).toMatchObject(
    { error: "copied" }
  );
  expect(bad([{ ...first, scene: "改".repeat(241) }, ...other])).toMatchObject({
    error: "invalid"
  });
  expect(
    applyRewrite(JSON.stringify({ ...r, genre: "错误" }), v, j, "test")
  ).toMatchObject({ error: "genreIssue" });
  expect(applyRewrite("not a reply", v, j, "test")).toMatchObject({
    error: "invalid"
  });
  const copy = ok(v, j, {
    ...r,
    ...{
      title: "不要改标题",
      plan: null,
      batches: [{}],
      confirmations: { gift: { n: 1 } }
    }
  });
  expect(copy.story.title).toBe(v.story.title);
  expect(copy.story.confirmations).toBeUndefined();
  expect(JSON.stringify(checkpoint(v))).toBe(before);
});
it("protects the actual first track, cuts at the first changed arc and compares the previous decision with fixed future needs", () => {
  const v = make();
  const guest = companionChoices(id)[0]!.idea.book;
  useCompanion(v.plan, guest);
  const source = relationshipsFor(v.plan).find(
    (x) => x.book !== id && x.book !== guest
  )!;
  const { arcs } = relationshipLayout(v.plan, source.book)!;
  addRelationship(v.plan, source.book, arcs);
  while (chapterJob(v, false)) advance(v);
  const all = trackFor(v)!.batches,
    old = JSON.stringify(checkpoint(v));
  const final = arcs.at(-1)!;
  const single = build(v, final),
    q = unpack(single);
  expect(
    q.fixed.find((s: { n: number }) => s.n === arcs[0]).actual.action
  ).toBe(all.find((b) => b.arc === arcs[0])!.chapters.at(-1)!.action);
  const j = build(v, final, "line"),
    payload = unpack(j);
  expect(j.arcs).toEqual(arcs);
  const keep = all.filter((b) => b.arc < arcs[0]!);
  expect(payload.carry.ledger).toEqual(keep.at(-1)!.ledger);
  expect(payload.rewrite.map((s: { n: number }) => s.n)).toEqual(arcs);
  for (const b of all.slice(keep.length))
    expect(j.prompt).not.toContain(b.chapters.at(-1)!.action);
  const next = ok(v, j);
  expect(trackFor(next)!.batches).toEqual(keep);
  expect(chapterJob(next, false)!.arc).toBe(arcs[0]);
  for (const s of v.story.units)
    if (!arcs.includes(s.n)) expect(next.story.units[s.n - 1]).toEqual(s);
  expect(
    checkpoint(readCheckpoint(JSON.stringify(checkpoint(next)), "reopen"))
  ).toEqual(checkpoint(next));
  next.story.units[0]!.setup = "换个摊位";
  next.tracks[0]!.batches[0]!.ledger.ties = "账本另记";
  expect(JSON.stringify(checkpoint(v))).toBe(old);
  const join = build(v, 14, "join");
  expect(join.arcs).toEqual([13, 14]);
  expect(unpack(join).rewrite.at(-1).connection).toBeTruthy();
  const growth = build(v, 14, "growth");
  expect(growth.arcs).toEqual([7, 9, 14]);
  expect(unpack(growth).rewrite.map((s: { n: number }) => s.n)).toEqual(
    growth.arcs
  );
  expect(
    unpack(growth).fixed.find((s: { n: number }) => s.n === 13).actual
  ).toBeUndefined();
  const branch = ok(v, growth);
  expect(trackFor(branch)?.batches).toEqual(all.filter((b) => b.arc < 7));
  expect(branch.story.units[12]).toEqual(v.story.units[12]);
  expect(JSON.stringify(checkpoint(v))).toBe(old);
});
it("revalidates literal terms and discards manual approval only for changed scenes", () => {
  const v = make();
  v.plan.keep = "缝纫机";
  v.story.units[0]!.payoff = "闺女买下缝纫机";
  Object.assign(v.plan.settings[0]!, { value: "大队会计", locked: true });
  confirmArc(v.story, "identity", 2);
  const j = build(v, 1);
  expect(unpack(j).required).toEqual(["缝纫机"]);
  expect(applyRewrite(JSON.stringify(revised(j)), v, j, "x")).toMatchObject({
    error: "rewriteIssue",
    issue: { key: "leadIssue" }
  });
  const r = revised(j);
  r.units[0]!.scene = "女儿抬着缝纫机进了院子";
  const copy = ok(v, j, r);
  expect(locateSettings(copy.plan, copy.story)[0]?.manual).toBe(true);
  expect(ok(v, build(v, 2)).story.confirmations).toBeUndefined();
  v.story.units[3]!.scene = "";
  expect(build(v, 1).blocked).toBe(4);
});
it("does not treat skipped scenes or unused alternative tracks as actual, and includes both ends of remote pairs", () => {
  const v = make();
  placePair(v.plan, id, playbooks[id]!.pairs![0]!, [1, 7]);
  v.start = 6;
  advance(v);
  const j = build(v, 8, "line");
  expect(j.arcs).toEqual([2, 8]);
  expect(unpack(j).carry).toBeUndefined();
  expect(j.through).toBe(0);
  expect(build(v, 2, "line").arcs).toEqual([2, 8]);
  expect(ok(v, j).start).toBe(2);
  expect(ok(v, build(v, 9)).tracks[0]!.batches).toHaveLength(1);
  v.start = 1;
  expect(build(v, 9).oldEnd).toBe(0);
  expect(ok(v, build(v, 9)).tracks).toHaveLength(0);
});
it("retains volume boundaries and presents cross-volume constraints without injecting future facts", () => {
  const v = make(),
    more = volumePlan(v, volumeMenu(v), {})!;
  const tail = more.plan.units
    .slice(v.plan.units.length)
    .map((_, i) => unit(i + v.plan.units.length + 1));
  const c = continueLineup(
    JSON.stringify({ genre: "年代文", units: tail, next: "进城另找房子" }),
    v,
    more.plan,
    "test"
  );
  if ("error" in c) throw Error(c.error);
  const n = tail.at(-1)!.n;
  const j = build(c, n, "line");
  expect(j.arcs[0]).toBe(tail[0]!.n);
  expect(unpack(j).volumeHooks[0].hook).toBe(v.story.next);
  expect(ok(c, j).plan.volumes).toEqual(more.plan.volumes);
});
it("uses real new-book links and anonymous techniques across all 45 lead editions", () => {
  let count = 0;
  for (const b of editions) {
    const v = make(b.workId);
    const { arcs, e } = relationshipLayout(v.plan, b.workId)!;
    addRelationship(v.plan, b.workId, arcs);
    const opening = lineupPrompt(v.plan, false);
    expect(opening).toContain("逐个试删");
    if (b.genre === "年代文") expect(opening).toContain("家庭分工");
    if (b.genre === "古风言情") expect(opening).toContain("亲疏和主动权");
    if (b.genre === "历史权谋")
      expect(opening).toContain("谁因利益变化重新站队");
    const steps = outline(v.plan);
    const j = build(v, arcs[1]!, "line");
    expect(j.arcs).toEqual(arcs);
    expect(j.prompt).not.toContain(b.title);
    expect(j.prompt).not.toContain(b.workId);
    for (const s of e.steps) {
      expect(j.prompt).not.toContain(s.quote);
      expect(j.prompt).not.toContain(s.event);
      expect(j.prompt).toContain(s.act);
    }
    for (const name of e.people!) expect(j.prompt).not.toContain(name);
    for (const s of steps) {
      const o = rewriteScopes(s);
      expect(o.one).toEqual([s.n]);
      if (o.join) expect(o.join.at(-1)).toBe(s.n);
      const links = [
        ...new Set([...s.uses, ...(s.callback ? [s.callback.from] : [])])
      ]
        .filter((n) => n !== s.priorArc)
        .sort((a, b) => a - b);
      if (links.length) expect(o.growth ?? o.join).toEqual([...links, s.n]);
      if (o.growth) expect(o.growth).not.toEqual(o.join);
      if (o.line) expect(o.line).toContain(s.n);
    }
    const copy = ok(v, j);
    expect(reviewLineup(copy.plan, copy.story).issues).toEqual([]);
    count++;
  }
  expect(count).toBe(45);
});

it("compares only matching imports as snapshots, never inferring a parent or copying an unrelated plan", () => {
  const a = make(),
    b = make();
  expect(compareImported(undefined, b, 0)).toBeUndefined();
  expect(compareImported(a, b, 0)).toBeUndefined();
  b.story.units[0]!.setup = "风雪封山";
  const delta = compareImported(a, b, 3)!;
  expect(delta.through).toBeUndefined();
  expect(delta.before).toEqual([a.story.units[0]]);
  expect(delta.from).toBe(3);
  a.story.units[0]!.setup = "镇上来了裁缝";
  expect(delta.before[0]!.setup).not.toBe(a.story.units[0]!.setup);
  b.story.title = "另一本";
  expect(compareImported(a, b, 0)).toBeUndefined();
  b.story.title = a.story.title;
  b.plan.units[2]!.note = "另一个人去";
  expect(compareImported(a, b, 0)).toBeUndefined();
});
it("uses the accepted plan and actual new-book outcomes for a callback, not a second copy of the source goal", () => {
  const v = make(),
    step = outline(v.plan).at(-1)!;
  v.story.units[8]!.payoff = "只交定钱，先把机子留下";
  for (let i = 1; i < step.n; i++) {
    v.finishNow = true;
    advance(v);
  }
  const b = trackFor(v)!.batches[8]!;
  b.ledger.assets = "付了定钱，不能算开业";
  const chapter = JSON.parse(chapterJob(v, false)!.prompt.split("\n").at(-1)!);
  expect(chapter.method.callback).toEqual({ from: 7 });
  expect(
    chapter.reference.find((x: { arc: number }) => x.arc === 9)
  ).toMatchObject({
    n: b.chapters.at(-1)!.n,
    action: b.chapters.at(-1)!.action,
    actual: b.chapters.at(-1)!.result,
    earned: v.story.units[8]!.payoff,
    assets: b.ledger.assets,
    closed: true
  });
  const rewrite = unpack(build(v, step.n));
  expect(rewrite.rewrite[0]).toMatchObject({
    uses: [7, 9],
    callback: { from: 7 },
    old: v.story.units.at(-1)
  });
  expect(
    rewrite.fixed.find((x: { n: number }) => x.n === 9).actual.assets
  ).toBe(b.ledger.assets);
  for (const payload of [chapter, rewrite]) {
    expect(JSON.stringify(payload)).not.toContain(step.callback!.move);
    expect(JSON.stringify(payload)).not.toContain(step.gain);
    expect(JSON.stringify(payload)).not.toContain(v.plan.units[8]!.gain);
  }
  v.start = step.n;
  const skipped = JSON.parse(chapterJob(v, true)!.prompt.split("\n").at(-1)!);
  expect(skipped.reference.every((x: { n?: number }) => !x.n)).toBe(true);
  expect(JSON.stringify(skipped)).not.toContain(b.ledger.assets);
});
it("retains deliberate growth edits after a swap, including pending prerequisites, without upgrading them to facts", () => {
  const v = make();
  const target = v.plan.units[0]!;
  const original = target.gain;
  target.entry = v.plan.units[1]!.entry;
  expect(unpack(build(v, 1)).rewrite[0].authorGoal).toBeUndefined();
  target.gain = "替车队留一碗热汤";
  target.note = "这次不借钱";
  target.need = "拿到保温桶";
  v.story.units[0]!.setup = "先拿到保温桶";
  const arg = unpack(build(v, 1)).rewrite[0];
  expect(arg).toMatchObject({
    authorGoal: target.gain,
    note: target.note,
    unmet: [target.need]
  });
  expect(arg.gain).toBeUndefined();
  expect(arg.need).toBeUndefined();
  const method = JSON.parse(
    chapterJob(v, false)!.prompt.split("\n").at(-1)!
  ).method;
  expect(method.authorGoal).toBe(target.gain);
  for (const en of [true, false]) {
    const seed = lineupSeed(v.plan, en, reviewLineup(v.plan, v.story))!;
    expect(seed.arc).toContain(target.gain);
    expect(seed.arc).not.toContain(original);
    expect(seed.arc!.split(target.need)).toHaveLength(2);
  }
  target.mode = "A";
  expect(unpack(build(v, 1)).rewrite[0].authorGoal).toBeUndefined();
});

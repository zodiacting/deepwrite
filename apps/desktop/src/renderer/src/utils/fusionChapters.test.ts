import { expect, it } from "vitest";
import {
  editions,
  entriesFor,
  moveUnit,
  startLineup,
  outline,
  unitTitle,
  maxUnits
} from "./fusionLineup";
import { sourceRoute } from "./fusionCases";
import {
  appendBridge,
  chapterPace,
  chapterBridge,
  routeFor
} from "./fusionRuns";
import {
  chapterBasis,
  chapterJob,
  forIncubator,
  readBatch,
  reviseRound,
  trackFor,
  type ChapterBook,
  type ChapterJob
} from "./fusionChapters";
import {
  checkpoint,
  maxCheckpointBytes,
  readCheckpoint
} from "./fusionCheckpoint";
import { continuationJob, continueLineup } from "./fusionContinuation";
import { lineupPrompt } from "./fusionLineupDraft";
import { reviewLineup } from "./fusionLineupReview";
import { actionIndex, nearCopy } from "./fusionContest";
const book = (title: string) =>
  editions.find((e) => e.title.startsWith(title))!.workId;
const lead = book("重生：回到1983"),
  support = book("人在八零");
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
it("maps all accessible editions without gaps, duplicated chapter positions or missing reviewed scenes", () => {
  let chapters = 0,
    parts = 0,
    hints = 0,
    traces = 0,
    steps = 0,
    scenes = 0;
  for (const e of editions) {
    const id = e.workId,
      runs = routeFor(id),
      src = sourceRoute(id)!;
    const positions = [
      ...new Set(entriesFor(id).map((c) => c.origin!.chapterIndex))
    ].sort((a, b) => a - b);
    expect(
      runs.flatMap((r) => positions.filter((n) => n >= r.from && n <= r.to))
    ).toEqual(positions);
    expect(
      runs.every((r) =>
        r.hints.every(
          (h) =>
            h.n >= r.from && h.n <= r.to && h.hits > 0 && h.term && h.chapter
        )
      )
    ).toBe(true);
    expect(runs.some((r) => r.steps && r.steps.length >= 2)).toBe(true);
    expect(runs.filter((r) => r.move)).toHaveLength(src.traces.length);
    chapters += positions.length;
    parts += runs.length;
    traces += src.traces.length;
    steps += src.traces.flatMap((t) => t.steps).length;
    hints += runs.flatMap((r) => r.hints).length;
    scenes += runs.flatMap((r) => r.scenes).length;
    const v = version(id);
    expect(load(checkpoint(v)).plan).toEqual(v.plan);
    for (const unit of v.plan.units) unit.mode = "C";
    expect(
      v.plan.units.filter((_, i) => chapterBridge(v.plan, i + 1))
    ).toHaveLength(src.traces.filter((t) => !t.extra).length);
  }
  expect([chapters, parts, hints, traces, steps, scenes]).toEqual([
    19988, 2209, 4344, 95, 258, 733
  ]);
});
it("uses directed pacing only on eligible milestones, without promoting word hits or restoring removed beats", () => {
  const p = startLineup(lead);
  const legacy = { ...p };
  delete legacy.rhythm;
  expect(chapterPace(legacy, 2)).toEqual({
    rounds: 8,
    count: 6
  });
  expect(chapterPace(p, 2)).toEqual({ rounds: 3, count: 6 });
  expect(chapterPace(startLineup(support), 2).rounds).toBe(1);
  expect(chapterBridge(p, 2)).toBeUndefined();
  p.units[1]!.mode = "C";
  expect(chapterBridge(p, 2)?.move).toContain("试卖");
  p.direction = "不要附加剧情";
  expect(chapterBridge(p, 2)).toBeUndefined();
  p.direction = "";
  p.units[1]!.mode = "A";
  expect(chapterPace(p, 2).rounds).toBe(1);
  p.units[1]!.mode = "C";
  moveUnit(p, p.units[2]!.id, 1);
  expect(chapterPace(p, 3).rounds).toBe(1);
  expect(chapterBridge(p, 3)).toBeUndefined();
  p.units.splice(1, 1);
  expect(chapterBridge(p, 2)).toBeUndefined();
});
it("sends the chosen supporting technique, not excerpts or edition metadata, saves only the active outline and verifies restored assignments", () => {
  const v = version(),
    r = routeFor(support).find((x) => x.move)!;
  v.plan.units[0]!.bridge = { book: support, to: r.to, move: r.move! };
  v.nextNote = "本轮临时补充";
  const prompts = [lineupPrompt(v.plan, false), chapterJob(v, false)!.prompt];
  advance(v);
  expect(chapterJob(v, false)!.prompt).not.toContain(r.move!);
  const file = checkpoint(v);
  for (const s of prompts) {
    expect(s).toContain(r.move!);
    expect(s).not.toContain("src-");
  }
  for (const s of [...prompts, JSON.stringify(file)]) {
    for (const c of r.steps!) expect(s).not.toContain(c.quote);
    expect(s).not.toContain(entriesFor(support)[0]!.title);
  }
  expect(JSON.stringify(file)).not.toContain("fixture");
  expect(JSON.stringify(file)).not.toContain(v.nextNote);
  const restored = load(file);
  expect(restored.plan).toEqual(v.plan);
  expect(trackFor(restored)?.batches[0]?.model).toBe("local");
  expect(() => load({ ...file, shelf: "wrong" })).toThrow();
  expect(() =>
    readCheckpoint("一".repeat(maxCheckpointBytes / 2), "local")
  ).toThrow();
  file.plan.units[0]!.bridge!.move = "篡改写法";
  expect(() => load(file)).toThrow();
});
it("retains the previous ending, goals and remaining balances, requires literal actions on closing and keeps trial tracks separate", () => {
  const v = version(lead, 2);
  v.plan.units[1]!.keep = "迟到三十年的系统";
  v.story.units[1]!.scene += "迟到三十年的系统";
  const j = chapterJob(v, false)!;
  expect(j.terms).toEqual([]);
  expect(j.prompt).not.toContain("服装展示");
  const a = advance(v);
  const b = chapterJob(v, false)!;
  const material = JSON.parse(b.prompt.split("\n").at(-1)!);
  expect(material.previousEnding).toEqual(a.chapters.at(-1));
  expect(material.carry).toEqual(a.ledger);
  expect(material.upNext).toBeUndefined();
  v.finishNow = true;
  const close = chapterJob(v, false)!;
  expect(close.terms).toEqual(["迟到三十年的系统"]);
  expect(
    readBatch(JSON.stringify(reply(b)), close, v, "fixture")
  ).toMatchObject({ absent: close.terms });
  advance(v);
  expect(chapterJob(v, true)?.arc).toBe(3);
  expect(chapterJob(load(checkpoint(v)), false)?.first).toBe(13);
  v.start = 1;
  expect(trackFor(v)).toBeUndefined();
  expect(checkpoint(v).batches).toHaveLength(0);
  v.start = 2;
  expect(forIncubator(trackFor(v), false)).toContain("从第2段起");
  v.story.units[0]!.scene += "另一个方向";
  expect(trackFor(v)).toBeUndefined();
  expect(v.tracks).toHaveLength(1);
});
it("rejects skipped chapters, an incorrect genre, copied quotes, empty accounts and repeated actions across rounds", () => {
  const v = version(lead, 2),
    a = advance(v);
  const job = chapterJob(v, false)!;
  const check = (patch: Partial<ReturnType<typeof reply>>) =>
    readBatch(JSON.stringify({ ...reply(job), ...patch }), job, v, "test");
  expect(check({ genre: "玄幻" })).toBe("batchInvalid");
  expect(check({ ledger: { ...a.ledger, assets: "待填" } })).toBe(
    "batchLedger"
  );
  const { chapters } = reply(job);
  chapters[0]!.n++;
  expect(check({ chapters })).toBe("batchInvalid");
  chapters[0]!.n--;
  chapters[0]!.action = a.chapters[0]!.action + "呀";
  expect(check({ chapters })).toBe("batchRepeat");
  chapters[0]!.action =
    "工人伸手就把货拿到手里" + sourceRoute(lead)!.traces[0]!.steps[0]!.quote;
  expect(check({ chapters })).toBe("copied");
  const f = checkpoint(v);
  f.batches[0]!.chapters[0]!.n++;
  expect(() => load(f)).toThrow();
});
it("does not let a file confirm a paraphrased setting or smuggle a different arc", () => {
  const v = version();
  v.plan.settings[0]!.locked = true;
  v.plan.settings[0]!.value = "退休补鞋师傅";
  const f = checkpoint(v);
  Object.assign(f.story, {
    confirmations: {
      identity: { n: 1, snapshot: JSON.stringify(v.story.units[0]) }
    }
  });
  const read = load(f);
  expect(reviewLineup(read.plan, read.story).issues[0]?.key).toBe("lockIssue");
  f.story.units[1]!.n = 80;
  expect(() => load(f)).toThrow();
});
it("matches the ordinary bigram test including duplicates and Unicode sequences", () => {
  const index = actionIndex(),
    seen: string[] = [];
  for (const s of [
    "明早再去一趟铁匠铺",
    "明早再去一趟铁匠铺吧",
    "🔧",
    "身边的孩子捧了把铁锤",
    "🔧",
    "🧊",
    "明早再去一趟铁匠铺"
  ]) {
    const duplicate = seen.some((t) => nearCopy(t, s));
    expect(index(s)).toBe(duplicate);
    if (!duplicate) seen.push(s);
  }
});
it("restores a complete long outline without silently truncating it for the incubator", () => {
  const v = version(book("欺神演出"));
  delete v.plan.rhythm; // Pre-choice 532-chapter checkpoint.
  while (chapterJob(v, false)) {
    advance(v);
    if (v.tracks[0]!.batches.length > 200) throw Error("Unbounded");
  }
  const loaded = load(checkpoint(v));
  expect(loaded.tracks[0]!.batches.at(-1)!.chapters.at(-1)!.n).toBeGreaterThan(
    500
  );
  expect(chapterJob(loaded, true)).toBeUndefined();
  expect(forIncubator(trackFor(loaded), true)).toBeUndefined();
}, 12000);

it("allows extending a short arc one round at a time without leaking the choice to the next arc or losing the extension on reload", () => {
  const v = version();
  expect(chapterJob(v, false)?.closes).toBe(true);
  v.more = true;
  const job = chapterJob(v, false)!;
  expect(job.closes).toBe(false);
  expect(JSON.parse(job.prompt.split("\n").at(-1)!).rounds).toBe(2);
  advance(v);
  const next = load(checkpoint(v));
  expect(chapterJob(next, false)).toMatchObject({
    arc: 1,
    part: 2,
    closes: true
  });
  next.more = true;
  for (let i = 0; i < 7; i++) advance(next);
  expect(chapterJob(next, false)).toMatchObject({
    part: 9,
    canExtend: false,
    closes: true
  });
  advance(next);
  expect(chapterJob(load(checkpoint(next)), false)?.arc).toBe(2);
});

it("branches from a past correction with no stale future balances or cross-version edits", () => {
  const original = version(lead, 2),
    a = advance(original);
  advance(original);
  const changed = {
    ...a,
    ledger: { ...a.ledger, assets: "已付四毛，余四元二角" }
  };
  const next = reviseRound(original, a, changed, "manual");
  if (typeof next === "string" || "absent" in next) throw Error("No branch");
  expect(trackFor(original)!.batches).toHaveLength(2);
  expect(trackFor(next)!.batches).toHaveLength(1);
  expect(chapterJob(original, false)!.prompt).not.toContain(
    changed.ledger.assets
  );
  expect(chapterJob(load(checkpoint(next)), false)!.prompt).toContain(
    changed.ledger.assets
  );
  next.story.units[0]!.scene = "手改另一版";
  expect(original.story.units[0]!.scene).not.toEqual(
    next.story.units[0]!.scene
  );
  expect(reviseRound(original, a, { ...a, chapters: [] }, "manual")).toBe(
    "batchInvalid"
  );
});
it("offers every later passage separately, never as a silently rewritten milestone", () => {
  let tails = 0,
    books = 0,
    between = 0;
  for (const { workId } of editions) {
    const rows = routeFor(workId),
      extras = rows.filter((r) => r.extra);
    expect(rows.some((r) => r.technique && !r.extra)).toBe(true);
    if (rows.some((r) => r.coda)) {
      books++;
      expect(extras.some((r) => r.extra === "tail")).toBe(true);
    }
    for (const r of extras) {
      if (r.extra === "tail") tails++;
      else between++;
      expect(r.coda).toBe(r.extra === "tail");
      expect(r.anchor).toBeGreaterThanOrEqual(r.from);
      expect(r.anchor).toBeLessThanOrEqual(r.to);
      const p = startLineup(workId),
        original = outline(p);
      expect(appendBridge(p, workId, r.to)).toBeDefined();
      expect(appendBridge(p, workId, r.to)).toBeUndefined();
      expect(outline(p).slice(0, -1)).toEqual(original);
      const u = p.units.at(-1)!;
      expect(u.slot).toBeUndefined();
      expect(u.entry.origin!.chapterIndex).toBe(r.anchor);
      expect(unitTitle(p, u)).toBe(r.technique);
      for (const mode of ["A", "B", "C"] as const) {
        u.mode = mode;
        expect(outline(p).at(-1)).toMatchObject({
          bridge: r.move,
          standalone: true,
          motif: "",
          play: "",
          staging: "",
          uses: [],
          keep: []
        });
      }
    }
  }
  expect([books, tails, between]).toEqual([36, 37, 1]);
});
it("uses only the technique from a supporting epilogue and checks the local locator on reopening", () => {
  const v = version(),
    p = v.plan,
    source = book("身怀武力"),
    r = routeFor(source).find((x) => x.extra === "tail")!;
  const id = appendBridge(p, source, r.to)!;
  moveUnit(p, id, 1);
  p.units[1]!.mode = "C";
  v.start = 2;
  v.story.units.push({
    n: p.units.length,
    setup: "准备下一步",
    scene: unique(40),
    payoff: "买回一条皮带"
  });
  const step = outline(p)[1]!;
  expect(step).toMatchObject({
    borrowed: true,
    standalone: true,
    play: "",
    motif: "",
    bridge: r.move
  });
  expect(step.pattern).toBeUndefined();
  for (const text of [lineupPrompt(p, false), chapterJob(v, true)!.prompt]) {
    expect(text).toContain(r.move);
    for (const s of r.steps!) {
      expect(text).not.toContain(s.quote);
      expect(text).not.toContain(s.event);
    }
    expect(text).not.toContain(r.technique!);
    expect(text).not.toContain("src-");
  }
  advance(v);
  const file = checkpoint(v),
    restored = load(file);
  expect(outline(restored.plan)).toEqual(outline(p));
  expect(chapterJob(restored, false)?.first).toBe(6);
  const arc = file.plan.units[1]!;
  expect(() =>
    load({
      ...file,
      plan: {
        ...file.plan,
        units: file.plan.units.map((u, i) =>
          i === 1 ? { ...u, bridge: undefined } : u
        )
      }
    })
  ).toThrow();
  arc.entry = file.plan.units[0]!.entry;
  expect(() => load(file)).toThrow();
  const t = routeFor(support).filter((r) => r.move);
  expect(appendBridge(p, support, t[0]!.to)).toBeDefined();
  expect(p.units).toHaveLength(maxUnits);
  expect(appendBridge(p, support, t[1]!.to)).toBeUndefined();
});
it("replays the 1.6 file under the unchanged pacing and never skips validation during upgrade", () => {
  const v = version();
  delete v.plan.rhythm;
  for (let i = 0; i < 6; i++) advance(v);
  const old = { ...checkpoint(v), shelf: "1.6.0" };
  const saved = checkpoint(load(old));
  expect(saved.shelf).toBe("1.17.0");
  expect(checkpoint(load({ ...saved, shelf: "1.16.0" }))).toEqual(saved);
  expect(checkpoint(load({ ...saved, shelf: "1.15.1" }))).toEqual(saved);
  expect(checkpoint(load({ ...saved, shelf: "1.15.0" }))).toEqual(saved);
  expect(chapterJob(load(saved), false)?.first).toBe(34);
  expect(() => load({ ...old, shelf: "1.5.0" })).toThrow();
  old.batches[0]!.chapters[0]!.n++;
  expect(() => load(old)).toThrow();
});
it("uses the actual ending for ordinary continuation only after the final arc closes", () => {
  const plan = startLineup(lead);
  const v = version(lead, plan.units.length);
  appendBridge(
    plan,
    support,
    routeFor(support).find((x) => x.extra === "tail")!.to
  );
  const input = (en: boolean) =>
    JSON.parse(continuationJob(v, plan, en)!.prompt.split("\n").at(-1)!);
  expect(input(false).atEnd).toBe(false);
  v.more = true;
  advance(v);
  expect(input(true)).toMatchObject({
    atEnd: false,
    progress: { arc: v.story.units.length, finished: false }
  });
  v.more = false;
  v.finishNow = true;
  const last = advance(v);
  expect(input(false)).toMatchObject({
    atEnd: true,
    progress: { ending: last.chapters.at(-1), ledger: last.ledger }
  });
});
it("branches from the active outline only for a pure tail addition, rejecting replacement or repeated scenes", () => {
  const v = version(),
    plan = startLineup(lead),
    r = routeFor(support).find((x) => x.extra === "tail")!;
  advance(v);
  expect(continuationJob(v, plan, true)).toBeUndefined();
  appendBridge(plan, support, r.to);
  const job = continuationJob(v, plan, false)!;
  const data = JSON.parse(job.prompt.split("\n").at(-1)!);
  expect(data.units.map((u: { n: number }) => u.n)).toEqual([15]);
  expect(data.atEnd).toBe(false);
  expect(data.progress.ending.n).toBe(3);
  expect(job.prompt).not.toContain(r.steps![0]!.quote);
  const write = (n = 15, scene = unique(51)) =>
    continueLineup(
      JSON.stringify({
        title: "不能换掉",
        genre: data.genre,
        units: [{ n, scene, setup: "进城摆摊", payoff: "有人下定钱" }],
        next: "再进一批鞋"
      }),
      v,
      plan,
      "next"
    );
  expect(write(1)).toEqual({ error: "orderIssue" });
  expect(write(15, unique(1))).toEqual({ error: "cannotAppend" });
  const next = write();
  if ("error" in next) throw Error(next.error);
  expect(next.story.title).toBe(v.story.title);
  expect(chapterJob(next, false)?.first).toBe(4);
  expect(trackFor(next)).not.toBe(trackFor(v));
  next.story.units[0]!.scene = "换掉新版本的开头";
  expect(v.story.units[0]!.scene).toBe(unique(0));
  plan.units[0]!.note = "重写第一段";
  expect(continuationJob(v, plan, true)).toBeUndefined();
});

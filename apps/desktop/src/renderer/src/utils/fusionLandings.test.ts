import { expect, it } from "vitest";
import {
  addUnit,
  editions,
  maxUnits,
  outline,
  startLineup
} from "./fusionLineup";
import { lineupData, lineupPrompt } from "./fusionLineupDraft";
import { readLineup } from "./fusionLineupReview";
import {
  chapterLandings,
  chapterLandingRequest,
  currentLandings,
  landingContext,
  landingTargets,
  readLandings
} from "./fusionLandings";
import { placeEpisode, placePair } from "./fusionRuns";
import { episodesForBook, placeWeave } from "./fusionEpisodes";
import { playbooks } from "./fusionPlaybooks";
import { volumeMenu, volumePlan } from "./fusionVolumes";
import { applyRewrite, rewriteJob } from "./fusionRewrite";
import {
  continuationJob,
  continueLineup,
  throughVolume
} from "./fusionContinuation";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import {
  chapterBasis,
  chapterJob,
  readBatch,
  reviseRound,
  trackFor,
  type ChapterBook
} from "./fusionChapters";

const book = (title: string) =>
  editions.find((e) => e.title.startsWith(title))!.workId;
const id = book("人在八零"),
  other = book("修仙界搞回收");
const schema = (prompt: string) => JSON.parse(prompt.split("\n").at(-2)!);
const unique = (i: number) =>
  Array.from({ length: 14 }, (_, j) =>
    String.fromCharCode(0x5100 + i * 14 + j)
  ).join("");
const unit = (n: number, offset = 0) => ({
  n,
  setup: "三家都不肯赊账",
  scene: unique(n + offset),
  payoff: `柜上少了几匹布${n + offset}`
});
const first = {
  n: 1,
  kind: "play",
  action: "女儿把秤杆反过来",
  result: "邻居自愿补了差价"
};
const second = { ...first, kind: "bridge", action: "母亲剪开一截衬布" };
const scene = `${first.action}，${second.action}。`;
function double() {
  const p = startLineup(id);
  p.units[0]!.mode = "C";
  expect(placeEpisode(p, other, 172, 0)).toBeDefined();
  return p;
}
function make(
  plan = double(),
  landings: unknown = [first, second]
): ChapterBook {
  const raw = {
    title: "小店",
    synopsis: "街坊互相帮忙",
    hook: "谁挨家送货",
    next: "明天到省城去",
    genre: lineupData(plan).genre,
    units: outline(plan).map(({ n, unmet }) => ({
      ...unit(n),
      setup: unit(n).setup + unmet.join("、"),
      ...(n === 1 ? { scene, payoff: first.result } : {})
    })),
    landings
  };
  const story = readLineup(JSON.stringify(raw), plan);
  if ("error" in story) throw Error(story.error);
  return { plan, story, start: 1, tracks: [] };
}
const load = (data: unknown) => readCheckpoint(JSON.stringify(data), "test");
it("only asks about real scene picks, from all editions; never adds raw passages or book IDs to the pointer schema", () => {
  expect(editions.length).toBe(45);
  for (const e of editions) {
    const p = startLineup(e.workId);
    expect(landingTargets(outline(p))).toEqual([]);
    expect(schema(lineupPrompt(p, false))).not.toHaveProperty("landings");
    p.units.forEach((u) => (u.mode = "C"));
    expect(landingTargets(outline(p))).toEqual(
      p.units.map((_, i) => ({ n: i + 1, kind: "play" }))
    );
    const prompt = lineupPrompt(p, true);
    expect(schema(prompt).landings).toEqual([
      { n: 1, kind: "play", action: "…", result: "…" }
    ]);
    expect(prompt).not.toContain(e.workId);
    expect(prompt).not.toContain(p.units[0]!.entry.quote);
  }
});
it("counts imported B scenes, two different jobs in one arc, and both halves of a pair", () => {
  const p = double();
  expect(
    addUnit(
      p,
      1,
      editions.find((e) => e.workId === other)!,
      90,
      true
    )
  ).toBeDefined();
  expect(p.units[1]!.mode).toBe("B");
  expect(placePair(p, id, playbooks[id]!.pairs![0]!, [1, 2])).toBeDefined();
  expect(landingTargets(outline(p))).toEqual([
    { n: 1, kind: "play" },
    { n: 1, kind: "bridge" },
    { n: 2, kind: "play" },
    { n: 2, kind: "bridge" },
    { n: 3, kind: "bridge" }
  ]);
  for (const en of [true, false])
    expect(lineupPrompt(p, en)).toContain(
      "1:play, 1:bridge, 2:play, 2:bridge, 3:bridge"
    );
});
it("keeps the story without a trusted locator and never treats a keyword, duplicate label, hook or setup as action", () => {
  const p = double(),
    v = make(p);
  const a = v.story.units[0]!;
  expect(currentLandings(v.story)).toEqual([first, second]);
  const read = (raw: unknown) => readLandings(raw, p, v.story.units);
  for (const patch of [
    { action: "她偷偷多领三尺布" },
    { action: a.setup },
    { result: a.scene },
    { n: 2 },
    { n: "1" },
    { kind: "added" },
    { result: first.action },
    { action: "秤杆反过来" }
  ])
    expect(read([{ ...first, ...patch }])).toEqual([]);
  for (const bad of [
    null,
    "",
    {},
    ["pass"],
    [first, first],
    Array(5).fill(first)
  ])
    expect(read(bad)).toEqual([]);
  expect(read([first, { ...second, action: first.action.slice(1) }])).toEqual(
    []
  );
  a.scene = first.action + "，女儿，把秤杆反过来";
  expect(read([first, { ...second, action: "女儿，把秤杆反过来" }])).toEqual(
    []
  );
  a.scene = first.action.repeat(2);
  expect(read([first])).toEqual([]);
  a.scene = unique(0) + unique(2) + unique(3);
  expect(read([{ ...first, action: a.scene }])).toEqual([]);
  a.scene = scene;
  p.keep = first.action;
  expect(read([first])).toEqual([]);
  expect(currentLandings(make(double(), []).story)).toEqual([]);
});
it("revalidates checkpoint pointers; invalidates even a context edit without losing the prior version or its chapter basis", () => {
  const v = make(double(), [
    { ...first, snapshot: "fake", source: "forged" },
    second
  ]);
  const saved = checkpoint(v);
  expect(saved.story.landings).toEqual([first, second]);
  const restored = load(saved);
  expect(checkpoint(restored)).toEqual(saved);
  const old = restored.story.units[0]!;
  const was = old.setup;
  old.setup += "又来一人";
  expect(currentLandings(restored.story)).toEqual([]);
  expect(checkpoint(restored).story.landings).toBeUndefined();
  old.setup = was;
  expect(currentLandings(restored.story)).toEqual([first, second]);
  saved.story.landings![0]!.action = "其实没有这个行动";
  const invalid = load(saved);
  expect(currentLandings(invalid.story)).toEqual([second]);
  delete saved.story.landings;
  const legacy = load(saved);
  expect(legacy.story.landings).toBeUndefined();
  expect(chapterBasis(legacy.story)).toEqual(chapterBasis(v.story));
});
it("scopes repairs to the selected tactic and never lets a hostile reply change a different arc", () => {
  const p = double();
  p.units[1]!.mode = "C";
  const third = {
    ...first,
    n: 2,
    action: unit(2).scene,
    result: unit(2).payoff
  };
  const v = make(p, [first, second, third]);
  const choice = { scope: "one", n: 1, note: "", tactic: "bridge" } as const;
  const j = rewriteJob(v, choice, false)!;
  expect(j.prompt).toContain("重点补第1段的 bridge");
  expect(j.prompt).toContain("1:play, 1:bridge");
  expect(rewriteJob(v, { ...choice, n: 2 }, false)).toBeUndefined();
  const replacement = unit(1, 40);
  const fixed = {
    ...second,
    action: replacement.scene,
    result: replacement.payoff
  };
  const reply = (landings: unknown) => {
    const out = applyRewrite(
      JSON.stringify({ genre: j.genre, units: [replacement], landings }),
      v,
      j,
      "test"
    );
    if ("error" in out) throw Error(JSON.stringify(out));
    return currentLandings(out.story);
  };
  expect(reply([{ ...third, result: "一句假话" }, fixed])).toEqual([
    fixed,
    third
  ]);
  expect(reply(Array(20).fill(fixed))).toEqual([third]);
  expect(reply(undefined)).toEqual([third]);
  expect(currentLandings(v.story)).toEqual([first, second, third]);
});
it("preserves the prefix on append, volume expansion and rewind, never carrying old pointers into the new prompt", () => {
  const v = make();
  const p = structuredClone(v.plan);
  expect(placeEpisode(p, book("神域囚徒"), 692)).toBeDefined();
  for (const plan of [p, volumePlan(v, volumeMenu(v)!)!.plan]) {
    const j = continuationJob(v, plan, false)!;
    const n = v.plan.units.length + 1;
    expect(schema(j.prompt).landings[0].n).toBe(n);
    expect(JSON.parse(j.prompt.split("\n").at(-1)!)).not.toHaveProperty(
      "landings"
    );
    const units = plan.units.slice(n - 1).map((_, i) => unit(n + i));
    const add = units.map((u) => ({
      n: u.n,
      kind: "bridge",
      action: u.scene,
      result: u.payoff
    }));
    const reply = {
      units,
      genre: lineupData(plan).genre,
      next: "门口来了一车散客",
      landings: [{ ...first, action: "越界替换已有定位" }, ...add]
    };
    const out = continueLineup(JSON.stringify(reply), v, plan, "test");
    if ("error" in out) throw Error(out.error);
    expect(currentLandings(out.story)).toEqual([first, second, ...add]);
    if (plan.volumes) {
      const prev = throughVolume(out, 1, "test");
      if ("error" in prev) throw Error(prev.error);
      expect(currentLandings(prev.story)).toEqual([first, second]);
    }
  }
});
it("requires this chapter’s own action and result, accepts no hook, cross-chapter or self-reported success, and drops stale round edits", () => {
  const v = make(),
    j = chapterJob(v, false)!;
  expect(j.eligible).toEqual(["play", "bridge"]);
  expect(schema(j.prompt).landings[0].n).toBe(j.first);
  const chapters = Array.from({ length: j.count }, (_, i) => ({
    n: j.first + i,
    action: i === 0 ? scene : unique(i + 160),
    result: i === 0 ? first.result : unit(i).payoff,
    hook: "下次该谁去送货"
  }));
  const payload = {
    genre: j.genre,
    arc: j.arc,
    chapters,
    ledger: {
      assets: "还剩三元",
      ties: "女儿帮忙",
      owed: "欠邻居一双鞋",
      next: "寻找废布"
    },
    landings: [first, second]
  };
  for (const x of [
    { result: chapters[0]!.hook },
    { result: chapters[1]!.result },
    { action: v.story.units[0]!.setup },
    { n: 0 },
    { n: j.count + 1 }
  ])
    expect(chapterLandings([{ ...first, ...x }], j, chapters)).toEqual([]);
  const b = readBatch(JSON.stringify(payload), j, v, "test");
  if (typeof b === "string") throw Error(b);
  expect(b.landings).toEqual([first, second]);
  v.tracks.push({ basis: chapterBasis(v.story), start: v.start, batches: [b] });
  const saved = checkpoint(v);
  expect(checkpoint(load(saved))).toEqual(saved);
  const tampered = structuredClone(saved);
  tampered.batches[0]!.landings![0]!.result = chapters[0]!.hook;
  expect(trackFor(load(tampered))!.batches[0]!.landings).toEqual([second]);
  const draft = structuredClone(b);
  draft.chapters[0]!.action += "，不肯收钱";
  const edited = reviseRound(v, b, draft, "test");
  if (typeof edited === "string" || "absent" in edited)
    throw Error(JSON.stringify(edited));
  expect(trackFor(edited)!.batches[0]!.landings).toBeUndefined();
  expect(checkpoint(v)).toEqual(saved);
});
it("carries a choice made before the finale through a handoff, revision and new volume using only the active prefix", () => {
  const v = make();
  const track = {
    basis: chapterBasis(v.story),
    start: 1,
    batches: [] as NonNullable<ReturnType<typeof trackFor>>["batches"]
  };
  v.tracks.push(track);
  let receipt = 0;
  while (chapterJob(v, false)!.arc === 1) {
    const j = chapterJob(v, false)!;
    const chapters = Array.from({ length: j.count }, (_, i) => ({
      n: j.first + i,
      action: unique(200 + j.first + i),
      result: "另有一人拿到了工钱",
      hook: "明天有几辆车会来"
    }));
    const action = "师娘独自把三个名额退还给同行";
    const result = "只剩一家肯借他们一间灶房";
    if (j.closes) {
      receipt = j.first;
      Object.assign(chapters[0]!, {
        action,
        result,
        hook: "掌柜打算再押一笔货款"
      });
    }
    const b = readBatch(
      JSON.stringify({
        arc: j.arc,
        genre: j.genre,
        chapters,
        ledger: {
          assets: "只余一个铜板",
          ties: "师娘改口",
          owed: "工钱已结清",
          next: "谁来点火"
        },
        landings: j.closes
          ? [{ n: receipt, kind: "bridge", action, result }]
          : []
      }),
      j,
      v,
      "fixture"
    );
    if (typeof b === "string" || b.absent.length)
      throw Error(JSON.stringify(b));
    track.batches.push(b);
  }
  const reopened = load(checkpoint(v));
  const jobs = [
    chapterJob(reopened, false)!,
    rewriteJob(reopened, { n: 2, scope: "one", note: "" }, true)!,
    continuationJob(
      reopened,
      volumePlan(reopened, volumeMenu(reopened)!, { recall: 1 })!.plan,
      false
    )!
  ];
  for (const j of jobs) {
    const data = JSON.parse(j.prompt.split("\n").at(-1)!);
    expect(data.recall).toContainEqual({
      n: receipt,
      arc: 1,
      turn: true,
      matches: [],
      action: "师娘独自把三个名额退还给同行",
      result: "只剩一家肯借他们一间灶房"
    });
    expect(j.prompt).not.toContain("掌柜打算再押一笔货款");
  }
  expect(chapterJob(reopened, false, "off")!.recall).toEqual([]);
  expect(
    rewriteJob(reopened, { n: 1, scope: "one", note: "" }, false)!.prompt
  ).not.toContain("独自把三个名额");
  reopened.start = 2;
  expect(chapterJob(reopened, false)!.recall).toEqual([]);
  reopened.start = 1;
  reopened.story.units[0]!.scene = "由学徒出面，另找地方";
  expect(chapterJob(reopened, false)!.recall).toEqual([]);
});
it("does not attribute an early or late chapter to a weave turn that belongs to another round", () => {
  const p = startLineup(id);
  const ep = episodesForBook(id).find((e) => e.thread)!;
  expect(placeWeave(p, id, ep.to)).toBeDefined();
  const step = outline(p).find((s) => s.weave)!;
  for (const phase of ["before", "after"])
    expect(chapterLandingRequest(step, phase, 57, false).eligible).toEqual([]);
  expect(chapterLandingRequest(step, "now", 57, true).eligible).toEqual([
    "bridge"
  ]);
});
it("keeps schema numbers aligned after the first round, even with a second kind and pinned recall", () => {
  const v = make();
  const j = chapterJob(v, false)!;
  const chapters = Array.from({ length: j.count }, (_, i) => ({
    n: j.first + i,
    action: unique(i + 150),
    result: unit(i).payoff,
    hook: "下次该谁去送货"
  }));
  const b = readBatch(
    JSON.stringify({
      genre: j.genre,
      arc: j.arc,
      chapters,
      ledger: {
        assets: "还有三匹布",
        ties: "女儿帮忙",
        owed: "还欠街坊一米",
        next: "去镇口搭车"
      }
    }),
    j,
    v,
    "test"
  );
  if (typeof b === "string") throw Error(b);
  v.tracks.push({ basis: chapterBasis(v.story), start: v.start, batches: [b] });
  const next = chapterJob(v, true, 1)!;
  const form = schema(next.prompt);
  expect(next.first).toBe(chapters.length + 1);
  expect(form.arc).toBe(next.arc);
  expect(form.chapters[0].n).toBe(next.first);
  expect(form.landings[0].n).toBe(next.first);
  expect(form.link.to).toBe(next.first);
});
it("keeps a full board with two pointers per arc inside the existing response limit without weakening it", () => {
  const p = startLineup(id);
  while (p.units.length < maxUnits) {
    expect(
      addUnit(p, 0, p.units[0]!.entry, 100 + p.units.length, false, true)
    ).toBeDefined();
  }
  p.units.forEach((u, i) => {
    u.mode = "C";
    const pick = editions[i]!.workId;
    expect(
      placeEpisode(p, pick, episodesForBook(pick)[0]!.to, i)
    ).toBeDefined();
  });
  const rows = p.units.map((_, i) => ({
    n: i + 1,
    setup: "雨".repeat(150),
    scene: unique(i) + "衣".repeat(60) + unique(i + 50) + "针".repeat(62),
    payoff: unique(i + 120) + "布".repeat(136)
  }));
  const landings = landingTargets(outline(p)).map(({ n, kind }) => {
    const row = rows[n - 1]!;
    const from = kind === "play" ? 0 : 74;
    return {
      n,
      kind,
      action: row.scene.slice(from, from + 40),
      result: row.payoff.slice(0, 40)
    };
  });
  expect(landings).toHaveLength(maxUnits * 2);
  const raw = JSON.stringify(
    {
      title: "开店",
      genre: lineupData(p).genre,
      synopsis: "布".repeat(1400),
      hook: "新".repeat(600),
      next: "雨".repeat(300),
      units: rows,
      landings
    },
    null,
    2
  );
  expect(raw.length).toBeLessThan(20000);
  const story = readLineup(raw, p);
  if ("error" in story) throw Error(story.error);
  expect(currentLandings(story)).toEqual(landings);
  expect(readLineup(raw.padEnd(20001), p)).toEqual({ error: "invalid" });
});

it("shows old chapter ranges without crediting a move, a later hook, or another draft", () => {
  const v = make(double(), []);
  const track = {
    basis: chapterBasis(v.story),
    start: 1,
    batches: [
      {
        model: "offline",
        arc: 1,
        part: 1,
        closes: false,
        ledger: { assets: "余三元", ties: "母女", owed: "无", next: "去赶集" },
        chapters: [
          { n: 1, action: scene, result: first.result, hook: "未兑现的事" },
          {
            n: 2,
            action: "女儿关店上街讨债",
            result: "只收回一只鞋",
            hook: "隔壁明天才还钱"
          }
        ],
        landings: [{ ...first, kind: "play" as const }]
      }
    ]
  };
  v.tracks.push(track);
  const view = (n: number, kind: "play" | "bridge") =>
    landingContext(trackFor(v)?.batches ?? [], { n, kind });
  expect(view(1, "play").chapters).toEqual([first]);
  expect(view(1, "play").endings).toEqual([]);
  expect(view(1, "bridge")).toEqual({
    range: { first: 1, last: 2, closed: false },
    chapters: [],
    endings: [{ n: 2, action: "女儿关店上街讨债", result: "只收回一只鞋" }]
  });
  expect(view(2, "bridge").range).toBeUndefined();
  const next = {
    ...track.batches[0]!,
    part: 2,
    closes: true,
    chapters: [
      {
        n: 3,
        action: "女儿拎着鞋去敲门",
        result: "收回三元工钱",
        hook: "后来有人登门"
      }
    ],
    landings: []
  };
  track.batches.push(next);
  expect(view(1, "bridge").range).toEqual({ first: 1, last: 3, closed: true });
  expect(view(1, "bridge").endings.map((r) => r.n)).toEqual([2, 3]);
  v.start = 2;
  expect(view(1, "bridge").endings).toEqual([]);
  v.start = 1;
  v.story.units[0]!.payoff = "改了原稿";
  expect(view(1, "bridge").range).toBeUndefined();
  expect(currentLandings(v.story)).toEqual([]);
});

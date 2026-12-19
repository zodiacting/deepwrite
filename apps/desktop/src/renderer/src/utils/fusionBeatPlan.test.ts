import { it, expect } from "vitest";
import { editions, outline, startLineup } from "./fusionLineup";
import { lineupData, lineupPrompt, lineupSeed } from "./fusionLineupDraft";
import { readLineup, reviewLineup } from "./fusionLineupReview";
import { plannedBeats } from "./fusionBeatPlan";
import { currentLandings } from "./fusionLandings";
import {
  chapterBasis,
  chapterJob,
  readBatch,
  trackFor,
  type ChapterBook
} from "./fusionChapters";
import { placeEpisode } from "./fusionRuns";
import { episodesForBook, episodeRule } from "./fusionEpisodes";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import { rewriteJob, applyRewrite } from "./fusionRewrite";
import {
  continuationJob,
  shorterPlan,
  shortenFuture,
  continueLineup,
  throughVolume
} from "./fusionContinuation";
import { volumeMenu, volumePlan } from "./fusionVolumes";

const book = (name: string) =>
  editions.find((e) => e.title.startsWith(name))!.workId;
const sample = book("神域囚徒");
const parts = [
  "老师傅领来关门弟子，两个人同争旧铺",
  "大勇倒扣空笼验出新灶砌歪了",
  "秀禾夹开四角的馒头，大勇赢来三天钥匙",
  "大勇自己让出半间铺和三张近单换手艺",
  "两家分头交清五站的活计",
  "新客带着铺盖来请大勇收徒"
];
const payoff = "两家各领工钱，铺子只借三天";
const action = parts[3]!;
const raw = (id: number) =>
  Array.from({ length: 14 }, (_, i) =>
    String.fromCharCode(0x5600 + id * 14 + i)
  ).join("");
const unit = (n: number) => ({
  n,
  setup: "后厨站不下两个人",
  scene: raw(n),
  payoff: `小店又领到一份活${n}`
});
function fixture(
  scene = parts.slice(0, 4).join("→"),
  pointer = false,
  dual = false
): ChapterBook {
  const plan = startLineup(book("重生：回到1983"));
  placeEpisode(plan, sample, 692, 0);
  if (dual) plan.units[0]!.mode = "C";
  const src = {
    title: "街角一口灶",
    synopsis: "一家人补笼做小买卖",
    hook: "铺子借给谁",
    next: "试办学徒班",
    genre: lineupData(plan).genre,
    units: outline(plan).map(({ n, unmet }) => ({
      ...unit(n),
      setup: unit(n).setup + unmet.join("、"),
      ...(n === 1 ? { scene, payoff } : {})
    })),
    landings: [
      ...(pointer ? [{ n: 1, kind: "bridge", action, result: payoff }] : []),
      ...(dual
        ? [{ n: 1, kind: "play", action: parts[1], result: payoff }]
        : [])
    ]
  };
  const story = readLineup(JSON.stringify(src), plan);
  if ("error" in story) throw Error(story.error);
  return { plan, story, start: 1, tracks: [] };
}
const input = (prompt: string) => JSON.parse(prompt.split("\n").at(-1)!);
const reopen = (v: ChapterBook) =>
  readCheckpoint(JSON.stringify(checkpoint(v)), "offline");
function advance(v: ChapterBook) {
  const j = chapterJob(v, false)!;
  const chapters = Array.from({ length: j.count }, (_, i) => ({
    n: j.first + i,
    action: raw(j.first + i) + j.terms.join(""),
    result: "两家商定轮换用灶",
    hook: "还有一处缝没补"
  }));
  const b = readBatch(
    JSON.stringify({
      genre: j.genre,
      arc: j.arc,
      chapters,
      landings: [{ kind: "bridge", ...chapters[0] }],
      ledger: {
        assets: "空笼",
        ties: "要还一把刀",
        owed: "欠两根竹篾",
        next: "试蒸馒头"
      }
    }),
    j,
    v,
    "offline"
  );
  if (typeof b === "string" || b.absent.length) throw Error(JSON.stringify(b));
  if (!trackFor(v))
    v.tracks.push({
      basis: chapterBasis(v.story),
      start: v.start,
      batches: []
    });
  trackFor(v)!.batches.push(b);
}
it("recognizes only distinct author-written beats, not punctuation, counts or recycled examples", () => {
  for (const separator of ["→", "\r\n", "\n"])
    expect(plannedBeats(parts.join(separator), 6)).toEqual(parts);
  for (const s of [
    parts.join("。"),
    parts.slice(1).join("→"),
    [...parts, "新客的亲家也进了门"].join("→"),
    [...parts.slice(1), parts[3]].join("→"),
    [...parts.slice(1), "待填"].join("→")
  ])
    expect(plannedBeats(s, 6)).toBeUndefined();
  expect(plannedBeats(parts.join("→"), 6, parts[4])).toBeUndefined();
  expect(plannedBeats(parts.join("→"))).toBeUndefined();
});
it("isolates the current plan, preserves delayed gifts, both picks, handoffs and the last voluntary choice after reopening", () => {
  let v = fixture(undefined, true, true);
  const gift = { kind: "gift", value: "迟到三十年的系统" };
  Object.assign(
    v.plan.settings.find((s) => s.kind === "gift")!,
    gift,
    { locked: true }
  );
  v.story.units[0]!.setup += gift.value;
  // Changing the setup makes old plan citations stale. Refresh through normal import.
  const data = checkpoint(v);
  data.story.landings = [
    { n: 1, kind: "play", action: parts[1]!, result: payoff },
    { n: 1, kind: "bridge", action, result: payoff }
  ];
  v = readCheckpoint(JSON.stringify(data), "offline");
  expect(currentLandings(v.story)).toHaveLength(2);
  for (let i = 0; i < 4; i++) {
    v.finishNow = true;
    v.more = true;
    for (const en of [false, true]) {
      const j = chapterJob(v, en)!;
      const x = input(j.prompt);
      expect(j).toMatchObject({
        beatPlan: true,
        beat: parts[i],
        closes: i === 3,
        canExtend: false
      });
      expect(x.locks).toContainEqual(gift);
      expect(x.method).toMatchObject({
        bridge: parts[i],
        play: i === 1 ? parts[i] : ""
      });
      expect(j.prompt.includes('"kind":"play"')).toBe(i === 1);
      expect(x.method.turnTest).toBeUndefined();
      expect(x.goal.scene).toBe(parts[i]);
      expect(x.goal.payoff).toBe(i === 3 ? payoff : undefined);
      expect(x.carry).toEqual(trackFor(v)?.batches.at(-1)?.ledger);
      expect(x.alreadyDone).toHaveLength(i);
      for (const [index, batch] of (trackFor(v)?.batches ?? []).entries()) {
        expect(x.alreadyDone[index].decisions).toEqual(batch.landings);
        expect(x.alreadyDone[index].decisions[0]).not.toHaveProperty("hook");
        expect(j.recall.some((c) => c.n === batch.landings![0]!.n)).toBe(false);
      }
      for (const other of parts.slice(i + 1))
        expect(j.prompt).not.toContain(other);
      expect(j.prompt).not.toContain("借你十天");
    }
    advance(v);
    v = reopen(v);
    expect(trackFor(v)!.batches.at(-1)!.landings?.[0]?.n).toBe(i * 3 + 1);
  }
  expect(chapterJob(v, false)?.arc).toBe(2);
});
it("does not guess a split from older prose, resurrect example deadlines on edits, or mark a plan as performed", () => {
  for (const [scene, point] of [
    [parts.join("。"), true],
    [parts.join("。"), false],
    [parts.slice(1).join("→"), false]
  ] as const) {
    const v = fixture(scene, point);
    const j = chapterJob(v, false)!;
    expect(j.wholePlan).toBe(true);
    expect(j.beat).toBeUndefined();
    expect(input(j.prompt).goal.scene).toBe(scene);
    expect(j.prompt).not.toContain("借你十天");
    const seed = lineupSeed(v.plan, false, reviewLineup(v.plan, v.story))!;
    expect(seed.arc).toContain(scene);
    expect(seed.arc).not.toContain("借你十天");
  }
  const v = fixture();
  advance(v);
  const s = v.story.units[0]!,
    old = s.scene;
  s.scene = parts.slice(0, 3).join("→");
  expect(trackFor(v)).toBeUndefined();
  expect(chapterJob(v, false)?.wholePlan).toBe(true);
  s.scene = old;
  expect(chapterJob(v, false)?.part).toBe(2);
  const seed = lineupSeed(v.plan, false, reviewLineup(v.plan, v.story))!;
  expect(seed.arc).toContain(old);
  expect(seed.arc).not.toContain("借你十天");
});
it("keeps the original 3–6 round pacing for every source group without importing its example or quote", () => {
  let groups = 0,
    beats = 0;
  const base = fixture();
  for (const { workId } of editions)
    for (const episode of episodesForBook(workId)) {
      const v = structuredClone(base);
      delete v.plan.units[0]!.bridge;
      placeEpisode(v.plan, workId, episode.to, 0);
      const n = episode.steps.length;
      v.story.units[0]!.scene = parts.slice(0, n).join("→");
      for (let i = 0; i < n; i++) {
        const j = chapterJob(v, false)!;
        const x = input(j.prompt);
        expect(j.beat).toBe(parts[i]);
        expect(x.method.bridge).toBe(parts[i]);
        expect(j.closes).toBe(i === n - 1);
        expect(j.prompt).not.toContain(episode.steps[i]!.act);
        expect(j.prompt).not.toContain(episode.steps[i]!.quote);
        advance(v);
        beats++;
      }
      groups++;
    }
  expect([groups, beats]).toEqual([517, 1780]);
}, 20000);
it("uses the same scene contract on a new plan, rewrite, append and volume, and preserves the prior plan on rewind", () => {
  const v = fixture();
  const p = structuredClone(v.plan);
  placeEpisode(p, book("修仙界搞回收"), 172);
  for (const en of [true, false]) {
    const j = rewriteJob(
      v,
      { n: 1, scope: "one", note: "", tactic: "bridge" },
      en
    )!;
    for (const prompt of [
      lineupPrompt(v.plan, en),
      j.prompt,
      continuationJob(v, p, en)!.prompt
    ])
      expect(prompt).toContain(episodeRule(en));
    const row = {
      ...v.story.units[0]!,
      scene: [
        "北街药铺请母女两个当众试方",
        "女儿掂出一包药末受潮变重",
        "母亲一口尝出药末混了糖粉",
        "掌柜同意按净重补货，娘俩要了称药的活"
      ].join("\n"),
      payoff: "原来的坐堂先生打发徒弟来学分拣"
    };
    const next = applyRewrite(
      JSON.stringify({ genre: j.genre, units: [row] }),
      v,
      j,
      "fixture"
    );
    if ("error" in next) throw Error(next.error);
    expect(chapterJob(next, en)?.beat).toContain("北街药铺");
  }
  const plan = volumePlan(v, volumeMenu(v)!)!.plan;
  const job = continuationJob(v, plan, false)!;
  if (
    outline(plan)
      .slice(v.plan.units.length)
      .some((t) => t.episode)
  )
    expect(job.prompt).toContain(episodeRule(false));
  const units = plan.units
    .slice(v.plan.units.length)
    .map((_, i) => unit(v.plan.units.length + i + 1));
  const out = continueLineup(
    JSON.stringify({
      units,
      genre: lineupData(plan).genre,
      next: "街口又来了一车客人"
    }),
    v,
    plan,
    "offline"
  );
  if ("error" in out) throw Error(out.error);
  const prev = throughVolume(out, 1, "offline");
  if ("error" in prev) throw Error(prev.error);
  expect(chapterJob(prev, false)?.beat).toBe(parts[0]);
});

function growth() {
  const v = fixture("娘俩推着小车去给夜班工人送宵夜");
  v.start = 2;
  v.story.units[1]!.scene = parts.slice(0, 3).join(" → ");
  return v;
}
it("paces new growth by choices rather than filling the source span, carrying actual outcomes across save and rewrite", () => {
  let v = growth();
  const schedule = (s: string) =>
    JSON.parse(
      s
        .split("\n")
        .find((x) => x.startsWith("choices="))!
        .slice("choices=".length)
    );
  for (const en of [true, false]) {
    const pitch = lineupPrompt(v.plan, en);
    expect(schedule(pitch)).toContainEqual({ n: 2, count: 3 });
    expect(schedule(pitch)).not.toContainEqual(
      expect.objectContaining({ n: 1 })
    );
    expect(
      schedule(rewriteJob(v, { n: 2, scope: "one", note: "" }, en)!.prompt)
    ).toEqual([{ n: 2, count: 3 }]);
  }
  for (let i = 0; i < 3; i++) {
    const job = chapterJob(v, false)!;
    expect(job).toMatchObject({
      part: i + 1,
      rounds: 3,
      count: 6,
      closes: i === 2,
      choice: { action: parts[i] }
    });
    const q = input(job.prompt);
    expect(q.goal.scene).toBe(parts[i]);
    expect(q.goal.payoff).toBe(i === 2 ? v.story.units[1]!.payoff : undefined);
    for (const s of parts.slice(i + 1)) expect(job.prompt).not.toContain(s);
    expect(q.alreadyDone).toHaveLength(i);
    if (i) {
      const prior = trackFor(v)!.batches[i - 1]!;
      expect(q.alreadyDone.at(-1)).toMatchObject({
        opening: prior.chapters[0]!.action,
        action: prior.chapters.at(-1)!.action,
        last: prior.chapters.at(-1)!.result
      });
      expect(q.carry).toEqual(prior.ledger);
      expect(q.alreadyDone.at(-1).action).not.toBe(parts[i - 1]);
    }
    advance(v);
    v = reopen(v);
  }
  expect(chapterJob(v, true)).toMatchObject({ first: 19, arc: 3 });
  const file = checkpoint(v);
  expect(() =>
    readCheckpoint(
      JSON.stringify({ ...file, plan: { ...file.plan, rhythm: "wrong" } }),
      "bad"
    )
  ).toThrow();
});
it("compresses only unplayed decisions and postpones the last choice across extra rounds", () => {
  const v = growth();
  advance(v);
  v.finishNow = true;
  const early = chapterJob(v, true)!;
  expect(early.choice?.action).toBe(parts.slice(1, 3).join(" → "));
  expect(early.prompt).not.toContain(parts[0]);
  expect(input(early.prompt).goal.payoff).toBe(v.story.units[1]!.payoff);
  v.finishNow = false;
  advance(v);
  v.more = true;
  for (let n = 0; n < 2; n++) {
    const more = chapterJob(v, false)!;
    expect(more.choice?.action).toBe("");
    expect(input(more.prompt).goal.payoff).toBeUndefined();
    expect(more.prompt).not.toContain(parts[2]);
    advance(v);
  }
  const closing = chapterJob(reopen(v), false)!;
  expect(closing).toMatchObject({
    part: 5,
    closes: true,
    choice: { action: parts[2] }
  });
  expect(input(closing.prompt).goal.payoff).toBe(v.story.units[1]!.payoff);
});
it("keeps unmarked or edited scenes whole and never promotes a chapter gap to a new action", () => {
  const v = growth(),
    row = v.story.units[1]!;
  for (const s of [
    parts.join("。"),
    parts.slice(0, 2).join("→"),
    [parts[0], parts[0], parts[1]].join("→")
  ]) {
    row.scene = s;
    const j = chapterJob(v, false)!;
    expect(j.choice).toBeDefined();
    expect(j.choice?.action).toBeUndefined();
    expect(input(j.prompt).goal).toEqual(row);
  }
  delete v.plan.rhythm;
  expect(chapterJob(reopen(v), false)!.rounds).toBe(8);
  expect(chapterJob(v, true)!.choice).toBeUndefined();
  expect(lineupPrompt(v.plan, true)).not.toContain("choices=");
});

it("offers an optional shorter branch only at a safe boundary with the selected history and no hidden re-timing", () => {
  const v = growth();
  delete v.plan.rhythm;
  v.start = 1;
  expect(shorterPlan(v)).toBeUndefined();
  for (let i = 0; i < 4; i++) advance(v);
  const before = checkpoint(v);
  v.nextNote = "接住前面那笔工钱";
  expect(shorterPlan(v)?.rounds).toBe(3);
  v.finishNow = true;
  expect(shorterPlan(v)).toBeUndefined();
  v.finishNow = false;
  const next = shortenFuture(v, "local");
  if ("error" in next) throw Error(next.error);
  expect(checkpoint(v)).toEqual(before);
  expect(checkpoint(next).batches).toEqual(before.batches);
  expect(next.nextNote).toBe(v.nextNote);
  expect(chapterJob(reopen(next), false)).toMatchObject({
    arc: 2,
    part: 1,
    rounds: 3,
    first: 13
  });
  expect(chapterJob(v, true)).toMatchObject({
    arc: 2,
    part: 1,
    rounds: 8,
    first: 13
  });
  expect(shorterPlan(next)).toBeUndefined();
  advance(v);
  expect(shorterPlan(v)).toBeUndefined();
  expect(shortenFuture(v, "local")).toEqual({ error: "invalid" });
  v.finishNow = true;
  advance(v);
  v.finishNow = false;
  expect(chapterJob(v, false)!.arc).toBe(3);
  expect(shorterPlan(v)).toBeUndefined();
  v.story.units[0]!.scene = "娘俩不给夜班送饭，给早班送热茶";
  expect(shorterPlan(v)).toBeUndefined();
});

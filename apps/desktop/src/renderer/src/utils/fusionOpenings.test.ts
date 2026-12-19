import { expect, it } from "vitest";
import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts/renderer";
import {
  borrowOpening,
  editOpeningNote,
  openingPair,
  setOpeningPair,
  draftGrowth,
  editions,
  entriesFor,
  linkOpening,
  moveUnit,
  openingFor,
  openingExample,
  openingLead,
  outline,
  proof,
  startLineup,
  type Lineup
} from "./fusionLineup";
import { companionChoices } from "./fusionCompanions";
import { openingRoutes } from "./fusionOpeningRoutes";
import { lineupPrompt, lineupSeed } from "./fusionLineupDraft";
import {
  chapterBasis,
  chapterJob,
  readBatch,
  type ChapterBook
} from "./fusionChapters";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import {
  openingFields,
  openingChange,
  planKey,
  reviseOpening,
  reviseSample
} from "./fusionContinuation";
import { transferMenu } from "./fusionTransfer";
import { readLandings } from "./fusionLandings";
import { openingText } from "./fusionOpeningSample";
import {
  readLineup,
  readableLineupReply,
  validateLineup,
  reviewLineup
} from "./fusionLineupReview";
import { verifyClips } from "./fusionEvidence";
import { volumeMenu, volumePlan } from "./fusionVolumes";

const book = (title: string) =>
  editions.find((e) => e.title.includes(title))!.workId;
const start = (title: string) => startLineup(book(title), [], true);
const version = (plan: Lineup): ChapterBook => ({
  plan,
  story: {
    title: "换个活法",
    synopsis: "带一家人开张",
    hook: "第一桩生意",
    next: "找新的合伙人",
    units: plan.units.map((_, i) => ({
      n: i + 1,
      setup: "接到活计",
      scene: Array.from({ length: 14 }, (_, j) =>
        String.fromCharCode(0x4e00 + i * 14 + j)
      ).join(""),
      payoff: `挣到工钱${i}`
    }))
  },
  start: 1,
  tracks: []
});
const load = (data: unknown) => readCheckpoint(JSON.stringify(data), "local");
it("binds every early move to this edition, keeps full routes out of new plans, and replays all 45 books", async () => {
  expect(editions).toHaveLength(45);
  let total = 0;
  for (const { workId: id, title } of editions) {
    const { segments, moves } = openingFor(id),
      plan = startLineup(id, [], true);
    total += segments.size;
    expect(segments.size).toBeLessThanOrEqual(100);
    expect(moves.length, title).toBe(openingRoutes[id]!.moves.length);
    expect(moves.length).toBeGreaterThanOrEqual(6);
    expect(plan.units).toHaveLength(moves.length);
    expect(openingExample(plan)).toBeTruthy();
    const prompt = lineupPrompt(plan, false),
      seed = lineupSeed(plan, false)!;
    expect(seed, title).toBeDefined();
    expect(lineupSeed(plan, true), title).toBeDefined();
    expect(prompt).toContain("第 2 段 scene");
    expect(prompt).toContain("抽掉第一回");
    expect(prompt).not.toContain(title);
    expect(prompt).not.toContain(openingExample(plan)!);
    expect(prompt).not.toContain(id);
    const steps = outline(plan);
    for (const [i, { entry, gain }] of moves.entries()) {
      expect(segments.has(entry.origin!.chapterIndex)).toBe(true);
      expect(prompt).toContain(gain);
      expect(prompt).not.toContain(entry.quote);
      expect(seed.arc).toContain(gain);
      expect(steps[i]!.uses).toEqual(i ? [i] : []);
      expect(draftGrowth(plan, steps[i]!).authorGoal).toBeUndefined();
    }
    const clips = proof(plan).map((h) => h.clip);
    expect(clips).toHaveLength(moves.length);
    expect(await verifyClips({} as MaomaoxiezuoApi, clips)).toBe(true);
    const data = checkpoint(version(plan));
    expect(data.version).toBe(7);
    expect(planKey(load(data).plan)).toEqual(planKey(plan));
  }
  expect(total).toBe(4240);
  expect([...openingFor(book("她以文章")).segments].at(-1)).toBe(106);
  expect(openingFor(book("没有状元")).segments.has(101)).toBe(true);
  expect(openingFor(book("系统早来")).segments.size).toBe(85);
});
it("carries a specific author choice and both sources, not a sample plot or the source timing", () => {
  const p = start("系统早来"),
    u = p.units[1]!,
    original = u.entry;
  const other = start("重生：回到1983").units[2]!.entry;
  borrowOpening(p, u, other);
  expect(openingLead(p, u)?.entry).toEqual(original);
  expect(openingExample(p)).toBeUndefined();
  p.keep = "系统、迟到三十年";
  p.direction = "父女修车";
  u.note = "把坏车交给女儿练手";
  u.gain = "女儿挣到工钱";
  linkOpening(p);
  expect(outline(p)[1]?.play).toContain("发到人手里");
  expect(outline(p)[2]?.need).toBe("女儿挣到工钱");
  expect(proof(p).map((r) => r.clip.page.chapterId)).toEqual(
    expect.arrayContaining([other.id, original.id])
  );
  const message = lineupPrompt(p, false),
    seed = JSON.stringify(lineupSeed(p, false));
  for (const s of [message, seed]) {
    expect(s).toContain("迟到三十年");
    expect(s).toContain(u.note);
    expect(s).toContain("发到人手里");
    expect(s).not.toMatch(/提前三十年|嫁衣|周于峰|秦长生|系统早来/u);
  }
  const v = version(p);
  v.story.units[0]!.scene = "系统迟到三十年才给父女派下修车差事";
  expect(planKey(load(checkpoint(v)).plan)).toBe(planKey(p));
  borrowOpening(p, u);
  expect(u.entry).toBe(original);
  expect(u.note).toContain("坏车");
  moveUnit(p, u.id, 0);
  expect(u.need).toBe("");
  expect(outline(p)[1]!.uses).toEqual([1]);
  expect(draftGrowth(p, outline(p)[0]!).authorGoal).toBe(u.gain);
});
it("lets the first three chapters pay off a choice, never overwrites an established draft, and rejects forged sources", () => {
  const p = start("系统早来"),
    v = version(p),
    job = chapterJob(v, false)!;
  expect(job.count).toBe(3);
  expect(lineupPrompt(p, false)).toContain("hook 直接写");
  expect(lineupPrompt(p, true)).toContain("actual opening prose");
  expect(job.prompt).toContain(`"openingScene":"${v.story.hook}"`);
  expect(chapterJob({ ...v, start: 2 }, false)!.prompt).not.toContain(
    "openingScene"
  );
  expect(job.prompt).toContain("第1章让主角");
  expect(chapterJob({ ...v, start: 2 }, false)!.prompt).not.toContain(
    "第1章让主角"
  );
  expect(job.prompt).not.toContain(p.units[0]!.gain);
  expect(lineupSeed(p, false, reviewLineup(p, v.story))!.arc).not.toContain(
    p.units[0]!.gain
  );
  const raw = {
    genre: job.genre,
    arc: 1,
    chapters: [
      ["她当场拆掉老车上的一只轮子交给学徒补胎", "路过的女工留下来等她开张"],
      ["她用废胎教女儿找漏气的地方并请熟人过来试车", "老熟客给她留了一份差事"],
      ["她用修车挣来的钱给孩子添了一套自己的工具", "孩子说下一辆车由她自己修"]
    ].map(([action, result], i) => ({
      n: i + 1,
      action,
      result,
      hook: "门外还有一辆车"
    })),
    ledger: {
      assets: "修车工具",
      ties: "女儿帮忙",
      owed: "欠邻居一双鞋",
      next: "寻找胶皮"
    }
  };
  const result = readBatch(JSON.stringify(raw), job, v, "fixture");
  if (typeof result === "string") throw Error(result);
  v.tracks.push({ start: 1, basis: chapterBasis(v.story), batches: [result] });
  const copy = load(checkpoint(v));
  expect(chapterJob(copy, false)!.prompt).not.toContain("openingScene");
  const edit = openingFields(copy.story);
  const renamed = reviseOpening(copy, { ...edit, title: "八零修车摊" }, "作者");
  if ("error" in renamed) throw Error(renamed.error);
  expect(chapterJob(renamed, false)!.first).toBe(4);
  expect(checkpoint(renamed).batches).toEqual(checkpoint(copy).batches);
  const tail = "女儿没听见车胎漏气，先听见了她爹在门口数钱。";
  const sampled = reviseSample(renamed, tail, "作者", true);
  if (!sampled || "error" in sampled) throw Error("no trial");
  expect(checkpoint(sampled).batches).toEqual(checkpoint(renamed).batches);
  expect(chapterJob(sampled, false)!.prompt).not.toContain(tail);
  expect(renamed.story.sample).toBeUndefined();
  const cleared = reviseSample(sampled, "", "作者", true);
  expect(cleared).not.toHaveProperty("story.sample");
  expect(cleared).toHaveProperty("story.hook", renamed.story.hook);
  const revised = reviseOpening(
    renamed,
    {
      ...openingFields(renamed.story),
      hook: "车胎还在漏气，姑娘已经把收据拍上了桌。",
      scene: "她把废胎沉进水里，先让孩子找出第二个破口"
    },
    "作者"
  );
  if ("error" in revised) throw Error(revised.error);
  expect(checkpoint(revised).batches).toHaveLength(0);
  expect(checkpoint(copy).batches).toHaveLength(1);
  const restored = load(checkpoint(revised));
  const first = chapterJob(restored, false)!;
  expect(first.first).toBe(1);
  expect(first.prompt).toContain(revised.story.hook);
  expect(first.prompt).toContain(revised.story.units[0]!.scene);
  expect(first.prompt).not.toContain("修车工具");
  const seed = transferMenu(
    restored,
    reviewLineup(restored.plan, restored.story),
    false
  ).single!;
  expect(seed.hook).toBe(revised.story.hook);
  expect(seed.opening).toBeUndefined();
  expect(seed.arc).toContain(revised.story.units[0]!.scene);
  expect(copy.story.hook).toBe(edit.hook);
  expect(copy.story.title).toBe(edit.title);
  expect(renamed.story.hook).toBe(edit.hook);
  expect(chapterJob(copy, false)!.prompt).toContain("修车工具");
  const bad = checkpoint(v);
  bad.plan.units[1]!.entry = entriesFor(book("冒名九品官")).find(
    (c) => c.origin!.chapterIndex > 106
  )!.id;
  expect(() => load(bad)).toThrow();
  expect(() => load({ ...checkpoint(v), version: 1 })).toThrow();
  const saved = structuredClone(checkpoint(v));
  expect(() =>
    load({ ...saved, plan: { ...saved.plan, opening: false } })
  ).toThrow();
  saved.plan.settings[0]!.locked = true;
  saved.plan.settings[0]!.value = "并未选择的职业";
  expect(() => load(saved)).toThrow();
  const hidden = checkpoint(v);
  hidden.plan.units[0]!.keep = "隐形条件";
  expect(() => load(hidden)).toThrow();
  const menu = volumeMenu(v)!;
  expect(
    menu.pairs.every((o) => openingFor(o.book).segments.has(o.row[1]))
  ).toBe(true);
  expect(
    menu.episodes.every((o) =>
      o.e.steps.every((s) => openingFor(o.book).segments.has(s.n))
    )
  ).toBe(true);
  const next = volumePlan(v, menu);
  expect(next).toBeDefined();
  expect(planKey(load(checkpoint(version(next!.plan))).plan)).toEqual(
    planKey(next!.plan)
  );
});
it("edits only the opening, drops stale borrowed-scene receipts and rejects invalid or copied text", () => {
  const p = start("系统早来"),
    guest = start("重生：回到1983").units[2]!.entry;
  borrowOpening(p, p.units[0]!, guest);
  borrowOpening(p, p.units[1]!, guest);
  const v = version(p);
  v.start = 3;
  v.story.units[0]!.scene = "她把五只糖包送到大伙手里，叫孩子去喊人";
  v.story.units[0]!.payoff = "摊主当场答应让出半间铺面";
  v.story.units[1]!.scene = "她拿新做的鞋样到工人散场的路口给人试穿";
  v.story.units[1]!.payoff = "厂里有人出面订了一打新鞋";
  v.story.landings = readLandings(
    v.story.units.slice(0, 2).map(({ n, scene, payoff }) => ({
      n,
      kind: "play",
      action: scene,
      result: payoff
    })),
    p,
    v.story.units
  );
  expect(v.story.landings).toHaveLength(2);
  const before = checkpoint(v),
    edit = openingFields(v.story);
  expect(
    openingChange(v.story, { ...edit, hook: `  ${edit.hook} ` })
  ).toBeUndefined();
  for (const hook of ["  ", "！！", "甲".repeat(601), guest.quote]) {
    expect(reviseOpening(v, { ...edit, hook }, "作者")).toHaveProperty("error");
  }
  expect(reviseOpening(v, { ...edit, hook: guest.quote }, "作者")).toEqual({
    error: "copied"
  });
  const changed = reviseOpening(
    v,
    { ...edit, setup: "摊主只给她一顿饭的工夫" },
    "作者"
  );
  if ("error" in changed) throw Error(changed.error);
  expect(changed.start).toBe(1);
  expect(changed.story.landings?.map((s) => s.n)).toEqual([2]);
  expect(checkpoint(v)).toEqual(before);
  p.keep = "糖包";
  expect(
    reviseOpening(v, { ...edit, scene: "她到学校门口卖起书包" }, "作者")
  ).toMatchObject({ error: "rewriteIssue", issue: { key: "leadIssue" } });
});
it("pairs two adjacent decisions from real early sources across all 45 leads, without treating examples as history", async () => {
  let cross = 0;
  for (const { workId: id, title, genre } of editions) {
    const plan = startLineup(id, [], true),
      orig = planKey(plan);
    const pair = openingPair(plan)!;
    expect(pair?.active, title).toBe(false);
    const [first, second] = pair.slots;
    expect(second!.n).toBe(first!.n + 1);
    const guest = first!.other.entry.workId;
    expect(companionChoices(id).some((c) => c.idea.book === guest)).toBe(true);
    expect(guest).not.toBe(id);
    expect(guest).toBe(second!.other.entry.workId);
    expect(second!.other.entry.id).not.toBe(first!.other.entry.id);
    if (pair.cross) cross++;
    expect(setOpeningPair(plan, true)).toBe(true);
    expect(setOpeningPair(plan, true)).toBe(false);
    expect(openingPair(plan)?.active).toBe(true);
    expect(openingExample(plan)).toBeUndefined();
    const clips = proof(plan).map((h) => h.clip);
    expect(clips).toHaveLength(plan.units.length + 2);
    expect(await verifyClips({} as MaomaoxiezuoApi, clips)).toBe(true);
    const steps = outline(plan),
      v = version(plan),
      review = reviewLineup(plan, v.story);
    expect(review.issues, title).toEqual([]);
    expect(steps.filter((x) => x.borrowed)).toHaveLength(2);
    expect(steps[second!.n - 1]!.uses).toEqual([first!.n]);
    const saved = checkpoint(v),
      restored = load(saved);
    expect(saved.version).toBe(7);
    expect(openingPair(restored.plan)?.active).toBe(true);
    expect(planKey(restored.plan)).toBe(planKey(plan));
    for (const en of [false, true]) {
      const prompt = lineupPrompt(plan, en),
        early = lineupSeed(plan, en)!,
        accepted = transferMenu(v, review, en).single!;
      expect(early.genre).toBe(genre);
      expect(accepted.genre).toBe(genre);
      for (const { n, main, other, idea } of pair.slots) {
        expect(steps[n - 1]?.play).toBe(other.gain);
        expect(steps[n - 1]?.gain).toBe(main.gain);
        expect(prompt).toContain(idea);
        expect(early.elements).toContain(idea);
        expect(accepted.elements).not.toContain(idea);
        expect(accepted.arc).toContain(v.story.units[n - 1]!.scene);
        expect(chapterJob({ ...v, start: n }, en)!.prompt).not.toContain(idea);
        for (const { entry } of [main, other]) {
          expect(entry.origin?.automatic).toBeFalsy();
          expect(
            openingFor(entry.workId).segments.has(entry.origin!.chapterIndex)
          ).toBe(true);
          expect(clips.some((c) => c.page.chapterId === entry.id)).toBe(true);
          for (const s of [
            prompt,
            JSON.stringify(early),
            JSON.stringify(accepted)
          ]) {
            expect(s).not.toContain(entry.quote);
            expect(s).not.toContain(entry.title);
            expect(s).not.toContain(entry.workId);
          }
        }
      }
    }
    expect(setOpeningPair(plan, false)).toBe(true);
    expect(planKey(plan)).toBe(orig);
    expect(openingPair(restored.plan)?.active).toBe(true);
  }
  expect(cross).toBe(1);
});
it("never takes over an occupied step, resets only unedited suggestions and leaves the other draft alone", () => {
  const p = start("系统早来");
  p.keep = "迟到三十年";
  p.direction = "父女修车";
  const [a, b] = openingPair(p)!.slots,
    x = a!.unit,
    y = b!.unit;
  for (const blocked of [
    () => {
      y.note = "我先写的";
    },
    () => {
      x.gain = "自选目标";
      linkOpening(p);
    },
    () => borrowOpening(p, y, start("她以文章").units[0]!.entry)
  ]) {
    const prev = [{ ...x }, { ...y }];
    blocked();
    const k = planKey(p);
    expect(setOpeningPair(p, true)).toBe(false);
    expect(planKey(p)).toBe(k);
    Object.assign(x, prev[0]);
    Object.assign(y, prev[1]);
    linkOpening(p);
  }
  expect(setOpeningPair(p, true)).toBe(true);
  expect(lineupPrompt(p, false)).toContain("迟到三十年");
  expect(lineupPrompt(p, false)).not.toContain("提前三十年");
  const copy = load(
    checkpoint({ ...version(p), plan: { ...p, keep: "" } })
  ).plan;
  const custom = "用修车摊半天的工钱换工具";
  editOpeningNote(p, x, custom);
  expect(y.note).toBe("");
  expect(setOpeningPair(p, false)).toBe(false);
  expect(lineupPrompt(p, true)).toContain(custom);
  borrowOpening(p, x);
  expect(x.note).toBe(custom);
  expect(y.entry.id).toBe(b!.other.entry.id);
  expect(p.direction).toBe("父女修车");
  expect(p.keep).toBe("迟到三十年");
  const solo = structuredClone(copy);
  borrowOpening(solo, solo.units[2]!);
  expect(solo.units[1]!.note).toBe("");
  expect(solo.units[2]!.note).toBe("");
  expect(outline(solo).filter((u) => u.borrowed)).toHaveLength(1);
  editOpeningNote(copy, copy.units[2]!, "请老顾客当见证");
  expect(lineupPrompt(copy, false)).not.toContain(b!.idea);
  moveUnit(copy, copy.units[1]!.id, 2);
  expect(openingPair(copy)).toBeUndefined();
  expect(lineupPrompt(copy, false)).not.toContain(a!.idea);
  expect(copy.units[1]?.note).toBe("请老顾客当见证");
  expect(outline(copy)[2]!.uses).toEqual([2]);
  expect(setOpeningPair(startLineup(p.book), true)).toBe(false);
});
it("spends the real first decision, not a seaside example or an unplayed win, even without model receipts", () => {
  const p = start("系统早来");
  setOpeningPair(p, true);
  const v = version(p);
  v.start = 2;
  const [first, second] = openingPair(p)!.slots;
  v.story.units[1]!.scene = "她把分得的棉布让给嫂子，换一架旧补胎机";
  v.story.units[1]!.payoff = "嫂子答应让她在院里试三天";
  v.story.units[2]!.scene =
    "她推着补胎机去替门卫修车，跟门卫借下班后半间值班室";
  v.story.units[2]!.payoff = "门卫给她一把值班室钥匙";
  const skipped = chapterJob({ ...v, start: 3 }, false)!.prompt;
  expect(skipped).toContain('"skippedBefore":3');
  expect(skipped).not.toContain('"actual":');
  expect(skipped).not.toContain(second!.other.gain);
  const job = chapterJob(v, false)!;
  expect(job.prompt).not.toContain(first!.other.gain);
  const actions = [
    "把白棉布摊在桌上任嫂子挑选",
    "从柴房里把老旧的补胎机拖出来",
    "拆下漏气的胶管给老师傅看",
    "用旧鞋底替邻家的三轮车垫平后轮",
    "请嫂子亲自骑车带着孩子去集市"
  ];
  const result = "嫂子只肯让出清早两个钟头";
  const batch = readBatch(
    JSON.stringify({
      genre: job.genre,
      arc: 2,
      chapters: actions.map((action, i) => ({
        n: i + 1,
        action,
        result: i === 4 ? result : `父亲给她记了第${i + 1}笔工钱`,
        hook: "值班室还开着灯"
      })),
      ledger: {
        assets: "补胎机",
        ties: "嫂子愿意借院",
        owed: "欠一块新鞋底",
        next: "去问门卫"
      }
    }),
    job,
    v,
    "local"
  );
  if (typeof batch === "string") throw Error(batch);
  v.tracks.push({ start: 2, basis: chapterBasis(v.story), batches: [batch] });
  const restored = load(checkpoint(v)),
    next = chapterJob(restored, false)!;
  expect(next.arc).toBe(3);
  expect(next.prompt).toContain(`"actual":"${result}"`);
  expect(next.prompt).toContain("欠一块新鞋底");
  expect(next.prompt).not.toContain("退潮");
  const seed = lineupSeed(p, false, reviewLineup(p, v.story))!;
  expect(seed.elements).not.toContain("退潮");
  expect(seed.arc).toContain("补胎机");
  v.story.landings = readLandings(
    [
      {
        n: 3,
        kind: "play",
        action: "推着补胎机去替门卫修车",
        result: "门卫给她一把值班室钥匙"
      }
    ],
    p,
    v.story.units
  );
  expect(chapterJob(v, false)!.prompt).toContain(
    '"play":"推着补胎机去替门卫修车"'
  );
  expect(lineupSeed(p, false, reviewLineup(p, v.story))!.elements).toContain(
    "推着补胎机去替门卫修车"
  );
});
it("shows malformed structured replies as readable text instead of raw JSON", () => {
  const raw =
    '{"title":"先把秤扶正","synopsis":"先保住家底","units":[{"n":1,"setup":"欠债","scene":"拦住牵猪的人","payoff":"家底保住"}]}]}';
  const readable = readableLineupReply(raw);
  expect(readable).toContain("书名\n先把秤扶正");
  expect(readable).toContain("第 1 段");
  expect(readable).not.toContain('"title"');
});

it("checks continuations against both books and the exact first two scenes, not a title or a forged snapshot", () => {
  const p = start("系统早来"),
    v = version(p);
  const guest = start("重生：回到1983").units[2]!.entry;
  borrowOpening(p, p.units[1]!, guest);
  const head = "秀兰把修车架往父亲手边推了推：“爹，听听这两根辐条。”";
  const after =
    "老头子不肯闭眼。\n她拿围裙蒙了车轮，只露两根钢丝，老头子这才伸手。";
  const value = { ...v.story, hook: head, genre: entriesFor(p.book)[0]!.genre };
  function read(after: unknown) {
    const s = readLineup(
      JSON.stringify({ ...value, after, sample: { basis: "", text: "假的" } }),
      p
    );
    if ("error" in s) throw Error(s.error);
    return s;
  }
  for (const bad of [
    undefined,
    [],
    { after },
    head + after,
    guest.quote + after,
    p.units[0]!.entry.quote + after,
    "。".repeat(44),
    "甲".repeat(1101),
    v.story.units[0]!.scene
  ])
    expect(openingText(read(bad))).toBe(head);
  const partial = JSON.stringify({ ...value, after }).slice(0, -5);
  const intact = readLineup(partial, p);
  expect(intact).toMatchObject({ title: value.title, hook: head });
  expect(intact).not.toHaveProperty("sample");
  expect(readLineup(partial.padEnd(20001), p)).toHaveProperty("error");
  expect(
    readLineup(
      JSON.stringify({ ...value, units: [{ n: 1, after }] }).slice(0, -5),
      p
    )
  ).toHaveProperty("error");
  v.story = read(after);
  const full = head + "\n\n" + after;
  expect(openingText(v.story)).toBe(full);
  const saved = checkpoint(v);
  expect(saved.version).toBe(7);
  expect(openingText(load(saved).story)).toBe(full);
  expect(chapterJob(v, false)?.prompt).toContain(JSON.stringify(full));
  const review = reviewLineup(p, v.story);
  expect(review.issues).toEqual([]);
  expect(transferMenu(v, review, false).single?.hook).toBe(full);
  expect(transferMenu({ ...v, start: 2 }, review, false).single?.hook).toBe("");
  expect(
    lineupSeed(p, false, review, {
      from: 2,
      to: 3,
      context: [],
      includeNext: false
    })?.hook
  ).toBe("");
  expect(reviseSample(v, after + "！", "模型")).toBeUndefined();
  expect(reviseSample(v, guest.quote, "作者", true)).toBeUndefined();
  const manual = reviseSample(v, after + "父亲笑了。", "作者", true);
  expect(manual).toHaveProperty("story.sample.text", after + "父亲笑了。");
  const retitled = reviseOpening(
    v,
    { ...openingFields(v.story), title: "父女修车铺" },
    "作者"
  );
  expect(retitled).toHaveProperty("story.sample.text", after);
  const rewritten = reviseOpening(
    v,
    { ...openingFields(v.story), hook: "秀兰没开口，父亲就抢过了钳子。" },
    "作者"
  );
  expect(rewritten).not.toHaveProperty("error");
  expect(rewritten).not.toHaveProperty("story.sample");
  const forged = structuredClone(saved);
  forged.story.sample!.text = guest.quote;
  expect(load(forged).story.sample).toBeUndefined();
  const later = structuredClone(saved);
  later.story.units[2]!.payoff = "全家一齐吃上了肉";
  expect(load(later).story.sample?.text).toBe(after);
  v.story.units[1]!.scene = "他只好改了主意，推车回了家";
  expect(openingText(v.story)).toBe(head);
  expect(checkpoint(v).story.sample).toBeUndefined();
  const validated = validateLineup({ ...v.story, genre: value.genre }, p);
  expect(validated).not.toHaveProperty("sample");
});

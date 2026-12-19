import { expect, it } from "vitest";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import type { ChapterBook } from "./fusionChapters";
import {
  editions,
  openingDevices,
  openingPair,
  setOpeningDevice,
  setOpeningPair,
  startLineup
} from "./fusionLineup";
import { lineupSeed } from "./fusionLineupDraft";
import { reviewLineup } from "./fusionLineupReview";
import { openingText, readSample } from "./fusionOpeningSample";
import { canTryOpening } from "./fusionOpeningTake";
import { applyRewrite, rewriteJob } from "./fusionRewrite";

const id = editions.find((e) => e.title.includes("系统早来"))!.workId;
const [late, early] = openingDevices(id, id);
const choice = { n: 1, scope: "opening", note: "让父亲决定接不接活" } as const;
function make(): ChapterBook {
  const plan = startLineup(id, [], true);
  const story = {
    title: "老余家的修车摊",
    synopsis: "秀兰想保住车摊",
    hook: "爹，您别拿我的车架去卖废铁！",
    next: "夜班女工都来找她取车",
    returning: "父亲",
    units: plan.units.map((_, i) => ({
      n: i + 1,
      setup: "事情赶在一块了",
      scene:
        [
          "秀兰把家里的搪瓷缸交给父亲，换他给自己看摊。",
          "她请哥哥送来一摞样纸，画出三种车圈的修法。",
          "她跟着父亲去借工具，门卫却说借雨棚也要钱。 "
        ][i] ??
        Array.from({ length: 15 }, (_, k) =>
          String.fromCharCode(0x5600 + 15 * i + k)
        ).join(""),
      payoff: "邻居送来一盒螺丝"
    }))
  };
  return {
    plan,
    story: {
      ...story,
      sample: readSample(
        plan,
        story,
        "门外的收破烂的伸出手来，说好的一块钱，不能再加了。"
      )!
    },
    tracks: [],
    start: 1
  };
}
function take() {
  return {
    genre: "年代文",
    synopsis: "父女俩合伙支起一个修车摊。",
    hook: "“爹，您给我签个字，今天这两毛就归您了。”",
    after:
      "迟到三十年的系统还当她是个学徒。\n父亲掀开油布，一张验工单底下，实打实地压着两枚硬币。\n“往后都算我的？”",
    units: [
      {
        n: 1,
        setup: "学徒费没交齐",
        scene: "迟到三十年的系统只认师傅，秀兰把父亲请到车摊前给第一辆车验活。",
        payoff: "父亲拿到两毛钱，主动把下一单揽下来。"
      },
      {
        n: 2,
        setup: "接了整车队的活却没钱买工具",
        scene: "她用两毛钱租来一把新扳手，教父亲如何校正车轮。",
        payoff: "车队愿意送车上门，院子却放不下了。"
      }
    ]
  };
}
function run(v: ChapterBook, reply: unknown) {
  return applyRewrite(
    JSON.stringify(reply),
    v,
    rewriteJob(v, choice, false)!,
    "demo"
  );
}
it("touches only the official unoutlined opening; includes fixed handoff, not private samples or examples", () => {
  const v = make();
  expect(canTryOpening(v)).toBe(true);
  const p = v.plan;
  expect(setOpeningPair(p, true)).toBe(true);
  expect(setOpeningDevice(p, p.units[0]!, late!.key)).toBe(true);
  for (const en of [true, false]) {
    const j = rewriteJob(v, choice, en)!;
    expect(j.arcs).toEqual([1, 2]);
    expect(j.prompt).toContain(v.story.units[2]!.scene);
    expect(j.prompt).toContain('"after"');
    for (const s of [
      late!.entry.quote,
      late!.idea,
      v.story.sample!.text,
      v.story.units.at(-1)!.scene,
      ...openingPair(p)!.slots.map((s) => s.idea)
    ])
      expect(j.prompt).not.toContain(s);
  }
  for (const b of [
    { ...v, start: 2 },
    { ...v, plan: startLineup(id) },
    { ...v, tracks: [{ basis: "past", start: 1, batches: [] }] },
    { ...v, plan: { ...p, units: p.units.slice(0, 2) } },
    { ...v, plan: { ...p, volumes: [{ from: 5, recall: 1, hook: "旧卷" }] } }
  ])
    expect(rewriteJob(b, choice, false)).toBeUndefined();
  expect(rewriteJob(v, { ...choice, n: 2 }, false)).toBeUndefined();
});
it("repairs a missing idea and prose together; only the chosen new opening goes into a book and a reopened checkpoint", () => {
  const v = make();
  setOpeningDevice(v.plan, v.plan.units[0]!, late!.key);
  const initial = JSON.stringify(v),
    r = take();
  const next = run(v, {
    ...r,
    title: "删掉书名",
    next: "大结局",
    returning: "哥哥",
    sample: v.story.sample,
    plan: {},
    confirmations: {},
    tracks: [{}]
  });
  if ("error" in next) throw Error(next.error);
  expect(JSON.stringify(v)).toEqual(initial);
  expect(next.story.title).toBe(v.story.title);
  expect(next.story.next).toBe(v.story.next);
  expect(next.story.units.slice(2)).toStrictEqual(v.story.units.slice(2));
  expect(next.story.units.slice(0, 2)).toEqual(r.units);
  expect(next.story.returning).toBe("父亲");
  expect(next.story.synopsis).toBe(r.synopsis);
  const re = readCheckpoint(JSON.stringify(checkpoint(next)), "test");
  expect(openingText(re.story)).toBe(r.hook + "\n\n" + r.after);
  const seed = lineupSeed(re.plan, false, reviewLineup(re.plan, re.story))!;
  expect(seed.hook).toBe(openingText(re.story));
  expect(seed.arc).toContain(r.units[1]!.scene);
  expect(seed.arc).toContain(v.story.units[2]!.scene);
  for (const s of [v.story.hook, v.story.sample!.text, late!.idea])
    expect(JSON.stringify(seed)).not.toContain(s);
});
it("rejects incomplete, stale, contradicted, copied or expanded replies without modifying a draft", () => {
  const v = make();
  setOpeningDevice(v.plan, v.plan.units[0]!, late!.key);
  const initial = JSON.stringify(v),
    r = take();
  for (const edit of [
    {
      hook: v.story.hook + v.story.sample!.text.slice(0, 8),
      after: v.story.sample!.text.slice(8)
    },
    { hook: v.story.hook },
    { hook: r.units[0]!.scene },
    { after: v.story.sample!.text },
    { after: r.hook },
    { after: "" },
    { after: "晚饭后，两个人开始收拾旧零件。" },
    { after: "她靠的不是迟到三十年的系统，全凭好眼力。" },
    { hook: "她相信系统提前三十年就能替自己安排工作。" },
    { synopsis: "提前三十年的系统送来一笔钱。" },
    { after: r.after + late!.entry.quote },
    { genre: "悬疑" },
    { units: [...r.units, v.story.units[2]] },
    { units: r.units.slice().reverse() },
    {
      units: r.units.map((u) => ({
        ...u,
        scene: u.scene.replaceAll("父亲", "哥哥"),
        payoff: u.payoff.replaceAll("父亲", "哥哥")
      }))
    },
    {
      units: r.units.map((u) => ({
        ...u,
        scene: u.scene.replace("迟到三十年", "提前三十年")
      }))
    }
  ]) {
    expect(
      run(v, { ...r, ...edit }),
      JSON.stringify(edit).slice(0, 60)
    ).toHaveProperty("error");
    expect(JSON.stringify(v)).toBe(initial);
  }
  setOpeningDevice(v.plan, v.plan.units[0]!, early!.key);
  expect(run(v, r)).toHaveProperty("error");
});
it("keeps a hand-set term in its original action and a later device out of the first preview", () => {
  const v = make();
  v.plan.keep = "样纸";
  setOpeningDevice(v.plan, v.plan.units[1]!, late!.key);
  const r = take();
  r.after = "父亲接过硬币，弯腰把地上的扳手又捡了起来。";
  r.units[0]!.scene =
    "秀兰只剩下一只好手，她让父亲给客人试骑，好歹把这一单接了下来。";
  r.units[1]!.scene =
    "迟到三十年的系统让她给父亲买新工具，她用两毛钱租来一把扳手。";
  expect(rewriteJob(v, choice, false)!.pin).toContainEqual({
    n: 2,
    value: "样纸"
  });
  expect(run(v, r)).toMatchObject({ error: "rewritePin" });
  r.units[1]!.scene += "她把样纸摊在车轮底下。";
  expect(run(v, r)).not.toHaveProperty("error");
});
it("still permits a single plan edit without accepting new prose from the response", () => {
  const v = make(),
    r = take();
  const next = applyRewrite(
    JSON.stringify({ ...r, units: r.units.slice(0, 1) }),
    v,
    rewriteJob(v, { ...choice, scope: "one" }, false)!,
    "mock"
  );
  if ("error" in next) throw Error(next.error);
  expect(openingText(next.story)).toBe(v.story.hook);
  expect(next.story.synopsis).toBe(v.story.synopsis);
  expect(v.story.sample).toBeDefined();
});

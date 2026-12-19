import { expect, it } from "vitest";
import { bookSelection } from "./fusionCases";
import { editions, startLineup, moveUnit } from "./fusionLineup";
import { lineupPrompt, lineupData, lineupSeed } from "./fusionLineupDraft";
import { readLineup, reviewLineup } from "./fusionLineupReview";
import { confirmArc, locksFor, settingKinds } from "./fusionInheritance";
import { emptyIdea, incubatorPrompt } from "./fusionIncubator";
const book = (prefix: string) =>
  editions.find((e) => e.title.startsWith(prefix))!.workId;
const hunt = book("八零猎户");
function planWithLocks() {
  const p = startLineup(hunt);
  // Four-arc fixture exercises the lock review independently of the growing shelf.
  p.units.splice(4);
  for (const s of p.settings)
    s.locked = ["identity", "opening"].includes(s.kind);
  return p;
}
const quote = "他和妻子到公社解除了婚姻关系";
const story = {
  title: "头一车山货",
  genre: "年代文",
  synopsis: "离婚后从头过日子。",
  hook: "第一顿饱饭",
  next: "老主顾带他去镇上谈生意。",
  units: [
    {
      n: 1,
      setup: "开春时猎户家中断粮。",
      scene: quote + "，搬去了村头。",
      payoff: "自家的口粮保住了。"
    },
    {
      n: 2,
      setup: "只剩下半袋干货。",
      scene: "他背起干货沿路去问食堂的价钱。",
      payoff: "厨师招手留下他。"
    },
    {
      n: 3,
      setup: "村里人不敢走山路。",
      scene: "兄妹俩雇了一辆车接送村里人。",
      payoff: "送货的人多了。"
    },
    {
      n: 4,
      setup: "收购的人压价。",
      scene: "他把两张订单递给掌柜，要求现结。",
      payoff: "掌柜拿出了钱。"
    }
  ]
};
const point = { kind: "opening", n: 1, quote };
function read(anchors: unknown) {
  const result = readLineup(
    JSON.stringify({
      ...story,
      anchors,
      confirmations: {
        opening: { n: 1, snapshot: JSON.stringify(story.units[0]) }
      }
    }),
    planWithLocks()
  );
  if ("error" in result) throw new Error(result.error);
  return result;
}
it("has an edition-specific default with no locked facts, no copied words and no mandatory extra reply fields", () => {
  const rewards = new Set<string>();
  for (const e of editions) {
    const plan = startLineup(e.workId, [bookSelection(e.workId)!]);
    rewards.add(plan.reward);
    const data = lineupData(plan);
    expect(data).toMatchObject({
      locks: [],
      keep: [],
      reward: expect.any(String)
    });
    expect(
      data.units.every((u) => u.gain && u.mode === "B" && !u.motif && !u.play)
    ).toBe(true);
    expect(plan.settings.map((s) => s.kind)).toEqual(settingKinds);
    expect(plan.settings.filter((s) => s.value).length).toBeGreaterThanOrEqual(
      2
    );
    for (const en of [true, false]) {
      const defaultPrompt = lineupPrompt(plan, en);
      expect(defaultPrompt).not.toContain('"anchors"');
      const schema = JSON.parse(defaultPrompt.split("\n").at(-2)!);
      expect(schema.units).toHaveLength(1);
      expect(lineupSeed(plan, en)?.elements).toContain(plan.reward);
    }
    for (const s of plan.settings) if (s.value) s.locked = true;
    const locked = JSON.stringify(lineupData(plan));
    expect(locked).not.toContain(e.title);
    for (const u of plan.units) expect(locked).not.toContain(u.entry.quote);
    expect(lineupSeed(plan, false)?.elements).toContain("锁定设定");
  }
  expect(rewards.size).toBe(45);
});
it("keeps unlocked suggestions local, keeps the growth order, and restores editable exact constraints only on request", () => {
  const plan = planWithLocks();
  expect(locksFor(plan)).toEqual([
    { kind: "identity", value: "猎户" },
    { kind: "opening", value: "离婚" }
  ]);
  plan.settings[0]!.value = "木匠";
  plan.settings[1]!.locked = false;
  moveUnit(plan, 2, 0);
  expect(lineupData(plan).units[0]?.gain).toBe("凭手上本事挣到第一笔现钱");
  for (const en of [false, true]) {
    const prompt = lineupPrompt(plan, en);
    expect(prompt).not.toMatch(/猎户|离婚|八十年代|再婚夫妻/);
    expect(prompt).toContain('"value":"木匠"');
    expect(JSON.parse(prompt.split("\n").at(-2)!).anchors).toHaveLength(1);
    expect(lineupSeed(plan, en)?.elements).not.toMatch(
      /猎户|离婚|八十年代|再婚夫妻/
    );
  }
  plan.settings[0]!.value = "  ";
  expect(lineupSeed(plan, false)).toBeUndefined();
  const chosen = bookSelection(hunt)!;
  expect(startLineup(hunt, [{ ...chosen, locked: true }]).keep).toBe(
    chosen.keep
  );
  expect(startLineup(hunt, [{ ...chosen, keep: "分家" }]).keep).toBe("分家");
  expect(startLineup(hunt).settings[0]!.value).toBe("猎户");
});
it("retains a corrected time direction in both generation and handoff, independently of a literal lock", () => {
  const p = startLineup(book("人在八零"));
  for (const u of p.units) u.mode = "C";
  const gift = p.settings.find((s) => s.kind === "gift")!;
  gift.value = "系统迟到三十年";
  gift.locked = true;
  const request = lineupPrompt(p, false);
  expect(request).toContain("系统迟到三十年");
  expect(request).not.toMatch(/提前三十年|三十年后/);
  expect(lineupData(p).keep).toEqual([]);
  const seed = lineupSeed(p, false)!;
  expect(seed.elements).not.toMatch(/提前三十年|三十年后/);
  expect(
    incubatorPrompt({ ...emptyIdea, ...seed }, "remix", "", false)
  ).toContain("系统迟到三十年");
});
it("checks quotations against the right arc but never treats a model claim as author approval", () => {
  const p = planWithLocks(),
    s = read([point]);
  const review = reviewLineup(p, s);
  expect(review.settings[0]).toMatchObject({
    kind: "identity",
    n: 1,
    manual: false
  });
  expect(review.settings[1]).toMatchObject({
    kind: "opening",
    suggested: 1,
    quote,
    n: undefined
  });
  expect(review.issues.map((i) => i.key)).toEqual(["lockIssue"]);
  expect(lineupSeed(p, false, review)).toBeUndefined();
  confirmArc(s, "opening", 1);
  const seed = lineupSeed(p, false, reviewLineup(p, s))!;
  expect(seed.elements).toContain("开局事件 #1：离婚");
  expect(JSON.stringify(seed)).not.toMatch(/snapshot|confirmations|anchors/);
  s.units[0]!.scene = "他接下了第一笔镇上的订单。";
  expect(reviewLineup(p, s).settings[1]?.suggested).toBeUndefined();
  expect(lineupSeed(p, false, reviewLineup(p, s))).toBeUndefined();
  s.units[0]!.scene = "他离婚后把剩下的最后一袋粮背回娘家。";
  expect(lineupSeed(p, false, reviewLineup(p, s))).toBeTruthy();
  p.keep = "必须逐字出现";
  expect(lineupSeed(p, false, reviewLineup(p, s))).toBeUndefined();
});
it("drops fake, duplicate, wrong-number and unrequested locators without losing the arcs", () => {
  for (const anchors of [
    null,
    {},
    [point, point],
    [{ ...point, n: 2 }],
    [{ ...point, n: "1" }],
    [{ ...point, quote: "凭空捏造的定位句子" }],
    [{ ...point, kind: "era" }],
    [{ ...point, quote: "离婚后从头过日子。" }]
  ]) {
    const s = read(anchors);
    expect(s.anchors).toEqual([]);
    expect(s.units).toHaveLength(4);
    expect(reviewLineup(planWithLocks(), s).settings[1]?.n).toBeUndefined();
  }
});

it("asks the author to review a negated fact rather than relying on the matching words", () => {
  const p = planWithLocks(),
    s = read([]);
  s.units[0]!.setup = "老周并不是猎户，两人也没有离婚。";
  const check = reviewLineup(p, s);
  expect(check.settings.map((x) => x.n)).toEqual([undefined, undefined]);
  expect(lineupSeed(p, false, check)).toBeUndefined();
});
it("shows the selected scope in plain language and transfers only details the author chose", () => {
  const p = startLineup(hunt);
  const [a, b, c] = p.units;
  a!.mode = "A";
  c!.mode = "C";
  const data = lineupData(p);
  expect(data.units[0]).toMatchObject({
    gain: "",
    need: "",
    play: "",
    motif: ""
  });
  expect(data.units[1]).toMatchObject({ gain: b!.gain, play: "", motif: "" });
  expect(data.units[2]).toMatchObject({
    gain: c!.gain,
    play: c!.entry.focus,
    motif: c!.entry.origin!.keep
  });
  const seed = lineupSeed(p, false)!;
  expect(seed.elements).toContain("#1 只借爽点");
  expect(seed.elements).toContain("#2 跟着主角成长");
  expect(seed.elements).toContain("#3 保留经典场面");
  expect(seed.elements).not.toContain(a!.entry.focus);
  expect(lineupSeed(p, true)!.elements).toContain("#1 Borrow the payoff");
});

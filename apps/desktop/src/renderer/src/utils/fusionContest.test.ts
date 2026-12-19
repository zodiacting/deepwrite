import { expect, it } from "vitest";
import { sourceShelf, caseHighlight } from "./fusionCases";
import {
  readRoutes,
  readDecision,
  readDevelopment,
  shuffled,
  type Route
} from "./fusionContest";
import { routePrompt, developPrompt } from "./fusionContestPrompt";
import { blendPrompt } from "./smartFusion";
const rows = [0, 3].map((index, i) => ({
  ...caseHighlight(sourceShelf.cases[index]!, "shelf", sourceShelf.version),
  keep: i ? "拜师" : "系统、迟到三十年",
  selected: true
}));
const routes: Route[] = [
  {
    path: "contrast",
    premise: "徒弟成了老师傅的顶头上司",
    first: "系统迟到三十年，娘给当技师的闺女敬茶拜师",
    next: "她靠新手艺给老厂挣来订单",
    later: "师傅反过来给徒弟打工",
    moves: ["系统迟到三十年却只认新师傅", "娘向女儿拜师得了工牌"]
  },
  {
    path: "desire",
    premise: "失业的她要让全家吃上自己的饭",
    first: "她用迟到三十年的系统补发的磨盘开了粉坊",
    next: "卖粉赚的钱和拜师礼替村里修了桥",
    later: "她能去县城接孩子放学",
    moves: ["迟到三十年的系统补交磨盘", "她收下拜师礼用来修桥"]
  },
  {
    path: "mutation",
    premise: "师傅要先通过徒弟考核才能授课",
    first: "迟到三十年的系统让老会计给新人交拜师学费",
    next: "学费退还给第一个出师的人",
    later: "她重排了全县的工匠名册",
    moves: ["系统迟到三十年把师徒资格颠倒", "他出钱拜师换了教学资格"]
  }
];
const read = (items: Route[]) =>
  readRoutes(JSON.stringify({ routes: items }), rows);
const risks = [
  "师徒笑话不能一直重复",
  "孩子出场太靠后",
  "容易把考级写成流水账"
];
function ballot(order: Route[], ids = [1, 2, 3], winner = 3) {
  const vote = (k: "first" | "next" | "later", i: number, why: string) => ({
    pick: ids[i],
    quote: order[ids[i]! - 1]![k],
    why
  });
  return {
    votes: {
      click: vote("first", 0, "两代倒过来才有趣"),
      stay: vote("next", 1, "小钱能变成乡亲的方便"),
      series: vote("later", 2, "评师的权利可以继续争夺")
    },
    risks,
    winner
  };
}
it("allows only full rosters or one question, rejecting copied passages and malformed data", () => {
  expect(read(routes)?.routes).toEqual(routes);
  expect(readRoutes('{"question":"到底谁来拜师？"}', rows)?.question).toContain(
    "拜师"
  );
  for (const input of [
    "{}",
    "null",
    '{"question":"???","routes":[]}',
    "x".repeat(20001),
    JSON.stringify({ routes: [null, 4, {}] })
  ])
    expect(readRoutes(input, rows)).toBeUndefined();
  expect(read(routes.slice(0, 2))).toBeUndefined();
  expect(read([routes[0]!, routes[1]!, routes[0]!])).toBeUndefined();
  expect(
    read([{ ...routes[0]!, premise: rows[0]!.clip.text }, ...routes.slice(1)])
  ).toBeUndefined();
});
it("rejects missing or reversed terms, bare lists, swapped picks and reskinned scenes", () => {
  const a = routes[0]!,
    b = routes[1]!,
    c = routes[2]!;
  expect(read([{ ...a, moves: [] }, b, c])?.issue).toBe("routeMissing");
  expect(read([{ ...a, first: "娘给女儿敬了茶" }, b, c])).toMatchObject({
    issue: "routeItem",
    path: "contrast",
    item: 1
  });
  for (const moves of [
    a.moves.slice().reverse(),
    ["系统、迟到三十年", "她向人拜师"],
    ["系统提前三十年到", "她向人拜师"]
  ])
    expect(read([{ ...a, moves }, b, c])?.issue).toBe("routeItem");
  for (const replace of [
    { premise: a.premise + "！" },
    { next: a.next, later: a.first + "。" },
    { next: a.next + "了", first: a.first },
    { later: b.next }
  ])
    expect(read([a, { ...b, ...replace }, c])?.issue).toBe("routeRepeat");
});
it("rechecks the vote against its own scene, reasons, risk, and majority", () => {
  const good = ballot(routes, [2, 2, 3], 2);
  const check = (v: unknown) => readDecision(JSON.stringify(v), routes, rows);
  expect(check(good)?.decision).toMatchObject({
    winner: "desire",
    split: false
  });
  for (const votes of [
    null,
    {},
    ...[
      { pick: "2" },
      { pick: 4 },
      { quote: routes[1]!.later },
      { why: "。" },
      { why: rows[1]!.clip.text }
    ].map((v) => ({ ...good.votes, click: { ...good.votes.click, ...v } }))
  ])
    expect(check({ ...good, votes })).toBeUndefined();
  for (const risks of [[], ["aaaa", "aaaa", "cccc"], [...good.risks, "more"]])
    expect(check({ ...good, risks })).toBeUndefined();
  expect(check({ ...good, winner: 1 })).toBeUndefined();
  expect(check(ballot(routes, [1, 2, 3], 1))).toBeUndefined();
});
it("binds the three-way tie breaker and weaknesses to the original paths in all six permutations", () => {
  const seen = new Set();
  for (const a of [0, 0.4, 0.8])
    for (const b of [0.1, 0.9]) {
      const seed = [a, b];
      const order = shuffled(routes, () => seed.shift()!);
      seen.add(order.map((r) => r.path).join(","));
      const decision = readDecision(
        JSON.stringify(ballot(order)),
        order,
        rows
      )!.decision;
      expect(decision.split).toBe(true);
      expect(decision.winner).toBe(order[2]!.path);
      expect(decision.risks[order[1]!.path]).toBe(risks[1]);
    }
  expect(seen.size).toBe(6);
});
it("sends only the opted-in first round excerpts, not labels, prior votes or unrelated routes", () => {
  for (const en of [false, true]) {
    const plan = blendPrompt(rows, "年代文", "写家庭", en, true)!;
    const first = routePrompt(plan, en);
    expect(first).toContain(rows[0]!.clip.text);
    const anonymous = developPrompt(plan, routes, en);
    const single = developPrompt(plan, [routes[0]!], en);
    for (const message of [anonymous, single]) {
      const data = JSON.parse(message.split("\n").at(-1)!);
      expect(data.ingredients[0].keep).toEqual(["系统", "迟到三十年"]);
      for (const hidden of [
        rows[0]!.clip.text,
        rows[0]!.clip.page.book.title,
        "passages",
        '"path"',
        '"contrast"'
      ])
        expect(message).not.toContain(hidden);
    }
    expect(anonymous).toContain('"votes"');
    expect(single).not.toContain('"votes"');
    expect(single).not.toContain(routes[1]!.premise);
  }
});
it("requires the actual chosen beats in order, not a matching book name", () => {
  const r = routes[0]!;
  const story = {
    ...r,
    genre: "年代文",
    title: "改口",
    promise: "变化",
    anchor: "工厂",
    relationships: "母女",
    conflict: "生计",
    gain: "师傅",
    change: "介绍信",
    synopsis: "重新学艺",
    hook: "认师",
    blend: "师徒换位",
    uses: []
  };
  const raw = JSON.stringify(story);
  expect(readDevelopment(raw, r, rows, "年代文")).toBeDefined();
  expect(readDevelopment(raw, r, rows, "古风言情")).toBeUndefined();
  expect(readDevelopment(raw, routes[1]!, rows, "年代文")).toBeUndefined();
  expect(
    readDevelopment(
      JSON.stringify({ ...story, next: r.later, later: r.next }),
      r,
      rows,
      "年代文"
    )
  ).toBeUndefined();
});

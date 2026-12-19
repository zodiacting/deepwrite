import { expect, it } from "vitest";
import { FusionIdeaDraftSchema } from "@maomaoxiezuo/contracts/renderer";
import {
  startLineup,
  lineupScope,
  editions,
  entriesFor,
  outline,
  proof,
  moveUnit,
  addUnit,
  maxUnits,
  unitTitle,
  relatedScenes,
  sourceRange,
  pathFor,
  optionsFor
} from "./fusionLineup";
import { lineupSeed, lineupPrompt } from "./fusionLineupDraft";
import {
  readLineup,
  reviewLineup,
  type LineupStory
} from "./fusionLineupReview";
import {
  matchesThread,
  bookSelection,
  sourceShelf,
  verifyCaseClips
} from "./fusionCases";
import { playbooks } from "./fusionPlaybooks";
import { emptyIdea, incubatorPrompt } from "./fusionIncubator";
const book = (name: string) =>
  editions.find((e) => e.title.startsWith(name))!.workId;
const periods = book("人在八零"),
  history = book("状元是买");
it("links all editorial plans to verified chapters of the matching edition, never passing source passages or titles", async () => {
  expect(editions).toHaveLength(45);
  expect(Object.keys(playbooks).sort()).toEqual(
    editions.map((b) => b.workId).sort()
  );
  let count = 0;
  for (const e of editions) {
    const p = startLineup(e.workId);
    count += p.units.length;
    expect(p.units.length).toBeGreaterThanOrEqual(10);
    expect(
      p.units.every(
        (u) =>
          u.mode === "B" &&
          !u.entry.origin!.automatic &&
          u.gain === playbooks[e.workId]!.gains[u.entry.origin!.chapterIndex]
      )
    ).toBe(true);
    const echoes = outline(p).filter((row) => row.callback);
    expect(echoes).toHaveLength(1);
    expect(echoes[0]!.callback!.from).toBeLessThan(echoes[0]!.n);
    expect(lineupSeed(p, false)?.arc).toContain(echoes[0]!.callback!.move);
    expect(p.loop).toContain("→");
    expect(p.keep).toBe("");
    expect(outline(p).some((u) => u.missing)).toBe(false);
    expect(
      await verifyCaseClips(
        {} as never,
        proof(p).map((x) => x.clip)
      )
    ).toBe(true);
    for (const en of [false, true]) {
      const s = lineupSeed(p, en)!;
      expect(
        FusionIdeaDraftSchema.safeParse({ ...emptyIdea, ...s }).success
      ).toBe(true);
      const form = lineupPrompt(p, en) + JSON.stringify(s);
      for (const u of p.units) {
        expect(form).not.toContain(u.entry.quote);
        expect(form).not.toContain(e.title);
        expect(form).not.toContain(u.entry.event);
        expect(form).not.toContain(e.workId);
      }
    }
  }
  expect(count).toBe(578);
  expect(sourceShelf.cases.length).toBeGreaterThan(20000);
});
it("does not infer dependencies from chapter order and separates the role of similar scenes", () => {
  const p = startLineup(history);
  const poetry = p.units.find((u) => u.slot === 20)!;
  poetry.mode = "C";
  poetry.keep = "诗会";
  poetry.variation = 2;
  moveUnit(p, poetry.id, 0);
  expect(outline(p)[0]).toMatchObject({
    missing: false,
    uses: [],
    keep: ["诗会"],
    n: 1,
    pattern: "临场显才",
    twist: poetry.entry.appeal,
    staging: expect.stringContaining("叫卖")
  });
  expect(
    relatedScenes(poetry.entry).map((c) => c.origin?.chapterIndex)
  ).toContain(551);
  expect(
    relatedScenes(poetry.entry).every(
      (c) => !c.origin?.automatic && c.workId === history
    )
  ).toBe(true);
  expect(new Set(optionsFor(poetry, history)).size).toBe(3);
  const title = p.units.find((u) => u.slot === 744)!;
  const last = p.units.at(-1)!;
  moveUnit(p, title.id, 0);
  expect(outline(p)[0]?.unmet).toEqual([
    p.units.find((u) => u.slot === 743)!.gain
  ]);
  expect(outline(p).at(-1)?.uses).toEqual([1]);
  title.mode = "A";
  expect(outline(p)[0]).toMatchObject({
    gain: "",
    need: "",
    play: "",
    uses: []
  });
  expect(outline(p).at(-1)).toMatchObject({
    missing: true,
    gain: last.gain,
    play: ""
  });
});
it("resolves both inputs after edits, swaps, partial removal and re-inserting a prerequisite", () => {
  const p = startLineup(periods);
  const skill = p.units[1]!,
    shop = p.units[2]!,
    business = p.units[3]!;
  expect(outline(p)[3]?.uses).toEqual([2, 3]);
  expect(outline(p).at(-1)?.uses).toEqual([7, 9]);
  expect(sourceRange(shop.entry)).toBe("第6章–第7章");
  skill.gain = "学会缝纫";
  moveUnit(p, shop.id, 1);
  expect(outline(p)[3]).toMatchObject({
    uses: [3, 2],
    need: "学会缝纫 ＋ " + shop.gain,
    missing: false
  });
  expect(lineupSeed(p, false)?.arc).toContain("#3 + #2");
  moveUnit(p, business.id, 2);
  expect(outline(p)[2]).toMatchObject({
    uses: [2],
    unmet: [skill.gain],
    missing: true
  });
  const story = sample(p);
  story.units[2]!.setup = "她跟师父学会缝纫。";
  expect(reviewLineup(p, story).issues).toEqual([]);
  story.units[2]!.setup = "她买了个算盘。";
  expect(reviewLineup(p, story).issues[0]).toMatchObject({
    key: "setupIssue",
    params: { need: "学会缝纫" }
  });
  const alt = entriesFor(history).find((c) => c.origin?.chapterIndex === 551)!;
  addUnit(p, 1, alt, 20, true);
  expect(outline(p)[1]).toMatchObject({
    borrowed: true,
    play: `${alt.focus}\n${alt.appeal}`,
    gain: shop.gain
  });
  expect(outline(p)[2]?.uses).toEqual([2]);
  p.units.splice(1, 1);
  expect(outline(p)[1]?.unmet).toHaveLength(2);
  addUnit(p, 0, shop.entry, 21);
  expect(outline(p)[2]?.unmet).toEqual([skill.gain]);
  business.need = "";
  expect(outline(p)[2]?.uses).toEqual([]);
});
it("maps reviewed slots to the same edition, preserves reserves, and keeps source facts out of all requests", () => {
  let mapped = 0,
    links = 0,
    count = 0;
  for (const e of editions) {
    const plan = startLineup(e.workId);
    const path = playbooks[e.workId]!.path;
    if (!path) {
      expect(outline(plan).every((u) => !u.need && !u.uses.length)).toBe(true);
      continue;
    }
    mapped++;
    const entries = entriesFor(e.workId);
    const reviewed = entries.filter((c) => pathFor(c));
    expect(reviewed).toHaveLength(Object.keys(path).length);
    expect(lineupScope(plan)).toEqual({
      chapters: e.origin!.chapters,
      highlights: reviewed.length,
      remaining: reviewed.length - plan.units.length
    });
    expect(reviewed.some((c) => pathFor(c)?.extra)).toBe(true);
    expect(
      reviewed.filter((c) => c.origin?.stage === "late").length
    ).toBeGreaterThanOrEqual(2);
    expect(reviewed.length).toBeGreaterThanOrEqual(10);
    expect(new Set(plan.units.map((u) => u.entry.origin!.stage)).size).toBe(3);
    expect(plan.units.length).toBeLessThanOrEqual(14);
    expect(new Set(plan.units.map((u) => u.slot)).size).toBe(plan.units.length);
    expect(reviewed.some((c) => relatedScenes(c).length)).toBe(true);
    expect(
      outline(plan).flatMap((step) => step.uses).length
    ).toBeGreaterThanOrEqual(3);
    const chapters = [
      ...new Set(entries.map((c) => c.origin!.chapterIndex))
    ].sort((a, b) => a - b);
    expect(chapters).toHaveLength(e.origin!.chapters);
    const selected = new Set(reviewed.map((c) => c.origin!.chapterIndex));
    let gap = 0;
    for (const n of chapters) {
      gap = selected.has(n) ? 0 : gap + 1;
      expect(gap).toBeLessThan(100);
    }
    const profile = playbooks[e.workId]!;
    expect(new Set(profile.overview).size).toBe(3);
    expect(new Set(profile.threads.map((t) => t.move)).size).toBe(3);
    expect(bookSelection(e.workId)?.focus).toContain(profile.overview[2]);
    for (let i = 0; i < 3; i++)
      expect(
        entries.some(
          (c) =>
            matchesThread(c, i) &&
            profile.threads[i]!.terms.some((term) => c.quote.includes(term))
        )
      ).toBe(true);
    expect(plan.units.length).toBeLessThan(maxUnits);
    for (const c of reviewed) {
      const row = pathFor(c)!;
      count++;
      for (const ch of row.span ?? [])
        expect(entries.some((x) => x.origin!.chapterIndex === ch)).toBe(true);
      for (const prior of row.uses ?? []) {
        links++;
        expect(prior).toBeLessThan(c.origin!.chapterIndex);
        expect(path[prior]).toBeDefined();
      }
      if (row.extra) {
        const trial = startLineup(e.workId);
        const added = addUnit(
          trial,
          trial.units.length - 1,
          c,
          maxUnits + count
        )!;
        expect(added.slot).toBe(c.origin!.chapterIndex);
        expect(added.gain).toBe(profile.gains[added.slot!]);
        expect(lineupSeed(trial, false)).toBeDefined();
        const req = lineupPrompt(trial, false);
        expect(req).not.toContain(c.quote);
        expect(req).not.toContain(c.event);
      }
    }
    for (const m of ["A", "B", "C"] as const) {
      for (const u of plan.units) u.mode = m;
      const steps = outline(plan);
      expect(steps.filter((row) => row.callback)).toHaveLength(
        m === "A" ? 0 : 1
      );
      const result = lineupSeed(plan, false);
      expect(result).toBeDefined();
      const request = lineupPrompt(plan, false) + JSON.stringify(result);
      expect(request).not.toContain(e.title);
      expect(request).not.toContain(e.workId);
      expect(request).not.toMatch(
        /秦长生|陆玄|林御|王明远|韩卫东|江小白|陈野|周于峰|杨秋梨|赵凡|沈云意|杨凌|宋今昭|老秦/
      );
      expect(request).not.toContain(profile.overview[0]);
      for (const [i, unit] of plan.units.entries()) {
        expect(request).not.toContain(unit.entry.event);
        expect(request).not.toContain(unit.entry.quote);
        expect(steps[i]?.twist).toBe(m === "C" ? unit.entry.appeal : undefined);
        expect(steps[i]?.play).toBe(m === "C" ? unit.entry.focus : "");
        if (m === "A")
          expect(steps[i]).toMatchObject({
            uses: [],
            unmet: [],
            gain: "",
            need: ""
          });
      }
    }
  }
  expect([mapped, count, links]).toEqual([45, 733, 303]);
});
it("carries access into barter then production, without mislabelling the printed chapter", () => {
  const p = startLineup(book("八零猎户"));
  const steps = outline(p);
  const stepAt = (n: number) => steps[p.units.findIndex((u) => u.slot === n)]!;
  expect(stepAt(87).gain).toContain("独家商路");
  expect(stepAt(110).uses).toEqual([stepAt(87).n]);
  expect(stepAt(113).uses).toEqual([stepAt(110).n]);
  expect(sourceRange(p.units.find((u) => u.slot === 157)!.entry)).toBe(
    "第155章–第156章"
  );
});
it("borrows a local move even cross genre; repeats and replacements retain the main genre and do not invent a source", () => {
  const p = startLineup(periods);
  const borrowed = entriesFor(history).find(
    (c) => c.origin?.chapterIndex === 551
  )!;
  const old = p.units[2]!;
  old.mode = "C";
  addUnit(p, 2, borrowed, 30, true);
  const row = outline(p)[2]!;
  expect(row).toMatchObject({
    play: `${borrowed.focus}\n${borrowed.appeal}`,
    borrowed: true,
    gain: old.gain,
    need: old.need,
    motif: ""
  });
  expect(lineupSeed(p, false)?.genre).toBe("年代文");
  expect(lineupPrompt(p, false)).not.toContain("买来的状元");
  addUnit(p, 2, borrowed, 31, false, true);
  expect(outline(p)[3]?.staging).toContain("饭桌");
  expect(proof(p).some((r) => r.clip.text === borrowed.quote)).toBe(true);
  for (let i = 0; i < maxUnits; i++) addUnit(p, 0, borrowed, 32 + i);
  expect(p.units).toHaveLength(maxUnits);
  p.units.forEach((u) => {
    u.mode = "C";
    u.note = "长".repeat(160);
    u.keep = "词".repeat(48);
  });
  expect(lineupSeed(p, false)).toBeUndefined();
});
it("accepts only ordered, newly written actions, verifies term placement and rejects unsupported setup", () => {
  const p = startLineup(periods, [
    { ...bookSelection(periods)!, keep: "系统、迟到三十年" }
  ]);
  expect(unitTitle(p, p.units[0]!)).toContain("迟到三十年");
  expect(lineupPrompt(p, false)).not.toContain("三十年后");
  p.units.splice(3);
  moveUnit(p, 2, 0);
  p.units[1]!.keep = "毛衣";
  const raw = {
    genre: "年代文",
    title: "老妈今天出摊",
    synopsis: "她的系统迟到三十年，头件事是卖掉孩子的小毛衣。",
    hook: "她摸出了第一张订单。",
    next: "娘俩要一起去赶集。",
    units: outline(p).map((u, i) => ({
      n: u.n,
      setup: "她接下帮工的活，才" + u.need,
      scene: [
        "迟到三十年的系统要她找人赎回旧菜园。",
        "她用一件毛衣换了浇地用的水管。",
        "系统迟到三十年又催上学，她去夜校学记账。"
      ][i],
      payoff: "她拿到" + u.gain
    }))
  };
  const parse = () => {
    const result = readLineup(JSON.stringify(raw), p);
    if ("error" in result) return;
    return lineupSeed(p, false, reviewLineup(p, result)) ? result : undefined;
  };
  const story = parse();
  expect(story).toBeTruthy();
  expect(lineupPrompt(p, false)).not.toContain("提前三十年");
  const draft = {
    ...emptyIdea,
    ...lineupSeed(p, false, reviewLineup(p, story!))
  };
  expect(draft.arc).toContain("夜校");
  expect(draft.elements).toContain("迟到三十年");
  expect(incubatorPrompt(draft, "remix", "", false)).toContain("主书编排优先");
  raw.units[1]!.n = 3;
  expect(parse()).toBeUndefined();
  raw.units[1]!.n = 2;
  raw.units[2]!.scene = "系统提醒她交学费，她去夜校学记账。";
  expect(parse()).toBeTruthy(); // the time offset was established in arc one
  raw.units[0]!.scene = "系统要她找人赎回旧菜园。";
  expect(parse()).toBeUndefined(); // synopsis alone cannot supply the missing offset
  raw.units[0]!.scene = story!.units[0]!.scene;
  raw.units[2]!.scene = story!.units[0]!.scene;
  expect(parse()).toBeUndefined();
  raw.units[2]!.scene = story!.units[0]!.scene + "！";
  expect(parse()).toBeUndefined();
  raw.units[2]!.scene = story!.units[2]!.scene;
  raw.units[1]!.scene = "她用一只母鸡换来了一根皮管。";
  expect(parse()).toBeUndefined();
  expect(reviewLineup(p, raw as LineupStory).issues.map((i) => i.key)).toEqual([
    "unitIssue"
  ]);
  raw.units[1]!.scene = story!.units[1]!.scene;
  raw.units[0]!.setup = "平白得到它";
  expect(parse()).toBeUndefined();
  raw.units[0]!.setup = story!.units[0]!.setup;
  raw.next = p.units[0]!.entry.quote;
  expect(parse()).toBeUndefined();
});

const variedActions = [
  "他拿两张皮子抵了欠隔壁的工钱。",
  "妹妹陪他到码头，挨家饭馆问收货的价。",
  "老伙计半路被拦，他绕去车站找来了调度员。",
  "他把当天收的定金摊在桌上，没签那张低价单。",
  "她挨村摸底，教了四个姑娘剪新式样。",
  "孩子们用剩布缝了新书包，送到镇小学去。",
  "老伴守着火给来上工的学徒们熬粥。",
  "他在公社借了辆车，去县里接回老师傅。",
  "仓库管理员掀开篷布，露出一摞新红砖。",
  "大嫂赶在下雪前把炭火送进学校。",
  "老师傅拿出自己的模具教会三个新徒弟。",
  "小儿子用蒲草编成篮子给熟客送梨。",
  "孩子们在草垛旁支起了放映架。",
  "小贩挑着担子给船民们送信。",
  "老三找出一根竹竿，量好了水深。",
  "小妹把裁好的布料摞在墙根。"
];
function sample(plan: ReturnType<typeof startLineup>) {
  const [first, ...rest] = plan.keep.split("、");
  return {
    genre: entriesFor(plan.book)[0]!.genre,
    title: "山货到家",
    synopsis: "从一笔工钱做起。",
    hook: "先吃饱饭。",
    next: "集市的柜台能不能盘下来？",
    units: outline(plan).map(({ n }) => ({
      n,
      setup: n === 1 ? `村里只有他一个${first}。` : "老主顾又来了。",
      scene: variedActions[n - 1]!,
      payoff:
        n === 2
          ? `${rest.join("、")}后，这笔账终于分清了。`
          : "有人把消息带回村子。"
    }))
  };
}
it("accepts terms spread across setup, scene and payoff for every lead without requiring repetition or a marketing mention", () => {
  for (const e of editions) {
    const plan = startLineup(e.workId);
    plan.keep = bookSelection(e.workId)!.keep!;
    const reply = sample(plan);
    const result = readLineup(JSON.stringify(reply), plan);
    if ("error" in result) throw new Error(result.error);
    const review = reviewLineup(plan, result);
    expect(review.issues).toEqual([]);
    expect(review.coverage.every((c) => c.arcs.length > 0)).toBe(true);
    expect(lineupSeed(plan, false, review)?.arc).toContain(
      reply.units[1]!.payoff
    );
    for (const en of [false, true])
      expect(lineupPrompt(plan, en)).toContain(
        en ? "one-off event" : "一次性事件"
      );
  }
});
it("repairs only an unambiguous redundant empty key and preserves valid quoted lookalikes", () => {
  const plan = startLineup(book("八零猎户"));
  const reply = sample(plan);
  const valid = JSON.stringify(reply);
  const damaged = valid.replace(/("payoff":"[^"]+")(?=\})/u, '$1,""');
  expect(damaged).not.toBe(valid);
  const restored = readLineup(damaged, plan);
  expect(restored).not.toHaveProperty("error");
  if ("error" in restored) return;
  expect(restored.units).toHaveLength(plan.units.length);
  expect(restored.units.map((unit) => unit.n)).toEqual(
    plan.units.map((_, i) => i + 1)
  );
  expect(restored.units[0]!.payoff).toBe(reply.units[0]!.payoff);

  reply.units[0]!.scene = '合法文本包含 ,""} 字面符号';
  const lookalike = JSON.stringify(reply);
  const stillValid = readLineup(lookalike, plan);
  expect(stillValid).not.toHaveProperty("error");
  if (!("error" in stillValid))
    expect(stillValid.units[0]!.scene).toBe(reply.units[0]!.scene);
  expect(readLineup('{"x":"\\"",""}', plan)).toHaveProperty("error");
});

it("keeps one-off events distinct from the recurring payoff and reports each gap without counting source labels", () => {
  const plan = startLineup(book("八零猎户"));
  plan.keep = "猎户、离婚";
  const story = sample(plan);
  story.units[0]!.setup = "猎户在大雪封山前最后一趟出门。";
  story.units[1]!.payoff = "猎户、离婚"; // a naked list of labels is not a new scene
  story.title = "猎户离婚";
  story.hook = "离婚后又能攒下钱了。";
  story.synopsis = "离婚";
  story.next = "离婚";
  plan.units[1]!.keep = "码头、订金";
  plan.units[2]!.need = "拿到过磅单";
  let report = reviewLineup(plan, story);
  expect(report.coverage).toEqual([
    { term: "猎户", arcs: [1] },
    { term: "离婚", arcs: [] }
  ]);
  expect(report.issues).toMatchObject([
    { key: "leadIssue", params: { terms: "离婚" } },
    { key: "unitIssue", arc: 2, params: { terms: "订金" } },
    { key: "setupIssue", arc: 3 }
  ]);
  expect(lineupSeed(plan, false, report)).toBeUndefined();
  story.units[1]!.scene = "他拿离婚分得的板车去码头送货，亲自收了订金。";
  story.units[2]!.setup = "他去找仓管，才拿到过磅单。";
  report = reviewLineup(plan, story);
  expect(report.issues).toEqual([]);
  expect(lineupSeed(plan, false, report)?.arc).toContain("离婚分得的板车");
  story.units[0]!.scene = "猎户、离婚";
  story.units[1]!.payoff = "  ";
  expect(reviewLineup(plan, story).issues.map((x) => x.key)).toEqual([
    "actionIssue",
    "fieldIssue"
  ]);
});
it("lets an author remove a suggested premise without removing the lead loop", () => {
  const p = startLineup(book("八零猎户"));
  p.keep = "猎户、离婚";
  const story = sample(p);
  story.units[1]!.payoff = "妹妹给他留了一碗热汤。";
  p.keep = "猎户";
  const reviewed = reviewLineup(p, story);
  expect(reviewed.coverage).toEqual([{ term: "猎户", arcs: [1] }]);
  expect(reviewed.issues).toEqual([]);
  p.keep = "";
  story.units[0]!.setup = "开春第一场雪。";
  const cleared = reviewLineup(p, story);
  expect(cleared.coverage).toEqual([]);
  const seed = lineupSeed(p, false, cleared)!;
  expect(seed.elements).toContain(p.loop);
  expect(seed.elements).not.toContain("【必现：");
  expect(JSON.parse(lineupPrompt(p, false).split("\n").at(-1)!).keep).toEqual(
    []
  );
});
it("never exposes a malformed, mismatched or copied response as an editable draft; rechecks local edits", () => {
  const p = startLineup(book("八零猎户"));
  p.keep = "猎户、离婚";
  const s = sample(p);
  const read = (extra: object) =>
    readLineup(JSON.stringify({ ...s, ...extra }), p);
  expect(readLineup("{", p)).toEqual({ error: "invalid" });
  expect(read({ genre: "历史权谋" })).toEqual({ error: "genreIssue" });
  expect(read({ units: s.units.slice(1) })).toEqual({ error: "orderIssue" });
  expect(read({ units: [...s.units].reverse() })).toEqual({
    error: "orderIssue"
  });
  expect(read({ units: s.units.map((u) => ({ ...u, n: 1 })) })).toEqual({
    error: "orderIssue"
  });
  const quote = p.units[0]!.entry.quote;
  s.units[0]!.payoff = quote;
  s.units[0]!.setup = "他来了。";
  expect(read({})).toEqual({ error: "copied" });
  expect(reviewLineup(p, s).issues.some((i) => i.key === "copied")).toBe(true);
  expect(lineupSeed(p, false, reviewLineup(p, s))).toBeUndefined();
});

it("keeps valid inputs on partial repair, and never forces a borrowed outcome as a literal term", () => {
  const plan = startLineup(periods);
  const [a, b, , d] = plan.units;
  d!.need = `${a!.gain} ＋ ${b!.gain}＋缺本钱`;
  expect(outline(plan)[3]).toMatchObject({ uses: [1, 2], unmet: ["缺本钱"] });
  const local = entriesFor(book("重生：回到1983")).find(
    (c) => c.origin!.chapterIndex === 1213 && pathFor(c)
  )!;
  const added = addUnit(plan, 3, local, 90)!;
  expect(added.keep).toBe("");
  expect(outline(plan)[4]!.play).toContain(local.appeal);
  expect(added.gain).toBe("");
  expect(outline(plan)[4]).toMatchObject({
    uses: [4],
    borrowed: true,
    play: expect.stringContaining(local.focus)
  });
});
it("plays the selected replacement even when the original row was only borrowing growth", () => {
  const plan = startLineup(book("随母改嫁"));
  const old = plan.units.find((u) => u.slot === 159)!;
  const entry = entriesFor(plan.book).find(
    (c) => c.origin!.chapterIndex === 383 && pathFor(c)
  )!;
  const idx = plan.units.indexOf(old);
  const row = addUnit(plan, idx, entry, 21, true)!;
  expect(row.mode).toBe("C");
  expect(row.gain).toBe(old.gain);
  expect(outline(plan)[idx]).toMatchObject({
    play: entry.focus,
    twist: entry.appeal,
    need: old.need
  });
  expect(optionsFor(row, plan.book)).toEqual(
    playbooks[plan.book]!.threads.map((t) => t.move)
  );
});

it("renumbers optional echoes independently and drops stale suggestions after edits or reversal", () => {
  const p = startLineup(periods);
  const from = p.units.find((u) => u.slot === 17)!;
  moveUnit(p, from.id, 8);
  expect(outline(p).at(-1)?.callback?.from).toBe(9);
  moveUnit(p, from.id, p.units.length - 1);
  expect(outline(p).some((s) => s.callback)).toBe(false);
  moveUnit(p, from.id, 6);
  from.gain = "新的手艺";
  expect(outline(p).at(-1)?.callback).toBeUndefined();
});

it("counts only distinct lead highlights, even after repeats, borrowing and replacement", () => {
  const p = startLineup(periods);
  const scope = lineupScope(p);
  expect(scope).toEqual({ chapters: 85, highlights: 16, remaining: 2 });
  const first = p.units[0]!.entry;
  addUnit(p, 0, first, 30, false, true);
  addUnit(p, 1, entriesFor(history)[0]!, 31);
  expect(lineupScope(p)).toEqual(scope);
  const extra = entriesFor(periods).find((c) => pathFor(c)?.extra)!;
  addUnit(p, 0, extra, 32, true);
  expect(lineupScope(p).remaining).toBe(1);
  p.units.splice(1, 1);
  expect(lineupScope(p)).toEqual(scope);
});

import { expect, it } from "vitest";
import { editions, startLineup, entriesFor } from "./fusionLineup";
import { openingPerson, personScene } from "./fusionOpeningPeople";
import { openingChoices, readLineup, reviewLineup } from "./fusionLineupReview";
import { lineupPrompt, lineupSeed } from "./fusionLineupDraft";
import {
  chapterBasis,
  chapterJob,
  type ChapterBook,
  type ChapterBatch
} from "./fusionChapters";
import { transferMenu } from "./fusionTransfer";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import { applyRewrite, rewriteJob } from "./fusionRewrite";
import {
  continuationJob,
  openingFields,
  reviseOpening
} from "./fusionContinuation";
import { volumeMenu, volumePlan } from "./fusionVolumes";
import { emptyIdea, incubatorHandoff } from "./fusionIncubator";

function draft(): ChapterBook {
  const book = editions.find((e) => e.title.includes("系统早来"))!.workId;
  const plan = startLineup(book, [], true);
  plan.keep = "迟到三十年的系统";
  const units = plan.units.map((_, i) => ({
    n: i + 1,
    setup: "第二天店里堆满了活",
    scene: Array.from({ length: 14 }, (_, j) =>
      String.fromCharCode(0x5000 + i * 14 + j)
    ).join(""),
    payoff: `攒到工钱${i}`
  }));
  units[0] = {
    n: 1,
    setup: "父亲怕她耽误养伤，要卖掉修车架",
    scene: "迟到三十年的系统让她听出哪根辐条配短了",
    payoff: "父亲把修车架从废品车上取了下来"
  };
  units[4] = {
    n: 5,
    setup: "柜长只收十辆车的签收条",
    scene: "秀兰把白天的学徒钱先结给了孩子",
    payoff: "父亲掏出工钱要入股，夜摊也算他一份"
  };
  return {
    plan,
    story: {
      title: "厂门口的修车摊",
      synopsis: "一家人一起修车",
      hook: "废品车到了院门口",
      next: "乡里又来了十几辆车",
      units,
      returning: "父亲"
    },
    start: 1,
    tracks: []
  };
}
const seed = (v: ChapterBook, en = false) =>
  transferMenu(v, reviewLineup(v.plan, v.story), en).single!;
const load = (v: ChapterBook) =>
  readCheckpoint(JSON.stringify(checkpoint(v)), "local");
function batch(arc: number): ChapterBatch {
  return {
    arc,
    closes: true,
    part: 1,
    model: "offline",
    chapters: [
      {
        n: arc,
        action: "秀兰捡来一块铁皮当招牌",
        result: "柜长把空柜台腾出来了",
        hook: "父亲想把三轮车卖掉"
      }
    ],
    ledger: {
      assets: "旧手套",
      ties: "父亲答应过来帮忙",
      owed: "还欠夜班钱",
      next: "发工钱"
    }
  };
}
const data = (prompt: string) => JSON.parse(prompt.split("\n").at(-1)!);
it("asks for a returning character only in an opening, never invents one in a legacy pitch", () => {
  const v = draft(),
    { plan, story } = v;
  for (const en of [true, false]) {
    expect(lineupPrompt(plan, en)).toContain('"returning":"…"');
    expect(lineupPrompt(startLineup(plan.book, []), en)).not.toContain(
      '"returning"'
    );
    expect(lineupSeed(plan, en)).not.toHaveProperty("relationships");
  }
  const raw = {
    ...story,
    genre: entriesFor(plan.book)[0]!.genre,
    relationships: "假人物传记"
  };
  const read = (returning: unknown) =>
    readLineup(JSON.stringify({ ...raw, returning }), plan);
  expect(read("父亲")).toMatchObject({ returning: "父亲" });
  expect(read("父亲")).not.toHaveProperty("relationships");
  for (const who of [
    null,
    undefined,
    {},
    ["父亲"],
    "系统",
    "他们",
    "父亲\n",
    "父",
    "未曾出现",
    "秀兰",
    "工钱123",
    "父亲".repeat(7)
  ]) {
    const saved = read(who);
    expect(saved).not.toHaveProperty("error");
    expect(saved).not.toHaveProperty("returning");
  }
  delete story.returning;
  const old = load(v);
  expect(seed(old).conflict).toBe(story.units[0]!.setup);
  expect(seed(old).relationships).toBeUndefined();
});
it("looks only at new actions or consequences and rechecks edits and volume boundaries", () => {
  const { plan, story } = draft();
  const end = story.units[4]!;
  expect(openingPerson(plan, story)).toMatchObject({
    first: { n: 1 },
    later: { n: 5 }
  });
  expect(
    openingPerson(
      { ...plan, volumes: [{ from: 5, recall: 1, hook: "下一卷" }] },
      story
    )
  ).toBeUndefined();
  expect(openingPerson(startLineup(plan.book, []), story)).toBeUndefined();
  end.payoff = "来收账的不是父亲，是舅舅";
  expect(openingPerson(plan, story)).toBeUndefined();
  end.payoff = "柜长当即付清了尾款";
  end.setup = "父亲让她自己做主";
  story.next = "父亲决定搬进城里";
  expect(openingPerson(plan, story)).toBeUndefined();
  end.scene = "父亲把空出来的三轮车交给邻居";
  expect(openingPerson(plan, story)?.later.scene).toBe(end.scene);
  story.units[0]!.payoff = "今日只赚了两毛";
  story.units[3]!.scene = "父亲把新买的工具藏进床底";
  expect(openingPerson(plan, story)).toBeUndefined();
});
it("can follow the explicitly selected person to the eighth segment without promoting shared words", () => {
  const { plan, story } = draft();
  expect(story.units.length).toBeGreaterThanOrEqual(8);
  story.units[7] = {
    n: 8,
    setup: "西厢钥匙留在账房手里。",
    scene: "父亲把当年留住的铺面钥匙交给秀兰，让她决定开不开门。",
    payoff: "她开门接下邻里的年货活，父亲也拿到应得的工钱。"
  };
  const noReturning = { ...story };
  delete noReturning.returning;
  expect(openingPerson(plan, story)).toMatchObject({
    who: "父亲",
    first: { n: 1 },
    later: { n: 8 }
  });
  expect(openingPerson(plan, noReturning)).toBeUndefined();
  expect(
    openingPerson(
      { ...plan, volumes: [{ from: 5, recall: 1, hook: "新卷" }] },
      story
    )
  ).toBeUndefined();
});
it("uses the selected text without re-casting, preserves the book and does not leak across ranges", () => {
  const v = load(draft()),
    { plan, story } = v;
  const review = reviewLineup(plan, story);
  expect(checkpoint(v).version).toBe(7);
  for (const en of [true, false]) {
    const s = seed(v, en);
    expect(s.conflict).toBe(story.units[0]!.setup);
    for (const i of [0, 4])
      expect(s.relationships).toContain(story.units[i]!.payoff);
    expect(s.relationships).not.toContain(story.units[2]!.scene);
    const prompt = incubatorHandoff(
      { ...emptyIdea, ...s },
      { title: story.title },
      en,
      [],
      true
    );
    expect(prompt).toContain(en ? "chosen new cast" : "沿用这版新书里的人物");
    expect(prompt).toContain(plan.keep);
    expect(prompt).not.toMatch(
      /换人物和招数|invent all milestones and events/u
    );
    expect(prompt).toContain("write_approval");
    for (const [from, to] of [
      [1, 4],
      [2, 5]
    ] as const) {
      const partial = lineupSeed(plan, en, review, {
        from,
        to,
        context: [],
        includeNext: false
      })!;
      expect(partial.relationships).toBeUndefined();
      if (from > 1) expect(partial.conflict).toBeUndefined();
    }
  }
  const basis = chapterBasis(story);
  delete story.returning;
  expect(chapterBasis(story)).toBe(basis);
  expect(seed(v).relationships).toBeUndefined();
});
it("keeps actual decisions separate from the plan, the forward hook and stale trials", () => {
  const v = draft(),
    first = batch(1),
    batches = [first, batch(2), batch(3), batch(4)];
  expect(personScene([first], 1, "父亲")).toBeUndefined();
  expect(data(chapterJob(v, false)!.prompt)).not.toHaveProperty("returning");
  v.tracks = [{ basis: chapterBasis(v.story), start: 1, batches }];
  expect(seed(v).relationships).toContain("没找到这个称呼");
  first.chapters[0]!.result = "父亲把嫁妆钱换成一车零件";
  const row = personScene(batches, 1, "父亲")!;
  expect(row.n).toBe(1);
  expect(row).not.toHaveProperty("hook");
  for (const en of [false, true]) {
    const s = seed(v, en);
    expect(s.relationships).toContain(row.result);
    expect(s.relationships).not.toContain(v.story.units[0]!.payoff);
    expect(s.relationships).not.toContain(first.chapters[0]!.hook);
    const input = data(chapterJob(v, en)!.prompt);
    expect(input.returning.outlined).toEqual(row);
    expect(
      input.reference.filter((r: { arc: number }) => r.arc === 1)
    ).toHaveLength(1);
    expect(input.carry).toEqual(batches.at(-1)!.ledger);
    expect(data(chapterJob({ ...v, start: 5 }, en)!.prompt)).not.toHaveProperty(
      "returning"
    );
  }
  v.story.units[0]!.setup = "父亲改口要她照顾弟弟";
  expect(seed(v).relationships).not.toContain(row.result);
  expect(seed(v).conflict).toBe(v.story.units[0]!.setup);
});
it("revises only the later action in a separate draft and shows the earlier stake even when distant", () => {
  const v = draft();
  const original = JSON.stringify(checkpoint(v));
  const job = rewriteJob(v, { n: 5, scope: "one", note: "换个做法" }, false)!;
  expect(job.arcs).toEqual([5]);
  const request = data(job.prompt);
  expect(request.returning).toEqual({ who: "父亲", from: 1, to: 5 });
  expect(request.fixed[0].setup).toBe(v.story.units[0]!.setup);
  const replacement = {
    n: 5,
    setup: "厂门夜里落锁",
    scene: "父亲骑车逐家送还修好的车，挨户讲明上门的价钱",
    payoff: "她接到三个院子的长单"
  };
  const next = applyRewrite(
    JSON.stringify({
      genre: job.genre,
      units: [replacement],
      returning: "别人"
    }),
    v,
    job,
    "fixture"
  );
  if ("error" in next) throw Error(next.error);
  expect(next.story.hook).toBe(v.story.hook);
  expect(seed(next).relationships).toContain(replacement.scene);
  expect(seed(next).relationships).not.toContain(v.story.units[4]!.payoff);
  const changed = reviseOpening(
    next,
    { ...openingFields(next.story), payoff: "柜长收下了她的第一笔押金" },
    "fixture"
  );
  if ("error" in changed) throw Error(changed.error);
  expect(load(changed).story.returning).toBeUndefined();
  expect(JSON.stringify(checkpoint(v))).toBe(original);
});
it("remembers the stake when extending a volume without assuming an outline was written", () => {
  const v = draft();
  const volume = volumePlan(v, volumeMenu(v)!)!;
  const prompt = continuationJob(v, volume.plan, false)!.prompt;
  const input = data(prompt);
  expect(input.returning.who).toBe("父亲");
  expect(input.returning.plan[0].setup).toBe(v.story.units[0]!.setup);
  expect(input.returning.outlined).toEqual([]);
  expect(
    lineupSeed(
      volume.plan,
      false,
      reviewLineup(volume.plan, {
        ...v.story,
        units: volume.plan.units.map(
          (_, i) =>
            v.story.units[i] ?? {
              n: i + 1,
              setup: "下一卷安排",
              scene: `上山去找另一户人家${i}`,
              payoff: "得到一双手套"
            }
        )
      }),
      "latest"
    )?.relationships
  ).toBeUndefined();
});
it("flags setup-only, absent, and negated mentions without breaking legacy progress; prefers an actual decision", () => {
  const v = draft(),
    { plan, story } = v,
    first = story.units[0]!;
  const read = () => openingChoices(plan, story)[0]!;
  expect(read().check).toBe(false);
  first.scene = "她听声认出一根配错的辐条";
  expect(read().missing).toBe(true);
  first.setup += `，${plan.keep}在这时响了`;
  expect(read()).toMatchObject({ check: true, missing: false });
  expect(load(v).story.units[0]!.setup).toBe(first.setup);
  first.scene = "她靠的不是迟到三十年的系统，而是旧日的手艺";
  expect(read().check).toBe(true);
  story.units[2]!.scene =
    "迟到三十年的系统只教过她拆车，她把每个步骤倒过来装好";
  expect(read().unit.n).toBe(3);
  expect(read().check).toBe(false);
  expect(openingChoices(startLineup(plan.book, []), story)).toEqual([]);
});
it("keeps targeted repairs in the chosen arc and declines a reply that loses or negates the requested cue", () => {
  const v = draft(),
    { story, plan } = v;
  const choice = { n: 1, scope: "one" as const, note: "" };
  expect(
    rewriteJob(v, { ...choice, useTerms: ["没选过的梗"] }, false)
  ).toBeUndefined();
  expect(
    rewriteJob(v, { ...choice, followPerson: true }, false)
  ).toBeUndefined();
  const job = rewriteJob(v, { ...choice, useTerms: [plan.keep] }, false)!;
  const returned = rewriteJob(
    v,
    { ...choice, n: 5, followPerson: true },
    true
  )!;
  for (const [j, n, term] of [
    [job, 1, plan.keep],
    [returned, 5, "父亲"]
  ] as const) {
    expect(j.pin).toContainEqual({ n, value: term });
    const unit = {
      n,
      setup: "新工人请假回家",
      scene: `送来扳手的并不是${term}，她决定另外去街口搭个摊子`,
      payoff: "天没黑就排了三行人"
    };
    expect(
      applyRewrite(
        JSON.stringify({ genre: j.genre, units: [unit] }),
        v,
        j,
        "fixture"
      )
    ).toMatchObject({ error: "rewritePin" });
    expect(story.units[n - 1]!.scene).not.toEqual(unit.scene);
  }
});

it("shows one decision only once and pins both the system and the timing when revising it", () => {
  const v = draft();
  v.plan.keep = "系统、迟到三十年";
  const choices = openingChoices(v.plan, v.story);
  expect(choices).toHaveLength(1);
  const { terms, unit } = choices[0]!;
  expect(terms).toEqual(["系统", "迟到三十年"]);
  const job = rewriteJob(
    v,
    { n: unit.n, scope: "one", note: "", useTerms: terms },
    false
  )!;
  expect(job.pin).toEqual(terms.map((value) => ({ n: 1, value })));
  expect(
    applyRewrite(
      JSON.stringify({
        genre: job.genre,
        units: [
          {
            n: 1,
            setup: "有人上门",
            scene: "系统让她先去找会算账的会计来做担保",
            payoff: "迟到三十年，留下印章"
          }
        ]
      }),
      v,
      job,
      "fixture"
    )
  ).toMatchObject({ error: "rewritePin" });
});

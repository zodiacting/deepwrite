import { createSSRApp, effectScope, ref } from "vue";
import { renderToString } from "vue/server-renderer";
import FusionReturn from "../components/FusionReturn.vue";
import FusionRecall from "../components/FusionRecall.vue";
import { useFusionLineupDraft } from "../composables/useFusionLineupDraft";
import { expect, it } from "vitest";
import {
  chapterBasis,
  chapterJob,
  readBatch,
  trackFor,
  type ChapterBook,
  type ChapterBatch
} from "./fusionChapters";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import { editions, startLineup } from "./fusionLineup";
import {
  findPast,
  locateReturn,
  pastActions,
  recallPast
} from "./fusionRecall";

const actions = [
  "阿顺拿着朱砂借票来借染缸，掌柜叫他按手印",
  "他自己转了一圈又回来",
  "阿顺替人寻回金算盘",
  "掌柜见到红木梭子才肯收货",
  "阿顺提走两筐菱角",
  "两人当面销掉朱砂借票，染缸已经归还",
  "东家把对牌交给了商行伙计",
  "伙计押船去江边交货"
];
const batch: ChapterBatch = {
  arc: 1,
  part: 1,
  closes: true,
  model: "fixture",
  ledger: {
    assets: "银镯子",
    ties: "结义",
    owed: "欠一套铜茶壶",
    next: "进货"
  },
  chapters: actions.map((action, i) => ({
    n: i + 1,
    action,
    result: i === 3 ? "准许管仓库三天" : "换来一顿饭",
    hook: "凤尾簪到底是谁的"
  }))
};
it("searches only actual decisions and outcomes by text or exact chapter number", () => {
  const all = pastActions([batch]);
  expect(findPast(all, "  第 4 章 ")).toEqual([all[3]]);
  expect(findPast(all, "4")).toEqual([all[3]]);
  expect(findPast(all, "仓库")).toEqual([all[3]]);
  expect(findPast(all, "铜茶壶")).toEqual([]);
  expect(findPast(all, "凤尾簪")).toEqual([]);
  expect(recallPast([batch], "银镯子、铜茶壶、凤尾簪、自己、回来")).toEqual([]);
  expect(recallPast([batch], "阿顺")).toEqual([]);
});
it("keeps the later change with the matched old promise and limits extra context", () => {
  const chapters = recallPast([batch], "朱砂借票、掌柜、按手印");
  expect(chapters.map((c) => c.n)).toEqual([1, 6]);
  const wished = recallPast([batch], "", { wish: "红木梭子" });
  expect(wished.map((c) => c.n)).toEqual([4]);
  const many = recallPast([batch], actions.join("。"), { included: [1, 3, 8] });
  expect(many).toHaveLength(3);
  expect(many.map((c) => c.n)).toEqual(
    [...new Set(many.map((c) => c.n))].sort((a, b) => a - b)
  );
  expect(many.every((c) => ![1, 3, 8].includes(c.n))).toBe(true);
});
it("respects a one-time pin, a missing choice and explicit opt-out", () => {
  const pick = (choice: number | "off") =>
    recallPast([batch], "红木梭子", { choice, included: [2] });
  expect(pick(2)).toEqual([
    { ...pastActions([batch])[1], matches: [], picked: true }
  ]);
  expect(pick(99)).toEqual([]);
  expect(pick("off")).toEqual([]);
});
it("reserves one slot for a witnessed turn even when words change, without bypassing a pin or opt-out", () => {
  const source: ChapterBatch = {
    ...batch,
    landings: [1, 4].map((n) => ({
      kind: "bridge",
      n,
      action: actions[n - 1]!,
      result: batch.chapters[n - 1]!.result
    }))
  };
  const options = { fromArcs: [1] };
  const row = { ...pastActions([source])[3], turn: true, matches: [] };
  expect(recallPast([source], "", options)).toEqual([row]);
  const full = recallPast([source], actions.join("。"), options);
  expect(full).toHaveLength(3);
  expect(full.filter((c) => c.turn)).toEqual([row]);
  expect(new Set(full.map((c) => c.n)).size).toBe(3);
  expect(recallPast([source], "", { ...options, included: [1, 4] })).toEqual(
    []
  );
  expect(recallPast([source], "", { ...options, choice: "off" })).toEqual([]);
  expect(recallPast([source], "", { ...options, choice: 3 })).toEqual([
    { ...pastActions([source])[2], picked: true, matches: [] }
  ]);
  expect(recallPast([source], "", { fromArcs: [2] })).toEqual([]);
  expect(recallPast([{ ...source, closes: false }], "", options)).toEqual([]);
  expect(recallPast([batch], "", options)).toEqual([]);
  const changed = structuredClone(source);
  changed.chapters[3]!.result = "当日已经退回去";
  expect(recallPast([changed], "", { ...options, included: [1] })).toEqual([]);
});
it("locates exact before-and-after lines, never model commentary, hooks or the wrong chapter", () => {
  const picked = recallPast([batch], "", { choice: 4 })[0]!;
  const link = {
    from: 4,
    to: 6,
    before: "准许管仓库三天",
    after: "当面销掉朱砂借票"
  };
  const read = (data: unknown) => locateReturn(picked, batch.chapters, data);
  expect(read(link)).toEqual({
    from: 4,
    at: { n: 6, before: link.before, after: link.after }
  });
  for (const change of [
    { to: 5 },
    { to: 3, after: actions[2] },
    { to: 4, after: actions[3] },
    { to: 60 },
    { from: 1 },
    { before: "凤尾簪到底是谁的" },
    { after: "凤尾簪到底是谁的" },
    { before: "掌柜从此另眼相看" },
    { after: "销掉" },
    { after: 42 },
    { before: "换来一顿饭", after: "换来一顿饭" }
  ]) {
    expect(read({ ...link, ...change })).toEqual({ from: 4 });
  }
  expect(read(null)).toEqual({ from: 4 });
  expect(
    locateReturn(
      { ...pastActions([batch])[3]!, matches: [] },
      batch.chapters,
      link
    )
  ).toBeUndefined();
});

// Distinct synthetic actions let the real validation and replay run unchanged.
const distinct = (n: number) =>
  Array.from({ length: 14 }, (_, i) =>
    String.fromCharCode(0x5100 + n * 14 + i)
  ).join("");
function draft(): ChapterBook {
  const plan = startLineup(
    editions.find((e) => e.title.startsWith("人在八零"))!.workId
  );
  return {
    plan,
    start: 1,
    tracks: [],
    story: {
      title: "开店",
      synopsis: "街坊互相帮忙",
      hook: "谁挨家送货",
      next: "到省城去",
      units: plan.units.map((_, i) => ({
        n: i + 1,
        setup: "下山进货",
        scene: distinct(i),
        payoff: "拿到红利" + i
      }))
    }
  };
}
const input = (prompt: string) => JSON.parse(prompt.split("\n").at(-1)!);
it("sends witnessed outcomes in order, keeps the link in session only, and isolates a trial start", () => {
  const v = draft();
  const run = {
    basis: chapterBasis(v.story),
    start: 1,
    batches: [] as ChapterBatch[]
  };
  v.tracks.push(run);
  const send = (choice: number | "auto") => {
    const j = chapterJob(v, false, choice)!;
    const chapters = Array.from({ length: j.count }, (_, i) => ({
      n: j.first + i,
      action: distinct(100 + j.first + i) + j.terms.join("，"),
      result: "当场结清工钱",
      hook: "谁去码头送货"
    }));
    const link = {
      from: 1,
      to: j.first,
      before: distinct(101),
      after: chapters[0]!.action
    };
    const b = readBatch(
      JSON.stringify({
        arc: j.arc,
        genre: j.genre,
        chapters,
        link,
        ledger: batch.ledger
      }),
      j,
      v,
      "local"
    );
    if (typeof b === "string" || b.absent.length)
      throw Error(JSON.stringify(b));
    run.batches.push(b);
    return b;
  };
  const first = send("auto");
  expect(first.returnLink).toBeUndefined();
  const q = input(chapterJob(v, false, 1)!.prompt);
  expect(q.previous).toEqual([
    { arc: 1, n: first.chapters.length, result: "当场结清工钱" }
  ]);
  expect(q.recall[0]).toEqual({
    ...pastActions([first])[0],
    picked: true,
    matches: []
  });
  expect(input(chapterJob(v, false, "off")!.prompt)).not.toHaveProperty(
    "recall"
  );
  const second = send(1);
  expect(second.returnLink?.at?.n).toBe(first.chapters.length + 1);
  const save = checkpoint(v);
  expect(JSON.stringify(save)).not.toContain("returnLink");
  Object.assign(save.batches.at(-1)!, { returnLink: second.returnLink });
  const opened = readCheckpoint(JSON.stringify(save), "local");
  expect(trackFor(opened)!.batches.at(-1)?.returnLink).toBeUndefined();
  v.start = 3;
  const partial = input(chapterJob(v, false, 1)!.prompt);
  expect(partial.skippedBefore).toBe(3);
  expect(partial.previous).toEqual([]);
  expect(partial).not.toHaveProperty("recall");
  v.start = 1;
  v.story.title = "另一个版本";
  expect(chapterJob(v, false, 1)!.recall).toEqual([]);
});

it("resets the pin only on acceptance or a change of outline, version or starting point", () => {
  const scope = effectScope();
  try {
    scope.run(() => {
      const a = draft(),
        b = draft();
      const v = ref(a);
      v.value.tracks.push({
        basis: chapterBasis(a.story),
        start: a.start,
        batches: [batch]
      });
      const { recallChoice } = useFusionLineupDraft(ref(a.plan), v, ref(false));
      recallChoice.value = 1;
      v.value.nextNote = "账目已经结清，换成邻居来求情";
      expect(recallChoice.value).toBe(1);
      trackFor(v.value)!.batches.push({ ...batch, arc: 2 });
      expect(recallChoice.value).toBe("auto");
      recallChoice.value = "off";
      v.value.start = 2;
      expect(recallChoice.value).toBe("auto");
      v.value.start = 1;
      recallChoice.value = 2;
      v.value.story.title = "改过的方案";
      expect(recallChoice.value).toBe("auto");
      recallChoice.value = "off";
      v.value = b;
      expect(recallChoice.value).toBe("auto");
    });
  } finally {
    scope.stop();
  }
});

it("renders the selected passage and fallback without implying a successful payoff", async () => {
  const run = {
    start: 1,
    basis: "fixture",
    batches: [{ ...batch, returnLink: { from: 4 } }]
  };
  const state = {
    recallChoice: 4,
    job: { recall: recallPast([batch], "", { choice: 4 }) }
  };
  const html = await renderToString(
    createSSRApp(FusionRecall, { run, state, locked: false })
  );
  expect(html).toContain("这次要接第 4 章的事");
  expect(html).toContain("恢复自动找");
  const fallback = await renderToString(
    createSSRApp(FusionReturn, {
      link: { from: 4 },
      action: actions[3],
      locked: false
    })
  );
  expect(fallback).toContain("没能定位第 4 章");
  expect(fallback).toContain("章纲已保留");
  expect(fallback).toContain(actions[3]!);
  expect(html).toContain(actions[3]!);
  expect(html).not.toContain(batch.ledger.assets);
  const pair = {
    from: 4,
    at: { n: 6, before: "准许管仓库三天", after: "当面销掉朱砂借票" }
  };
  const end = await renderToString(
    createSSRApp(FusionReturn, {
      link: pair,
      locked: true
    })
  );
  expect(end).toContain("到了第 6 章");
  expect(end).toContain(pair.at.before);
  expect(end).toContain(pair.at.after);
  expect(end).not.toContain("恢复自动找");
  expect(end).toContain("disabled");
});

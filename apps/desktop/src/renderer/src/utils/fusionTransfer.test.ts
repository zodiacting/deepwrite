import { expect, it } from "vitest";
import { ref } from "vue";
import { FusionIdeaDraftSchema } from "@maomaoxiezuo/contracts/renderer";
import { useFusionLineupDraft } from "../composables/useFusionLineupDraft";
import {
  chapterBasis,
  chapterText,
  forIncubator,
  trackFor,
  type ChapterBatch,
  type ChapterBook
} from "./fusionChapters";
import { startLineup, editions, outline, volumeLimit } from "./fusionLineup";
import { volumeMenu, volumePlan } from "./fusionVolumes";
import { readLandings } from "./fusionLandings";
import { placeEpisode } from "./fusionRuns";
import { lineupSeed } from "./fusionLineupDraft";
import { reviewLineup } from "./fusionLineupReview";
import { usesOutlineFlow } from "./fusionSerial";
import {
  emptyIdea,
  incubatorHandoff,
  incubatorPrompt,
  trialField
} from "./fusionIncubator";
import { readingPrompt } from "./fusionEvaluation";
import { transferMenu, type TransferPart } from "./fusionTransfer";

const book = (title: string) =>
  editions.find((e) => e.title.startsWith(title))!.workId;
const unit = (n: number) => ({
  n,
  setup: `准备第${n}笔货`,
  scene: Array.from({ length: 18 }, (_, i) =>
    String.fromCharCode(0x5300 + n * 20 + i)
  ).join(""),
  payoff: `收到第${n}张收条`
});
function make(start = 1, id = book("重生：回到1983")): ChapterBook {
  const plan = startLineup(id);
  return {
    plan,
    start,
    tracks: [],
    story: {
      title: "一家人的买卖",
      hook: "谁能替她守住小铺？",
      synopsis: "带着家人开店",
      next: "后续才接下来的买卖",
      units: plan.units.map((_, i) => unit(i + 1))
    }
  };
}
// Long, distinct, fixture-only chapters. The transfer operates on validated tracks.
function batch(
  n: number,
  arc: number,
  part = 1,
  closes = true,
  width = 110
): ChapterBatch {
  return {
    arc,
    part,
    closes,
    model: "private-model",
    chapters: Array.from({ length: 5 }, (_, i) => {
      const index = 5 * n + i + 1;
      return {
        n: index,
        action: `行动${index}号` + "衣".repeat(width),
        result: `本章结果${index}号` + "针".repeat(width),
        hook: `后续钩子${index}号` + "摊".repeat(width)
      };
    }),
    ledger: {
      assets: `账面余额${n}元`,
      ties: `第${n}次让步`,
      owed: `应付工钱第${n}笔`,
      next: `下一次谈价第${n}笔`
    }
  };
}
function load(v: ChapterBook, batches: ChapterBatch[]) {
  v.tracks.push({ basis: chapterBasis(v.story), start: v.start, batches });
  return v;
}
const menu = (v: ChapterBook, en = false) =>
  transferMenu(v, reviewLineup(v.plan, v.story), en);
function check(v: ChapterBook, parts: TransferPart[]) {
  const batches = trackFor(v)!.batches;
  let idx = 0;
  for (const { chapters, seed, from, to } of parts) {
    expect(
      FusionIdeaDraftSchema.safeParse({ ...emptyIdea, ...seed }).success
    ).toBe(true);
    expect(JSON.stringify(seed)).not.toContain("private-model");
    if (!chapters) {
      expect(seed.opening).toBeUndefined();
      continue;
    }
    const opening = seed.opening!;
    expect(usesOutlineFlow(opening)).toBe(true);
    expect(opening.length).toBeLessThanOrEqual(8000);
    const prev = batches[idx - 1];
    if (prev) {
      expect(seed.arc).toContain(prev.chapters.at(-1)!.result);
      expect(seed.arc).toContain(prev.ledger.owed);
      expect(seed.arc).toContain(prev.chapters.at(-1)!.hook);
    }
    expect(from).toBe(batches[idx]!.arc);
    expect(chapters.first).toBe(batches[idx]!.chapters[0]!.n);
    let last: ChapterBatch,
      at = -1;
    do {
      last = batches[idx++]!;
      for (const c of last.chapters) {
        const pos = opening.indexOf(`${c.action} ${c.result} → ${c.hook}`);
        expect(pos).toBeGreaterThan(at);
        expect(opening.lastIndexOf(c.action)).toBe(pos);
        at = pos;
      }
    } while (last.chapters.at(-1)!.n < chapters.last);
    expect(last.chapters.at(-1)!.n).toBe(chapters.last);
    expect(last.arc).toBe(to);
    expect(chapters.closes).toBe(last.closes);
    expect(opening).toContain(last.ledger.assets);
    if (batches[idx]) {
      expect(opening).not.toContain(batches[idx]!.chapters[0]!.action);
      expect(JSON.stringify(seed)).not.toContain(batches[idx]!.ledger.owed);
      expect(seed.arc).not.toContain(v.story.next);
    }
    if (prev) expect(opening).not.toContain(prev.chapters.at(-1)!.action);
  }
  expect(idx).toBe(batches.length);
}
it("keeps one-click transfer through 8000 characters, splits even one over", () => {
  const v = make();
  const bs = Array.from({ length: 5 }, (_, i) => batch(i, i + 1, 1, true, 90));
  load(v, bs);
  const track = trackFor(v)!;
  const gap = 8000 - chapterText(track, false).length;
  expect(gap).toBeGreaterThan(0);
  let left = gap;
  for (const c of bs.flatMap((b) => b.chapters)) {
    const add = Math.min(left, 175 - c.action.length);
    c.action += "草".repeat(add);
    left -= add;
  }
  expect(left).toBe(0);
  const full = menu(v);
  expect(full.parts).toEqual([]);
  expect(full.single?.opening).toHaveLength(8000);
  expect(usesOutlineFlow(full.single!.opening!)).toBe(true);
  expect(trialField("opening", { ...emptyIdea, ...full.single })).toBe(
    "questions"
  );
  bs[0]!.chapters[0]!.action += "灯";
  expect(forIncubator(track, false)).toBeUndefined();
  const split = menu(v);
  expect(split.single).toBeUndefined();
  expect(split.parts.length).toBeGreaterThan(2);
  check(v, split.parts);
});
it("protects even a short complete track, without capturing handwritten openings", () => {
  const v = load(make(), [batch(0, 1)]);
  for (const en of [true, false]) {
    const draft = { ...emptyIdea, ...menu(v, en).single };
    expect(usesOutlineFlow(draft.opening)).toBe(true);
    expect(trialField("opening", draft)).toBe("questions");
    expect(incubatorPrompt(draft, "opening", "", false)).toContain(
      "不重写章纲"
    );
    const handwritten = {
      ...draft,
      opening: en
        ? "Chapter outline\nA woman opens the shop"
        : "逐章大纲\n第1章 · 秀禾开店"
    };
    expect(trialField("opening", handwritten)).toBe("opening");
    expect(incubatorPrompt(handwritten, "opening", "", false)).toContain(
      "开篇三章"
    );
  }
});
it("keeps author-selected staging and directions when a borrowed scene has been located", () => {
  const v = make();
  const first = v.plan.units[0]!;
  first.mode = "C";
  first.variation = 1;
  first.note = "让儿子自己说出条件";
  const stage = outline(v.plan)[0]!.staging;
  expect(stage).toBeTruthy();
  const row = v.story.units[0]!;
  row.scene = "他把三张近处的单子推了过去";
  row.payoff = "小伙子主动留下来帮他收口";
  v.story.landings = readLandings(
    [{ n: 1, kind: "play", action: row.scene, result: row.payoff }],
    v.plan,
    v.story.units
  );
  const out = menu(v).single!;
  expect(out.elements).toContain("新稿借法：" + row.scene);
  expect(out.elements).toContain(first.note);
  expect(out.elements).toContain(stage);
});
it("does not break a completed arc across groups when it fits on its own", () => {
  const v = load(make(), [
    batch(0, 1),
    batch(1, 2),
    batch(2, 3, 1, false),
    batch(3, 3, 2, false),
    batch(4, 3, 3, true),
    batch(5, 4)
  ]);
  for (const en of [true, false]) {
    const parts = menu(v, en).parts;
    check(v, parts);
    expect(
      parts.filter((x) => x.chapters && x.from <= 3 && x.to >= 3)
    ).toHaveLength(1);
    expect(parts[0]!.seed.opening).toBeUndefined();
  }
});
it("can split a single very long arc only at complete rounds with no future balances", () => {
  const v = load(
    make(),
    Array.from({ length: 12 }, (_, i) => batch(i, 1, i + 1, i === 11))
  );
  const before = structuredClone(v);
  const { parts } = menu(v);
  check(v, parts);
  expect(v).toEqual(before);
  expect(parts[1]!.seed.opening).toContain("末段还没排完");
  expect(parts.at(-1)!.seed.opening).not.toContain("末段还没排完");
  expect(parts[2]!.seed.arc).toContain("待接的钩子，不算已发生");
});
it("keeps trial numbering and scopes continuity, trial readings and target-book approvals to the section, not the book opening", () => {
  const v = load(make(6), [batch(0, 6, 1, false)]);
  for (const en of [true, false]) {
    const { parts } = menu(v, en);
    check(v, parts);
    const draft = FusionIdeaDraftSchema.parse({
      ...emptyIdea,
      ...parts.at(-1)!.seed
    });
    expect(draft.opening).toContain(en ? "Trial from arc 6" : "从第6段起试排");
    expect(draft.arc).not.toContain(v.story.units[4]!.scene);
    expect(draft.arc).not.toContain(v.story.units[6]!.scene);
    expect(draft.arc).not.toContain("前情（已排章纲");
    expect(trialField("opening", draft)).toBe("questions");
    expect(incubatorPrompt(draft, "opening", "", false)).toContain(
      "不重写章纲"
    );
    expect(incubatorPrompt(draft, "arc", "", false)).toContain(
      "从所选最后一章往后推"
    );
    expect(incubatorPrompt(draft, "arc", "", true)).toContain(
      "final selected chapter"
    );
    const version = { draft, id: "v", savedAt: 1, parentId: null };
    expect(readingPrompt(version, "stay", "", false)).toContain("选段首章");
    expect(readingPrompt(version, "next", "", true)).toContain(
      "first supplied number"
    );
    const blind = readingPrompt(version, "blind", "", false);
    expect(blind).not.toContain(draft.arc);
    expect(blind).not.toContain(draft.title);
    const staged = incubatorHandoff(draft, { title: "新目标" }, false);
    expect(staged).toContain("不能拿这组代替全书开篇确认");
    expect(staged).toContain("确认前不要提交提案");
    expect(JSON.parse(staged.split("\n").at(-1)!).candidate).toEqual(draft);
  }
  expect(usesOutlineFlow("从第5段起的试排，章号从本段起算\n旧版试写")).toBe(
    true
  );
  expect(usesOutlineFlow("他决定从第5段起的试排开始读")).toBe(false);
});
it("allows every volume even when the full plan is too large and only earlier volumes have chapter outlines", () => {
  const v = make();
  for (let i = 2; i <= volumeLimit; i++) {
    const m = volumeMenu(v)!;
    const p = volumePlan(v, m, {
      pair: m.pairs[0]!.key,
      middle: m.episodes[0]!.key,
      recall: 1
    })!.plan;
    v.plan = p;
    v.story.next = `第${i}卷完结才出现的下一单`;
    while (v.story.units.length < p.units.length) {
      const n = v.story.units.length + 1;
      v.story.units.push({
        ...unit(n),
        setup: "领货".repeat(77),
        payoff: "过秤".repeat(75)
      });
    }
  }
  const report = reviewLineup(v.plan, v.story);
  expect(report.issues).toEqual([]);
  expect(lineupSeed(v.plan, false, report)).toBeUndefined();
  const full = menu(v).parts;
  expect(full.at(-1)!.volume).toBe(25);
  expect(
    full.flatMap((p) =>
      Array.from({ length: p.to - p.from + 1 }, (_, i) => i + p.from)
    )
  ).toEqual(v.story.units.map((u) => u.n));
  const through = v.plan.volumes![0]!.from + 2;
  load(
    v,
    Array.from({ length: through }, (_, i) => batch(i, i + 1, 1, true, 4))
  );
  const { parts } = menu(v);
  check(v, parts);
  expect(parts.at(-1)!.volume).toBe(2);
  expect(parts.at(-1)!.seed.arc).toContain(v.plan.volumes![0]!.hook);
  expect(parts.at(-1)!.seed.arc).toContain("第1段 · 第5章当时的结果");
  expect(parts.at(-1)!.seed.arc).not.toContain(v.story.units.at(-1)!.scene);
  expect(parts.at(-1)!.seed.arc).not.toContain(v.story.next);
});
it("passes the located adaptation rather than replacing the new three-day deadline with a ten-day example", () => {
  const v = make(2);
  const src = book("神域囚徒");
  expect(placeEpisode(v.plan, src, 692, 1)).toBeDefined();
  expect(outline(v.plan)[1]!.bridge).toContain("借你十天");
  const row = v.story.units[1]!;
  row.scene = "他先垫平新灶再蒸馒头";
  row.payoff = "钥匙只借三天，两人各接一半的活";
  v.story.landings = readLandings(
    [{ n: 2, kind: "bridge", action: row.scene, result: "钥匙只借三天" }],
    v.plan,
    v.story.units
  );
  const b = batch(0, 2);
  b.landings = [
    {
      n: 3,
      kind: "bridge",
      action: b.chapters[2]!.action.slice(0, 10),
      result: b.chapters[2]!.result.slice(0, 10)
    }
  ];
  load(v, [b]);
  const seed = menu(v).parts.at(-1)!.seed;
  expect(seed.arc).toContain("第2段借法对照：第3章");
  expect(seed.arc).toContain("新稿借法");
  expect(seed.arc).not.toContain("借你十天");
  expect(seed.arc).toContain(row.payoff);
  expect(JSON.stringify(seed)).not.toContain("神域囚徒");
  expect(JSON.stringify(seed)).not.toContain("snapshot");
  expect(lineupSeed(v.plan, false)?.arc).toContain("借你十天");
});
it("never offers an old track after a context edit, swaps back correctly and clears a previous selection on a version switch", () => {
  const a = load(
    make(),
    Array.from({ length: 9 }, (_, i) => batch(i, i + 1))
  );
  const version = ref(a);
  const vm = useFusionLineupDraft(ref(a.plan), version, ref(false));
  const expected = vm.draft.value?.opening;
  expect(expected).toContain("第45章");
  vm.rangeIndex.value = 1;
  expect(vm.draft.value?.opening).toContain("第1章");
  const old = version.value.story.units[0]!.setup;
  version.value.story.units[0]!.setup += "有人拒绝";
  expect(vm.draft.value?.opening).toBeUndefined();
  expect(vm.ranges.value).toEqual([]);
  version.value.story.units[0]!.setup = old;
  expect(vm.draft.value?.opening).toEqual(expected);
  version.value.start = 4;
  expect(vm.draft.value?.opening).toBeUndefined();
  version.value.start = 1;
  vm.rangeIndex.value = 1;
  version.value = load(make(2), [batch(0, 2)]);
  expect(vm.rangeIndex.value).toBeUndefined();
  expect(vm.draft.value?.opening).toContain("从第2段起试排");
  expect(
    transferMenu(version.value, reviewLineup(a.plan, a.story), false)
  ).toEqual({ parts: [] });
  version.value.story.units[2]!.scene = "";
  expect(vm.draft.value).toBeUndefined();
});
it("keeps all 45 books usable without chapter grouping for short ordinary drafts", () => {
  for (const e of editions) {
    const v = load(make(1, e.workId), [batch(0, 1, 1, true, 8)]);
    const out = menu(v);
    expect(out.parts).toEqual([]);
    expect(out.single?.opening).toBe(chapterText(trackFor(v)!, false));
    expect(
      FusionIdeaDraftSchema.safeParse({ ...emptyIdea, ...out.single }).success
    ).toBe(true);
  }
});
it("keeps the growth links of every lead without treating its example rewards as new facts", () => {
  let gains = 0,
    links = 0;
  for (const { workId } of editions) {
    const v = make(1, workId),
      steps = outline(v.plan);
    const review = reviewLineup(v.plan, v.story);
    expect(review.issues).toEqual([]);
    const raw = lineupSeed(v.plan, false)!.arc!,
      chosen = menu(v).single!.arc!;
    for (const s of steps) {
      expect(raw).toContain(s.gain);
      expect(chosen).not.toContain(s.gain);
      expect(chosen).toContain(v.story.units[s.n - 1]!.payoff);
      if (s.uses.length)
        expect(chosen).toContain(s.uses.map((n) => `#${n}`).join(" + "));
      if (s.callback) {
        expect(raw).toContain(s.callback.move);
        expect(chosen).not.toContain(s.callback.move);
        expect(chosen).toContain(`可回扣 #${s.callback.from}`);
      }
      gains++;
      links += s.uses.length;
    }
  }
  expect([gains, links]).toEqual([578, 290]);
});
it("includes only linked, dated balances without overwriting the last ledger, a plan-only choice or a future round", () => {
  const v = make(1, book("人在八零"));
  const bs = Array.from({ length: 4 }, (_, i) => batch(i, i + 1, 1, true, 8));
  bs[1]!.ledger.assets = "只付了定钱，尚未交铺";
  bs[3]!.ledger.assets = "定钱退回，改去车站摆摊";
  load(v, bs);
  for (const en of [true, false]) {
    const one = menu(v, en).single!;
    expect(one.arc).toContain(bs[1]!.ledger.assets);
    expect(one.arc).toContain(bs[1]!.ledger.owed);
    expect(one.arc).not.toContain(bs[1]!.ledger.next);
    expect(one.opening).toContain(bs[3]!.ledger.assets);
    expect(one.arc).not.toContain(bs[3]!.ledger.assets);
  }
  const wide = Array.from({ length: 9 }, (_, i) =>
    batch(i, i + 1, 1, true, 118)
  );
  v.tracks[0]!.batches = wide;
  const grouped = menu(v);
  check(v, grouped.parts);
  const plan = grouped.parts.find((p) => !p.chapters)!;
  expect(plan.seed.arc).not.toContain(wide[0]!.ledger.owed);
  const later = grouped.parts.find(
    (p) => p.chapters && p.from > 1 && p.from <= 8 && p.to >= 8
  )!;
  expect(later.seed.arc).toContain(wide[0]!.ledger.owed);
  expect(later.seed.arc).toContain(wide[0]!.chapters.at(-1)!.action);
  expect(later.seed.arc).not.toContain(wide[0]!.ledger.next);
  expect(later.seed.arc).not.toContain(wide[1]!.ledger.owed);
});

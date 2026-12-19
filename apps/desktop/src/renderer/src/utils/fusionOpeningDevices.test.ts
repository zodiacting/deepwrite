import { expect, it } from "vitest";
import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts/renderer";
import {
  editions,
  openingDevices,
  openingFor,
  setOpeningDevice,
  openingExample,
  borrowOpening,
  linkOpening,
  moveUnit,
  outline,
  proof,
  startLineup,
  deviceConflict,
  setOpeningPair
} from "./fusionLineup";
import { verifyClips } from "./fusionEvidence";
import { deviceAction, deviceChoices } from "./fusionOpeningDevices";
import {
  chapterBasis,
  chapterJob,
  readBatch,
  type ChapterBook
} from "./fusionChapters";
import { checkpoint, readCheckpoint } from "./fusionCheckpoint";
import { planKey, continuationJob } from "./fusionContinuation";
import { openingChoices, reviewLineup, readLineup } from "./fusionLineupReview";
import { lineupPrompt, lineupSeed } from "./fusionLineupDraft";
import { samplePrompt } from "./fusionOpeningSample";
import { rewriteJob, applyRewrite } from "./fusionRewrite";
import { volumePlan, volumeMenu } from "./fusionVolumes";
const book = (title: string) =>
  editions.find((e) => e.title.includes(title))!.workId;
const lead = book("八零猎户"),
  source = book("系统早来"),
  third = book("回城前");
const [late, early] = openingDevices(lead, source);
const load = (v: unknown) => readCheckpoint(JSON.stringify(v), "mock");
const scene = "迟到三十年的系统派她给学徒送饭，她把饭盒递给了早已出师的师傅。";
function draft(id = lead): ChapterBook {
  const plan = startLineup(id, [], true);
  const units = plan.units.map((_, i) => ({
    n: i + 1,
    setup: "天还没亮",
    scene: i
      ? Array.from({ length: 12 }, (_, k) =>
          String.fromCharCode(0x5600 + 12 * i + k)
        ).join("")
      : scene,
    payoff: "师傅许她借一夜机器"
  }));
  return {
    plan,
    start: 1,
    tracks: [],
    story: {
      title: "老手艺",
      synopsis: "母女想开店",
      hook: "饭还热着。",
      next: "新徒弟上门",
      units
    }
  };
}
it("checks every concrete suggestion against an actual early quote, never offering a different genre as a premise", async () => {
  let total = 0;
  for (const row of editions) {
    const id = row.workId,
      options = openingDevices(id, id);
    expect(options.length, row.title).toBeGreaterThan(0);
    total += options.length;
    for (const d of options) {
      const n = d.entry.origin!.chapterIndex;
      expect(openingFor(id).segments.has(n)).toBe(true);
      expect(deviceChoices(id, [d.entry], new Set())).toEqual([]);
      expect(
        deviceChoices(id, [{ ...d.entry, quote: "无关的句子" }], new Set([n]))
      ).toEqual([]);
      expect(d.label).toBeTruthy();
      const v = draft(id);
      const u = v.plan.units[0]!;
      expect(setOpeningDevice(v.plan, u, d.key)).toBe(true);
      expect(openingExample(v.plan)).toBeUndefined();
      expect(proof(v.plan).map((p) => p.clip.page.chapterId)).toContain(
        d.entry.id
      );
      expect(
        await verifyClips(
          {} as MaomaoxiezuoApi,
          proof(v.plan).map((h) => h.clip)
        )
      ).toBe(true);
      v.story.units[0]!.scene = `她拿${d.terms.join("和")}换来第一笔定金，连夜送去给徒弟。`;
      expect(planKey(load(checkpoint(v)).plan)).toBe(planKey(v.plan));
      for (const en of [false, true]) {
        const msg = lineupPrompt(v.plan, en);
        expect(msg).toContain(d.idea);
        expect(msg).not.toContain(d.entry.quote);
        expect(msg).not.toContain(id);
        expect(lineupSeed(v.plan, en)?.elements).toContain(d.idea);
        const seed = lineupSeed(v.plan, en, reviewLineup(v.plan, v.story))!;
        expect(seed.arc).toContain(v.story.units[0]!.scene);
        expect(seed.elements).toContain(d.label);
        expect(seed.elements).not.toContain(d.idea);
      }
    }
    for (const other of editions)
      expect(!!openingDevices(id, other.workId).length).toBe(
        row.genre === other.genre
      );
  }
  expect(total).toBe(46);
});
it("keeps a third source, a handwritten goal and a premise independent through a reorder, preview and undo", () => {
  const { plan: p } = draft();
  const u = p.units[1]!;
  const other = openingFor(third).moves[0]!.entry;
  u.gain = "家里的机器＋修车钱";
  u.note = "先问妹妹愿不愿意";
  p.keep = "妹妹";
  linkOpening(p);
  borrowOpening(p, u, other);
  const key = planKey(p);
  expect(setOpeningDevice(p, u, late!.key)).toBe(true);
  expect(planKey(p)).not.toBe(key);
  expect(setOpeningDevice(p, p.units[0]!, early!.key)).toBe(false);
  expect(outline(p)[1]).toMatchObject({
    borrowed: true,
    keep: late!.terms,
    device: late!.label
  });
  expect(outline(p)[2]!.uses).toEqual([2]);
  expect(outline(p)[2]!.missing).toBe(false);
  expect(proof(p).map((h) => h.clip.page.chapterId)).toEqual(
    expect.arrayContaining([late!.entry.id, other.id])
  );
  expect(lineupPrompt(p, false)).not.toMatch(/提前三十年|系统早来|当年的矿难/u);
  moveUnit(p, u.id, 0);
  expect(outline(p)[0]!.device).toBe(late!.label);
  moveUnit(p, u.id, 1);
  expect(setOpeningDevice(p, u)).toBe(true);
  expect(planKey(p)).toBe(key);
  expect(setOpeningPair(p, true)).toBe(false);
});
it("requires the group in the chosen scene, handles an explicit denial, and repairs just that choice", () => {
  const v = draft(),
    { plan: p, story: s } = v;
  setOpeningDevice(p, p.units[0]!, late!.key);
  const now = s.units[0]!;
  now.setup = scene;
  s.units[3]!.scene = "系统迟到三十年，女儿从工具箱里找出了遗失的零件。";
  now.scene = "并没有迟到三十年的系统，她只能自己去求师傅开门。";
  expect(deviceAction(now.scene, late!.terms)).toBe(false);
  expect(
    deviceAction(
      "她以为没有系统，迟到三十年的系统却让她认领奖金。",
      late!.terms
    )
  ).toBe(true);
  expect(openingChoices(p, s)[0]).toMatchObject({
    unit: { n: 1 },
    check: true
  });
  expect(reviewLineup(p, s).issues[0]).toMatchObject({
    key: "unitIssue",
    arc: 1
  });
  expect(lineupSeed(p, false, reviewLineup(p, s))).toBeUndefined();
  expect(() => load(checkpoint(v))).toThrow();
  const choice = {
    n: 1,
    note: "让梗改变结果",
    scope: "one" as const,
    useTerms: late!.terms
  };
  expect(rewriteJob(v, { ...choice, n: 3 }, false)).toBeUndefined();
  const job = rewriteJob(v, choice, false)!;
  expect(job.prompt).toContain(late!.label);
  expect(job.prompt).not.toContain(late!.idea);
  expect(job.prompt).not.toContain(late!.entry.quote);
  const next = applyRewrite(
    JSON.stringify({
      genre: "年代文",
      units: [
        {
          n: 1,
          setup: "饭盒没送出去",
          scene,
          payoff: "老徒弟决定把机器借给她用"
        }
      ]
    }),
    v,
    job,
    "mock"
  );
  if ("error" in next) throw Error(next.error);
  expect(next.story.units[0]!.scene).toBe(scene);
  expect(next.story.units[1]).toEqual(s.units[1]);
  expect(now.scene).not.toBe(scene);
  expect(openingChoices(p, next.story)[0]?.check).toBe(false);
});
it("fails closed on forged or conflicting plans; old V7 stays V7 and only an elected device uses V8", () => {
  const v = draft(),
    p = v.plan;
  const old = checkpoint(v);
  expect(old.version).toBe(7);
  expect(load(old).story.title).toBe(v.story.title);
  setOpeningDevice(p, p.units[0]!, late!.key);
  const file = checkpoint(v);
  expect(file.version).toBe(8);
  expect(JSON.stringify(file)).not.toContain(late!.entry.quote);
  expect(load(file).plan.units[0]!.device).toBe(late!.key);
  expect(() => load({ ...file, version: 7 })).toThrow();
  for (const key of [
    "",
    late!.key.replace(":28:", ":29:"),
    late!.key + "test",
    openingDevices(book("她以文章"), book("她以文章"))[0]!.key
  ]) {
    const copy = structuredClone(file);
    copy.plan.units[0]!.device = key;
    expect(() => load(copy)).toThrow();
  }
  const duplicate = structuredClone(file);
  duplicate.plan.units[1]!.device = early!.key;
  expect(() => load(duplicate)).toThrow();
  const ordinary = startLineup(lead, []);
  expect(setOpeningDevice(ordinary, ordinary.units[0]!, late!.key)).toBe(false);
  p.keep = "系统、提前三十年";
  expect(deviceConflict(p)).toBe(true);
  expect(lineupSeed(p, false)).toBeUndefined();
  expect(() => load(checkpoint(v))).toThrow();
  p.keep = "迟到三十年";
  expect(deviceConflict(p)).toBe(false);
  expect(openingChoices(p, v.story)).toHaveLength(1);
  expect(
    readLineup(
      JSON.stringify({ ...v.story, genre: "年代文", hook: late!.entry.quote }),
      p
    )
  ).toEqual({ error: "copied" });
});
it("uses the selected action, not the example, in prose, chapter checks and continuation", () => {
  const v = draft(),
    p = v.plan;
  setOpeningDevice(p, p.units[0]!, late!.key);
  const prompt = samplePrompt(p, v.story, false);
  expect(prompt).toContain('"keep":["系统","迟到三十年"]');
  expect(prompt).not.toContain(late!.idea);
  const tail = volumePlan(v, volumeMenu(v), {})!;
  expect(continuationJob(v, tail.plan, false)?.prompt).toContain(
    "earlierPlannedDevices"
  );
  v.finishNow = true;
  const job = chapterJob(v, false)!;
  expect(job.device).toEqual(late!.terms);
  expect(job.prompt).not.toContain(late!.idea);
  const raw = {
    genre: "年代文",
    arc: 1,
    chapters: [
      "她拿着系统给的饭票去敲门",
      "迟到三十年的小徒弟找上门来",
      "女儿把新裁好的布送到店里"
    ].map((action, i) => ({
      n: i + 1,
      action,
      result: "师傅答应亲自来试机",
      hook: "门外有人拍门"
    })),
    ledger: {
      assets: "修车工具",
      ties: "女儿帮忙",
      owed: "欠邻居一双鞋",
      next: "寻找胶皮"
    }
  };
  const run = () => {
    const result = readBatch(JSON.stringify(raw), job, v, "mock");
    if (typeof result === "string") throw Error(result);
    return result;
  };
  expect(run().absent).toEqual(late!.terms);
  raw.chapters[0]!.action = scene;
  const good = run();
  expect(good.absent).toEqual([]);
  v.tracks.push({ basis: chapterBasis(v.story), start: 1, batches: [good] });
  expect(load(checkpoint(v)).tracks[0]!.batches).toHaveLength(1);
});
it("repairs two missed ideas one by one without unlocking the unfinished version", () => {
  const v = draft(),
    p = v.plan;
  const second = openingDevices(lead, book("年代59"))[0]!;
  setOpeningDevice(p, p.units[0]!, late!.key);
  setOpeningDevice(p, p.units[1]!, second.key);
  v.story.units[0]!.scene = "她把唯一的一包米拿去换了一把老虎钳。";
  const repair = (
    a: ChapterBook,
    n: number,
    action: string,
    payoff: string
  ) => {
    const j = rewriteJob(
      a,
      { n, scope: "one", note: "", useTerms: outline(a.plan)[n - 1]!.keep },
      false
    )!;
    expect(j.blocked).toBeUndefined();
    const r = applyRewrite(
      JSON.stringify({
        genre: j.genre,
        units: [{ n, setup: "街口聚了一堆人", scene: action, payoff }]
      }),
      a,
      j,
      "test"
    );
    if ("error" in r) throw Error(r.error);
    return r;
  };
  const mid = repair(v, 1, scene, "师傅领她回了旧厂");
  expect(reviewLineup(p, mid.story).issues.map((i) => i.arc)).toEqual([2]);
  expect(() => load(checkpoint(mid))).toThrow();
  const end = repair(
    mid,
    2,
    "她拿厂里新办的粮本给全家人换了第一袋面。",
    "老娘终于答应再多留她两天"
  );
  expect(load(checkpoint(end)).story.units[0]!.scene).toBe(scene);
  expect(mid.story.units[1]!.scene).toBe(v.story.units[1]!.scene);
});

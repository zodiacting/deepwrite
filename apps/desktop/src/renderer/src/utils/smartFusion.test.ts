import {
  bookSelection,
  blendFocus,
  caseHighlight,
  sourceShelf,
  episodeSelection,
  sourceRoute,
  shelfBooks,
  pickedEpisode,
  pickPresets,
  matchingSettings,
  matchesEpisode
} from "./fusionCases";
import { developPrompt, routePrompt } from "./fusionContestPrompt";
import { cutPrompt } from "./fusionChain";
import { startLineup } from "./fusionLineup";
import { sceneTerms } from "./fusionPlaybooks";
import { genreLens, suggestedGenre } from "./fusionSerial";
import { it, expect, vi } from "vitest";
import type {
  MaomaoxiezuoApi,
  LongBookAnalysisSource
} from "@maomaoxiezuo/contracts/renderer";
import {
  clipFromSelection,
  openReference,
  readReference,
  savedReference,
  verifyClips,
  type ReadingPage
} from "./fusionEvidence";
import {
  blendPrompt,
  extractHighlight,
  readPitch,
  readCuts,
  parseObject,
  serialIssue,
  type Highlight
} from "./smartFusion";
it("salvages a complete object with only a duplicated closing suffix", () => {
  expect(parseObject('{"title":"x","units":[]}]}')).toEqual({
    title: "x",
    units: []
  });
  expect(parseObject('{"title":"x"}{"title":"y"}')).toBeUndefined();
});
const text = "他把最后一张车票递给了仇人。";
const page: ReadingPage = {
  book: {
    key: "a",
    kind: "paste",
    title: "甲书",
    chapter: "雨",
    text,
    version: "1"
  },
  chapterId: "a",
  chapter: "雨",
  content: `前🌧️  ${text}\u3000后`,
  offset: 1200,
  nextOffset: null
};
const note = {
  quote: text,
  event: "车站送别",
  appeal: "仇人能否兑现承诺",
  focus: "让仇家先脱身才有机会自救"
};
function highlight(key: string): Highlight {
  return {
    ...note,
    focus: note.focus + key,
    selected: true,
    locked: false,
    clip: clipFromSelection({
      ...page,
      book: { ...page.book, key },
      content: key + text
    })
  };
}
it("locates exact code points beyond the opening page without splitting emoji", async () => {
  const api = {} as MaomaoxiezuoApi;
  const chapter = {
    text: "书".repeat(1199) + "🌿" + page.content,
    id: "c",
    title: "雨"
  };
  const first = await readReference(api, page.book, chapter, 0);
  expect(first.nextOffset).toBe(1200);
  expect(first.content.endsWith("🌿")).toBe(true);
  const next = await readReference(api, page.book, chapter, 1200);
  expect(next.nextOffset).toBeNull();
  const selected = clipFromSelection(next, 4, next.content.length - 1);
  expect(selected.text).toBe(text);
  expect(selected.start).toBe(1205);
  const result = extractHighlight(
    JSON.stringify({ ...note, book: "虚构书名" }),
    clipFromSelection(next)
  );
  expect(result?.clip).toEqual(selected);
  expect(result?.selected).toBe(false);
});
it("rejects invented, ambiguous, outside-selection, malformed and oversized model evidence", () => {
  const clip = clipFromSelection(page);
  for (const raw of [
    "{}",
    "invalid",
    JSON.stringify({ ...note, quote: text + "！" }),
    JSON.stringify({ ...note, focus: "a".repeat(241) })
  ])
    expect(extractHighlight(raw, clip)).toBeUndefined();
  for (const content of [text + text, "另一段没有提到这件事的正文"])
    expect(
      extractHighlight(JSON.stringify(note), { ...clip, text: content })
    ).toBeUndefined();
});
it("requires 2 distinct books, 2–8 different chosen ideas and keeps only abstractions and locks", () => {
  const a = highlight("a"),
    b = highlight("b"),
    c = highlight("c"),
    d = highlight("d");
  for (const rows of [
    [a],
    [a, { ...a, focus: "另一看点" }],
    [a, b, c, d, highlight("e"), highlight("f")],
    Array.from({ length: 9 }, (_, i) => ({
      ...highlight(String(i)),
      clip: {
        ...highlight(String(i)).clip,
        page: { ...page, book: { ...page.book, key: String(i % 3) } }
      }
    })),
    [a, { ...b, focus: text }],
    [a, { ...b, focus: a.focus }]
  ])
    expect(blendPrompt(rows, "", "", false)).toBeUndefined();
  expect(blendPrompt([a, b, c, d], "", "", false)).toBeDefined();
  expect(blendPrompt([a, b], "", "", false, true)).toBeUndefined();
  const plan = blendPrompt(
    [{ ...a, locked: true }, b, { ...c, selected: false }],
    "年代文",
    "不重生",
    false
  )!;
  expect(plan.message).toContain(a.focus);
  expect(plan.message).toContain(b.focus);
  expect(plan.message).toContain('"locked":true');
  expect(plan.elements).toContain("【锁定】");
  for (const secret of ["甲书", text, note.appeal, note.event, c.focus])
    expect(JSON.stringify(plan)).not.toContain(secret);
  const story = {
    anchor: "县里刚放开个体客运",
    gain: "稳定的返程生意",
    change: "运输队愿意联营",
    uses: [
      {
        item: 1,
        stage: "first",
        scene: "跑成第一趟",
        affects: 2,
        turn: "带来回头客",
        effect: "拿到许可"
      },
      {
        item: 2,
        stage: "next",
        scene: "带来回头客",
        affects: 1,
        turn: "竞标新线路",
        effect: "获得联营线路"
      }
    ],
    title: "空谷",
    genre: "年代文",
    synopsis: "一趟班车",
    hook: "抢下末班",
    promise: "做大客运",
    relationships: "同行互补",
    conflict: "熟人与生意",
    first: "跑成第一趟",
    next: "带来回头客",
    later: "竞标新线路",
    blend: "机会倒置"
  };
  const check = (patch: object, genre = story.genre) =>
    serialIssue(
      readPitch(JSON.stringify({ ...story, genre, ...patch }), [a, b]),
      genre
    );
  for (const genre of [
    ...new Set(sourceShelf.cases.map((c) => c.genre)),
    "体育群像",
    "古风言情·探案",
    "Period life"
  ]) {
    expect(
      check({ title: "一家人的寻人启事", synopsis: "找回失踪的堂姐" }, genre)
    ).toBeUndefined();
    expect(check({ genre: "不同类型" }, genre)).toBe("mismatch");
    expect(
      check({ uses: story.uses.map((u) => ({ ...u, stage: "first" })) }, genre)
    ).toBe("oneStage");
    expect(check({ first: story.next + "。" }, genre)).toBe("repeated");
    expect(check({ gain: story.change }, genre)).toBe("repeated");
    for (const uses of [
      undefined,
      [],
      [story.uses[0]],
      [story.uses[0], story.uses[0]],
      [story.uses[0], { ...story.uses[1], item: 3 }],
      [story.uses[0], { ...story.uses[1], stage: "unknown" }]
    ])
      expect(check({ uses }, genre)).toBe("missingUses");
  }
  expect(readPitch(JSON.stringify(story), [a, b])).toMatchObject(story);
  for (const patch of [
    { promise: "" },
    { change: undefined },
    { anchor: text },
    { gain: text },
    { uses: [story.uses[0], { ...story.uses[1], effect: text }] },
    { later: text },
    { relationships: text },
    { next: undefined }
  ])
    expect(
      readPitch(JSON.stringify({ ...story, ...patch }), [a, b])
    ).toBeUndefined();
  expect(
    readPitch(JSON.stringify({ ...story, hook: text }), [a, b])
  ).toBeUndefined();
  expect(readPitch('{"question":"是否接受另一种结局？"}', [a, b])).toBe(
    "是否接受另一种结局？"
  );
});
it("rejects changed import revisions, mismatched IDs, missing and rewritten pages", async () => {
  const source = {
    id: "s",
    kind: "txt",
    name: "甲书",
    revision: 1,
    fingerprint: "a".repeat(64),
    diagnostics: [],
    chapters: [
      {
        id: "a",
        order: 1,
        sourceName: "a.txt",
        title: "雨",
        text,
        charCount: text.length
      }
    ]
  } satisfies LongBookAnalysisSource;
  const load = vi.fn(async () => source);
  const api = {
    longBookAnalysis: { sources: { load } }
  } as unknown as MaomaoxiezuoApi;
  const book = savedReference(source);
  const chapters = await openReference(api, book, source);
  const clip = clipFromSelection(
    await readReference(api, book, chapters[0]!, 0)
  );
  expect(await verifyClips(api, [clip, clip])).toBe(true);
  expect(load).toHaveBeenCalledTimes(1);
  for (const change of [
    { id: "z" },
    { revision: 2 },
    { fingerprint: "b".repeat(64) }
  ]) {
    load.mockResolvedValueOnce({ ...source, ...change });
    await expect(verifyClips(api, [clip])).rejects.toThrow();
  }
  expect(await verifyClips(api, [{ ...clip, text: "不存在" }])).toBe(false);
  expect(
    await verifyClips(api, [
      { ...clip, page: { ...clip.page, chapterId: "z" } }
    ])
  ).toBe(false);
});
it("only opens written workspace bodies and validates late pages against file and book versions", async () => {
  const book = {
    key: "long:a",
    kind: "long" as const,
    id: "a",
    title: "测试",
    version: "v1"
  };
  const id = "chapter_1";
  const { longChapterBodyFileId } =
    await import("@maomaoxiezuo/contracts/renderer");
  const file = { id: longChapterBodyFileId(id), updatedAt: "v1" };
  const index = {
    bookId: "a",
    updatedAt: "v1",
    chapters: [{ chapterCardId: id, bodyStatus: "written", body: file }],
    plot: {
      volumes: [{ id: "v", order: 1 }],
      chapterCards: [{ id, title: "雨", volumeId: "v", narrativeOrder: 1 }]
    }
  };
  const result = {
    bookId: "a",
    file,
    content: text,
    offset: 1200,
    totalCharacters: 1200 + text.length,
    nextOffset: null
  };
  const readDocument = vi.fn(async () => result);
  const api = {
    long: {
      getWorkspaceIndex: async () => ({ bookId: "a", workspaceIndex: index }),
      readDocument
    }
  } as unknown as MaomaoxiezuoApi;
  const chapters = await openReference(api, book);
  const chapter = chapters[0]!;
  expect((await readReference(api, book, chapter, 1200)).content).toBe(text);
  for (const change of [
    { offset: 0 },
    { bookId: "b" },
    { file: { ...file, updatedAt: "v2" } }
  ]) {
    readDocument.mockResolvedValueOnce({ ...result, ...change });
    await expect(readReference(api, book, chapter, 1200)).rejects.toThrow();
  }
  index.updatedAt = "v2";
  await expect(openReference(api, book)).rejects.toThrow();
});

it("applies the same serial test to custom and mixed genres without guessing a plot", () => {
  expect(genreLens("体育群像", false)).toContain("开局");
  expect(genreLens("古风言情·悬疑", false)).toContain("旧判断");
  expect(genreLens("古风言情", false)).toContain("亲疏");
  expect(genreLens("历史权谋", false)).toContain("站队");
});
it("builds cross-stage samples; gates all quotes, verifies selection limits and excludes titles", () => {
  const ids = [...new Set(sourceShelf.cases.map((c) => c.workId))];
  const picks = ids.map((id) => ({ ...bookSelection(id)!, selected: true }));
  for (const r of picks)
    expect(
      new Set(
        r.bundle?.map(
          (c) => c.page.book.kind === "case" && c.page.book.entry.origin?.stage
        )
      )
    ).toEqual(new Set(["early", "middle", "late"]));
  const chosen = picks.slice(0, 5);
  const lead = chosen[0]!.clip.page.book;
  expect(suggestedGenre(chosen, lead.key)).toBe("年代文");
  expect(suggestedGenre(chosen, "")).toBe("");
  const plan = blendPrompt(chosen, "年代文", "", false, false, lead.key)!;
  const payload = JSON.parse(plan.message.split("\n").at(-1)!);
  expect(payload.ingredients[0].primary).toBe(true);
  expect(plan.message).toContain("谋生");
  expect(picks.every((row) => !!row.keep)).toBe(true);
  expect(payload.ingredients[0].keep).toEqual(["系统", "提前三十年"]);
  expect(plan.elements).toContain("【必现：系统、提前三十年】");
  const consent = JSON.parse(
    blendPrompt(chosen, "年代文", "", false, true)!.message.split("\n").at(-1)!
  );
  for (const [i, r] of chosen.entries()) {
    expect(plan.message).not.toContain(r.clip.page.book.title);
    expect(consent.ingredients[i].passages).toEqual(
      r.bundle!.map((c) => c.text)
    );
    for (const c of r.bundle!) expect(plan.message).not.toContain(c.text);
  }
  expect(blendPrompt(picks.slice(0, 6), "年代文", "", false)).toBeUndefined();
  expect(
    blendPrompt(chosen, "年代文", "", false, false, "gone")
  ).toBeUndefined();
  expect(
    readPitch(JSON.stringify({ question: chosen[1]!.bundle![2]!.text }), chosen)
  ).toBeUndefined();
});

it("offers every official sequence as one anonymous pick with exact, opt-in, ordered witnesses", async () => {
  const api = {} as MaomaoxiezuoApi;
  let scenes = 0,
    groups = 0;
  const ids = new Set<string>();
  for (const [i, { workId, title, genre }] of shelfBooks.entries()) {
    const partner = {
      ...bookSelection(shelfBooks[i ? 0 : 1]!.workId)!,
      selected: true
    };
    for (const e of sourceRoute(workId)!.episodes) {
      const row = { ...episodeSelection(workId, e.to)!, selected: true };
      const bundle = row.bundle!;
      expect(pickedEpisode(row)).toBe(e);
      expect(await verifyClips(api, bundle)).toBe(true);
      expect(bundle.map((p) => [p.page.chapter, p.start, p.text])).toEqual(
        e.steps.map((s) => [s.chapter, s.start, s.quote])
      );
      const main = row.clip.page.book.key;
      const plan = blendPrompt([row, partner], genre, "", false, false, main)!;
      const extra = blendPrompt([row, partner], genre, "", false, true, main)!;
      expect(plan.data.ingredients).toHaveLength(2);
      expect(plan.data.ingredients[0]).toMatchObject({
        sample: e.thread ? "thread" : "sequence",
        primary: true,
        focus: row.keep
          ? blendFocus(row)
          : e.steps.map((s) => s.act).join(" → ")
      });
      expect(extra.data.ingredients[0]!.passages).toEqual(
        e.steps.map((s) => s.quote)
      );
      const anonymous = [
        plan.message,
        routePrompt(plan, false),
        developPrompt(extra, [], false),
        plan.elements
      ].join("\n");
      expect(anonymous).not.toContain(title);
      expect(anonymous).not.toContain(workId);
      for (const [j, s] of e.steps.entries()) {
        expect(matchesEpisode(e, s.quote, s.stage)).toBe(true);
        expect(anonymous).not.toContain(s.quote);
        expect(anonymous).not.toContain(s.event);
        if (!row.keep) expect(anonymous).toContain(s.act);
        ids.add(bundle[j]!.page.chapterId);
        scenes++;
      }
      groups++;
    }
  }
  expect([shelfBooks.length, groups, scenes, ids.size]).toEqual([
    45, 517, 1780, 1780
  ]);
});

it("keeps scene choices separate from the whole-book premise, and blocks incomplete or exchanged sources", async () => {
  const { workId: id } = shelfBooks[0]!;
  const row = {
    ...episodeSelection(id, 66)!,
    selected: true,
    locked: true,
    keep: "工钱"
  };
  const group = row.bundle!;
  const profile = {
    ...bookSelection(id)!,
    selected: true,
    locked: true,
    keep: "迟到三十年"
  };
  const other = {
    ...episodeSelection(
      shelfBooks[1]!.workId,
      sourceRoute(shelfBooks[1]!.workId)!.episodes[0]!.to
    )!,
    selected: true
  };
  const plan = (r: Highlight) => blendPrompt([r, other], "年代文", "", false);
  expect(startLineup(id, [row, profile]).keep).toBe("迟到三十年");
  expect(blendPrompt([row, profile], "年代文", "", false)).toBeUndefined();
  expect(
    blendPrompt([row, profile, other], "年代文", "", false)?.data.ingredients
  ).toHaveLength(3);
  expect(plan({ ...row, focus: "结清工钱才招到帮手" })!.message).not.toContain(
    row.focus
  );
  for (const bundle of [
    group.slice(0, 2),
    [group[0]!, group[2]!, group[1]!],
    [...group, group[1]!],
    profile.bundle!,
    other.bundle!
  ])
    expect(plan({ ...row, bundle })).toBeUndefined();
  const detached = { ...row };
  delete detached.bundle;
  expect(plan(detached)).toBeUndefined();
  const source = structuredClone(group);
  source[1]!.start++;
  expect(await verifyClips({} as MaomaoxiezuoApi, source)).toBe(false);
  expect(plan({ ...row, bundle: source })).toBeUndefined();
  expect(plan(row)).toBeDefined();
  expect(matchesEpisode(pickedEpisode(row)!, group[1]!.text, "early")).toBe(
    false
  );
});

it("switches the actual example with the selected device throughout, but never overwrites an edit", () => {
  const seen = new Set<string>();
  const story = { first: "开工", next: "招工", later: "交货" };
  for (const [i, { workId, title, genre }] of shelfBooks.entries()) {
    const partner = {
      ...bookSelection(shelfBooks[i ? 0 : 1]!.workId)!,
      selected: true
    };
    for (const [key, choice] of Object.entries(sceneTerms[workId]!)) {
      const raw = episodeSelection(workId, Number(key))!;
      const options = pickPresets(raw);
      expect(choice.uses.length).toBe(options.length);
      for (const [j, keep] of options.entries()) {
        const row = { ...raw, selected: true, keep };
        const use = choice.uses[j]!;
        expect(blendFocus(row)).toBe(use);
        seen.add(use);
        for (const word of keep.split("、")) expect(use).toContain(word);
        const plan = blendPrompt([row, partner], genre, "", false)!;
        expect(plan.data.ingredients[0]!.focus).toBe(use);
        for (const text of [
          plan.message,
          routePrompt(plan, false),
          developPrompt(plan, [], false),
          plan.elements,
          cutPrompt(story, [row, partner], false)
        ]) {
          expect(text).toContain(use);
          expect(text).not.toContain(raw.focus);
          expect(text).not.toContain(title);
          for (const p of row.bundle!) expect(text).not.toContain(p.text);
        }
        expect(blendFocus({ ...row, keep: "" })).toBe(raw.focus);
        expect(blendFocus({ ...row, keep: "另一个主意" })).toBe(raw.focus);
        const edited = { ...row, focus: "让她换一份差事，给家里腾出时间" };
        expect(blendFocus(edited)).toBe(edited.focus);
        expect(
          blendPrompt([edited, partner], genre, "", false)!.elements
        ).not.toContain(use);
        expect(
          blendPrompt([{ ...row, focus: "" }, partner], genre, "", false)
        ).toBeUndefined();
      }
    }
  }
  expect(seen.size).toBe(141);
});

it("grounds optional devices across all editions and keeps changed timing out of the source defaults", () => {
  let count = 0;
  for (const { workId } of shelfBooks) {
    const choices = Object.entries(sceneTerms[workId]!);
    expect(choices.length).toBeGreaterThan(0);
    for (const [to, choice] of choices) {
      const row = episodeSelection(workId, Number(to))!;
      const presets = pickPresets(row);
      const episode = pickedEpisode(row)!;
      expect(matchingSettings(workId, episode, "")).toEqual(presets);
      for (const option of presets)
        expect(matchingSettings(workId, episode, option)).toEqual([option]);
      for (const term of choice.pick.split("、"))
        expect(row.bundle!.some((p) => p.text.includes(term))).toBe(true);
      expect(presets[0]).toContain(choice.pick);
      expect(pickPresets({ ...row, keep: "自定义的新书设定" })).toEqual([]);
      if (!choice.timing) expect(row.keep).toBe("");
      count++;
    }
  }
  expect(count).toBe(140);
  const first = {
    ...episodeSelection(shelfBooks[0]!.workId, 79)!,
    selected: true
  };
  const partner = { ...bookSelection(shelfBooks[1]!.workId)!, selected: true };
  expect(first.keep).toBe("系统、提前三十年");
  expect(first.clip.text).toContain("早来了三十四年");
  const bookId = shelfBooks[0]!.workId;
  const episode = pickedEpisode(first)!;
  for (const query of ["迟到三十年", "迟到三十年的系统", "系统迟到三十年"]) {
    expect(matchesEpisode(episode, query)).toBe(false);
    expect(matchingSettings(bookId, episode, query, "early")).toEqual([
      "系统、迟到三十年"
    ]);
    expect(matchingSettings(bookId, episode, query, "late")).toEqual([]);
  }
  expect(matchingSettings(bookId, episode, "系统")).toEqual(pickPresets(first));
  expect(matchingSettings(bookId, episode, "迟到四十年")).toEqual([]);
  expect(first.keep).toBe("系统、提前三十年");
  const late = { ...first, keep: pickPresets(first)[1]! };
  const plan = blendPrompt([late, partner], "年代文", "", false)!;
  for (const msg of [
    plan.message,
    routePrompt(plan, false),
    developPrompt(plan, [], false),
    plan.elements
  ]) {
    expect(msg).toContain("迟到三十年");
    expect(msg).not.toMatch(/提前三十年|早来|三十四年/);
  }
  expect(
    blendPrompt([{ ...late, keep: "" }, partner], "年代文", "", false)?.data
      .ingredients[0]?.keep
  ).toEqual([]);
});

it("keeps the writing mechanism visible and editable for a thin tag without adding its original quote", () => {
  const tag = sourceShelf.cases.find(
    (c) => c.origin?.automatic && c.focus.length < 12
  )!;
  const item = {
    ...caseHighlight(tag, "shelf", sourceShelf.version),
    selected: true
  };
  const second = highlight("sample");
  expect(item.focus).toContain(tag.appeal);
  const plan = blendPrompt([item, second], "自定类型", "", false)!;
  expect(plan.message).toContain(tag.appeal);
  expect(plan.message).not.toContain(tag.quote);
  item.focus = "改用亲友间的误会";
  expect(
    blendPrompt([item, second], "自定类型", "", false)!.message
  ).not.toContain(tag.appeal);
});

it("rejects explanation-only, wrong-direction and misattributed scenes", () => {
  const entry = sourceShelf.cases.find((c) => c.quote.includes("系统把时间"))!;
  const point = {
    ...caseHighlight(entry, "shelf", sourceShelf.version),
    selected: true
  };
  expect(point.keep).toBe("系统、三十年后");
  const b = { ...highlight("b"), keep: "婚约、药铺" };
  const a = { ...point, keep: "系统，迟到三十年" };
  const rows = [a, b];
  const plan = blendPrompt(rows, "古风言情", "", false)!;
  expect(plan.message).not.toContain(entry.quote);
  expect(plan.message).not.toContain(entry.title);
  expect(
    JSON.parse(plan.message.split("\n").at(-1)!).ingredients.map(
      (i: { keep: string[] }) => i.keep
    )
  ).toEqual([
    ["系统", "迟到三十年"],
    ["婚约", "药铺"]
  ]);
  expect(plan.message).not.toContain("三十年后");
  expect(
    blendPrompt([{ ...a, keep: a.clip.text }, b], "古风言情", "", false)
  ).toBeUndefined();
  const first = "迟到三十年的系统让她去救早已辞官的郎中";
  const later = "她撕了婚约，拿回药铺";
  const story = {
    title: "医馆开门",
    genre: "古风言情",
    promise: "携手治病",
    relationships: "旧日师徒",
    conflict: "两家宿怨",
    synopsis: "系统给的任务牵出两家婚约",
    hook: "旧案重提",
    anchor: "宗族规矩",
    first,
    gain: "一张药方",
    next: later,
    change: "长辈让步",
    later: "她把药铺改成医馆，系统派来的病人都能看诊",
    blend: first + later,
    uses: [
      {
        item: 1,
        stage: "first",
        scene: first,
        affects: 2,
        turn: later,
        effect: "师徒重逢"
      },
      {
        item: 2,
        stage: "next",
        scene: later,
        affects: 1,
        turn: "系统派来的病人都能看诊",
        effect: "有了本钱"
      }
    ]
  };
  const check = (patch: object) =>
    serialIssue(
      readPitch(JSON.stringify({ ...story, ...patch }), rows),
      story.genre
    );
  expect(check({})).toBeUndefined();
  const partial = readPitch(
    JSON.stringify({ ...story, uses: [story.uses[1]] }),
    rows
  );
  expect(serialIssue(partial, story.genre)).toBe("missingUses");
  expect(partial).toMatchObject({
    checks: [
      { item: 1, located: false },
      { item: 2, located: true }
    ],
    uses: [story.uses[1]]
  });
  expect(check({ uses: [...story.uses, story.uses[0]] })).toBe("missingUses");
  const wrong = "提前三十年的系统让她去找郎中";
  const other = "她凭一张药方得知未来";
  for (const bad of [other, wrong])
    expect(
      check({
        first: bad,
        uses: [{ ...story.uses[0], scene: bad }, story.uses[1]]
      })
    ).toBe("unverified");
  expect(check({ first: other })).toBe("unverified");
  expect(check({ synopsis: "师徒重逢" })).toBe("unverified");
  expect(check({ uses: story.uses.map((u) => ({ ...u, scene: "" })) })).toBe(
    "unverified"
  );
  expect(
    check({ uses: story.uses.map((u) => ({ ...u, item: 3 - u.item })) })
  ).toBe("unverified");
  expect(check({ uses: story.uses.map((u) => ({ ...u, scene: first })) })).toBe(
    "unverified"
  );
  expect(
    readPitch(
      JSON.stringify({
        ...story,
        uses: [{ ...story.uses[0], scene: entry.quote }, story.uses[1]]
      }),
      rows
    )
  ).toBeUndefined();
});

it("requires connected changes anchored in later actions, not the author's own claims", () => {
  const rows = ["军粮", "兵权", "婚约", "船票"].map((keep, i) => ({
    ...highlight(String(i)),
    keep
  }));
  const opening = "她借军粮顶了河工的饷银";
  const next = "将军为还军粮交出兵权；她用婚约换了船票";
  const later = "她有兵权才敢开仓还军粮；有了船票她才敢毁掉婚约";
  const uses = [
    {
      item: 1,
      stage: "first",
      scene: opening,
      affects: 2,
      turn: "将军为还军粮交出兵权",
      effect: "河工只肯跟将军办事"
    },
    {
      item: 2,
      stage: "next",
      scene: "交出兵权",
      affects: 1,
      turn: "她有兵权才敢开仓还军粮",
      effect: "她调不动守仓人"
    },
    {
      item: 3,
      stage: "first",
      scene: "她拿婚约向船主作保",
      affects: 4,
      turn: "她用婚约换了船票",
      effect: "船主怕担责，拒绝放人"
    },
    {
      item: 4,
      stage: "next",
      scene: "换了船票",
      affects: 3,
      turn: "有了船票她才敢毁掉婚约",
      effect: "她只能留城待嫁"
    }
  ];
  const story = {
    title: "归仓",
    genre: "历史权谋",
    synopsis: "军粮换兵权，婚约换船票",
    hook: "换粮救急",
    promise: "化虚名为实权",
    anchor: "军令先行",
    relationships: "兄妹争权",
    conflict: "两派争粮",
    first: opening + "。她拿婚约向船主作保",
    gain: "有了人心",
    next,
    change: "能调人手了",
    later,
    blend: "旧债和人情",
    uses
  };
  const check = (patch: object) =>
    serialIssue(
      readPitch(JSON.stringify({ ...story, ...patch }), rows),
      story.genre
    );
  expect(check({})).toBe("splitChain");
  const linked = { ...uses[1], affects: 3, turn: "凭兵权撤掉了婚约担保" };
  const changed = {
    later: later + "。凭兵权撤掉了婚约担保",
    uses: [uses[0], linked, ...uses.slice(2)]
  };
  expect(check(changed)).toBeUndefined();
  for (const failure of [
    { affects: 0 },
    { affects: 2 },
    { affects: 5 },
    { affects: "3" },
    { turn: "" },
    { turn: "虚构的婚约在库里" },
    { turn: uses[0]!.turn },
    { turn: "她有兵权才敢开仓还军粮" },
    { turn: "她用婚约换了船票" }
  ]) {
    expect(
      check({
        ...changed,
        uses: [uses[0], { ...linked, ...failure }, ...uses.slice(2)]
      })
    ).toBe("lostTurn");
  }
  expect(
    readPitch(
      JSON.stringify({
        ...story,
        uses: [{ ...uses[0], turn: rows[0]!.clip.text }, ...uses.slice(1)]
      }),
      rows
    )
  ).toBeUndefined();
});

it("checks all independent removal verdicts against this story, not the synopsis or the source", () => {
  const rows = [highlight("a"), highlight("b")];
  const story = {
    title: "夜渡",
    genre: "古风言情",
    synopsis: "两人上了同一条船",
    hook: "换船",
    promise: "从两家到一家",
    anchor: "关津",
    relationships: "同行",
    conflict: "去留",
    first: "她退了婚约",
    gain: "母亲作保",
    next: "她借来娘的船",
    change: "能过关了",
    later: "他用聘礼赎回了船",
    blend: "嫁妆有了新用处"
  };
  const p = readPitch(JSON.stringify(story), rows);
  if (!p || typeof p === "string") throw Error();
  const a = {
      item: 1,
      quote: story.next,
      verdict: "same",
      instead: "她本来也能向娘借船"
    },
    b = {
      item: 2,
      quote: story.later,
      verdict: "breaks",
      instead: "船不会被扣，不必拿钱赎"
    };
  const read = (cuts: unknown[]) => readCuts(JSON.stringify({ cuts }), p, rows);
  expect(read([b, a])).toEqual([a, b]);
  expect(read([a, { ...b, verdict: "unclear" }])).toBeDefined();
  for (const bad of [
    { quote: story.first },
    { quote: story.synopsis },
    { quote: "" },
    { item: 2 },
    { item: 3 },
    { verdict: "great" },
    { instead: rows[0]!.clip.text },
    { instead: "" }
  ])
    expect(read([{ ...a, ...bad }, b])).toBeUndefined();
  expect(read([a])).toBeUndefined();
});

it("treats the author's selected material order as the causal plot spine", () => {
  const a = { ...bookSelection(shelfBooks[0]!.workId)!, selected: true };
  const b = { ...bookSelection(shelfBooks[1]!.workId)!, selected: true };
  const c = { ...bookSelection(shelfBooks[2]!.workId)!, selected: true };
  const forward = blendPrompt([a, b, c], "年代文", "", false)!;
  const reordered = blendPrompt([c, a, b], "年代文", "", false)!;
  expect(forward.data.ingredients.map((item) => item.focus)).toEqual([
    a.focus,
    b.focus,
    c.focus
  ]);
  expect(reordered.data.ingredients.map((item) => item.focus)).toEqual([
    c.focus,
    a.focus,
    b.focus
  ]);
  expect(reordered.message).toContain("必须保留列表顺序");
});

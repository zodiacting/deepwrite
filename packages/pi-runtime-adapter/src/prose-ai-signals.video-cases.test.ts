import { expect, it } from "vitest";
import {
  auditProseAiSignals,
  formatProseAiSignalsLine
} from "./prose-ai-signals";
import { splitProseBody } from "./prose-paragraphs";

const VIDEO_CASES = [
  [
    "1a",
    "男人看见了她。\n\n男人笑了。\n\n然后男人跳下去了。\n\n砰。",
    8,
    "电报连击"
  ],
  [
    "1b",
    "空间不大，大概三丈见方，方方正正的，换算成现代的单位，也就是一百平米出头，差不多一套三居室的大小。\n\n…",
    7,
    "解释癖"
  ],
  ["1c", "没有人注意到，她按在桌沿的手轻轻地转了一下…", 21, "全知引导"],
  [
    "1c2",
    "没人注意到，…\n\n谁都没发现，门缝底下多了一道影子。",
    21,
    "全知引导"
  ],
  [
    "1d",
    "一眼望去与城里简直就是两个世界…\n\n向着树林深处走几百米…\n\n不敢相信…\n\n江听用脚踹开房门。",
    null,
    null
  ],
  [
    "1e",
    '"三天前的事。"\n\n"…三百年…三千多。"\n\n"…三天三夜。"\n\n"点了三十口坟冢…"',
    3,
    "氛围三扎堆（对白）"
  ],
  [
    "1e2",
    "三天前的事。\n\n…三百年…三千多。\n\n…三天三夜。\n\n点了三十口坟冢…",
    3,
    "氛围三扎堆"
  ],
  [
    "2a",
    "李明推开第一扇门，脚步放轻，先扫了一眼，绕过三个铁箱，顺手扯开布条，伸手进去掏，又摸出几本硬壳本，拿出来抖了抖灰。",
    5,
    "动作连击"
  ],
  [
    "2b",
    "我冲到门口，双手猛地推门。\n\n没动。\n\n再推。\n\n锁着。\n\n锁着的？",
    8,
    "电报连击"
  ],
  [
    "3a",
    "李伟的位子空着。\n\n桌子昨天刚被搬走…\n\n桌面上有一圈茶渍。\n\n抽屉留着一条缝…",
    null,
    null
  ],
  [
    "3b",
    "那天夜里没去上班。人躺在床上，开着床头灯，盯着天花板。",
    21,
    "泛称主语"
  ],
  ["3b2", "安全通道在文书科最里边，铁皮包边，推开的时候闷响一声。", null, null],
  [
    "3c",
    "他躺在床上…\n\n两点四十，他坐起身，把灯拧灭，又拧亮。\n\n凌晨四点，电话响了。",
    22,
    "时间戳流水"
  ],
  [
    "4a",
    "…变成了房东东哥的声音——带着一点烟嗓，中气十足，带着那种特有的、有底气的顽固。",
    1,
    "破折号补述"
  ],
  [
    "4c",
    "红衣女人贴着我的背…五根手指又长又黑，指甲缝里塞着灰白色的泥垢…",
    null,
    null
  ],
  [
    "5a",
    '"S级狂战士！我的天！…"\n\n"太强了！…"\n\n"羡慕死了！…"',
    6,
    "群演合唱"
  ],
  [
    "5a2",
    '"吁——！"\n\n"渣男来了！…"\n\n"雪瑶姐姐！…"\n\n"等着看笑话！…"',
    6,
    "群演合唱"
  ],
  [
    "5c",
    "…一个端着手炉，一个捧着铜镜。\n\n…还有咧嘴傻笑的、抠鼻子的、蹲在地上端碗的、拿袖子擦嘴的。",
    7,
    "花名册"
  ],
  ["6a", "光溜溜的脑门在灯光下微微反光，真像个和尚。", null, null],
  ["6b", "像一块正在燃烧的玻璃。\n\n像一条被血浸透的旧横幅。", 3, "带状态喻体"],
  [
    "6c",
    "像蒙了一层灰的镜子，像一件被水泡得发胀的旧衣裳，像一根拧成一股的裂开来的绳子。",
    3,
    "单段多个像"
  ],
  ["7a", "他要的不是钱，而是一个交代。\n\n那不是风。是人。", 3, "否定对举"],
  ["7b", "全是漆黑一片，没有眼珠，没有眼白。", 3, "没有A没有B"],
  ["7c", "连一丝风吹草动都没有。\n\n连苦水都吐出来了。", 3, "连X都/也"],
  ["7c2", "连一丝风也没有。\n\n他饿得连路也走不稳了。", 3, "连X都/也"],
  [
    "8a",
    "冰冷的机械音…\n\n心情一下冰冷死寂。\n\n冰冷阴狠的笑容。",
    3,
    "开篇冷感"
  ],
  ["8b", "略带甜味的铁腥味。\n\n他嘴里一阵甜腥。", 3, "感官套路"],
  [
    "8c",
    "腐烂味、发霉味、焦臭血腥混合在一起。\n\n若有若无的铁锈味。",
    3,
    "感官套路"
  ]
] as const;

it.each(VIDEO_CASES)("appendix A %s", (_id, text, standard, label) => {
  const report = auditProseAiSignals(text, "A");
  if (!label)
    return expect(
      report.hits.filter(({ label }) => label === "比喻偏密")
    ).toEqual([]);
  expect(report.hits).toContainEqual(
    expect.objectContaining({ standard: `S${standard}`, label })
  );
  expect(formatProseAiSignalsLine(report)).toBe("");
  const actionable = report.hits.some(
    (hit) =>
      hit.label === label &&
      hit.needsEdit &&
      hit.scope === "local" &&
      !["S8", "S9"].includes(hit.standard)
  );
  if (actionable)
    expect(formatProseAiSignalsLine(report, false, "fix")).toContain(
      `S${standard} ${label}`
    );
  else
    expect(formatProseAiSignalsLine(report, false, "fix")).not.toContain(
      `S${standard} ${label}`
    );
});

it("labels a combined appendix A chapter and preserves verbatim evidence", () => {
  const text = VIDEO_CASES.map(([, sample]) => sample).join("\n\n");
  const { paragraphs } = splitProseBody(text);
  const report = auditProseAiSignals(text, "A");
  const line = formatProseAiSignalsLine(report, false, "fix");
  expect(line).toMatch(/^【AI句式告警】核读线索（段落微修）：/);
  expect(line).toContain("另有");
  expect(line.length).toBeLessThanOrEqual(600);
  expect(line.match(/「/gu)?.length ?? 0).toBeLessThanOrEqual(10);
  for (const { paragraph, snippet } of report.hits) {
    expect(paragraphs[paragraph - 1]).toContain(snippet);
    expect(Array.from(snippet)).toHaveLength(
      Math.min(Array.from(snippet).length, 12)
    );
  }
});

it.each([
  ["他去集上买了米、面、油、盐、酱醋，又扯了二尺布。", "动作连击"],
  ["连续三天都在下雨，地里的苗全泡烂了。", "连X都/也"],
  ["接连两家铺子都关了门。", "连X都/也"],
  ["他一连三次都没打中。", "连X都/也"],
  ["他好像一个字都没听进去。", "比喻偏密"],
  ["这事办得不像个样子。", "比喻偏密"]
])("appendix B: %s", (text, label) => {
  const report = auditProseAiSignals(`${text} ${text} ${text}`, "A");
  expect(report.hits.some((hit) => hit.label === label)).toBe(false);
});

it("audits an adversarial 20,000-character chapter within the budget", () => {
  const text = (
    '「『“"仿佛」』”——————，、、；！！'.repeat(400) +
    "甲".repeat(4500) +
    "\n\n" +
    "“「『".repeat(5000)
  ).slice(0, 20_000);
  expect(text).toHaveLength(20_000);
  auditProseAiSignals(text, "A");
  const start = performance.now();
  auditProseAiSignals(text, "A");
  const elapsed = performance.now() - start;
  console.info(`20,000 chars: ${elapsed.toFixed(2)} ms`);
  expect(elapsed).toBeLessThan(50);
});

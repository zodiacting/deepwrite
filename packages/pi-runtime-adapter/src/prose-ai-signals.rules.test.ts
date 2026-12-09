import { expect, it } from "vitest";
import {
  auditProseAiSignals,
  filterProseAiSignalHits,
  formatProseAiSignalsLine
} from "./prose-ai-signals";
import { parseProseGenreTier } from "./prose-genre-tier";

const sep = (...parts: string[]) => parts.join("\n\n");
const line = "他把那只摔掉了把手的旧茶壶塞进了床底下的破木箱里";
const pure = "“走吧。”";
const mixed = "他拿起包袱：“走吧。”";
const dialogues = (count: number) =>
  sep(
    ...Array.from({ length: 10 }, (_, index) => (index < count ? pure : mixed))
  );
const longOne = "我".repeat(35);
const longRow = `${"甲".repeat(26)}。${"乙".repeat(26)}。`;
const beats = (count: number) =>
  sep(
    ...Array.from({ length: count }, () => [
      "我没动。",
      "他把门口那根松动的闩子推了回去。"
    ]).flat()
  );

it.each([
  [
    1,
    "强调引号",
    "他把这叫做“战略性撤退”。",
    "他说：“走吧。”\n\n“走。”他头也不回。"
  ],
  [
    1,
    "符号与括号",
    sep(
      "他心想：‘完了。’",
      "「走吧。」",
      "[系统提示] 签到成功。",
      "这下 `**稳了**`。",
      "他笑了 (^o^)/"
    ),
    "“他说‘别动’，我就没动。”"
  ],
  [1, "破折号", "他回头一看——门开了。", "“你——”"],
  [
    1,
    "顿号枚举",
    sep(
      "刀、枪、剑、戟摆了一地。",
      "红的、绿的、紫的挂满墙。",
      "锅、碗、瓢、盆全砸了。"
    ),
    "他去集上买了米、面、油、盐，又扯了二尺布。"
  ],
  [
    2,
    "拟声",
    sep(
      "砰的一声，门开了。",
      "“咔嚓！”",
      "咚咚咚，有人敲门。",
      "啪地一声，茶碗碎了。"
    ),
    "这事轰动了全城。他叮嘱了两句。办得轰轰烈烈。"
  ],
  [3, "仿佛", "他仿佛没听见。", "他做事一丝不苟。\n\n“你仿佛变了个人。”"],
  [5, "四字堆叠", "刀光剑影，血肉横飞，哀嚎遍野。", "他点点头，转身就走。"],
  [5, "排比三连", "有人哭，有人笑，有人骂娘。", "有人哭了，他没理。"],
  [
    6,
    "副词标签",
    "他淡淡道：“随你。”\n\n她冷声道：“滚。”",
    "他把碗一放：“随你。”"
  ],
  [6, "纯台词比例", dialogues(8), dialogues(5)],
  [6, "纯台词连击", sep(pure, pure, pure, pure), sep(pure, pure, pure, mixed)],
  [
    6,
    "空动作",
    sep("他点点头。", "她笑了笑：“行。”", "他顿了顿。", "她耸耸肩。"),
    "他点点头。她笑了笑。他顿了顿。“你倒是点点头啊。”"
  ],
  [
    7,
    "定语堆叠",
    sep(
      "他那件洗得发白的带补丁的旧棉袄的领子破了。",
      "她那双哭得通红的肿起来的眼睛的眼角挂着泪。",
      "桌上那只摔掉了把的缺口的旧茶壶的盖子没了。"
    ),
    "他的鞋湿了。"
  ],
  [
    7,
    "地字状语",
    "缓缓地走，狠狠地砸，默默地等，轻轻地放。".padEnd(1000, "甲"),
    "缓缓地走，狠狠地砸。".padEnd(1000, "甲")
  ],
  [8, "长分句", `${line}，`.repeat(4), "他把旧茶壶塞进床底，又压了块砖。"],
  [8, "独段节拍器", beats(6), beats(5)],
  [8, "独段相邻", sep("没动。", "完了。"), sep("“谁？”", "“我。”")],
  [9, "超长句", `${longOne}。`.repeat(4), `${longOne}。`.repeat(3)],
  [
    9,
    "超长段",
    sep(longRow, "我约他明天来。", longRow, "我把门闩拉上。", longRow),
    sep(longRow, "我约他明天来。", longRow)
  ],
  [
    9,
    "超长段相邻",
    sep(longRow, longRow),
    sep(longRow, "我约他明天来。", longRow)
  ],
  [10, "文青雅词", "雾气氤氲，墙皮斑驳。", "雾很大，墙皮掉了一块。"],
  [11, "元叙述", sep("读者可能会问。", "（未完待续）"), "“这本书的作者是谁？”"],
  [
    12,
    "情绪直述",
    sep("他感到一阵愤怒。", "她心中无比震惊。"),
    "他把碗往桌上一墩。"
  ],
  [
    12,
    "躯体套话",
    sep("他攥紧拳头。", "她眼眶泛红。", "他指节发白。"),
    sep("他把拳头砸在门框上，门框裂了一道缝。", "她眼眶泛红。", "他眼眶泛红。")
  ],
  [
    14,
    "方括号",
    sep(`【${"这是一条故意堆满无关说明、绕来绕去仍没说清规则的系统提示内容".repeat(3)}】`, "他把门关上了。"),
    "【系统已激活。搬完十筐柴火后，你会得到十点积分；积分可换粮食或工具，每天最多兑换一次。】"
  ],
  [
    14,
    "方括号",
    sep("【系统已激活。】", "【完成搬运任务可获得积分。】", "【积分可兑换粮食。】", "【每天最多兑换一次。】", "【第五条提示。】"),
    sep("【系统已激活。】", "【完成搬运任务可获得积分。】", "【积分可兑换粮食。】", "【每天最多兑换一次。】")
  ],
  [16, "开章套话", "清晨的阳光透过窗户洒在床上。", "林二丫是被饿醒的。"],
  [
    17,
    "暧昧套话",
    sep("她脸颊绯红。", "他喉结滚动了一下。"),
    "她耳根发烫，把伞往他那边推了推。"
  ],
  [17, "总结式收尾", "殊不知，一场风暴正在酝酿。", "门外有人喊她名字。"],
  [
    17,
    "尾段过长",
    "他把那张欠条叠好塞进怀里，又回头看了一眼院门口那棵歪脖子枣树，心想这事还没完，明天还得再去一趟镇上找刘麻子问个清楚。",
    "门外有人喊她名字。"
  ],
  [
    18,
    "复读句",
    sep("他知道，这只是开始。", "他知道，这只是开始。"),
    sep("“他知道，这只是开始。”", "“他知道，这只是开始。”")
  ],
  [
    19,
    "翻译腔句式",
    sep("当他推开门的时候，屋里没人。", "对于他来说，这不算什么。"),
    "当时他不在家。当然，他没去。"
  ],
  [
    19,
    "论文连接词",
    sep("然而他没去。", "不仅如此，钱也没了。"),
    "然而他没去。"
  ],
  [22, "过渡套话", "转眼间，三天过去了。", "三天后，他又去了镇上。"]
] as const)("appendix D: S%i %s", (standard, label, bad, good) => {
  const report = auditProseAiSignals(bad, "A");
  expect(report.hits).toContainEqual(
    expect.objectContaining({
      standard: `S${standard}`,
      label,
      needsEdit: true
    })
  );
  expect(formatProseAiSignalsLine(report)).toContain(`S${standard} ${label}`);
  expect(
    auditProseAiSignals(good, "A").hits.some(
      (hit) => hit.label === label && hit.needsEdit
    )
  ).toBe(false);
  if (standard === 14 && label === "方括号") {
    expect(auditProseAiSignals(good, "A").hits).not.toContainEqual(
      expect.objectContaining({ standard: "S8", needsEdit: true })
    );
    expect(auditProseAiSignals(good, "A").hits).not.toContainEqual(
      expect.objectContaining({ standard: "S9", needsEdit: true })
    );
  }
});

it("excludes pure system boxes from the sentence median", () => {
  const prose = "门开了。她走进屋里。";
  const systemRule = "【系统已激活。搬完十筐柴火后，你会得到十点积分；积分可换粮食或工具，每天最多兑换一次。】";

  expect(auditProseAiSignals(sep(prose), "A").readings.sentenceMedian).toBe(
    auditProseAiSignals(sep(prose, systemRule), "A").readings.sentenceMedian
  );
});

it("reports S5 regularity and S10 rare characters as readouts only", () => {
  const sequence = (sizes: number[]) =>
    sizes
      .map(
        (size, index) =>
          `${"甲乙丙丁戊己庚辛"[index]}${"门".repeat(size - 1)}。`
      )
      .join("");
  const uniform = auditProseAiSignals(
    sequence([14, 15, 16, 14, 15, 16, 14, 15])
  );
  expect(uniform.hits).toContainEqual(
    expect.objectContaining({
      standard: "S5",
      label: "句长过匀",
      needsEdit: false
    })
  );
  expect(
    auditProseAiSignals(sequence([6, 22, 11, 28, 9, 17, 25, 13])).hits
  ).not.toContainEqual(expect.objectContaining({ label: "句长过匀" }));
  const rare = formatProseAiSignalsLine(
    auditProseAiSignals(`氤氲和睥睨。${"珩".repeat(12)}`)
  );
  for (const char of "氤氲睥睨") expect(rare).toContain(`S10 生僻字·${char}`);
  expect(rare).not.toContain("生僻字·珩");
});

it("enforces tier limits without guessing a tier and filters the same evidence for batch two", () => {
  expect(
    parseProseGenreTier("题材套件（男频 · 历史｜匹配标签：种田｜B档）")
  ).toBe("B");
  expect(parseProseGenreTier("B档")).toBeUndefined();
  for (const tier of ["A", "B"] as const)
    expect(auditProseAiSignals(longOne, tier).hits).toContainEqual(
      expect.objectContaining({
        standard: "S9",
        label: "超长句",
        needsEdit: false
      })
    );
  expect(
    auditProseAiSignals(longOne, "C").hits.some(
      ({ label }) => label === "超长句"
    )
  ).toBe(false);
  const noTier = auditProseAiSignals(`${longOne}。`.repeat(4));
  expect(noTier.hits.filter(({ label }) => label === "超长句")).toHaveLength(4);
  expect(
    noTier.hits.some(
      ({ standard, needsEdit }) => ["S8", "S9"].includes(standard) && needsEdit
    )
  ).toBe(false);
  const report = auditProseAiSignals(
    sep(
      "清晨，冰冷的风吹来。",
      "开门，取物，收好，转身，出门。",
      dialogues(8),
      "他仿佛没听见。",
      "殊不知，一场风暴正在酝酿。"
    ),
    "A"
  );
  expect(
    filterProseAiSignalHits(report, {
      mandatoryOnly: true,
      position: "opening"
    }).map(({ label }) => label)
  ).toEqual(["开篇冷感", "开章套话"]);
  expect(
    filterProseAiSignalHits(report, { position: "ending" }).map(
      ({ label }) => label
    )
  ).toEqual(["总结式收尾"]);
  expect(
    filterProseAiSignalHits(report, {
      needsEditOnly: true,
      localOnly: true
    }).map(({ label }) => label)
  ).not.toEqual(expect.arrayContaining(["动作连击", "纯台词比例"]));
});

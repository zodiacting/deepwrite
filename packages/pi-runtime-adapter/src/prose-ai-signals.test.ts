import { describe, expect, it } from "vitest";
import {
  auditProseAiSignals,
  formatProseAiSignalsLine
} from "./prose-ai-signals";
import {
  nonWhitespaceLength,
  scanProseBodyDialogue,
  scanProseDialogue
} from "./prose-paragraphs";
import {
  auditProseFastGate,
  formatProseGeometryReceipt,
  measureProseGeometry
} from "./prose-geometry";

// Original synthetic prose, shared only to exercise the existing 300-character gate.
const CLEAN_PARAGRAPHS = [
  "我把样品放到工作台，先核了一遍今天的材料账。",
  "欠款后天到期，这批东西必须赶在天黑前交出去。",
  "门边那捆木料还没拆封，拿它补缺正好。",
  "我抽出底下那根方木，用手掌试了试表面。",
  "毛刺扎得掌心疼，交货之前还得再磨一遍。",
  "磨纸放在围裙口袋，我掏出来裹住木头的一端。",
  "这点活要是另找人做，今天的工钱就白赚了。",
  "我把样品转过来，沿着接缝慢慢往下压。",
  "接缝贴住了，底座却晃了一下，桌脚也跟着响。",
  "先别急着返工，得弄清究竟是哪儿没垫平。",
  "我扶住底座，把桌子下那张旧纸板抽了出来。",
  "桌脚稳了，样品也稳了，幸好没白拆一遍。",
  "院门有人敲，我擦净手上的木屑才过去开门。",
  "来人把验货单递给我，要我把缺的数量补上。",
  "我翻到背面，发现上一回退货的数目还没划掉。",
  "这笔账得先讲清，否则多交出去的都算白送。",
  "我指着单子上的日期，请他核对带来的底联。",
  "他把两张纸并排放好，拿笔划去了重复的那行。",
  "我收起改好的单子，这才答应明天把剩下的送去。",
  "他走后我重新锁上院门，接着磨那根没做完的方木。"
];
const padded = (...paragraphs: string[]) =>
  [...paragraphs, ...CLEAN_PARAGRAPHS].join("\n\n");
const warning = (text: string, label: string) =>
  auditProseAiSignals(text).warnings.find((hit) => hit.label === label);
const sized = (text: string, length: number) =>
  text + "甲".repeat(length - Array.from(text).length);

describe("narration-only AI prose signals", () => {
  const quotedSignals = [
    "眼神微眯。不是门，是窗。不是灯，却是火。",
    "连门都没关。连灯都不亮。没有门，没有窗。",
    "没有人注意到。人躺着。像一块石头像一条绳子像一张纸。",
    "像一块正在燃烧的玻璃。三天三年三百三千。",
    "甲——乙——丙——丁——戊——己。甲，乙，丙，丁，戊。"
  ];

  it.each([
    ["“", "”"],
    ["「", "」"],
    ["『", "』"],
    ['"', '"']
  ])("excludes all signals inside %s%s dialogue", (open, close) => {
    const text = quotedSignals
      .map((paragraph) => `${open}${paragraph}${close}`)
      .join("\n\n");
    expect(auditProseAiSignals(text)).toEqual({ hardHits: [], warnings: [] });
    expect(auditProseFastGate(padded(text))?.status).toBe("PASS");
  });

  it("keeps paragraph boundaries across multiline and nested dialogue", () => {
    const text =
      "“他说「眼神微眯」，我回『殊不知』。\n甲在桌边停下继续核对记录\n乙把木料放回原处再清点数量\n丙抬手挡住门缝等候消息\n丁低头核对单子上的日期\n戊转身去拿门边的麻绳\n己站在门旁等候回话”";
    expect(auditProseAiSignals(text)).toEqual({ hardHits: [], warnings: [] });
    expect(auditProseAiSignals(`${text}\n\n眼神微眯。`).hardHits).toEqual([
      { label: "眼神微眯", count: 1, paragraphs: [8] }
    ]);
  });

  it("carries a closed quoted dialogue across single newlines only", () => {
    const pairedDialogue = "“第一句\n眼神微眯第二句”";
    expect(auditProseAiSignals(pairedDialogue).hardHits).toEqual([]);
    const blankLineBreak = "“第一句\n\n眼神微眯第二句”";
    expect(auditProseAiSignals(blankLineBreak).hardHits).toEqual([
      { label: "眼神微眯", count: 1, paragraphs: [2] }
    ]);
  });

  it("preserves an earlier closed cross-line quote before an unmatched later quote", () => {
    const text =
      "“第一句\n眼神微眯第二句”\n他又说：“第三句\n眼神微眯。这句是旁白。";
    expect(auditProseAiSignals(text).hardHits).toEqual([
      { label: "眼神微眯", count: 1, paragraphs: [4] }
    ]);
  });

  it("counts paired multiline dialogue in geometry and resets unfinished quotes at blank lines", () => {
    const text = `“${"甲".repeat(20)}\n${"乙".repeat(20)}”\n\n${CLEAN_PARAGRAPHS.join("\n\n")}`;
    const stats = measureProseGeometry(text)!;
    expect(stats.dialogueRatio).toBe(
      Math.round((40 / nonWhitespaceLength(text)) * 100)
    );

    const scans = scanProseBodyDialogue(
      ["“未闭合的第一行", "仍在引号里", "引号外的后续段"],
      [0, 1, 3]
    );
    expect(scans[0]?.dialogueCharacterCount).toBeGreaterThan(0);
    expect(scans[1]?.dialogueCharacterCount).toBe(0);
    expect(scans[1]?.narration).toContain("仍在引号里");
    expect(scans[2]?.dialogueCharacterCount).toBe(0);
  });

  it("closes an unfinished quote at the current paragraph boundary", () => {
    const report = auditProseAiSignals("“眼神微眯\n眼神微眯。");
    expect(report.hardHits).toEqual([
      { label: "眼神微眯", count: 1, paragraphs: [2] }
    ]);
  });

  it("handles same-kind nesting, mixed nesting, and escaped English quotes", () => {
    const text = [
      "“外层“眼神微眯”尾”",
      "「外层『殊不知』尾」",
      '"escaped \\"眼神微眯\\" tail"'
    ].join("\n\n");
    expect(
      scanProseDialogue(text.split("\n\n")[0]!).dialogueCharacterCount
    ).toBe(7);
    expect(auditProseAiSignals(text)).toEqual({ hardHits: [], warnings: [] });
  });

  it("scans surrounding narration without joining clauses across dialogue", () => {
    const text = "不是“甲”，是乙。不是「丙」，是丁。\n\n我压下心头烦躁。";
    expect(auditProseAiSignals(text)).toEqual({
      hardHits: [{ label: "压下烦躁", count: 1, paragraphs: [2] }],
      warnings: []
    });
  });

  const hardVariants = [
    ["嘴角勾起一抹", "嘴角勾起一抹"],
    ["嘴角微微勾起一丝", "嘴角勾起一抹"],
    ["嘴角上扬一抹", "嘴角勾起一抹"],
    ["嘴角微微上扬一丝", "嘴角勾起一抹"],
    ["嘴角扬起一丝", "嘴角勾起一抹"],
    ["嘴角微微扬起一抹", "嘴角勾起一抹"],
    ["眼神微眯", "眼神微眯"],
    ["空气仿佛凝固", "空气仿佛凝固"],
    ["心中涌起一股", "心中涌起一股"],
    ["垂下眼睑", "垂下眼睑"],
    ["心头微凛", "心头微凛"],
    ["呼吸微顿", "呼吸微顿"],
    ["纤毫毕现", "纤毫毕现"],
    ["暗金冷泽", "暗金冷泽"],
    ["阻滞感骤然", "阻滞感骤然"],
    ["赫然撞入眼底", "赫然撞入眼底"],
    ["这不仅是一次", "这不仅是一次"],
    ["压下烦躁", "压下烦躁"],
    ["压下心头烦躁", "压下烦躁"],
    ["拧紧心神", "拧紧心神"],
    ["唯一桎梏", "唯一桎梏"],
    ["反哺筋骨", "反哺筋骨"],
    ["虎口崩裂", "虎口崩裂"],
    ["冰冷的机械音", "冰冷的机械音"],
    ["冰冷的电子音", "冰冷的机械音"]
  ];
  it.each(hardVariants)("counts the hard family variant %s", (text, label) => {
    expect(auditProseAiSignals(text).hardHits).toEqual([
      { label, count: 1, paragraphs: [1] }
    ]);
  });

  it.each([
    ["容错率，容错率", "语境黑话", 2],
    ["铁锈味，腥甜，霉味", "感官套路", 3],
    ["喉头一甜，腐烂后又发霉", "感官套路", 2]
  ])("keeps contextual family %s as a soft warning", (text, label, count) => {
    expect(auditProseAiSignals(text).hardHits).toEqual([]);
    expect(warning(text, label)).toMatchObject({ label, count });
  });

  it("counts every occurrence and caps evidence at three unique body paragraphs", () => {
    const text = [
      "第一章 眼神微眯",
      "眼神微眯，眼神微眯。",
      "我把样品送到门边。",
      "眼神微眯。",
      "眼神微眯。",
      "眼神微眯。"
    ].join("\r\n\r\n");
    expect(auditProseAiSignals(`\n ${text}\n`).hardHits).toEqual([
      { label: "眼神微眯", count: 5, paragraphs: [1, 3, 4] }
    ]);
    expect(measureProseGeometry(padded(text))?.paragraphCount).toBe(25);
  });

  it("preserves first lines that are ordinary prose or titles over 30 characters", () => {
    for (const first of ["眼神微眯。", `第一章${"目".repeat(30)}眼神微眯`]) {
      expect(auditProseAiSignals(first).hardHits[0]?.paragraphs).toEqual([1]);
    }
    expect(auditProseAiSignals("第1次去集市，眼神微眯").hardHits).toEqual([
      { label: "眼神微眯", count: 1, paragraphs: [1] }
    ]);
    expect(
      auditProseAiSignals("1.5米外的窗台上落着灰，眼神微眯").hardHits
    ).toEqual([{ label: "眼神微眯", count: 1, paragraphs: [1] }]);
    expect(auditProseAiSignals("桎梏，反哺").hardHits).toEqual([]);
  });

  it.each([
    "第一章 标题",
    "第一章 A.B 计划",
    "## 第一章 标题",
    "第一章：入城",
    "第一章入城",
    "1 入城",
    "1. 标题",
    "1.入城",
    "1、标题"
  ])("recognizes legacy chapter-title form %s", (title) => {
    expect(auditProseAiSignals(`${title}\n\n眼神微眯`).hardHits).toEqual([
      { label: "眼神微眯", count: 1, paragraphs: [1] }
    ]);
  });

  it.each([
    "1.5米外的窗台上落着灰。眼神微眯",
    "第一章 标题。眼神微眯",
    "1 入城！眼神微眯",
    "第一章：入城？眼神微眯",
    "第一章讲的是旧事，眼神微眯.",
    "1 她转身走了，眼神微眯!"
  ])(
    "preserves ordinary first-line prose containing sentence punctuation: %s",
    (line) => {
      expect(auditProseAiSignals(line).hardHits).toEqual([
        { label: "眼神微眯", count: 1, paragraphs: [1] }
      ]);
    }
  );
});

describe("eleven soft warning categories stay separate from the hard gate", () => {
  const cases: [string, string[], number][] = [
    ["否定对举", ["不是门，是窗。不是灯，却是火。"], 2],
    ["连X都", ["连1.5米的窗台都落着灰。连3.5米的窗台都落着灰。"], 2],
    ["没有A没有B", ["没有门，没有窗。"], 1],
    ["全知引导", ["没有人注意到，灯灭了。"], 1],
    ["泛称主语", ["人躺在木凳上。"], 1],
    ["比喻偏密", ["旗像一条鱼，灯像一块石头，门像一张纸。"], 3],
    ["带状态喻体", ["灯像一块正在燃烧的玻璃。"], 1],
    ["氛围三扎堆", ["三天前取货，三年前订料，三百枚木片，三千块砖。"], 4],
    ["破折号补述", ["甲——乙——丙——丁——戊。"], 4],
    [
      "电报连击",
      ["门开了。", "我停住。", "风进来。", "灯灭了。", "我退后。"],
      1
    ],
    ["短分句连击", ["开门，取物，收好，转身，出门。"], 1]
  ];

  it.each(cases)(
    "reports %s counts and body evidence without ALERT",
    (label, paragraphs, count) => {
      expect(warning(paragraphs.join("\n\n"), label)).toEqual({
        label,
        count,
        paragraphs: [1]
      });
      const text = padded(...paragraphs);
      const gate = auditProseFastGate(text);
      expect(gate?.status).toBe("PASS");
      expect(gate?.alerts).toEqual([]);
      const receipt = formatProseGeometryReceipt(text)!;
      expect(receipt.split("\n")).toHaveLength(2);
      expect(receipt.split("\n")[1]).toContain(`【AI句式告警】`);
      expect(receipt.split("\n")[1]).toContain(label);
      expect(formatProseGeometryReceipt(text, true)?.split("\n")[1]).toContain(
        "[AI Prose Signal Warnings]"
      );
    }
  );

  it.each([
    ["不是门，是窗。", "否定对举"],
    ["连门都没关。", "连X都"],
    ["连门都“别出声！”我转身。连窗都“快走！”他停下。", "连X都"],
    ["三天前三年前三百枚。", "氛围三扎堆"],
    ["甲——乙——丙——丁。", "破折号补述"]
  ])("keeps below-threshold narration quiet: %s", (text, label) => {
    expect(warning(text, label)).toBeUndefined();
  });

  it("does not match sentence-scoped alerts across English periods", () => {
    const text = "连轴转.都累。连夜干.都困。没有风.没有雨。连门都 .连窗都 .";
    expect(
      auditProseAiSignals(text).warnings.filter((hit) =>
        ["否定对举", "连X都", "没有A没有B", "高频句式超额"].includes(hit.label)
      )
    ).toEqual([]);
  });

  it("reports the aggregate sentence quota when three families total more than two", () => {
    const report = auditProseAiSignals(
      "不是门而是窗。连苦水都吐出来了。没有门，没有窗。"
    );
    expect(report.warnings).toEqual([
      { label: "没有A没有B", count: 1, paragraphs: [1] },
      { label: "高频句式超额", count: 3, paragraphs: [1] }
    ]);
  });

  it("captures the expanded sentence variants", () => {
    expect(warning("不是门而是窗。", "否定对举")).toBeUndefined();
    expect(
      warning("连桌子都晃。连苦水都吐出来了。连一丝风吹草动都没有。", "连X都")
    ).toEqual({ label: "连X都", count: 3, paragraphs: [1] });
    expect(warning("没有风没有雨。", "没有A没有B")).toEqual({
      label: "没有A没有B",
      count: 1,
      paragraphs: [1]
    });
  });

  it("does not split a longer numeral into overlapping atmosphere-three hits", () => {
    expect(warning("三十三次才到门口。", "氛围三扎堆")).toBeUndefined();
    expect(
      warning("三天前、三年前、三百枚、三千块。", "氛围三扎堆")?.count
    ).toBe(4);
  });

  it.each([
    "谁也没察觉",
    "无人发现",
    "殊不知",
    "他不知道的是",
    "她并不知道的是",
    "我不知道的是"
  ])("flags omniscient lead-in %s", (text) => {
    expect(warning(text, "全知引导")?.count).toBe(1);
  });

  it("limits all repeated warning evidence to three unique paragraph numbers", () => {
    const text = [
      "## 第一章 交货",
      "殊不知，木料已经送到另一个院子。殊不知，签收单也改过了。",
      "我提起门口那捆木料，慢慢走向院门边。",
      "没有人注意到，原来的签收单已经不在桌上。",
      "无人发现，院门外的木料换了新的标签。",
      "她不知道的是，那张底联一直放在外衣口袋里。"
    ].join("\n\n");
    const report = auditProseAiSignals(text);
    expect(report.warnings).toEqual([
      { label: "全知引导", count: 5, paragraphs: [1, 3, 4] }
    ]);
    expect(formatProseAiSignalsLine(report)).toBe(
      "【AI句式告警】全知引导×5（P1/P3/P4）"
    );
    expect(auditProseAiSignals(text)).toEqual(report);
  });

  it("checks metaphor density strictly above two per thousand narration characters", () => {
    expect(warning(sized("旗像一条鱼。", 500), "比喻偏密")).toBeUndefined();
    expect(warning(sized("旗像一条鱼。", 499), "比喻偏密")?.count).toBe(1);
    const sparseTriple = sized("像一条鱼，像一块石头，像一张纸。", 2000);
    expect(warning(sparseTriple, "比喻偏密")?.count).toBe(3);
    expect(
      warning(`“${"乙".repeat(1000)}”${sized("旗像一条鱼。", 100)}`, "比喻偏密")
        ?.count
    ).toBe(1);
  });

  it("requires a metaphor hit even in empty or very short narration", () => {
    for (const text of ["", " ", "甲", "“像一块石头。”"]) {
      expect(warning(text, "比喻偏密")).toBeUndefined();
    }
    expect(warning("像一块。", "比喻偏密")).toEqual({
      label: "比喻偏密",
      count: 1,
      paragraphs: [1]
    });
  });

  it("applies both dash density and the unconditional five-hit threshold", () => {
    const four = "甲——乙——丙——丁——戊。";
    expect(warning(sized(four, 1333), "破折号补述")?.count).toBe(4);
    expect(warning(sized(four, 1334), "破折号补述")).toBeUndefined();
    expect(warning(sized(`${four}——己。`, 5000), "破折号补述")?.count).toBe(5);
    expect(warning(`“${"乙".repeat(2000)}”${four}`, "破折号补述")?.count).toBe(
      4
    );
  });

  it("excludes dialogue and isolated boxes and stops a short-paragraph streak", () => {
    const short = ["门开。", "我停。", "风起。", "灯灭。"];
    for (const separator of [
      "“门开。”",
      "「我停。」",
      "『风起。』",
      '"灯灭。"',
      "【门已开】",
      "我把门边的那捆木料重新搬回了工作台。",
      "甲".repeat(11)
    ]) {
      expect(
        warning([...short, separator, ...short].join("\n\n"), "电报连击")
      ).toBeUndefined();
    }
    const run = [...short, "我退。", "我把那捆木料重新放回门边的工作台。"];
    const text = Array.from({ length: 4 }, () => run)
      .flat()
      .join("\n\n");
    expect(warning(text, "电报连击")).toEqual({
      label: "电报连击",
      count: 4,
      paragraphs: [1, 7, 13]
    });
  });

  it("measures nonempty clause lengths without delimiter or whitespace inflation", () => {
    const clauses = Array.from({ length: 5 }, () => "甲".repeat(6));
    expect(warning(clauses.join("，"), "短分句连击")?.count).toBe(1);
    expect(
      warning(clauses.map((part) => ` ${part} `).join(",、"), "短分句连击")
        ?.count
    ).toBe(1);
    expect(
      warning(clauses.map((part) => `${part}乙`).join("；"), "短分句连击")
    ).toBeUndefined();
    expect(warning("甲，乙，丙，丁", "短分句连击")).toBeUndefined();
    expect(warning("甲，乙，丙\n\n丁，戊，己", "短分句连击")).toBeUndefined();
  });

  it("checks short clauses inside each sentence rather than across sentences", () => {
    expect(warning("甲，乙，丙。丁，戊，己。", "短分句连击")).toBeUndefined();
    expect(warning("甲，乙，丙.丁，戊，己.", "短分句连击")).toBeUndefined();
    expect(warning("甲，乙，丙，丁，戊。", "短分句连击")?.count).toBe(1);
  });
});

describe("compatible prose geometry receipts", () => {
  it.each([1, 2])("makes %i hard hits visible while keeping PASS", (count) => {
    const text = padded("眼神微眯。".repeat(count));
    expect(auditProseFastGate(text)?.status).toBe("PASS");
    const hit = count === 1 ? "眼神微眯" : "眼神微眯×2";
    expect(formatProseGeometryReceipt(text)).toContain(
      `｜硬指标机检：PASS（零文字墙/空行合规；套词提示：${hit}）`
    );
    expect(formatProseGeometryReceipt(text, true)).toContain(
      `| fast-gate: PASS (cliché hints: ${hit})`
    );
    expect(formatProseGeometryReceipt(text)).not.toContain("低AI套话");
  });

  it("keeps the three-hard-hit ALERT threshold and appends soft evidence separately", () => {
    const text = padded("眼神微眯，嘴角微微上扬一丝，压下心头烦躁。殊不知。");
    const gate = auditProseFastGate(text)!;
    expect(gate.status).toBe("ALERT");
    expect(gate.aiClicheHits).toEqual(["嘴角勾起一抹", "眼神微眯", "压下烦躁"]);
    expect(gate.alerts).toEqual(["高频AI套词(嘴角勾起一抹/眼神微眯/压下烦躁)"]);
    expect(formatProseGeometryReceipt(text)).toContain(
      `｜硬指标机检：ALERT（${gate.alerts.join("；")}）\n【AI句式告警】`
    );
  });

  it("leaves the synthetic human-voice sample clean with no second receipt line", () => {
    const text = CLEAN_PARAGRAPHS.join("\n\n");
    expect(auditProseAiSignals(text)).toEqual({ hardHits: [], warnings: [] });
    expect(auditProseFastGate(text)?.status).toBe("PASS");
    expect(formatProseGeometryReceipt(text)).toContain(
      "硬指标机检：PASS（零文字墙/空行合规/零硬套词）"
    );
    expect(formatProseGeometryReceipt(text)?.split("\n")).toHaveLength(1);
    expect(formatProseGeometryReceipt(text, true)).not.toContain(
      "[AI Prose Signal Warnings]"
    );
    expect(formatProseAiSignalsLine(auditProseAiSignals(text))).toBeNull();
  });

  it("keeps empty and short-text geometry behavior", () => {
    for (const text of ["", "\n\n", "第一章 样品", "我把样品放在桌上。"])
      expect(formatProseGeometryReceipt(text)).toBeNull();
    expect(auditProseAiSignals("")).toEqual({ hardHits: [], warnings: [] });
  });

  it("excludes a real chapter title from body geometry but keeps ordinary prose", () => {
    const body = CLEAN_PARAGRAPHS.join("\n\n");
    const titled = measureProseGeometry(`第1章 标题\n\n${body}`);
    expect(titled?.paragraphCount).toBe(CLEAN_PARAGRAPHS.length);
    expect(titled?.blankLineSeparated).toBe(true);
    const noGaps = measureProseGeometry(
      `第1章 标题\n${body.replace(/\n\n/gu, "\n")}`
    );
    expect(noGaps?.paragraphCount).toBe(CLEAN_PARAGRAPHS.length);
    expect(noGaps?.blankLineSeparated).toBe(false);
    expect(measureProseGeometry(`第1次去集市\n${body}`)?.paragraphCount).toBe(
      CLEAN_PARAGRAPHS.length + 1
    );
  });
});

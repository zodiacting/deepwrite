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
  (() => {
    const hits = auditProseAiSignals(text, "A").hits.filter(
      (hit) => hit.label === label
    );
    return hits.length
      ? {
          label,
          count: hits.length,
          paragraphs: [...new Set(hits.map(({ paragraph }) => paragraph))]
        }
      : undefined;
  })();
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
    expect(auditProseAiSignals(text).hardHits).toEqual([]);
    expect(auditProseFastGate(padded(text))?.status).toBe("PASS");
  });

  it("keeps paragraph boundaries across multiline and nested dialogue", () => {
    const text =
      "“他说「眼神微眯」，我回『殊不知』。\n甲在桌边停下继续核对记录\n乙把木料放回原处再清点数量\n丙抬手挡住门缝等候消息\n丁低头核对单子上的日期\n戊转身去拿门边的麻绳\n己站在门旁等候回话”";
    expect(auditProseAiSignals(text).hardHits).toEqual([]);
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
    expect(auditProseAiSignals(text).hardHits).toEqual([]);
  });

  it("scans surrounding narration without joining clauses across dialogue", () => {
    const text = "不是“甲”，是乙。不是「丙」，是丁。\n\n我压下心头烦躁。";
    const { hits, hardHits } = auditProseAiSignals(text);
    expect(hardHits).toEqual([
      { label: "压下烦躁", count: 1, paragraphs: [2] }
    ]);
    expect(hits.filter(({ label }) => label === "否定对举")).toEqual([
      expect.objectContaining({ snippet: expect.stringContaining("不是“甲”") })
    ]);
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
    ["喉头一甜，腐烂后又发霉", "感官套路", 3]
  ])("keeps contextual family %s as a soft warning", (text, label, count) => {
    expect(auditProseAiSignals(text).hardHits).toEqual([]);
    expect(warning(text, label)).toMatchObject({ label, count });
  });

  it("counts every occurrence and retains all body paragraphs", () => {
    const text = [
      "第一章 眼神微眯",
      "眼神微眯，眼神微眯。",
      "我把样品送到门边。",
      "眼神微眯。",
      "眼神微眯。",
      "眼神微眯。"
    ].join("\r\n\r\n");
    expect(auditProseAiSignals(`\n ${text}\n`).hardHits).toEqual([
      { label: "眼神微眯", count: 5, paragraphs: [1, 3, 4, 5] }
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

describe("structured prose signals", () => {
  it("preserves the shared quota across the three construction families", () => {
    const text = "不是门，是窗。\n\n连门都没关。\n\n没有风没有雨。";
    const hits = auditProseAiSignals(text).hits.filter(
      ({ standard }) => standard === "S3"
    );
    expect(
      hits.map(({ label, needsEdit, mandatory }) => [
        label,
        needsEdit,
        mandatory
      ])
    ).toEqual([
      ["否定对举", false, false],
      ["连X都/也", false, false],
      ["没有A没有B", false, false]
    ]);
  });

  it("does not match constructions across English periods or dialogue", () => {
    const text =
      "连轴转.都累。连夜干.都困。没有风.没有雨。连门都 .连窗都 .不是灯：‘别出声！’是火。";
    expect(
      auditProseAiSignals(text).hits.filter(({ standard }) => standard === "S3")
    ).toEqual([]);
  });

  it("keeps decimal units and expands cross-sentence and alternative constructions", () => {
    expect(warning("连1.5米的窗台都落着灰。", "连X都/也")?.count).toBe(1);
    expect(
      warning(
        "不是门。是窗。并非雨，而是雪。与其说是坑，不如说是洞。",
        "否定对举"
      )?.count
    ).toBe(3);
  });

  it("does not split longer numerals into overlapping atmosphere-three hits", () => {
    expect(warning("三十三次才到门口。", "氛围三扎堆")).toBeUndefined();
    expect(warning("三天前三年前三百枚三千块。", "氛围三扎堆")?.count).toBe(4);
  });

  it("checks metaphor density above two per thousand narration characters", () => {
    expect(warning(sized("旗像一条鱼。", 1000), "比喻偏密")).toBeUndefined();
    expect(
      warning(sized("旗像一条鱼，云像一团棉花。", 999), "比喻偏密")?.count
    ).toBe(2);
    expect(
      warning(sized("旗像一条鱼，云像一团棉花。", 1000), "比喻偏密")
    ).toBeUndefined();
  });

  it("checks each short action clause and does not split on enumeration marks", () => {
    expect(warning("开门，取物，收好，转身，出门。", "动作连击")?.count).toBe(
      1
    );
    expect(
      warning("开门、取物、收好、转身、出门。", "动作连击")
    ).toBeUndefined();
    expect(
      warning("他小心地把那扇旧门挪开，取物，收好，转身，出门。", "动作连击")
    ).toBeUndefined();
    expect(warning("甲，乙，丙。丁，戊，己。", "动作连击")).toBeUndefined();
  });

  it("breaks telegraph streaks at dialogue, boxes, or a longer paragraph", () => {
    const short = ["门开了。", "我停住。", "风进来。"];
    for (const separator of [
      "“我停。”",
      "「我停。」",
      "『风起。』",
      '"灯灭。"',
      "【门已开】",
      "我把门边的那捆木料重新搬回了工作台。"
    ]) {
      expect(
        warning([...short, separator, ...short].join("\n\n"), "电报连击")
      ).toBeUndefined();
    }
    expect(
      warning([...short, "我退。"].join("\n\n"), "电报连击")?.paragraphs
    ).toEqual([4]);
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

  it("leaves the synthetic human-voice sample clean and reports a pass", () => {
    const text = CLEAN_PARAGRAPHS.join("\n\n");
    expect(auditProseAiSignals(text).hardHits).toEqual([]);
    expect(auditProseFastGate(text)?.status).toBe("PASS");
    expect(formatProseGeometryReceipt(text)).toContain(
      "硬指标机检：PASS（零文字墙/空行合规/零硬套词）"
    );
    const report = auditProseAiSignals(text, "A");
    expect(report.hits.filter(({ needsEdit }) => needsEdit)).toEqual([]);
    console.info(`CLEAN_PARAGRAPHS: ${report.hits.length} hits; 0 need edits`);
    expect(formatProseGeometryReceipt(text)?.split("\n")).toHaveLength(2);
    expect(formatProseGeometryReceipt(text, true)).toContain(
      "AI prose check (display only): Pass"
    );
    expect(formatProseAiSignalsLine(report)).toContain(
      "AI味机检（只显示）：通过"
    );
  });

  it("keeps empty and short-text geometry behavior", () => {
    for (const text of ["", "\n\n", "第一章 样品", "我把样品放在桌上。"])
      expect(formatProseGeometryReceipt(text)).toBeNull();
    expect(auditProseAiSignals("").hits).toEqual([]);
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

it("does not gate varied natural sentence lengths but still rejects extreme unbroken blocks", () => {
  const varied = Array.from(
    { length: 6 },
    (_, i) =>
      `${i}号院子里，${"他把从柜里找出的旧衣裳铺在桌上，打算先补袖口，剩下的布料再留给隔壁。".repeat(3)}`
  ).join("\n\n");
  expect(auditProseFastGate(varied)?.status).toBe("PASS");
  expect(
    auditProseAiSignals(varied, "A")
      .hits.filter((hit) => ["S1", "S5", "S8", "S9"].includes(hit.standard))
      .every((hit) => !hit.needsEdit)
  ).toBe(true);
  expect(auditProseFastGate("他把衣服铺在桌上。".repeat(100))?.status).toBe(
    "ALERT"
  );
  expect(
    auditProseAiSignals(
      "他不知道的是，隔壁早有打算。\n\n这一刻，他终于明白了人生的意义。"
    ).hits.some((hit) => hit.standard === "S21" && hit.needsEdit)
  ).toBe(true);
});

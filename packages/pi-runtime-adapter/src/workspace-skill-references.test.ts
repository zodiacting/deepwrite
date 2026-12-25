import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import {
  upsertStyleAnchorInAgentsMd,
  upsertTrackPresetInAgentsMd
} from "@maomaoxiezuo/contracts";
import {
  selectRelevantSkillReferences,
  selectedSkillMethods,
  selectedSkillPreparation
} from "./workspace-selected-skills";
import {
  isExemplarSkill,
  isGenreCraft,
  isPlannerCoreReference,
  isProseCraft,
  isReviewerPoisonChecklist,
  isSampleReference
} from "./workspace-skill-references";
import { shortWorkspace } from "./short-agent-tools.test-support";
import { profile, workspace } from "./long-agent-tools.test-support";
import {
  buildLongFollowUpTurnUserMessageContent,
  buildRuntimeUserPrompt
} from "./prompts";
import type { AgentRunInput } from "./runtime-types";

const entry = {
  id: "cloud:webnovel",
  title: "入口",
  description: "方法",
  content: "ENTRY",
  source: "attached-skill" as const
};
const ref = (id: string, title: string, size = 100) => ({
  ...entry,
  id: `${entry.id}:ref:${id}`,
  title,
  description: "参考",
  content: id.startsWith("genre-")
    ? `<!-- maomao:prose-method:start -->${"x".repeat(size)}<!-- maomao:prose-method:end -->`
    : "x".repeat(size)
});
const exemplarEntry = { ...entry, id: "cloud:maomao-webnovel-exemplars" };
const exemplar = (id: string, title = id, size = 100) => ({
  ...exemplarEntry,
  id: `${exemplarEntry.id}:ref:exemplar-${id}.md`,
  title,
  description: "番茄题材标杆样章",
  content: "e".repeat(size)
});
const input = (
  cards: ReturnType<typeof ref>[],
  prompt = "玄幻 黄金三章 去AI味"
): AgentRunInput => ({
  runId: "run",
  sessionId: "session",
  prompt,
  workspaceContext: { attachedSkills: [entry, ...cards] }
});

const referenceDirectory = new URL(
  "../../../resources/cloud-writing/webnovel-exemplars/maomao-webnovel-exemplars/references/",
  import.meta.url
);
// Use the shipped file bodies and H1 metadata, which the cloud runtime uses
// for discovery; short synthetic fixtures cannot catch a preload-cap failure.
const actualExemplars = readdirSync(referenceDirectory)
  .filter((filename) => filename.endsWith(".md"))
  .sort()
  .map((filename) => {
    const content = readFileSync(new URL(filename, referenceDirectory), "utf8");
    return {
      ...exemplarEntry,
      id: `${exemplarEntry.id}:ref:${filename}`,
      title: `${exemplarEntry.title} / references/${filename}`,
      description: /^#\s+(.+)$/mu.exec(content)?.[1] ?? "",
      content
    };
  });

describe("bounded skill reference selection", () => {
  const marketEntry = { ...entry, id: "cloud:maomao-webnovel-long-market" };
  const pacingEntry = { ...entry, id: "cloud:maomao-webnovel-long-pacing" };
  const proseEntry = { ...entry, id: "cloud:maomao-webnovel-long-prose" };
  const draftingEntries = [marketEntry, pacingEntry, proseEntry, exemplarEntry];
  const genre = {
    ...ref("genre-xuanhuan-xianxia.md", "修仙种田 灵田 灵泉"),
    id: `${marketEntry.id}:ref:genre-xuanhuan-xianxia.md`,
    content: "修仙种田题材方法正文"
  };
  const pacing = {
    ...ref("payoff-rhythm.md", "修仙种田 灵田回报"),
    id: `${pacingEntry.id}:ref:payoff-rhythm.md`
  };
  const proseCraft = {
    ...ref("anti-ai-slop.md", "长篇正文 / references/anti-ai-slop.md"),
    id: `${proseEntry.id}:ref:hashed-id`,
    content: "正文用自然口语，长短句错落。"
  };
  const matchedExemplar = actualExemplars.find((card) =>
    card.id.endsWith(":exemplar-xianxia-farming.md")
  )!;

  // Cloud runtime IDs are hashed; the title and description carry the path.
  const executionCardSample = {
    ...exemplarEntry,
    id: `${exemplarEntry.id}:ref:abcdef123456`,
    title:
      "云端技能 · 番茄热榜爆款拆书结构与节奏库 / references/samples/execution-card-samples.md",
    description:
      "「番茄热榜爆款拆书结构与节奏库」的参考资料：references/samples/execution-card-samples.md；悬疑脑洞规则怪谈去 AI 换骨市场样本",
    content: "悬疑脑洞规则怪谈去 AI 换骨市场样本".repeat(120)
  };
  const longMarketSample = {
    ...marketEntry,
    id: `${marketEntry.id}:ref:abcdef654321`,
    title:
      "云端技能 · 长篇商业网文市场 / references/samples/long-market-samples.md",
    description:
      "「长篇商业网文市场」的参考资料：references/samples/long-market-samples.md；修仙种田灵田灵泉市场样本",
    content: "修仙种田灵田灵泉市场样本".repeat(120)
  };

  it("classifies samples independently of their misleading card names", () => {
    for (const sample of [executionCardSample, longMarketSample]) {
      expect(isSampleReference(sample)).toBe(true);
      expect(isExemplarSkill(sample)).toBe(false);
      expect(isGenreCraft(sample)).toBe(false);
      expect(isProseCraft(sample)).toBe(false);
      expect(isReviewerPoisonChecklist(sample)).toBe(false);
      expect(isPlannerCoreReference(sample)).toBe(false);
    }
    expect(
      isSampleReference({
        id: `${entry.id}:ref:plain`,
        title: "普通参考",
        content: "",
        source: "attached-skill"
      })
    ).toBe(false);
    expect(isExemplarSkill(matchedExemplar)).toBe(true);
    expect(isSampleReference(matchedExemplar)).toBe(false);
    expect(isGenreCraft(genre)).toBe(true);
  });

  it("never gives an execution-card sample the exemplar slot, whatever its score", () => {
    const suspenseExemplar = actualExemplars.find((card) =>
      card.id.endsWith(":exemplar-suspense-rules.md")
    )!;
    const run = input(
      [executionCardSample, suspenseExemplar],
      "请核对悬疑脑洞去 AI 换骨市场样本"
    );

    // Small enough for the exemplar budget, so exclusion is not by size.
    expect(executionCardSample.content.length).toBeLessThanOrEqual(5_500);
    expect(
      selectRelevantSkillReferences(run, [exemplarEntry]).map(
        (skill) => skill.id
      )
    ).toEqual([]);
  });

  it("never gives a long-market sample a method slot, even a free one", () => {
    const longRun = (prompt: string) => {
      const run = input([longMarketSample, genre, proseCraft], prompt);
      run.workspaceContext!.longWorkspace = {
        ...workspace("long", "draft", "chapter_one"),
        genre: "仙侠"
      };
      return selectRelevantSkillReferences(run, [marketEntry, proseEntry]);
    };

    expect(longMarketSample.content.length).toBeLessThanOrEqual(8_000);
    // Not a drafting request, so the second method slot is open.
    expect(longRun("请核对修仙种田灵田市场样本")).toEqual([genre]);
    // Drafting keeps the genre card and the prose craft card.
    expect(longRun("先写第一章，请核对修仙种田市场样本")).toEqual([proseCraft]);
  });

  function draftingRun(prompt: string, craft = proseCraft): AgentRunInput {
    return {
      ...input([], prompt),
      workspaceContext: {
        attachedSkills: [
          ...draftingEntries,
          genre,
          pacing,
          craft,
          ...actualExemplars
        ],
        longWorkspace: {
          ...workspace("long", "draft", "chapter_one"),
          genre: "仙侠",
          agentsMd:
            "题材套件（仙侠 · 修仙种田｜匹配标签：修仙种田 灵田 灵泉｜B档）"
        }
      }
    };
  }

  it.each([
    "先写第一章",
    "写第1章",
    "写第1章正文",
    "写第4章",
    "写正文",
    "起草正文",
    "继续",
    "续写下一章",
    "重写这一章",
    "撰写第2章正文",
    "继续写本章正文",
    "写第1章草稿",
    "写第1章全文",
    "draft chapter 1",
    "  Please rewrite the manuscript.  "
  ])(
    "preloads prose craft while excluding genre plots and exemplars for %s",
    (prompt) => {
      const run = draftingRun(prompt);
      expect(selectRelevantSkillReferences(run, draftingEntries)).toEqual([
        proseCraft
      ]);
      const methods = selectedSkillMethods(run);
      expect(methods).toContain(proseCraft.content);
      expect(methods).not.toContain(pacing.id);
      expect(methods).not.toContain(pacingEntry.id);
      expect(methods).not.toContain(matchedExemplar.content);
      expect(methods).not.toContain(genre.content);
    }
  );

  it.each([
    "黄金三章",
    "去AI味",
    "你好，请继续",
    "写第1章章卡",
    "写第1章 章卡",
    "请先撰写下一章 节拍",
    "写第1章：只给大纲，不要写正文",
    "写第1章：先出章卡",
    "写第1章：暂不写正文",
    "draft chapter 1 outline",
    "write chapter 1 card",
    "draft chapter 1: outline only",
    "draft chapter 1: chapter card only",
    "draft chapter 1. Do not write prose.",
    "draft chapter 1. Don’t write prose."
  ])("keeps the prose craft card unread for %s", (prompt) => {
    const run = draftingRun(prompt);
    expect(selectRelevantSkillReferences(run, draftingEntries)).not.toContain(
      proseCraft
    );
    const methods = selectedSkillMethods(run);
    if (prompt === "去AI味") expect(methods).toContain(proseCraft.id);
    else expect(methods).not.toContain(proseCraft.id);
    expect(methods).not.toContain(proseCraft.content);
  });

  it("filters planning cards before spending the 8,000-character writing budget", () => {
    const craft = { ...proseCraft, content: "文".repeat(8_000) };
    const run = draftingRun("先写第一章", craft);
    expect(selectRelevantSkillReferences(run, draftingEntries)).toEqual([
      craft
    ]);
    expect(selectedSkillMethods(run)).toContain(craft.content);
    const oversized = { ...craft, content: craft.content + "文" };
    const next = draftingRun("先写第一章", oversized);
    expect(selectRelevantSkillReferences(next, draftingEntries)).toEqual([]);
    expect(selectedSkillMethods(next)).not.toContain(oversized.content);
  });

  it("requires the prose craft parent to be selected before preloading", () => {
    const run = draftingRun("先写第一章");
    const entries = draftingEntries.filter((skill) => skill !== proseEntry);
    run.workspaceContext!.attachedSkills =
      run.workspaceContext!.attachedSkills!.filter(
        (skill) => skill !== proseEntry
      );
    expect(selectRelevantSkillReferences(run, entries)).toEqual([]);
    expect(selectedSkillMethods(run)).not.toContain(proseCraft.content);
  });

  it("keeps the saved suite and one requested craft card when a prompt contains competing genres", () => {
    const genre = ref("genre-fantasy.md", "女频仙侠 小师妹 无情道");
    const wrongGenre = ref("genre-other.md", "悬疑 规则怪谈 死考");
    const craft = ref("craft", "去AI味");
    const wanted = exemplar("female", "女频仙侠 小师妹 无情道");
    const wrong = exemplar("suspense", "悬疑 规则怪谈 死考 走阴 法医 民俗");
    const preset = upsertTrackPresetInAgentsMd("", "悬疑 规则怪谈 死考");
    if (!preset.ok) throw new Error(preset.reason);
    const saved = upsertStyleAnchorInAgentsMd(
      preset.content + "\n\n" + "创作要求。".repeat(200),
      "《雨夜来信》的初始文风锚点（悬疑 · 女频仙侠（推荐）｜匹配标签：小师妹 无情道｜B档）：采用悬疑 规则怪谈 死考 走阴 法医 民俗 番茄。"
    );
    if (!saved.ok) throw new Error(saved.reason);
    const run = input(
      [wrong, wrongGenre, craft, wanted, genre],
      "悬疑 规则怪谈 死考 走阴 法医 民俗 去AI味"
    );
    run.workspaceContext!.longWorkspace = {
      ...workspace("long", "draft", "chapter_one"),
      title: "雨夜来信",
      genre: "悬疑",
      agentsMd:
        saved.content +
        "\n<!-- maomao:genre-suite:start -->\n题材套件（悬疑 · 女频仙侠（推荐）｜匹配标签：小师妹 无情道｜B档）\n<!-- maomao:genre-suite:end -->"
    };
    expect(selectRelevantSkillReferences(run, [entry, exemplarEntry])).toEqual([
      genre,
      craft
    ]);
  });

  it("routes author notes after generated blocks and ignores the prose in a custom style excerpt", () => {
    const wanted = exemplar("suspense", "规则怪谈");
    const wrong = exemplar("cultivation", "修仙种田 灵泉 灵植 洞府");
    const preset = upsertTrackPresetInAgentsMd(
      "",
      "修仙种田 灵泉 灵植 洞府\n" + "创作要求。".repeat(200)
    );
    if (!preset.ok) throw new Error(preset.reason);
    const saved = upsertStyleAnchorInAgentsMd(
      preset.content,
      "修仙种田 灵泉 灵植 洞府"
    );
    if (!saved.ok) throw new Error(saved.reason);
    const run = input([wrong, wanted], "写第4章");
    run.workspaceContext!.shortWorkspace = {
      ...shortWorkspace("draft"),
      agentsMd: (saved.content + "\n\n本书方向：规则怪谈").replaceAll(
        "\n",
        "\r\n"
      )
    };
    expect(selectRelevantSkillReferences(run, [exemplarEntry])).toEqual([]);
  });

  it("excludes the shipped rules suspense exemplar from the prompt alone", () => {
    const run = input(actualExemplars, "写第4章，规则怪谈里的规则漏洞");

    expect(
      selectRelevantSkillReferences(run, [exemplarEntry]).map((card) => card.id)
    ).toEqual([]);
  });

  it("keeps all 20 shipped Markdown cards below the maintenance and runtime caps", () => {
    expect(actualExemplars).toHaveLength(20);
    for (const card of actualExemplars) {
      expect(card.description, card.id).not.toBe("");
      expect(card.content.length, card.id).toBeGreaterThan(0);
      expect(card.content.length, card.id).toBeLessThanOrEqual(5_000);
      expect(card.content.length, card.id).toBeLessThanOrEqual(5_500);
    }
  });
  it.each([
    ["废土科幻 黑作坊 手艺 军火", "wasteland-craft"],
    ["奇趣 摆烂 恋综 吃瓜", "urban-brainhole-light"],
    ["玄幻脑洞 迪化 收徒返利 奇葩词条", "urban-brainhole-light"],
    ["都市脑洞 概念规则 万物修改 系统漏洞", "urban-brainhole-light"],
    ["走阴 法医 刑侦 尸检", "folklore-detective"],
    ["历史古代 毒士权谋 律法反杀", "history-prodigal"],
    ["年代种田 边关发配 随军 赶山", "era-farming"],
    ["古代种田 农门分家 流放逃荒 开荒", "ancient-farming-famine"],
    ["修仙种田 灵田 灵泉 家族修仙", "xianxia-farming"],
    ["传统修仙 宗门大比 闯秘境 筑基", "xianxia-classic-trials"],
    ["女频玄幻仙侠 团宠小师妹", "female-xuanhuan-xianxia"],
    ["女频古言 真假千金 重生宅斗", "female-ancient-revenge"],
    ["修仙 苟道 长生 扮猪吃虎", "xianxia-goudao"],
    ["短篇 追妻火葬场 复仇反转", "short-emotion-hook"],
    ["国运 民俗 中式恐怖 规则设计", "guoyun-folklore"],
    ["悬疑脑洞 死考 智斗 信息危害", "suspense-rules"],
    ["末世言情 阴湿反派救赎", "apocalypse-romance"],
    ["末日求生 限次解析 车队生存", "apocalypse-hoarding"],
    ["都市玄学 算命 捉鬼 科学普法", "metaphysics-urban"],
    ["玄幻 妖魔收录 镇魔 暗黑杀伐", "xuanhuan-faceslap"],
    ["都市言情 职场双强 暧昧推拉", "female-modern-romance"],
    ["都市高武 天赋 公会羁绊", "urban-system"]
  ])("excludes dedicated external cards for %s", (genre, _wanted) => {
    const run = input(actualExemplars, "写下一章");
    run.workspaceContext!.attachedSkills!.push(exemplarEntry);
    run.workspaceContext!.longWorkspace = {
      ...workspace("long", "draft", "chapter_one"),
      genre
    };
    const expected: string[] = [];
    expect(
      selectRelevantSkillReferences(run, [exemplarEntry]).map((card) => card.id)
    ).toEqual(expected);
    // Reordering siblings must not silently switch tracks on a scoring tie.
    run.workspaceContext!.attachedSkills = [
      exemplarEntry,
      ...actualExemplars.toReversed()
    ];
    expect(
      selectRelevantSkillReferences(run, [exemplarEntry]).map((card) => card.id)
    ).toEqual(expected);
  });
  it.each([
    "写第4章，她终于找到一条规则漏洞。",
    "写第4章，规则怪谈里的规则漏洞"
  ])(
    "keeps suspense cards in a workspace without a saved suite for %s",
    (prompt) => {
      const marketDirectory = new URL(
        "../../../resources/cloud-writing/webnovel-long/maomao-webnovel-long-market/references/",
        import.meta.url
      );
      const genreCards = [
        "genre-urban-system.md",
        "genre-suspense-apocalypse.md"
      ].map((filename) => {
        const content = readFileSync(
          new URL(filename, marketDirectory),
          "utf8"
        );
        return {
          ...marketEntry,
          id: `${marketEntry.id}:ref:${filename}`,
          title: `${marketEntry.title} / references/${filename}`,
          description: /^#\s+(.+)$/mu.exec(content)?.[1] ?? "",
          content
        };
      });
      const run = input([...genreCards, ...actualExemplars], prompt);
      run.workspaceContext!.longWorkspace = {
        ...workspace("long", "draft", "chapter_one"),
        genre: "悬疑"
      };
      expect(
        selectRelevantSkillReferences(run, [marketEntry, exemplarEntry]).map(
          (card) => card.id
        )
      ).toEqual([`${marketEntry.id}:ref:genre-suspense-apocalypse.md`]);
    }
  );

  it.each([
    ["玄幻", "玄幻脑洞", "urban-brainhole-light"],
    ["都市", "都市脑洞", "urban-brainhole-light"],
    ["仙侠", "传统修仙", "xianxia-classic-trials"],
    ["仙侠", "修仙种田", "xianxia-farming"],
    ["古言", "古代种田", "ancient-farming-famine"],
    ["玄幻", "女频玄幻", "female-xuanhuan-xianxia"],
    ["仙侠", "女频仙侠", "female-xuanhuan-xianxia"]
  ])(
    "excludes the external subgenre in a bare %s workspace for %s",
    (genre, phrase, _wanted) => {
      const run = input(actualExemplars, `写第4章，${phrase}`);
      run.workspaceContext!.longWorkspace = {
        ...workspace("long", "draft", "chapter_one"),
        genre
      };
      expect(
        selectRelevantSkillReferences(run, [exemplarEntry]).map(
          (card) => card.id
        )
      ).toEqual([]);
    }
  );

  it.each([
    ["国运", "guoyun-folklore"],
    ["民俗", "guoyun-folklore"],
    ["中式恐怖", "guoyun-folklore"],
    ["玄学", "metaphysics-urban"],
    ["算命", "metaphysics-urban"],
    ["捉鬼", "metaphysics-urban"],
    ["普法", "metaphysics-urban"],
    ["末日", "apocalypse-hoarding"],
    ["求生", "apocalypse-hoarding"],
    ["解析", "apocalypse-hoarding"],
    ["救赎", "apocalypse-romance"],
    ["阴湿", "apocalypse-romance"],
    ["年代", "era-farming"],
    ["边关", "era-farming"],
    ["发配", "era-farming"],
    ["随军", "era-farming"],
    ["赶山", "era-farming"],
    ["修仙种田", "xianxia-farming"],
    ["灵田", "xianxia-farming"],
    ["灵泉", "xianxia-farming"],
    ["家族修仙", "xianxia-farming"],
    ["传统修仙", "xianxia-classic-trials"],
    ["凡人流", "xianxia-classic-trials"],
    ["宗门大比", "xianxia-classic-trials"],
    ["闯秘境", "xianxia-classic-trials"],
    ["秘境夺宝", "xianxia-classic-trials"],
    ["秘境试炼", "xianxia-classic-trials"],
    ["秘境名额", "xianxia-classic-trials"],
    ["宗门争锋", "xianxia-classic-trials"],
    ["筑基", "xianxia-classic-trials"],
    ["古代种田", "ancient-farming-famine"],
    ["逃荒", "ancient-farming-famine"],
    ["流放", "ancient-farming-famine"],
    ["开荒", "ancient-farming-famine"],
    ["兽世", "ancient-farming-famine"],
    ["女频玄幻", "female-xuanhuan-xianxia"],
    ["女频仙侠", "female-xuanhuan-xianxia"],
    ["小师妹", "female-xuanhuan-xianxia"],
    ["无情道", "female-xuanhuan-xianxia"],
    ["御兽", "female-xuanhuan-xianxia"],
    ["脑洞", "suspense-rules"],
    ["奇趣", "urban-brainhole-light"],
    ["玄幻脑洞", "urban-brainhole-light"],
    ["迪化", "urban-brainhole-light"],
    ["收徒返利", "urban-brainhole-light"],
    ["奇葩词条", "urban-brainhole-light"],
    ["都市脑洞", "urban-brainhole-light"],
    ["概念规则", "urban-brainhole-light"],
    ["奇葩系统", "urban-brainhole-light"],
    ["万物修改", "urban-brainhole-light"],
    ["系统漏洞", "urban-brainhole-light"],
    ["妖魔", "xuanhuan-faceslap"],
    ["镇魔", "xuanhuan-faceslap"],
    ["公会", "urban-system"],
    ["天赋", "urban-system"],
    ["职场", "female-modern-romance"],
    ["暧昧", "female-modern-romance"],
    ["死考", "suspense-rules"],
    ["毒士", "history-prodigal"],
    ["废土", "wasteland-craft"],
    ["黑作坊", "wasteland-craft"],
    ["手艺", "wasteland-craft"],
    ["摆烂", "urban-brainhole-light"],
    ["恋综", "urban-brainhole-light"],
    ["吃瓜", "urban-brainhole-light"],
    ["读心", "urban-brainhole-light"],
    ["躺平", "urban-brainhole-light"],
    ["松弛", "urban-brainhole-light"],
    ["错位机制", "urban-brainhole-light"],
    ["走阴", "folklore-detective"],
    ["法医", "folklore-detective"],
    ["刑侦", "folklore-detective"]
  ])("excludes all external siblings for keyword %s", (phrase, _wanted) => {
    const run = input(actualExemplars, phrase);
    const expected: string[] = [];
    for (const siblings of [actualExemplars, actualExemplars.toReversed()]) {
      run.workspaceContext!.attachedSkills = [exemplarEntry, ...siblings];
      expect(
        selectRelevantSkillReferences(run, [exemplarEntry]).map(
          (card) => card.id
        )
      ).toEqual(expected);
    }
  });
  it("caps at two files and 8000 characters, skips oversized cards and never loads unselected parents or parts", () => {
    const cards = [
      ref("large", "玄幻", 8001),
      ref("a", "玄幻", 5000),
      ref("b", "玄幻", 3001),
      ref("c", "玄幻", 3000),
      ref("d", "玄幻")
    ];
    cards.push({
      ...ref("foreign", "玄幻"),
      id: "cloud:unselected:ref:fantasy"
    });
    cards.push({ ...ref("part", "玄幻"), id: `${entry.id}:part-2` });
    const selected = selectRelevantSkillReferences(input(cards), [entry]);
    expect(selected.map((card) => card.id)).toEqual([
      cards[1]!.id,
      cards[3]!.id
    ]);
    expect(selected.reduce((sum, card) => sum + card.content.length, 0)).toBe(
      8000
    );
    expect(
      selectRelevantSkillReferences(
        input([ref("a", "玄幻"), ref("b", "黄金三章"), ref("c", "去AI味")]),
        [entry]
      )
    ).toHaveLength(2);
    expect(
      selectRelevantSkillReferences(
        input(cards, "继续写正文，使用参考写作技能方法规范"),
        [entry]
      )
    ).toEqual([]);
  });
  it("uses active section titles, metadata descriptions and file stems deterministically", () => {
    const card = {
      ...ref("references-golden-opening-md", "参考"),
      description: "黄金三章冲突"
    };
    const run = input([card, ref("xuanhuan", "参考")], "golden opening");
    expect(selectRelevantSkillReferences(run, [entry])).toHaveLength(1);
    const short = shortWorkspace("draft");
    short.expertDraft.sections[0]!.title = "黄金三章";
    run.prompt = "继续";
    run.workspaceContext!.shortWorkspace = short;
    expect(selectRelevantSkillReferences(run, [entry])[0]).toEqual(card);
  });
  it("does not match a craft card from a generic AI mention", () => {
    expect(
      selectRelevantSkillReferences(
        input([ref("style", "去AI味")], "AI 写作技能参考说明"),
        [entry]
      )
    ).toEqual([]);
  });
  it("fails closed on a relevant empty reference through the normal loader path", async () => {
    const card = ref("empty", "玄幻", 0);
    const run = input([card], "玄幻");
    const prepare = selectedSkillPreparation(
      run,
      [
        {
          name: "load_skill",
          execute: async () => ({
            content: [{ type: "text", text: entry.content }],
            details: {}
          })
        } as never
      ],
      { mode: "local-faux", provider: "test", model: "test" }
    )!;
    await expect(
      prepare({ signal: new AbortController().signal, emit: () => {} })
    ).rejects.toThrow("未能加载");
  });
  it("shares authorized reference titles and ids but keeps unread bodies out of children", () => {
    const card = { ...ref("style", "去AI味"), content: "PRIVATE_UNREAD_CARD" };
    const run = input([
      card,
      { ...ref("part", "分段参考"), id: `${entry.id}:part-2` },
      { ...ref("other", "未选择"), id: "cloud:other:ref:case" }
    ]);
    const methods = selectedSkillMethods(run);
    expect(methods).toContain(card.id);
    expect(methods).toContain("分段参考");
    expect(methods).toContain("load_skill");
    expect(methods).not.toContain(card.content);
    expect(methods).not.toContain("cloud:other");
  });
  it("uses the long book genre supplied by the runtime contract", () => {
    const run = input([ref("fantasy", "玄幻")], "继续");
    run.workspaceContext!.longWorkspace = {
      ...workspace("long", "draft", "chapter_one"),
      genre: "玄幻"
    };
    expect(
      selectRelevantSkillReferences(run, [entry]).map((card) => card.id)
    ).toEqual([`${entry.id}:ref:fantasy`]);
  });
  it("matches the narrative-track POV card from a marked AGENTS.md block beyond the head snippet", () => {
    const card = ref("narrative-track-and-pov.md", "创作轨道与主角视角锚点");
    const run = input([card], "继续");
    run.workspaceContext!.longWorkspace = {
      ...workspace("long", "draft", "chapter_one"),
      agentsMd: `${"与叙事无关的规则。".repeat(100)}\n<!-- maomao:narrative-mode:start -->\n<!-- mode: shortdrama_adapted -->\n创作轨道：短剧改编向；主角视角锚点与能动性。\n<!-- maomao:narrative-mode:end -->`
    };
    expect(selectRelevantSkillReferences(run, [entry])).toEqual([card]);
  });
  it("lets writer craft cards outrank a background narrative-mode anchor in an explicit drafting channel", () => {
    const narrative = ref(
      "narrative-track-and-pov.md",
      "创作轨道与主角视角锚点"
    );
    const antiAi = ref(
      "anti-ai-slop.md",
      "番茄大白话与去AI味精修匠气黑名单（防AI套话），避免翻译腔"
    );
    const golden = ref("golden-three-chapters.md", "黄金三章开头");
    const run = input(
      [narrative, antiAi, golden],
      "检查这一章的去AI味和黄金三章开头，不要翻译腔"
    );
    run.conversationRole = "drafting";
    run.workspaceContext!.longWorkspace = {
      ...workspace("long", "draft", "chapter_one"),
      agentsMd:
        "<!-- maomao:narrative-mode:start -->\n<!-- mode: standard_webnovel -->\n正常网文向\n<!-- maomao:narrative-mode:end -->"
    };
    expect(
      selectRelevantSkillReferences(run, [entry]).map((card) => card.id)
    ).toEqual([antiAi.id, golden.id]);

    run.prompt = "检查这一章的AI套话与文青精修匠气";
    expect(
      selectRelevantSkillReferences(run, [entry]).map((card) => card.id)
    ).toContain(antiAi.id);

    run.prompt = "继续";
    expect(
      selectRelevantSkillReferences(run, [entry]).map((card) => card.id)
    ).toContain(narrative.id);
  });
  it("excludes a history exemplar from book title and genre without evicting two craft cards", () => {
    const run = input(
      [
        ref("genre-history", "历史题材卡"),
        ref("prodigal-politics", "败家权谋卡"),
        exemplar("history-prodigal", "历史架空败家权谋标杆")
      ],
      "写第4章"
    );
    run.workspaceContext!.attachedSkills!.push(exemplarEntry);
    run.workspaceContext!.longWorkspace = {
      ...workspace("long", "draft", "chapter_one"),
      title: "大宋败家子",
      genre: "历史"
    };
    const selected = selectRelevantSkillReferences(run, [entry, exemplarEntry]);
    expect(selected.map((card) => card.id)).toEqual([
      `${entry.id}:ref:genre-history`,
      `${entry.id}:ref:prodigal-politics`
    ]);
  });
  it.each([
    { phrase: "规则怪谈", wanted: "suspense-rules" },
    { phrase: "先婚后爱", wanted: "female-modern-romance" }
  ])(
    "excludes the $phrase exemplar from the AGENTS.md snippet",
    ({ phrase, wanted }) => {
      const run = input([exemplar(wanted, `${phrase}题材标杆`)], "写第1章");
      run.workspaceContext!.attachedSkills!.push(exemplarEntry);
      run.workspaceContext!.longWorkspace = {
        ...workspace("long", "draft", "chapter_one"),
        genre: "网文",
        agentsMd: `本书方向：${phrase}`
      };
      expect(
        selectRelevantSkillReferences(run, [entry, exemplarEntry]).map(
          (card) => card.id
        )
      ).toEqual([]);
    }
  );
  it("keeps long follow-up references visible using the same discovery helper as turn one", () => {
    const run = input([ref("opening", "黄金三章")]);
    run.longAgentProfile = profile("long");
    run.workspaceContext!.longWorkspace = workspace(
      "long",
      "draft",
      "chapter_one"
    );
    for (const prompt of [
      buildRuntimeUserPrompt(run),
      buildLongFollowUpTurnUserMessageContent(run)
    ]) {
      expect(prompt).toContain(`${entry.id}:ref:opening`);
      expect(prompt).toContain("load_skill");
    }
    const hidden = ref("local", "不可读");
    run.workspaceContext!.attachedSkills!.push({
      ...hidden,
      id: "local:unread"
    });
    expect(buildLongFollowUpTurnUserMessageContent(run)).not.toContain(
      "local:unread"
    );
  });
});

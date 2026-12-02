import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import {
  selectRelevantSkillReferences,
  selectedSkillMethods,
  selectedSkillPreparation
} from "./workspace-selected-skills";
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
  content: "x".repeat(size)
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
  it("keeps all 16 shipped Markdown cards below the maintenance and runtime caps", () => {
    expect(actualExemplars).toHaveLength(16);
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
    ["走阴 法医 刑侦 尸检", "folklore-detective"],
    ["历史古代 毒士权谋 律法反杀", "history-prodigal"],
    ["古代种田 边关发配 开荒", "era-farming"],
    ["国运 民俗 中式恐怖 规则设计", "guoyun-folklore"],
    ["悬疑脑洞 死考 智斗 信息危害", "suspense-rules"],
    ["末世言情 阴湿反派救赎", "apocalypse-romance"],
    ["末日求生 限次解析 车队生存", "apocalypse-hoarding"],
    ["都市玄学 算命 捉鬼 科学普法", "metaphysics-urban"],
    ["玄幻 妖魔收录 镇魔 暗黑杀伐", "xuanhuan-faceslap"],
    ["都市言情 职场双强 暧昧推拉", "female-modern-romance"],
    ["都市高武 天赋 公会羁绊", "urban-system"]
  ])("selects the dedicated shipped card for %s", (genre, wanted) => {
    const run = input(actualExemplars, "写下一章");
    run.workspaceContext!.attachedSkills!.push(exemplarEntry);
    run.workspaceContext!.longWorkspace = {
      ...workspace("long", "draft", "chapter_one"),
      genre
    };
    const expected = [`${exemplarEntry.id}:ref:exemplar-${wanted}.md`];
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
    ["边关", "era-farming"],
    ["发配", "era-farming"],
    ["脑洞", "suspense-rules"],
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
    ["走阴", "folklore-detective"],
    ["法医", "folklore-detective"],
    ["刑侦", "folklore-detective"]
  ])(
    "routes the atomic keyword %s among all shipped siblings",
    (phrase, wanted) => {
      const run = input(actualExemplars, phrase);
      run.workspaceContext!.attachedSkills!.push(exemplarEntry);
      expect(
        selectRelevantSkillReferences(run, [exemplarEntry]).map(
          (card) => card.id
        )
      ).toEqual([`${exemplarEntry.id}:ref:exemplar-${wanted}.md`]);
    }
  );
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
  it("lets prompt specific craft cards outrank a background narrative-mode anchor", () => {
    const narrative = ref(
      "narrative-track-and-pov.md",
      "创作轨道与主角视角锚点"
    );
    const antiAi = ref("anti-ai-slop.md", "去AI味，避免翻译腔");
    const golden = ref("golden-three-chapters.md", "黄金三章开头");
    const run = input(
      [narrative, antiAi, golden],
      "检查这一章的去AI味和黄金三章开头，不要翻译腔"
    );
    run.workspaceContext!.longWorkspace = {
      ...workspace("long", "draft", "chapter_one"),
      agentsMd:
        "<!-- maomao:narrative-mode:start -->\n<!-- mode: standard_webnovel -->\n正常网文向\n<!-- maomao:narrative-mode:end -->"
    };
    expect(
      selectRelevantSkillReferences(run, [entry]).map((card) => card.id)
    ).toEqual([antiAi.id, golden.id]);

    run.prompt = "继续";
    expect(
      selectRelevantSkillReferences(run, [entry]).map((card) => card.id)
    ).toContain(narrative.id);
  });
  it("matches a history exemplar from book title and genre without evicting two craft cards", () => {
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
      `${entry.id}:ref:prodigal-politics`,
      `${exemplarEntry.id}:ref:exemplar-history-prodigal.md`
    ]);
  });
  it.each([
    { phrase: "规则怪谈", wanted: "suspense-rules" },
    { phrase: "先婚后爱", wanted: "female-modern-romance" }
  ])(
    "matches the $phrase exemplar from the AGENTS.md snippet",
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
      ).toEqual([`${exemplarEntry.id}:ref:exemplar-${wanted}.md`]);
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

import { genreProseMethod } from "./genre-prose-method";
import {
  allowedWritingSkill,
  applyWritingContextPolicy,
  writingContextRole,
  type WritingContextRole
} from "./writing-context-policy";
import {
  CLOUD_SKILL_REFERENCE_DIRECTORY,
  extractGenreSuiteBlockFromAgentsMd,
  extractLegacyGenreSuiteFromAgentsMd,
  extractNarrativeModeBlockFromAgentsMd,
  type WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
type AttachedSkillSnapshot = NonNullable<
  WorkspaceRuntimeContext["attachedSkills"]
>[number];
import type { AgentRunInput } from "./runtime-types";
import { parseGenreSuiteHeader } from "./prose-genre-tier";

const STOPWORDS = new Set([
  "cloud",
  "card",
  "cards",
  "read",
  "write",
  "body",
  "chapter",
  "section",
  "book",
  "author",
  "fiction",
  "novel",
  "webnovel",
  "commercial",
  "小说",
  "创作",
  "商业",
  "网文",
  "指南",
  "教程",
  "技巧",
  "策略",
  "清单",
  "案例",
  "入口",
  "卡片",
  "通用",
  "references",
  "reference",
  "skill",
  "skills",
  "guide",
  "md",
  "case",
  "test",
  "unread",
  "selected",
  "method",
  "writing",
  "参考",
  "规则",
  "说明",
  "方法",
  "写作",
  "技能",
  "规范",
  "云端",
  "测试",
  "当前",
  "正文",
  "章节",
  "文件",
  "内容",
  "先",
  "再",
  "核对",
  "来源",
  "本轮",
  "使用",
  "需要",
  "可以"
]);
const segmenter = new Intl.Segmenter("zh-CN", { granularity: "word" });
const normalize = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replaceAll("女频玄幻仙侠", "女频玄幻 女频仙侠");

/**
 * Read-only samples under `references/samples/` are on-demand evidence only.
 * Cloud reference IDs are hashed, so the runtime title and description carry
 * the path; no preload slot may pick a sample.
 */
export function isSampleReference(skill: AttachedSkillSnapshot): boolean {
  return (
    skill.id.includes(":ref:samples/") ||
    skill.title.includes("references/samples/") ||
    (skill.description ?? "").includes("references/samples/")
  );
}

export function isContrastiveProseReference(
  skill: AttachedSkillSnapshot
): boolean {
  return /anti-ai-contrastive-examples(?:-short)?\.md/iu.test(
    `${skill.id} ${skill.title}`
  );
}

export function isProseCraft(skill: AttachedSkillSnapshot): boolean {
  if (isSampleReference(skill)) return false;
  return (
    /(?:^|[/:])anti-ai-slop(?:-short)?\.md$/u.test(skill.id) ||
    /(?:^|\/)anti-ai-slop(?:-short)?\.md$/u.test(skill.title.trim())
  );
}

export function isReviewerPoisonChecklist(
  skill: AttachedSkillSnapshot
): boolean {
  if (isSampleReference(skill)) return false;
  return (
    /(?:^|[/:])reader-poison-checklist\.md$/u.test(skill.id) ||
    /(?:^|\/)reader-poison-checklist\.md$/u.test(skill.title.trim())
  );
}

export function isReviewerProseCard(skill: AttachedSkillSnapshot): boolean {
  if (isSampleReference(skill)) return false;
  return (
    /(?:^|[/:])anti-ai-review(?:-short)?\.md$/u.test(skill.id) ||
    /(?:^|\/)anti-ai-review(?:-short)?\.md$/u.test(skill.title.trim())
  );
}

export function isPlannerCoreReference(skill: AttachedSkillSnapshot): boolean {
  if (isSampleReference(skill)) return false;
  return (
    /(?:^|[/:])(?:golden-three-chapters|narrative-track-and-pov|chapter-hooks)\.md$/u.test(
      skill.id
    ) ||
    /(?:^|\/)(?:golden-three-chapters|narrative-track-and-pov|chapter-hooks)\.md$/u.test(
      skill.title.trim()
    )
  );
}

export function isGenreCraft(skill: AttachedSkillSnapshot): boolean {
  if (isSampleReference(skill)) return false;
  return (
    /(?:^|[/:])genre-[\w-]+\.md$/u.test(skill.id) ||
    /(?:^|\/)genre-[\w-]+\.md$/u.test(skill.title.trim())
  );
}

export function isExemplarSkill(skill: AttachedSkillSnapshot): boolean {
  if (isSampleReference(skill)) return false;
  return (
    skill.id.includes(":ref:exemplar-") ||
    skill.id.startsWith("cloud:maomao-webnovel-exemplars:ref:")
  );
}

// Use package identities, not display-name keywords: authors can name their own
// methods freely. Main gives resources opaque IDs and puts the path in the title.
function officialMethodRole(
  skill: AttachedSkillSnapshot
): WritingContextRole | "genre" | undefined {
  const parent = skill.id.split(/:ref:|:part-/u, 1)[0];
  switch (parent) {
    case "cloud:maomao-drama-market-radar":
    case "cloud:maomao-drama-story-design":
      return "planning";
    case "cloud:maomao-drama-screenplay":
      return "drafting";
    case "cloud:maomao-drama-quality-review":
      return "review";
    case "cloud:maomao-webnovel-long-market":
    case "cloud:maomao-webnovel-long-pacing":
    case "cloud:maomao-webnovel-short-structure":
      return skill.id.includes(":ref:") && isGenreCraft(skill)
        ? "genre"
        : "planning";
    case "cloud:maomao-webnovel-long-prose":
    case "cloud:maomao-webnovel-short-prose": {
      const path = `${skill.id} ${skill.title}`;
      if (/(?:[/:])title-and-opening-templates\.md\b/u.test(path))
        return "planning";
      if (
        /(?:[/:])(?:anti-ai-review(?:-short)?|reader-poison-checklist)\.md\b/u.test(
          path
        )
      )
        return "review";
      return "drafting";
    }
  }
  return undefined;
}

/** One view for discovery, preload ranking, on-demand reads and rehydration.
 * Keep Main's complete selected snapshot separate for required-entry checks. */
export function projectWritingSkills(
  input: AgentRunInput,
  role = writingContextRole(input)
): AgentRunInput {
  const context = input.workspaceContext;
  if (!context?.attachedSkills?.length) return input;
  const writing =
    !context.libraryWorkspace &&
    (context.scriptWorkspace ||
      context.longWorkspace ||
      context.shortWorkspace);
  const attachedSkills = context.attachedSkills.flatMap((skill) => {
    if (
      /^cloud:maomao-(?:webnovel-(?:long|short)|shortdrama)-team(?::|$)/u.test(
        skill.id
      )
    )
      return [];
    const method = writing && officialMethodRole(skill);
    if (!method) return [skill];
    if (method === "genre") {
      if (role === "planning") return [skill];
      if (role !== "drafting" && role !== "review") return [];
      const content = genreProseMethod(skill.content);
      return content ? [{ ...skill, content }] : [];
    }
    if (method !== (role === "local_polish" ? "drafting" : role)) return [];
    if (skill.id.includes(":ref:")) return [skill];
    // Main appends the entire directory. The prompt already lists visible resources.
    const content = skill.content.split(CLOUD_SKILL_REFERENCE_DIRECTORY, 1)[0]!;
    return [content === skill.content ? skill : { ...skill, content }];
  });
  return { ...input, workspaceContext: { ...context, attachedSkills } };
}

export function isDraftingPrompt(promptQuery: string): boolean {
  const prompt = promptQuery.trim();
  if (
    /不要写正文|不写正文|别写正文|只给大纲|只写章卡|只出章卡|先出章卡|只做规划|\b(?:don['’]t\s+write\s+prose|do\s+not\s+write\s+prose|(?:outline|chapter\s+card)\s+only)\b/iu.test(
      prompt
    )
  ) {
    return false;
  }
  return (
    /^(?:(?:请|麻烦|帮我|帮忙|现在|直接|先|按(?:照)?(?:上面|当前|已有)?(?:章卡|细纲|大纲)|根据(?:上面|当前|已有)?(?:章卡|细纲|大纲)|依据[^\n，。！？]{0,24}(?:章卡|细纲|大纲)|开始|把)\s*)*(?:继续写|续写|重写|起草|写出?|撰写)\s*(?:正文|(?:第\s*[\d零〇一二三四五六七八九十百千万两]+|[这上下本]一?)\s*章(?!\s*(?:章卡|大纲|细纲|章纲|节拍|提纲))(?:正文|草稿|全文)?)(?=$|[\s，。！？、：；,.!?:;])/u.test(
      prompt
    ) ||
    /(?:把\s*(?:第\s*[\d零〇一二三四五六七八九十百千万两]+|[这上下本]一?)\s*章(?!\s*(?:章卡|大纲|细纲|章纲|节拍|提纲))\s*(?:正文|草稿|全文)?\s*(?:写出来|写出|写完|起草)|(?:按|根据|依据)[^\n，。！？]{0,24}写出\s*正文)/u.test(
      prompt
    ) ||
    /^(?:please\s+)?(?:help\s+me\s+)?(?:start\s+)?(?:draft|write|continue|rewrite)\s+(?:the\s+)?(?:chapter\s+\d+(?!\s+(?:outline|(?:chapter\s+)?card|beats?)\b)|prose|manuscript|body)(?=$|[\s,.!?:;])/iu.test(
      prompt
    )
  );
}

function keywords(text: string): string[] {
  let normalized = normalize(text);
  const words: string[] = [];
  // Treat known genre/craft phrases atomically: a generic "AI" or "gold"
  // mention alone cannot select the corresponding craft card.
  for (const phrase of [
    "修仙种田",
    "灵田",
    "灵植",
    "灵泉",
    "洞府",
    "家族修仙",
    "宗门基建",
    "传统修仙",
    "凡人流",
    "宗门大比",
    "闯秘境",
    "秘境夺宝",
    "秘境试炼",
    "秘境名额",
    "宗门争锋",
    "筑基",
    "古代种田",
    "农门",
    "逃荒",
    "流放",
    "荒年",
    "开荒",
    "兽世",
    "女频玄幻",
    "女频仙侠",
    "玄幻言情",
    "仙侠言情",
    "小师妹",
    "团宠",
    "无情道",
    "御兽",
    "炼丹",
    "快穿",
    "攻略",
    "无限流",
    "星际",
    "机甲",
    "西幻",
    "恶役",
    "诡秘",
    "第四天灾",
    "全息",
    "电竞",
    "武侠",
    "江湖",
    "客栈",
    "锦衣卫",
    "谍战",
    "抗战",
    "军旅",
    "随军",
    "赶山",
    "倒爷",
    "仵作",
    "神医",
    "鉴宝",
    "文娱",
    "娱乐圈",
    "玄幻脑洞",
    "收徒返利",
    "奇葩词条",
    "迪化",
    "都市脑洞",
    "概念规则",
    "奇葩系统",
    "万物修改",
    "系统漏洞",
    "奇趣",
    // The shared card heading must not match the generic suspense keyword.
    "脑洞反差",
    "错位机制",
    "换嫁",
    "和离",
    "替身",
    "火葬场",
    "玄幻",
    "仙侠",
    "都市",
    "悬疑",
    "末世",
    "科幻",
    "古言",
    "现言",
    "追妻",
    "爽文",
    "黄金三章",
    "黄金开局",
    "去ai味",
    "ai套词",
    "ai套话",
    "ai腔",
    "大白话",
    "精修匠气",
    "金手指",
    "爽点",
    "断章",
    "历史",
    "架空",
    "败家",
    "权谋",
    "种田",
    "高武",
    "规则怪谈",
    "怪谈",
    "囤货",
    "神豪",
    "宅斗",
    "穿书",
    "重生",
    "年代",
    "苟道",
    "修仙",
    "长生",
    "退婚",
    "打脸",
    "真假千金",
    "先婚后爱",
    "闪婚",
    "大女主",
    "情绪",
    "样章",
    "标杆",
    "番茄",
    "起点",
    "宋",
    "明",
    "唐",
    "清",
    "直播",
    "系统",
    "无敌",
    "分家",
    "短篇",
    "国运",
    "民俗",
    "中式恐怖",
    "玄学",
    "算命",
    "捉鬼",
    "普法",
    "末日",
    "求生",
    "解析",
    "言情",
    "救赎",
    "反派",
    "阴湿",
    "边关",
    "发配",
    "脑洞",
    "妖魔",
    "镇魔",
    "公会",
    "天赋",
    "职场",
    "暧昧",
    "死考",
    "毒士",
    "废土",
    "黑作坊",
    "手艺",
    "军火",
    "机械",
    "摆烂",
    "恋综",
    "吃瓜",
    "读心",
    "走阴",
    "法医",
    "刑侦",
    "尸检",
    "阴司",
    "领主",
    "基建",
    "科举",
    "儒道",
    "洪荒",
    "百艺",
    "经营",
    "生存细账",
    "短剧改编向",
    "正常网文向",
    "短剧改编",
    "主角视角",
    "视角",
    "能动性",
    "pov"
  ]) {
    if (normalized.replace(/[\s_-]+/gu, "").includes(phrase))
      words.push(phrase);
    normalized = normalized.replaceAll(phrase, " ");
  }
  words.push(
    ...[...segmenter.segment(normalized)]
      .filter((part) => part.isWordLike)
      .map((part) => part.segment)
  );
  return [...new Set(words)].filter(
    (word) =>
      !STOPWORDS.has(word) &&
      (/\p{Script=Han}/u.test(word)
        ? word.length >= 2 || ["宋", "明", "唐", "清"].includes(word)
        : /^[a-z][a-z0-9]{2,}$/u.test(word))
  );
}

/** Only selected parents' Main-authorized reference cards can be preloaded. */
export function selectRelevantSkillReferences(
  input: AgentRunInput,
  entries: readonly AttachedSkillSnapshot[],
  role: WritingContextRole = writingContextRole(input)
): AttachedSkillSnapshot[] {
  input = projectWritingSkills(applyWritingContextPolicy(input, role), role);
  const context = input.workspaceContext;
  const writing = context?.scriptWorkspace ?? context?.shortWorkspace;
  const long = context?.longWorkspace;
  const agentsMd = writing?.agentsMd ?? long?.agentsMd ?? "";
  const suiteBlock =
    extractGenreSuiteBlockFromAgentsMd(agentsMd) ??
    extractLegacyGenreSuiteFromAgentsMd(agentsMd);
  const suiteHeader = parseGenreSuiteHeader(suiteBlock ?? "");
  // Use the suite label and tags here. The broader book title and genre have
  // their own weight, since several suites are offered under multiple genres.
  const suiteHeaderQuery = suiteHeader
    ? normalize(`${suiteHeader[2]} ${suiteHeader[3]}`)
    : "";
  const suiteWords = new Set(keywords(suiteHeaderQuery));
  const suiteGenre = normalize(suiteHeader?.[1] ?? "");
  const suiteLabel = normalize(suiteHeader?.[2]?.split(" · ")[0] ?? "");
  const bookQuery = normalize(
    [...(writing?.categories ?? []), writing?.title, long?.title, long?.genre]
      .filter(Boolean)
      .join(" ")
  );
  const authorNotes = agentsMd.replace(
    /^[ \t]*<!-- maomao:(track-preset|style-anchor|genre-suite):start -->[^\S\n]*\n[\s\S]*?^[ \t]*<!-- maomao:\1:end -->[^\S\n]*$/gmu,
    ""
  );
  const backgroundQuery = normalize(
    [
      bookQuery,
      writing?.plotStages.find((stage) => stage.id === writing.activeStageId)
        ?.title,
      writing?.expertDraft.sections.find(
        (section) => section.id === writing.activeSectionId
      )?.title,
      long?.navigation.chapterCards.find(
        (chapter) => chapter.id === long.activeChapterCardId
      )?.title,
      authorNotes.slice(0, 800),
      extractNarrativeModeBlockFromAgentsMd(agentsMd)
    ]
      .filter(Boolean)
      .join(" ")
  );
  const promptQuery = normalize(input.prompt);
  const drafting = role === "drafting";
  const promptWords = new Set(keywords(promptQuery));
  const backgroundWords = new Set(keywords(backgroundQuery));
  const matches = (words: string[], query: string) => {
    const compact = query.replace(/[\s_-]+/gu, "");
    return words.filter((word) =>
      /\p{Script=Han}/u.test(word)
        ? compact.includes(word)
        : new RegExp(`\\b${word}\\b`, "u").test(query)
    ).length;
  };
  const parents = new Map(entries.map((entry) => [entry.id, entry]));
  const candidates = (context?.attachedSkills ?? []).filter(
    (skill) =>
      /^cloud:[^:]+:ref:[^:]+$/u.test(skill.id) &&
      parents.has(skill.id.split(":ref:")[0]!) &&
      allowedWritingSkill(skill, role) &&
      !isSampleReference(skill) &&
      !isReviewerProseCard(skill)
  );
  const scored = candidates
    .map((skill, order) => {
      const parent = parents.get(skill.id.split(":ref:")[0]!)!;
      // Runtime titles include the parent package name. Its broad themes must
      // not make every sibling reference look relevant to the same request.
      const title = skill.title.replace(parent.title, "");
      const description = (skill.description ?? "").replace(
        parent.title.replace(/^云端技能 · /u, ""),
        ""
      );
      const exemplar = isExemplarSkill(skill);
      const genre =
        /(?:^|[/:])genre-[\w-]+\.md$/u.test(skill.id) ||
        /(?:^|\/)genre-[\w-]+\.md$/u.test(title.trim());
      // Some cards cover related suites that are more specific than their H1.
      const suiteKeywords =
        (genre || exemplar
          ? /^<!-- maomao:suite-keywords: ([^\n]+) -->$/mu.exec(
              skill.content
            )?.[1]
          : undefined
        )?.split(/\s+/u) ?? [];
      const words = keywords(
        `${title} ${description} ${skill.id.split(":ref:")[1]}`
      );
      // Standalone requests can use a declared tag that the title omits or
      // overlaps with another phrase in the title.
      if (!suiteHeaderQuery) {
        for (const phrase of suiteKeywords) {
          if (
            (promptWords.has(phrase) || backgroundWords.has(phrase)) &&
            !words.includes(phrase)
          ) {
            words.push(phrase);
          }
        }
      }
      const explicitMatches = suiteKeywords.filter((phrase) =>
        suiteHeaderQuery.includes(phrase)
      );
      const suiteMatch = words.filter((word) => suiteWords.has(word)).length;
      // In a bare workspace, favor whole subgenres over their parent genres,
      // which can score in both the prompt and the workspace background.
      const specificPromptMatches =
        !suiteHeaderQuery && (genre || exemplar)
          ? words.filter(
              (word) =>
                /^\p{Script=Han}{4,}$/u.test(word) && promptWords.has(word)
            ).length
          : 0;
      return {
        skill,
        order,
        exemplar,
        genre,
        explicitMatches: explicitMatches.length,
        // A tag naming the suite is more specific than a shared trope.
        suiteLabelMatch: Number(explicitMatches.includes(suiteLabel)),
        suiteMatch,
        suiteGenreMatch:
          suiteGenre && (genre || exemplar) ? matches(words, suiteGenre) : 0,
        score:
          suiteHeaderQuery && exemplar
            ? (explicitMatches.length + suiteMatch) * 4 +
              matches(words, bookQuery) * 2 +
              matches(words, promptQuery)
            : matches(words, promptQuery) * 2 +
              specificPromptMatches * 2 +
              matches(words, backgroundQuery) +
              (genre ? explicitMatches.length + suiteMatch : 0),
        // On a tie, prefer a whole genre phrase to its embedded generic word.
        exact:
          words.filter((word) => promptWords.has(word)).length * 2 +
          words.filter((word) => backgroundWords.has(word)).length
      };
    })
    .filter(
      ({ skill, score }) =>
        score > 0 ||
        (drafting &&
          (isProseCraft(skill) || isContrastiveProseReference(skill)))
    )
    .sort(
      (a, b) => b.score - a.score || b.exact - a.exact || a.order - b.order
    );
  const compareSuite = (
    a: (typeof scored)[number],
    b: (typeof scored)[number]
  ) =>
    b.explicitMatches - a.explicitMatches ||
    b.suiteLabelMatch - a.suiteLabelMatch ||
    b.suiteMatch - a.suiteMatch ||
    b.suiteGenreMatch - a.suiteGenreMatch ||
    b.score - a.score ||
    b.exact - a.exact ||
    a.order - b.order;
  const methods = scored.filter(({ exemplar }) => !exemplar);
  // The matching genre card gets one of the two method slots.
  const bestGenre = methods
    .filter(
      ({ genre, suiteMatch, explicitMatches }) =>
        genre && (suiteMatch > 0 || explicitMatches > 0)
    )
    .sort(compareSuite)
    .find(({ skill }) => skill.content.length <= 8_000);
  const bestProseCraft = drafting
    ? methods.find(
        ({ skill }) => isProseCraft(skill) && skill.content.length <= 8_000
      )
    : undefined;
  const baseMethods = bestGenre
    ? [bestGenre, ...methods.filter(({ genre }) => !genre)]
    : methods;
  const orderedMethods =
    bestProseCraft && baseMethods[0] !== bestProseCraft
      ? [
          ...(baseMethods[0] ? [baseMethods[0]] : []),
          bestProseCraft,
          ...baseMethods.slice(1).filter((method) => method !== bestProseCraft)
        ]
      : baseMethods;
  const selected: AttachedSkillSnapshot[] = [];
  const ids = new Set<string>();
  let characters = 0;
  for (const { skill } of orderedMethods) {
    if (selected.length === 2) break;
    if (ids.has(skill.id) || characters + skill.content.length > 8_000)
      continue;
    ids.add(skill.id);
    characters += skill.content.length;
    selected.push(skill);
  }
  const exemplars = scored.filter(({ exemplar }) => exemplar);
  if (suiteHeaderQuery) exemplars.sort(compareSuite);
  const exemplar = exemplars.find(
    ({ skill }) => skill.content.length <= 5_500
  )?.skill;
  if (exemplar && allowedWritingSkill(exemplar, role)) selected.push(exemplar);
  if (role === "review") {
    const reviewCards = (context?.attachedSkills ?? []).filter(
      (skill) =>
        parents.has(skill.id.split(":ref:")[0]!) &&
        allowedWritingSkill(skill, role) &&
        (isReviewerProseCard(skill) || isReviewerPoisonChecklist(skill)) &&
        skill.content.length <= 8_000
    );
    return reviewCards.length ? reviewCards.slice(0, 2) : selected;
  }
  if (drafting) {
    const contrast = candidates.find(isContrastiveProseReference);
    if (contrast && !selected.some((item) => item.id === contrast.id))
      selected.push(contrast);
  }
  return selected;
}

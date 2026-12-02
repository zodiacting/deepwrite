import {
  extractNarrativeModeBlockFromAgentsMd,
  type WorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
type AttachedSkillSnapshot = NonNullable<
  WorkspaceRuntimeContext["attachedSkills"]
>[number];
import type { AgentRunInput } from "./runtime-types";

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
const normalize = (text: string) => text.normalize("NFKC").toLowerCase();

function keywords(text: string): string[] {
  let normalized = normalize(text);
  const words: string[] = [];
  // Treat known genre/craft phrases atomically: a generic "AI" or "gold"
  // mention alone cannot select the corresponding craft card.
  for (const phrase of [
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
  entries: readonly AttachedSkillSnapshot[]
): AttachedSkillSnapshot[] {
  const context = input.workspaceContext;
  const writing = context?.scriptWorkspace ?? context?.shortWorkspace;
  const long = context?.longWorkspace;
  const agentsMd = writing?.agentsMd ?? long?.agentsMd;
  const backgroundQuery = normalize(
    [
      ...(writing?.categories ?? []),
      writing?.title,
      writing?.plotStages.find((stage) => stage.id === writing.activeStageId)
        ?.title,
      writing?.expertDraft.sections.find(
        (section) => section.id === writing.activeSectionId
      )?.title,
      long?.navigation.chapterCards.find(
        (chapter) => chapter.id === long.activeChapterCardId
      )?.title,
      long?.title,
      long?.genre,
      agentsMd?.slice(0, 800),
      agentsMd ? extractNarrativeModeBlockFromAgentsMd(agentsMd) : null,
      ""
    ]
      .filter(Boolean)
      .join(" ")
  );
  const promptQuery = normalize(input.prompt);
  const matches = (text: string, query: string) =>
    keywords(text).filter((word) =>
      /\p{Script=Han}/u.test(word)
        ? query.replace(/[\s_-]+/gu, "").includes(word)
        : new RegExp(`\\b${word}\\b`, "u").test(query)
    ).length;
  const parents = new Map(entries.map((entry) => [entry.id, entry]));
  const candidates = (context?.attachedSkills ?? []).filter(
    (skill) =>
      /^cloud:[^:]+:ref:[^:]+$/u.test(skill.id) &&
      parents.has(skill.id.split(":ref:")[0]!)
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
      return {
        skill,
        order,
        score:
          matches(
            `${title} ${description} ${skill.id.split(":ref:")[1]}`,
            promptQuery
          ) *
            2 +
          matches(
            `${title} ${description} ${skill.id.split(":ref:")[1]}`,
            backgroundQuery
          )
      };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order);
  const isExemplar = (id: string) =>
    id.includes(":ref:exemplar-") ||
    id.startsWith("cloud:maomao-webnovel-exemplars:ref:");
  const selected: AttachedSkillSnapshot[] = [];
  const ids = new Set<string>();
  let characters = 0;
  for (const { skill } of scored.filter(({ skill }) => !isExemplar(skill.id))) {
    if (selected.length === 2) break;
    if (ids.has(skill.id) || characters + skill.content.length > 8_000)
      continue;
    ids.add(skill.id);
    characters += skill.content.length;
    selected.push(skill);
  }
  const exemplar = scored.find(
    ({ skill }) => isExemplar(skill.id) && skill.content.length <= 5_500
  )?.skill;
  if (exemplar) selected.push(exemplar);
  return selected;
}

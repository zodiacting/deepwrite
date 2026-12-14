import {
  NOVEL_PREMISE_RULES,
  NOVEL_CHAPTER_PLAN_RULES,
  LONG_CARD_RULES,
  LONG_ROLLING_PLAN_RULES,
  WEBNOVEL_PROSE_READABILITY_RULES,
  type WebnovelNarrativeMode
} from "@maomaoxiezuo/contracts/renderer";
import { choiceBody, type StoryChoice } from "./storyDrives";
import {
  resolveGenreSuiteProfile,
  type WebnovelTrackPresetId
} from "./webnovelGenreSuites";

export type { WebnovelTrackPresetId } from "./webnovelGenreSuites";
export type WebnovelOnboardingPromptKey =
  "starterOne" | "starterTwo" | "starterThree";
export type WebnovelOnboardingLocale = "zh-CN" | "en-US";
export interface WebnovelDailyWorkflowPrompt {
  id:
    | "chapter_card"
    | "slow_draft"
    | "two_part_draft"
    | "ecg_review"
    | "book_plan"
    | "rolling_plan";
  title: string;
  description: string;
  prompt: string;
}

export function webnovelGenreSuiteAnchorBody(
  workspaceType: "short" | "long",
  genre: string,
  genreSuiteId?: string,
  storyChoice?: StoryChoice
): string {
  const selected = resolveGenreSuiteProfile(workspaceType, genre, genreSuiteId);
  const suite =
    selected.id === "free" || selected.id.startsWith("open_")
      ? selected
      : resolveGenreSuiteProfile(workspaceType, genre, "free");
  return `题材套件（${genre.trim() || "商业网文"} · ${suite.label["zh-CN"]}｜匹配标签：${suite.routingKeywords}｜${suite.rhythmTier}档）\n${suite.cadenceRule}${storyChoice ? `\n${choiceBody(storyChoice)}` : ""}`;
}

/** Seed a compact, genre-and-engine-specific prose anchor for newly created books. */
export function genreStyleAnchorForBook(
  workspaceType: "short" | "long",
  genre: string,
  title: string,
  trackPresetId: WebnovelTrackPresetId,
  narrativeMode: WebnovelNarrativeMode = "shortdrama_adapted",
  genreSuiteId?: string
): string | null {
  if (trackPresetId === "none") return null;
  const suite = resolveGenreSuiteProfile(workspaceType, genre, genreSuiteId);
  const bookTitle = title.trim().slice(0, 32) || "本书";
  const viewpoint =
    narrativeMode === "shortdrama_adapted"
      ? "主角在场限知视角"
      : "清晰分场的多视角";
  return `《${bookTitle}》的初始文风锚点（${genre.trim() || "商业网文"} · ${suite.label["zh-CN"]}｜匹配标签：${suite.routingKeywords}｜${suite.rhythmTier}档）：${viewpoint}；自然口语，长短句随动作与对白变化。篇幅和情节预算见赛道预设与章卡。`;
}

export function webnovelNarrativeModeBody(
  locale: WebnovelOnboardingLocale,
  mode: WebnovelNarrativeMode
): string {
  if (locale === "en-US")
    return mode === "shortdrama_adapted"
      ? "<!-- mode: shortdrama_adapted -->\nTrack: adaptation-ready web novel (default). Use the protagonist's limited POV. Show consequential choices and relationship tension, retaining narration and inner thought. No head-hopping, offstage spoilers or screenplay formatting."
      : "<!-- mode: standard_webnovel -->\nTrack: standard web novel. Planned multi-POV slices (15%–35%) and slower worldbuilding are allowed with clear scene boundaries and a timely return to the protagonist's stakes. No mid-scene head-hopping or passive-tool protagonist.";
  return mode === "shortdrama_adapted"
    ? "<!-- mode: shortdrama_adapted -->\n创作轨道：短剧改编向（默认）。写的是连载网文。改编潜力体现在人物关系和看得见后果的选择上。紧贴主角在场限知视角，保留叙述、心理和人物口吻；不拆集，不写分镜，不跳头或用场外密会剧透。"
    : "<!-- mode: standard_webnovel -->\n创作轨道：正常网文向。允许有计划的 15%–35% 外视角切片与铺垫，须标清视角边界并回到主角利害；禁止场景内跳头和主角沦为工具人。";
}

const trackPresets: Record<
  Exclude<WebnovelTrackPresetId, "none">,
  Record<WebnovelOnboardingLocale, string>
> = Object.fromEntries(
  [
    "fanqie_fast",
    "craft_farming",
    "brainhole_light",
    "qidian_serial",
    "female_emotion",
    "short_twist"
  ].map((id) => [
    id,
    {
      "zh-CN": `## 篇幅与叙事\n遵循作者要求；未指定时按故事需要决定篇幅和节奏。题材、驱动与情绪均为可选方向，不要求固定事件、解法、数字、反应或每章进展。`,
      "en-US": `## Length and narration\nFollow the author's request; if unspecified, choose length and pace as the story needs. Genre, drive and mood are optional directions, not required events, solutions, calculations, reactions or chapter quotas.`
    }
  ])
) as Record<
  Exclude<WebnovelTrackPresetId, "none">,
  Record<WebnovelOnboardingLocale, string>
>;

export function webnovelTrackPresetBody(
  locale: WebnovelOnboardingLocale,
  presetId: WebnovelTrackPresetId
): string {
  return presetId === "none" ? "" : trackPresets[presetId][locale];
}

export function webnovelOnboardingPrompt(
  locale: WebnovelOnboardingLocale,
  key: WebnovelOnboardingPromptKey
): string {
  const en = locale === "en-US";
  if (key === "starterOne")
    return en
      ? `Read the confirmed premise, genre suite and readership in AGENTS.md. Ask only for missing author choices before proposing different story directions. Do not prescribe opening events, conflicts, solutions, scarcity or countdowns. ${NOVEL_PREMISE_RULES[locale]} Planning does not read style samples or the style anchor. Wait for author confirmation.`
      : `先读 AGENTS.md 已确认前提、题材套件、受众频道与赛道预设；只补问缺失的作者选择，再按需要给不同方向。不预设事件、冲突、解法、稀缺物或倒计时。${NOVEL_PREMISE_RULES[locale]}规划不读取样章或文风锚点，等待作者确认。`;
  if (key === "starterThree")
    return en
      ? "Review motivation, causality, viewpoint, continuity and readability against the book's confirmed context and original prose. Diagnostics are advisory; long sentences, thoughts, summaries, imagery and short paragraphs are not automatic errors. Cite evidence; an audit-only request does not rewrite prose. Revise only necessary passages when requested, preserving voice."
      : "依据本书设定、章卡与原稿检查人物动机、因果、视角、连续性和阅读是否顺畅。机检计数只作参考，不把正常长句、心理、概括、修辞或短段当成错误。引用具体原句说明问题；只要求审稿时不改正文，明确要求修改时只修必要位置并保留原声线。";
  return en
    ? `Draft from the confirmed chapter card. Read the selected style anchor and preceding ending only if one exists; preserve character voices, motives and relationships. Card dialogue intentions are goals, not fixed lines. Allow thought, causal narration and useful imagery. Honor the author's length; do not pad to hit dialogue or emotional-amplification quotas. ${WEBNOVEL_PROSE_READABILITY_RULES[locale]} ${NOVEL_PREMISE_RULES[locale]} Deliver prose without an automatic anti-AI rewrite.`
    : `按本书已确认章卡写正文。先读作者选定的文风锚点，有前章才读前章结尾；按需补读人物动机、关系和口吻。章卡中的对白意图只定任务，不是固定台词。保留自然叙述、心理、因果说明和有效修辞，动作与对白按场景需要发挥。篇幅遵守作者要求，不按对白或情绪放大比例凑字。${WEBNOVEL_PROSE_READABILITY_RULES[locale]}${NOVEL_PREMISE_RULES[locale]}只交本章正文，不自动追加去AI味重写。`;
}

export function webnovelDailyWorkflowPrompts(
  locale: WebnovelOnboardingLocale,
  workspaceType: "short" | "long" | "script" = "short"
): readonly WebnovelDailyWorkflowPrompt[] {
  const en = locale === "en-US";
  const base: WebnovelDailyWorkflowPrompt[] = [
    {
      id: "chapter_card",
      title: en ? "Plan the next chapter" : "拆下一章故事章卡",
      description: en
        ? "Events, choices and changes; wording stays with the writer."
        : "写清事件、选择和变化，具体措辞交给正文。",
      prompt:
        (en
          ? "Read the saved plan, current character facts and continuity before planning this chapter. Planning does not read external samples, user samples or the style anchor. "
          : "先读已保存规划、当前人物事实和连续性，再规划本章。规划不读外部样章、用户样章或文风锚点。") +
        (workspaceType === "long" ? LONG_CARD_RULES : NOVEL_CHAPTER_PLAN_RULES)[
          locale
        ] +
        " " +
        NOVEL_PREMISE_RULES[locale] +
        (en
          ? " Present the card for confirmation, then save it via the existing proposal. Do not write prose."
          : "先出章卡供作者确认，再经现有提案保存；不要写正文。")
    },
    {
      id: "slow_draft",
      title: en ? "Continue the book's voice" : "承接原书文风写正文",
      description: en
        ? "Natural narration and character dialogue from the approved card."
        : "按确认章卡自然叙述，保留人物口吻与心理。",
      prompt: webnovelOnboardingPrompt(locale, "starterTwo")
    },
    {
      id: "two_part_draft",
      title: en ? "Write to a natural pause" : "分段试写，在自然节点暂停",
      description: en
        ? "Try part of the scene before continuing; no fixed half-chapter quota."
        : "先试写一段确认手感，不固定半章字数或短段比例。",
      prompt:
        webnovelOnboardingPrompt(locale, "starterTwo") +
        (en
          ? " In this turn write only to a natural pause in the scene and wait for author feedback before continuing. Preserve unfinished tension without forcing a cliffhanger."
          : "本轮先写到本场自然的暂停点，等作者反馈后再续写；不为凑半章字数或断章点强行停笔。")
    },
    {
      id: "ecg_review",
      title: en ? "Review story and readability" : "检查故事与阅读是否顺畅",
      description: en
        ? "Evidence-based review of motives, continuity and voice."
        : "按原句核对动机、因果、连续性与文风，只审不改。",
      prompt: webnovelOnboardingPrompt(locale, "starterThree")
    }
  ];
  if (workspaceType !== "long") return base;
  return [
    {
      id: "book_plan",
      title: en ? "Plan the book and current volume" : "规划全书方向与当前卷",
      description: en
        ? "Broad long-term direction, current-volume turns and native storage."
        : "全书定方向，本卷定转折；确认后存入原生主线与卷纲。",
      prompt:
        (en
          ? "Plan or revise the long-book direction and current volume, without drafting prose. Read existing book_line, the current volume and relevant saved story facts first. Preserve author decisions and reuse existing IDs. "
          : "只规划或修订长篇全书方向与当前卷，不写正文。先读已有 book_line、当前卷及相关已保存事实；保留作者决策，复用现有id。") +
        LONG_ROLLING_PLAN_RULES[locale] +
        " " +
        NOVEL_PREMISE_RULES[locale]
    },
    {
      id: "rolling_plan",
      title: en
        ? "Review progress and plan the next ten chapters"
        : "回看进展，规划后续十章",
      description: en
        ? "After the opening three chapters, plan and save the next ten chapter plots."
        : "黄金三章完成后，规划并保存后续十章剧情。",
      prompt:
        (en
          ? "Review the saved story and strongly recommend planning the next ten chapter plots after the opening three chapters, without drafting prose in this task. Read the main line, current volume, chapter directory and needed continuity/ending evidence. Explain what changed, which promises remain and whether recent scenes repeat the same conflict and solution. Save all ten plans through existing proposals. If the author explicitly defers planning and asks to draft, respect that choice and state what remains unplanned. "
          : "回看已保存故事，并强烈建议在黄金三章后规划后续十章剧情；本规划任务不写正文。先读全书主线、当前卷、章节目录及必要的连续性和结尾证据，说明处境和关系改变了什么、哪些承诺未兑现、近期是否重复相同冲突与解法。经现有提案保存十章规划。若作者明确暂缓规划并要求写正文，尊重决定继续，并说明尚未规划的部分。") +
        LONG_ROLLING_PLAN_RULES[locale] +
        " " +
        NOVEL_CHAPTER_PLAN_RULES[locale]
    },
    ...base
  ];
}

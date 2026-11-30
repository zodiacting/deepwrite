import type { WebnovelNarrativeMode } from "@maomaoxiezuo/contracts/renderer";

export type WebnovelOnboardingPromptKey =
  "starterOne" | "starterTwo" | "starterThree";
export type WebnovelOnboardingLocale = "zh-CN" | "en-US";
export interface WebnovelDailyWorkflowPrompt {
  id: "chapter_card" | "slow_draft" | "two_part_draft" | "ecg_review";
  title: string;
  description: string;
  prompt: string;
}
export type WebnovelTrackPresetId =
  "fanqie_fast" | "qidian_serial" | "female_emotion" | "short_twist" | "none";

/** Seed a compact, book-specific prose anchor only for newly created books. */
export function genreStyleAnchorForBook(
  workspaceType: "short" | "long",
  genre: string,
  title: string,
  trackPresetId: WebnovelTrackPresetId,
  narrativeMode: WebnovelNarrativeMode = "shortdrama_adapted"
): string | null {
  if (trackPresetId === "none") return null;
  const normalized = genre.normalize("NFKC").toLowerCase();
  const family = /悬疑|推理|怪谈|suspense|mystery/u.test(normalized)
    ? "悬疑"
    : /女频|女性|言情|women|romance/u.test(normalized)
      ? "女频"
      : /历史|古言|架空|朝代|history|historical/u.test(normalized)
        ? "历史"
        : /玄幻|仙侠|修仙|高武|fantasy|xianxia/u.test(normalized)
          ? "玄幻"
          : /都市|现代|职场|urban|contemporary/u.test(normalized)
            ? "都市"
            : workspaceType === "short"
              ? "短篇"
              : "商业网文";
  const genreCadence: Record<string, string> = {
    历史: "用身份、利益和时代规矩制造选择压力，细节落在可见的生活与权力关系。",
    玄幻: "让升级服从清楚的规则、代价和对手反制，少讲设定，多写选择与结果。",
    都市: "以职业、家庭或现实资源落地冲突，让人物口吻和场景细节有当下感。",
    女频: "围绕关系边界、情绪需求与主动选择推进，重要变化由行动和对白兑现。",
    悬疑: "按证据、误判与新问题递进，线索可回查，不用隐瞒常识制造反转。",
    短篇: "每场只保留推动情绪或改变信息的内容，线索服务于标题承诺与结尾兑现。",
    商业网文: "让具体目标、阻力和选择承担叙事，避免脱离人物的设定说明。"
  };
  const trackCadence: Record<Exclude<WebnovelTrackPresetId, "none">, string> = {
    fanqie_fast: "番茄快节奏，尽快落下目标并以明确钩子收尾",
    qidian_serial: "起点长线，章内有进展、章间有积累与阶段回报",
    female_emotion: "强情绪关系流，每章呈现可辨认的关系或认知变化",
    short_twist: "短篇反转流，线索逐步加压并在结尾兑现承诺"
  };
  const bookTitle = title.trim().slice(0, 32) || "本书";
  const narrativeRule =
    narrativeMode === "shortdrama_adapted"
      ? "叙事采用短剧改编向：以主角限知视角为锚，由主角主动选择推动转折。"
      : "叙事采用正常网文向：按题材规划清晰的多视角边界，并及时回到主角利害。";
  return `《${bookTitle}》的初始文风锚点（${family}）：${genreCadence[family]}${trackCadence[trackPresetId]}。${narrativeRule}句子以短中句交替，动作与信息落点用短句；对白贴合身份并承担试探、施压或立场变化，低对白题材按题材节奏走。每章只深写 1 个核心冲突、以 1 个主场景为主（至多 1 次自然转场）和 1–2 个本章落地的线索或道具，不提前堆砌未出场人名；开篇约千字核心人物控制在 2–3 人（至多 4 人），自然锚定处境与人物关系，金手指一句话说清“1 触发 + 1 效果 + 1 限制”。五拍作弹性节奏参考（冲突兑现章通常留出约 40%–50% 蓄力与加压，题材与标杆节奏优先于通用模板）；禁止先剧透底牌再蓄压、禁止章末两百字突然跳场凑钩子，同一场景不跳入他人内心。`;
}

export function webnovelNarrativeModeBody(
  locale: WebnovelOnboardingLocale,
  mode: WebnovelNarrativeMode
): string {
  if (locale === "en-US")
    return mode === "shortdrama_adapted"
      ? "<!-- mode: shortdrama_adapted -->\nTrack: short-drama-adapted (default). Anchor prose to the protagonist's limited POV; let active protagonist choices drive turns. No mid-scene head-hopping or consecutive passive chapters."
      : "<!-- mode: standard_webnovel -->\nTrack: standard web novel. Planned multi-POV and slower worldbuilding are allowed with clear scene boundaries and a timely return to the protagonist's stakes. No mid-scene head-hopping or passive-tool protagonist.";
  return mode === "shortdrama_adapted"
    ? "<!-- mode: shortdrama_adapted -->\n创作轨道：短剧改编向（默认）。以主角限知视角为锚，由主角主动选择推动转折；禁止场景内跳头和连续被动。"
    : "<!-- mode: standard_webnovel -->\n创作轨道：正常网文向。允许有计划的多视角与慢热铺垫，须标清视角边界并回到主角利害；禁止场景内跳头和主角沦为工具人。";
}

const trackPresets: Record<
  Exclude<WebnovelTrackPresetId, "none">,
  Record<WebnovelOnboardingLocale, string>
> = {
  fanqie_fast: {
    "zh-CN":
      "## 番茄免费快节奏\n- 单章目标 1800–2400 字；开篇 300 字内落下具体危机、反常或目标，千字内具名人物控制在 2–3 人（至多 4 人），自然锚定处境与人物关系。\n- 金手指一句话说清“1 触发 + 1 效果 + 1 限制”，不堆多层面板；每章聚焦 1 个核心冲突与 1–2 个落地线索，每 2–3 章兑现一次爽点，不先剧透底牌也不在章末突然跳场。\n- 用人物选择、动作和有信息量的对白呈现，不复述设定；删掉空泛总结、模板化情绪词和重复解释。",
    "en-US":
      "## Fast free-to-read serial\n- Target 1,800–2,400 Chinese characters per chapter; put a concrete danger, anomaly, or goal in the first 300 characters, keep the opening ~1,000 characters to 2–3 named cast (max 4), and ground situation and relationships naturally.\n- Keep the special advantage to one sentence (1 trigger + 1 effect + 1 limit) with no multi-tier panels. Focus each chapter on 1 core conflict and 1–2 actionable clues; pay off every 2–3 chapters without pre-spoiling the trump card or teleporting at chapter end.\n- Reveal through choices, action, and informative dialogue. Cut generic summaries, stock emotion labels, and repeated explanations."
  },
  qidian_serial: {
    "zh-CN":
      "## 起点订阅长线\n- 单章目标 2500–3500 字；开篇尽快立住主角处境、人物关系与极简规则边界，千字内核心具名人物控制在 2–3 人（至多 4 人），不提前堆砌远期人名与设定百科。\n- 每章严控信息预算（1 个主场景为主、1–2 个本章落地线索），推进主线或关键支线，每 3–5 章形成一次阶段兑现，每卷兑现核心承诺并升级新问题。\n- 章末落在因果明确的下一步，不靠末段突然跳场凑悬念；保持人物动机、能力代价和伏笔账目一致，避免注水回顾与先剧透再假蓄压。",
    "en-US":
      "## Long-form subscription serial\n- Target 2,500–3,500 Chinese characters per chapter; ground the protagonist's situation, relationships, and a simple rule limit early, keep the opening ~1,000 characters to 2–3 named cast (max 4), and avoid dumping distant names or encyclopedias.\n- Enforce a chapter information budget (1 main scene, 1–2 actionable clues); advance the main plot or key subplot each chapter, deliver a milestone every 3–5 chapters, and escalate volume stakes.\n- End on a causal next step without last-minute scene teleportation. Track motives, ability costs, and clues consistently; avoid padding and pre-spoiled buildup."
  },
  female_emotion: {
    "zh-CN":
      "## 女频强情绪流\n- 单章目标 2000–3000 字；开篇 300 字内建立关系张力、情绪缺口或现实困境，千字内核心具名人物 2–3 人（至多 4 人），禁止无铺垫空降人物或突兀关系。\n- 每章聚焦 1 个核心冲突，让关系发生可见变化；每 2–3 章给一次情绪兑现或认知反转，章末自然落在选择、误解或关系升级上，不末段跳场。\n- 情绪从具体行动和对白产生；尊重人物边界与因果，不用误会拖篇幅，不重复哭喊、独白和标签化人设。",
    "en-US":
      "## Emotion-led women’s fiction\n- Target 2,000–3,000 Chinese characters per chapter; establish relational tension, an emotional need, or a real dilemma within 300 characters, keep the opening ~1,000 characters to 2–3 named cast (max 4), and ban unforeshadowed drop-in characters.\n- Focus on 1 core conflict and make a visible relationship change each chapter; deliver an emotional payoff or reframing every 2–3 chapters, ending naturally on a choice or escalation without end-of-chapter teleportation.\n- Earn emotion through specific action and dialogue. Preserve agency and causality; do not stretch misunderstandings or repeat cries, monologues, and character labels."
  },
  short_twist: {
    "zh-CN":
      "## 短篇反转爆点\n- 单篇按平台要求控制篇幅；开头 10% 内给出强钩子、核心矛盾与清晰人物关系，核心具名人物精简到 3–5 人。\n- 严控信息预算，只留 1–2 条可在本篇落地的核心线索；反转必须由前文线索支撑，结尾兑现标题承诺，不提前剧透底牌也不在末段突然跳场硬加人物。\n- 场景只保留改变信息或关系的内容；避免为反转隐瞒常识、临时添设定、解释过度和套路化金句。",
    "en-US":
      "## Twist-driven short fiction\n- Fit the platform’s length; deliver a strong hook, central conflict, and clear relationship anchoring in the opening 10%, keeping the core cast tight at 3–5 people.\n- Enforce a tight information budget with only 1–2 actionable clues that pay off; ground every twist in earlier clues and fulfill the title’s promise without pre-spoiling the reveal or teleporting scenes at the end.\n- Keep only scenes that change information or relationships. Avoid twists built on withheld obvious facts, last-minute rules, over-explanation, or stock one-liners."
  }
};

export function webnovelTrackPresetBody(
  locale: WebnovelOnboardingLocale,
  presetId: WebnovelTrackPresetId
): string {
  return presetId === "none" ? "" : trackPresets[presetId][locale];
}

const prompts: Record<
  WebnovelOnboardingLocale,
  Record<WebnovelOnboardingPromptKey, string>
> = {
  "zh-CN": {
    starterOne:
      "我要写商业网文。先问题材、主角、卖点和读者，再给书名、简介及黄金三章细纲；逐章标出冲突、反转、爽点、钩子，不确定处先问我。",
    starterTwo:
      "按当前章卡写正文。先核对上章结尾、人物状态和已知信息；用动作与自然对白推进，避免套话和概述，结尾落在章卡钩子。",
    starterThree:
      "检查慢热、逻辑/连续性漏洞、AI套话、废段和弱钩子。引用原句给最小修改建议，不重写全文。"
  },
  "en-US": {
    starterOne:
      "I want a commercial web novel. Ask about genre, hero, hook, and audience; then suggest titles, a blurb, and three chapter plans with conflict, reveal, payoff, and hook. Ask about unknowns.",
    starterTwo:
      "Draft from the current card. Check the previous ending, character states, and knowledge. Use action and natural dialogue; avoid clichés and summaries, and end on the card’s hook.",
    starterThree:
      "Check for a slow opening, logic or continuity gaps, AI clichés, dead weight, and weak hooks. Quote lines and suggest small fixes; do not rewrite everything."
  }
};

export function webnovelOnboardingPrompt(
  locale: WebnovelOnboardingLocale,
  key: WebnovelOnboardingPromptKey
): string {
  return prompts[locale][key];
}

const dailyWorkflowPrompts: Record<
  WebnovelOnboardingLocale,
  readonly WebnovelDailyWorkflowPrompt[]
> = {
  "zh-CN": [
    {
      id: "chapter_card",
      title: "拆单章五拍章卡（防过载）",
      description: "聚焦 1 个核心冲突与单章信息预算，五拍作弹性节奏参考。",
      prompt:
        "先读取本书 AGENTS.md 创作轨道，标出视角锚点（POV），章卡明确主角本场目标与主动动作（主语必须是主角）。最多 1 个核心冲突，严控信息预算：以 1 个主场景为主（至多 1 次自然转场）、至多 1–2 个本章落地的新线索或道具，不提前堆砌后续人名；若是开篇第 1 章，前约 1,000 字具名人物控制在 2–3 人（至多 4 人），交代清楚当下处境与人物关系，金手指一句话说清“1 触发 + 1 效果 + 1 限制”。五拍（起势 → 加压蓄力 → 反差翻盘/推进 → 情绪/结果回声 → 自然断章）作弹性节奏参考（冲突兑现章通常留出约 40%–50% 蓄力，题材与标杆节奏优先），严禁先剧透底牌再蓄压、严禁最后约 200 字突然跳场硬凑钩子、严禁回报膨胀否定本章时限；超载独立事件拆到后续章节。"
    },
    {
      id: "slow_draft",
      title: "按弹性五拍写高张力正文",
      description: "先核对章卡、上章结尾与本书 AGENTS.md 风格锚点。",
      prompt:
        "先读取本书 AGENTS.md 创作轨道、视角锚点和风格锚点，再核对本章卡、上一章结尾；主角主动动作是本场推进主语。按章卡的弹性五拍节奏写完整正文，严守单一场景 POV 边界（禁止场景内跳入他人内心，反派反应只通过可见行为、微动作与对白外化）。题材与标杆节奏优先于通用套路（如低对白种田、打猎或开篇铺垫章不硬套三轮对白和路人围观）；自然锚定处境与人物关系，不空降人物、不堆砌未用人名，禁止先剧透底牌、禁止末段约 200 字突然跨场景硬凑断章，禁止 AI 套话与概括式总结。"
    },
    {
      id: "two_part_draft",
      title: "两段式慢演 · 先写前半场立局与蓄压",
      description: "约 1200 字立住处境关系与真实压力，停在自然高张力节点。",
      prompt:
        "按当前章卡两段式慢演，本次只写前半场，约 1200 字。先把主角当下处境、在场人物关系和金手指极简规则自然立住，再顺着场景推进真实压力与张力，不必为拖字数硬造虚假延迟，也不要在蓄压前提前剧透底牌或反派秘密。停在自然的高张力节点交给作者确认，确认后再写后半场兑现。"
    },
    {
      id: "ecg_review",
      title: "情绪心电图 & 毒点 P0 体检",
      description: "检查人物与信息预算、节奏曲线、剧透/跳场、POV 与套话。",
      prompt:
        "先读取本书 AGENTS.md 创作轨道与视角锚点，按以下 P0 红线审读最新一章：1）开篇约千字是否超过 4 个具名人物、是否有无铺垫空降人物/关系或金手指规则过繁；2）是否塞入 3 个及以上独立事件、或超出单章信息预算（多场景乱跳、堆砌未落地新名/道具）；3）是否先剧透底牌再假装蓄压、末段约 200 字突然跨场景跳场硬凑钩子、或回报膨胀否定本章时限；4）主角是否连续被动、是否场景内 POV 跳头切入他人内心；5）是否机械硬套“三轮嘴炮+围观回声”而违背题材/标杆节奏，以及 AI 套话。按优先级输出 P0 与可执行修订清单，指出对应段落和问题；不要直接改写正文。"
    }
  ],
  "en-US": [
    {
      id: "chapter_card",
      title: "Build a flexible five-beat chapter card",
      description:
        "Keep one core conflict and tight info budget with flexible beat pacing.",
      prompt:
        "Read the book's AGENTS.md narrative track first. Mark the POV anchor and state the protagonist's scene goal and active action (the protagonist must be the grammatical subject) on the chapter card. Keep at most one core conflict and a tight information budget: 1 main scene (at most 1 natural transition), at most 1–2 actionable clues or props that pay off in this chapter, and no unused future names. For chapter 1, keep the opening ~1,000 characters to 2–3 named cast (max 4), ground situation and relationships clearly, and keep the special advantage to 1 trigger + 1 effect + 1 limit. Treat the five beats (opening -> pressure -> reversal/turn -> reaction echo -> natural break) as a flexible pacing reference (devote ~40%–50% to setup/pressure on conflict-payoff chapters; genre and exemplar rhythm take priority). Ban pre-spoiling the trump card before buildup, last-200-char scene teleportation, and payoff inflation that invalidates the chapter's deadline; move overloaded events to later chapters."
    },
    {
      id: "slow_draft",
      title: "Draft prose with flexible five-beat pacing",
      description:
        "Read the card, previous ending, and book AGENTS.md anchor first.",
      prompt:
        "Read this book's AGENTS.md narrative track, POV anchor and style anchor, then check the chapter card and previous ending. Let the protagonist's active action drive the scene and obey single-scene POV boundaries (no mid-scene head-hopping; externalize antagonist reactions through observable behavior, micro-actions, and dialogue). Genre and exemplar rhythm override generic templates (do not force a three-round shouting match plus bystander crowd echo onto low-dialogue farming, hunting, or opening grounding chapters). Ground situation and relationships naturally without drop-in cast or unused future names; ban pre-spoiled trump cards, last-200-char scene teleportation, AI clichés, and summary shortcuts."
    },
    {
      id: "two_part_draft",
      title: "Two-part slow draft: ground stakes & pressure",
      description:
        "Write ~1,200 characters grounding situation, cast, and real pressure.",
      prompt:
        "Use a two-part slow-draft approach and write only the first half, about 1,200 characters. Ground the protagonist's immediate situation, on-scene relationships, and simple special-advantage rules naturally, then escalate real pressure without forcing artificial padding or pre-spoiling the trump card or villain secret. Stop at a natural high-tension point for author confirmation before drafting the payoff half."
    },
    {
      id: "ecg_review",
      title: "Emotional ECG and P0 reader-poison audit",
      description:
        "Check cast & info budget, pacing, spoilers/teleportation, POV, and clichés.",
      prompt:
        "Read this book's AGENTS.md narrative track and POV anchor. Audit the latest chapter against these P0 gates: 1) opening ~1,000 characters exceeding 4 named cast, unforeshadowed drop-in characters/relationships, or over-complex special-advantage rules; 2) three or more independent events or information-budget overload (scene-hopping, unused future names/props); 3) pre-spoiled trump card/secret before buildup, last-200-char scene teleportation, or payoff inflation invalidating the chapter's deadline; 4) consecutive protagonist passivity or mid-scene POV head-hopping; 5) forcing generic three-round shouting plus crowd echo over genre/exemplar rhythm, plus AI clichés. Return a prioritized P0/actionable checklist with locations and reasons. Do not rewrite the chapter."
    }
  ]
};

export function webnovelDailyWorkflowPrompts(
  locale: WebnovelOnboardingLocale
): readonly WebnovelDailyWorkflowPrompt[] {
  return dailyWorkflowPrompts[locale];
}

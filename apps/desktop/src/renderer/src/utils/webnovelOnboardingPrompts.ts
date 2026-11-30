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
  return `《${bookTitle}》的初始文风锚点（${family}）：${genreCadence[family]}${trackCadence[trackPresetId]}。${narrativeRule}句子以短中句交替，动作与信息落点用短句；对白约占正文三成，每轮都承担试探、施压或立场变化。每章按轨道控制篇幅，只深写 1 个核心冲突，最多附 1 个转场或断章钩子；禁止把 3 个以上独立大事件压成清单摘要。让阻力和信息差至少蓄力全章 40% 再翻盘。核心对峙写足至少 3 轮有目的的对白、2 处具体微动作或感官细节；亮招后必须写出反派或旁观者的具体反应回声，未完成回声不切场。`;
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
      "## 番茄免费快节奏\n- 单章目标 1800–2400 字；开篇 300 字内落下具体危机、反常或目标。\n- 每章至少推进一项冲突或关系变化；每 2–3 章兑现一个小爽点，每章末留明确行动钩子。\n- 用人物选择、动作和有信息量的对白呈现，不复述设定；删掉空泛总结、模板化情绪词和重复解释。",
    "en-US":
      "## Fast free-to-read serial\n- Target 1,800–2,400 Chinese characters per chapter; put a concrete danger, anomaly, or goal in the first 300 characters.\n- Advance a conflict or relationship every chapter; pay off a small reward every 2–3 chapters and end each chapter on a clear action hook.\n- Reveal through choices, action, and informative dialogue. Cut generic summaries, stock emotion labels, and repeated explanations."
  },
  qidian_serial: {
    "zh-CN":
      "## 起点订阅长线\n- 单章目标 2500–3500 字；开篇尽快回收上章承诺并提出本章目标。\n- 每章推进主线或关键支线，每 3–5 章形成一次阶段兑现，每卷兑现核心承诺并升级新问题。\n- 章末留下因果明确的下一步；保持人物动机、能力代价和伏笔账目一致。避免注水回顾、伪悬念和重复爽点。",
    "en-US":
      "## Long-form subscription serial\n- Target 2,500–3,500 Chinese characters per chapter; quickly honor the prior promise and establish this chapter’s goal.\n- Advance the main plot or a meaningful subplot each chapter; deliver a milestone every 3–5 chapters and resolve a volume promise while opening a harder question.\n- End on a causal next step. Track motives, ability costs, and planted clues consistently; avoid padding, fake suspense, and repeated rewards."
  },
  female_emotion: {
    "zh-CN":
      "## 女频强情绪流\n- 单章目标 2000–3000 字；开篇 300 字内建立关系张力、情绪缺口或现实困境。\n- 每章让关系发生可见变化；每 2–3 章给一次情绪兑现或认知反转，章末落在选择、误解或关系升级上。\n- 情绪从具体行动和对白产生；尊重人物边界与因果，不用误会拖篇幅，不重复哭喊、独白和标签化人设。",
    "en-US":
      "## Emotion-led women’s fiction\n- Target 2,000–3,000 Chinese characters per chapter; establish relational tension, an emotional need, or a real dilemma within 300 characters.\n- Make a visible relationship change each chapter; deliver an emotional payoff or reframing every 2–3 chapters, ending on a choice, misunderstanding, or escalation.\n- Earn emotion through specific action and dialogue. Preserve agency and causality; do not stretch misunderstandings or repeat cries, monologues, and character labels."
  },
  short_twist: {
    "zh-CN":
      "## 短篇反转爆点\n- 单篇按平台要求控制篇幅；开头 10% 内给出强钩子和核心矛盾。\n- 每 10% 左右推进一次新证据、立场变化或局势升级；反转必须由前文线索支撑，结尾兑现标题承诺。\n- 场景只保留改变信息或关系的内容；避免为反转隐瞒常识、临时添设定、解释过度和套路化金句。",
    "en-US":
      "## Twist-driven short fiction\n- Fit the platform’s length; deliver a strong hook and central conflict in the opening 10%.\n- Roughly every 10%, add evidence, shift a position, or raise the stakes. Ground every twist in earlier clues and fulfill the title’s promise.\n- Keep only scenes that change information or relationships. Avoid twists built on withheld obvious facts, last-minute rules, over-explanation, or stock one-liners."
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
      title: "拆单章五拍章卡（防多事件过载）",
      description: "只聚焦一个核心冲突，按五拍配比并留下断章钩子。",
      prompt:
        "先读取本书 AGENTS.md 创作轨道，标出视角锚点（POV），章卡明确主角本场目标与主动动作（主语必须是主角）。最多 1 个核心冲突，严格按五拍安排字数：起势 20% → 蓄力 30% → 反差翻盘 25% → 反派/路人情绪回声 15% → 刀口断章 10%，结尾给出明确钩子。若素材里有多个独立事件，把超载事件拆到后续章节，不要塞进本章。"
    },
    {
      id: "slow_draft",
      title: "按五拍慢演写高情绪正文",
      description: "先核对章卡、上章结尾与本书 AGENTS.md 风格锚点。",
      prompt:
        "先读取本书 AGENTS.md 创作轨道、视角锚点和风格锚点，再核对本章卡、上一章结尾；主角主动动作是本场推进主语。按章卡五拍写完整商业网文正文，遵守所选轨道的视角边界。至少写 3 轮有推进作用的对白交锋和具体身体微动作；禁止 AI 套话与概括式总结。亮招或翻盘后必须写足现场情绪反应回声，再以章卡钩子收尾。"
    },
    {
      id: "two_part_draft",
      title: "两段式慢演 · 先只写前半场蓄力",
      description: "约 1200 字递增压力，停在峰值等作者确认。",
      prompt:
        "按当前章卡两段式慢演，本次只写前半场，约 1200 字。聚焦压力递增、锋利对白和可感知的现场张力；暂时不要翻盘、反击或揭底牌。停在压力峰值的刀口处，交给作者确认后再写后半场反转。"
    },
    {
      id: "ecg_review",
      title: "情绪心电图 & 毒点 P0 体检",
      description: "检查事件过载、情绪曲线、蓄力、套话和反应回声。",
      prompt:
        "先读取本书 AGENTS.md 创作轨道与视角锚点，审读最新一章的主角主动动作、POV 边界及主角是否连续被动；再检查是否塞入 3 个及以上独立事件、情绪曲线是否平直、蓄力是否不足、是否有 AI 套话、翻盘后是否缺少现场反应回声。按优先级输出 P0 与可执行修订清单，指出对应段落和问题；不要直接改写正文。"
    }
  ],
  "en-US": [
    {
      id: "chapter_card",
      title: "Build a five-beat chapter card",
      description: "Keep one core conflict, balanced beats, and a sharp hook.",
      prompt:
        "Read the book's AGENTS.md narrative track first. Mark the POV anchor and state the protagonist's scene goal and active action (the protagonist must be the grammatical subject) on the chapter card. Keep at most one core conflict. Allocate words across five beats: opening 20%, buildup 30%, reversal 25%, on-scene reaction echo 15%, cliff-edge ending 10%. End with a clear hook. Move overloaded independent events into later chapters."
    },
    {
      id: "slow_draft",
      title: "Draft emotional prose through five beats",
      description:
        "Read the card, previous ending, and book AGENTS.md anchor first.",
      prompt:
        "Read this book's AGENTS.md narrative track, POV anchor and style anchor, then check the chapter card and previous ending. Let the protagonist's active action drive the scene and obey the selected track's POV boundaries. Draft full commercial prose through the five beats, with at least three purposeful dialogue exchanges and physical micro-actions. Avoid clichés and summary shortcuts; show on-scene reactions after the reveal before ending on the card's hook."
    },
    {
      id: "two_part_draft",
      title: "Two-part slow draft: buildup only",
      description: "Write about 1,200 characters and stop at peak pressure.",
      prompt:
        "Use a two-part slow-draft approach and write only the first half, about 1,200 characters. Escalate pressure with sharp dialogue and sensory tension. Do not reverse the situation, counterattack, or reveal the answer yet. Stop at the pressure peak for author approval before drafting the reversal half."
    },
    {
      id: "ecg_review",
      title: "Emotional ECG and P0 reader-poison audit",
      description:
        "Check overload, emotional shape, buildup, clichés, and reactions.",
      prompt:
        "Read this book's AGENTS.md narrative track and POV anchor. Audit protagonist agency, scene-level POV boundaries, consecutive passivity, three or more independent events, flat emotion, weak buildup, clichés and missing on-scene reactions. Return a prioritized P0/actionable checklist with locations and reasons. Do not rewrite the chapter."
    }
  ]
};

export function webnovelDailyWorkflowPrompts(
  locale: WebnovelOnboardingLocale
): readonly WebnovelDailyWorkflowPrompt[] {
  return dailyWorkflowPrompts[locale];
}

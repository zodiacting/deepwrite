export type WebnovelOnboardingPromptKey =
  "starterOne" | "starterTwo" | "starterThree";
export type WebnovelOnboardingLocale = "zh-CN" | "en-US";
export type WebnovelTrackPresetId =
  "fanqie_fast" | "qidian_serial" | "female_emotion" | "short_twist" | "none";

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

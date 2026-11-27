export type WebnovelOnboardingPromptKey =
  "starterOne" | "starterTwo" | "starterThree";
export type WebnovelOnboardingLocale = "zh-CN" | "en-US";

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

import { getActiveLocale } from "../i18n";

export type WebnovelStarterStep = {
  number: string;
  title: string;
  description: string;
};

export type WebnovelStarterGuide = {
  subtitle: string;
  switchModels: string;
  dismissSteps: string;
  steps: readonly [
    WebnovelStarterStep,
    WebnovelStarterStep,
    WebnovelStarterStep
  ];
};

export function webnovelStarterGuide(): WebnovelStarterGuide {
  if (getActiveLocale() === "en-US")
    return {
      subtitle:
        "Built-in pacing references enabled · Automatic reader review and polish after drafting",
      switchModels: "Switch dual models",
      dismissSteps: "Hide starter steps",
      steps: [
        {
          number: "01",
          title: "Set the hook and golden-three outline",
          description:
            "Chat through your ideas or let the team pitch, then lock the opening arc"
        },
        {
          number: "02",
          title: "Plan chapter 1 in five beats",
          description:
            "One core conflict, tight info budget, and flexible beat pacing"
        },
        {
          number: "03",
          title: "Write chapter 1 (automatic review and polish)",
          description: "Follow the built-in pacing card, then review and polish"
        }
      ]
    };

  return {
    subtitle: "已自动启用内置爆款节奏参考库 · 写完自动过追读审稿润色",
    switchModels: "切换双模型",
    dismissSteps: "收起三步引导",
    steps: [
      {
        number: "01",
        title: "定卖点与黄金三章大纲",
        description: "先聊你的设定或直接抽卡，再锁定卖点与前三章骨架"
      },
      {
        number: "02",
        title: "拆第 1 章五拍章纲",
        description: "锁死单章 ≤1 个核心冲突与信息预算，五拍作弹性节奏参考"
      },
      {
        number: "03",
        title: "写第 1 章正文（自动审修润色）",
        description: "按内置爆款节奏卡写稿，自动过追读审稿并润色"
      }
    ]
  };
}

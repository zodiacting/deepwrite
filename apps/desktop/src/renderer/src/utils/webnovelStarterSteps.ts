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
        "Built-in genre pacing suites enabled · Automatic reader review and polish after drafting",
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
            "Genre-fit core goal, tight info budget, and flexible beat pacing"
        },
        {
          number: "03",
          title: "Write chapter 1 (automatic review and polish)",
          description: "Follow the genre pacing card, then review and polish"
        }
      ]
    };

  return {
    subtitle: "已自动启用对应题材节奏套件 · 写完自动过追读审稿润色",
    switchModels: "切换双模型",
    dismissSteps: "收起三步引导",
    steps: [
      {
        number: "01",
        title: "定卖点与黄金三章大纲",
        description: "先聊你的设定或直接抽卡，再锁定题材开篇引擎与前三章骨架"
      },
      {
        number: "02",
        title: "拆第 1 章五拍章纲",
        description: "锁死单章 ≤1 个核心目标/冲突与信息预算，贴合题材弹性推进"
      },
      {
        number: "03",
        title: "写第 1 章正文（自动审修润色）",
        description: "按内置题材节奏卡写稿，自动过追读审稿并润色"
      }
    ]
  };
}

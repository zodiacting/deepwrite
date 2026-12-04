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
    WebnovelStarterStep,
    WebnovelStarterStep,
    WebnovelStarterStep
  ];
};

export function webnovelStarterGuide(): WebnovelStarterGuide {
  if (getActiveLocale() === "en-US")
    return {
      subtitle:
        "5-step setup · Save together after alignment · Auto review after drafting",
      switchModels: "Switch dual models",
      dismissSteps: "Hide steps",
      steps: [
        {
          number: "01",
          title: "Story frame",
          description: "Pick hook, premise & engine via choices"
        },
        {
          number: "02",
          title: "Core cast",
          description: "Lock 3–5 cast & relationships first"
        },
        {
          number: "03",
          title: "3-ch outline & save",
          description: "Approve opening arc, then save together"
        },
        {
          number: "04",
          title: "Ch.1 beat card",
          description: "Set 1 goal, 25/75 budget & beats"
        },
        {
          number: "05",
          title: "Write chapter 1",
          description: "Draft by pacing card with auto polish"
        }
      ]
    };

  return {
    subtitle: "五步渐进开书 · 聊完统一落盘 · 写完自动审修润色",
    switchModels: "切换双模型",
    dismissSteps: "收起引导",
    steps: [
      {
        number: "01",
        title: "定故事框架",
        description: "选项对齐频道与开篇引擎，先定卖点与金手指"
      },
      {
        number: "02",
        title: "定核心人设",
        description: "基于已定框架敲定 3–5 名核心人物与关系"
      },
      {
        number: "03",
        title: "定黄金三章并落盘",
        description: "敲定前三章骨架，确认后统一归档落盘"
      },
      {
        number: "04",
        title: "拆第 1 章章卡",
        description: "锁死单章 ≤1 个核心目标与 25/75 预算"
      },
      {
        number: "05",
        title: "写第 1 章正文",
        description: "按题材节奏卡写稿，自动过追读审稿并润色"
      }
    ]
  };
}

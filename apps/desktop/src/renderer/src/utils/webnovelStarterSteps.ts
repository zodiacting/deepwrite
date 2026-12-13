import { getActiveLocale } from "../i18n";

export type WebnovelStarterStep = {
  number: string;
  title: string;
  description: string;
};

export type WebnovelStarterGuide = {
  subtitle: string;
  switchModels: string;
  steps: readonly [
    WebnovelStarterStep,
    WebnovelStarterStep,
    WebnovelStarterStep,
    WebnovelStarterStep,
    WebnovelStarterStep
  ];
};

export function webnovelStarterGuide(
  workspaceType: "long" | "short" = "long"
): WebnovelStarterGuide {
  if (getActiveLocale() === "en-US")
    return {
      subtitle:
        "Five-step opening guide · Start with Step 1 · Skip ahead or revisit anytime",
      switchModels: "Writing guide",
      steps: [
        {
          number: "01",
          title: "Story frame",
          description: "Start with an idea—or find one together"
        },
        {
          number: "02",
          title: "Core cast",
          description: "Wants, relationships and reasons to appear"
        },
        {
          number: "03",
          title: "Opening plan & save",
          description:
            workspaceType === "long"
              ? "Approve opening and native story plans"
              : "Approve opening, cast and plot"
        },
        {
          number: "04",
          title: "Chapter 1 card",
          description: "Plan the story; leave dialogue to drafting"
        },
        {
          number: "05",
          title: "Write chapter 1",
          description: "Use the approved card and chosen voice"
        }
      ]
    };

  return {
    subtitle: "五步开书向导 · 建议从第1步开始 · 可随时跳转或回看",
    switchModels: "写作引导",
    steps: [
      {
        number: "01",
        title: "定故事框架",
        description: "从已有想法或零灵感出发，找到故事方向"
      },
      {
        number: "02",
        title: "定核心人设",
        description: "交代欲望、关系与出场理由"
      },
      {
        number: "03",
        title: "定黄金三章并落盘",
        description:
          workspaceType === "long"
            ? "确认开篇，并归档主线、卷与人物"
            : "确认开篇，并归档人物与剧情"
      },
      {
        number: "04",
        title: "拆第1章章卡",
        description: "只交代故事，台词留给正文发挥"
      },
      {
        number: "05",
        title: "写第1章正文",
        description: "承接作者文风，自然写出人物与对白"
      }
    ]
  };
}

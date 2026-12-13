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

export function webnovelStarterGuide(
  workspaceType: "long" | "short" = "long"
): WebnovelStarterGuide {
  if (getActiveLocale() === "en-US")
    return {
      subtitle:
        "5-step setup · Confirm the story · Save native plans · Preserve the voice",
      switchModels: "Writing guide",
      dismissSteps: "Hide steps",
      steps: [
        {
          number: "01",
          title: "Story frame",
          description: "Choose premise, readership and direction"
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
    subtitle: "五步渐进开书 · 确认故事 · 原生归档 · 正文自由发挥",
    switchModels: "写作引导",
    dismissSteps: "收起引导",
    steps: [
      {
        number: "01",
        title: "定故事框架",
        description: "确认作者前提、读者和长期方向"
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

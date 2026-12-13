import { getActiveLocale } from "../i18n";
import {
  NOVEL_PREMISE_RULES,
  NOVEL_CHAPTER_PLAN_RULES,
  LONG_ROLLING_PLAN_RULES
} from "@maomaoxiezuo/contracts/renderer";

export type WebnovelStarterStep = {
  number: string;
  title: string;
  description: string;
  prompt: string;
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
  bookTitle: string,
  genre: string,
  workspaceType: "long" | "short" = "long"
): WebnovelStarterGuide {
  const en = getActiveLocale() === "en-US";
  const locale = en ? "en-US" : "zh-CN";
  const premise = NOVEL_PREMISE_RULES[locale];
  const card = NOVEL_CHAPTER_PLAN_RULES[locale];
  const longPlan =
    workspaceType === "long" ? LONG_ROLLING_PLAN_RULES[locale] : "";
  const context = en
    ? `For “${bookTitle}” (${genre}), use confirmed book facts, the genre suite, readership and pacing preferences in AGENTS.md. Planning does not read external samples, user samples or the style anchor.`
    : `为《${bookTitle}》（${genre}）工作。先核对 AGENTS.md 已确认的题材套件、受众频道、赛道预设和作者前提。规划阶段不读取外部样章、用户样章或文风锚点。`;
  const question = en
    ? `Guide a first-time author in small steps: explain any writing term in plain language, ask at most one decision at a time, and say why it matters. If the author says “I don't know” or has no idea, reassure them and offer 2–3 concrete, genuinely different starting options with simple tradeoffs using ask_user_question; let them choose, combine, edit or reject them. Keep suggestions provisional, reuse answers already given, and recap confirmed / tentative / open choices before moving on. Do not write files before the author confirms.`
    : `按新手能跟上的小步引导：用白话解释写作术语，每次最多问一个决定，并说明它为什么重要。作者说“不知道”或暂时没灵感时，先说明可以从零开始，再用 ask_user_question 给出2–3个贴合题材、彼此真正不同且附简单取舍的起点；允许选择、组合、修改或全部拒绝。建议始终是暂定项，复用已回答内容；每步结束用“已确认／暂定／待决定”简要回顾，再说明接下来要做什么。作者确认前不写文件。`;
  const uncertainty = en
    ? `When the author is unsure, offer a few book-specific possibilities instead of making them invent terminology or answers from scratch.`
    : `作者拿不准时，给贴合本书的少量具体可能性，不让作者从术语或空白表格开始硬想。`;
  const save =
    workspaceType === "long"
      ? en
        ? `After approval, read the existing structure and save the long-term direction to book_line, the current volume plan to the existing volume's content, core cast to native character profiles/relationships and the opening plan to corresponding plot points. Reuse existing objects; do not duplicate them. Detail the existing chapter 1 card in Step 4. Keep only confirmed premises and continuity rules in the maomao:story-slots block of AGENTS.md; inapplicable fields may be omitted. Check each proposal result and identify saved, pending and failed items. Never claim all items were saved based on chat alone.`
        : `确认后先读取已有结构，把全书方向保存到 book_line、本卷目标与转折保存到已有卷的 content、核心人设保存到原生人物档案与关系、前三章计划保存到对应剧情点。复用已有对象，不重复创建；第4步再细化已有第1章章卡。 AGENTS.md 的 maomao:story-slots 标记块只保留已确认前提与连续性约定，不适用的项目可以省略。逐项核对提案回执，分别报告已保存、待审批、失败；不能凭聊天声称全部落盘。`
      : en
        ? `After approval save the confirmed premise, cast and opening plan to this short story's existing character and plot stages through proposals. Do not create long-book volumes. Report saved, pending and failed items separately.`
        : `确认后经提案把框架、核心人设和开篇计划保存到本短篇已有的人物与剧情阶段，不创建长篇卷结构。分别报告已保存、待审批和失败的项目。`;
  if (en)
    return {
      subtitle:
        "Five-step opening guide · Start with Step 1 · Skip ahead or revisit anytime",
      switchModels: "Writing guide",
      steps: [
        {
          number: "01",
          title: "Story frame",
          description: "Start with an idea—or find one together",
          prompt: `Start Step 1: story frame only. ${context} ${premise} Help the author settle a premise and readership. If they are unsure or have no idea, offer up to three concrete, distinct starting directions and explain the tradeoffs; they can choose, combine, edit or reject them. Do not force scarcity, a countdown or a special power into every story. ${longPlan} Present the lightweight direction in chat, not a detailed whole-book outline. ${question} Do not create cast profiles, cards or prose yet. Do not write files in Step 1; batch-save confirmed plans in Step 3.`
        },
        {
          number: "02",
          title: "Core cast",
          description: "Wants, relationships and reasons to appear",
          prompt: `Start Step 2: core cast only. ${context} ${uncertainty} Use the approved premise. Design only the cast needed for the opening: identity, situation, wants, relationships, relevant knowledge and reasons to appear. Cast size follows the story, with no fixed quota. Specify speech habits as character facts without drafting dialogue. ${premise} ${question} Save together after Step 3; no outline or prose in this step.`
        },
        {
          number: "03",
          title: "Opening plan & save",
          description:
            workspaceType === "long"
              ? "Approve opening and native story plans"
              : "Approve opening, cast and plot",
          prompt: `Start Step 3: opening plan and native storage. ${context} ${uncertainty} Present chapters 1–3 as a concise causal sequence: what happens, whose choice causes it, what changes and what remains unresolved. No fixed beat, percentage or cliffhanger quotas. ${premise} ${longPlan} ${question} ${save} Do not draft prose.`
        },
        {
          number: "04",
          title: "Chapter 1 card",
          description: "Plan the story; leave dialogue to drafting",
          prompt: `Start Step 4: chapter 1 story card only. ${context} ${uncertainty} Read the saved book line, volume/plot context and existing chapter 1 card as applicable. ${premise} ${card} ${question} After approval update the existing chapter 1 card via a proposal and check the result. Do not write prose.`
        },
        {
          number: "05",
          title: "Write chapter 1",
          description: "Use the approved card and chosen voice",
          prompt: `Start Step 5: chapter 1 prose. Use the approved card for “${bookTitle}” (${genre}). Read the selected style anchor and relevant character facts; read the previous ending only if one exists. Treat card dialogue intentions as scene goals, not fixed lines; preserve exact wording only when explicitly required. Continue character voices and natural narration, thoughts, causality and useful imagery. Honor the author's length without sentence, paragraph, dialogue or amplification quotas. ${premise} Deliver prose without an automatic anti-AI rewrite. Check continuity and actual errors before presenting the writing proposal; report its real save status.`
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
        description: "从已有想法或零灵感出发，找到故事方向",
        prompt: `开启第1步，只定故事框架。${context}${premise}用白话帮作者确定想写什么、给谁看。若作者不知道或没灵感，给至多3个贴合题材、彼此真正不同的具体起点并说明取舍；允许选择、组合、修改或拒绝，不让新手对着空白硬想。不要求每个故事都有稀缺物、倒计时、敌人或金手指。${longPlan}本步先在对话中给轻量方向，不铺全书细纲。${question}不生成人物档案、章卡或正文；第1步暂不写文件，前三步确认结果留到第3步统一归档。`
      },
      {
        number: "02",
        title: "定核心人设",
        description: "交代欲望、关系与出场理由",
        prompt: `开启第2步，只定核心人设。${context}${uncertainty}承接已确认框架，只设计开篇需要的人物，交代身份处境、欲望、关系、知情范围及出场理由；人数服从故事，不凑固定名额。说话习惯作为人物事实说明，不预写台词。${premise}${question}暂不落盘，等第3步统一归档；不写开篇大纲、章卡或正文。`
      },
      {
        number: "03",
        title: "定黄金三章并落盘",
        description:
          workspaceType === "long"
            ? "确认开篇，并归档主线、卷与人物"
            : "确认开篇，并归档人物与剧情",
        prompt: `开启第3步，定开篇三章并原生归档。${context}${uncertainty}先在对话中说明第1–3章分别发生什么、谁的选择导致什么变化、留下什么待解决问题。按故事组织因果，不强制五拍、百分比或半秒断章。${premise}${longPlan}${question}${save}本步不写正文。`
      },
      {
        number: "04",
        title: "拆第1章章卡",
        description: "只交代故事，台词留给正文发挥",
        prompt: `开启第4步，只拆第1章故事章卡。${context}${uncertainty}按适用范围读取已保存的全书主线、本卷与剧情点及已有第1章章卡。${premise}${card}${question}确认后经提案更新已有第1章章卡，核对保存结果。不写正文。`
      },
      {
        number: "05",
        title: "写第1章正文",
        description: "承接作者文风，自然写出人物与对白",
        prompt: `开始《${bookTitle}》（${genre}）第5步：按已确认的第1章章卡写正文。读取作者选定的文风锚点和必要人物事实；有前章时才读前章结尾。章卡里的对白意图是场景任务，不是必须照抄的台词；仅明确指定须保留的原句照用。保留人物口吻、自然叙述、心理、因果说明和有效修辞，具体动作与对白按场景需要发挥。篇幅遵守作者要求，不按句长段长、对白或情绪放大比例凑字。${premise}只交本章正文，不自动追加去AI味重写。交稿前修正明确的设定、人物与因果错误，经正文提案保存并说明真实状态。`
      }
    ]
  };
}

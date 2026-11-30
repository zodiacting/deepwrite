import { getActiveLocale } from "../i18n";

export type WebnovelStarterStep = {
  number: string;
  title: string;
  description: string;
  prompt: string;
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

export function webnovelStarterGuide(
  bookTitle: string,
  genre: string
): WebnovelStarterGuide {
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
            "Chat through your ideas or let the team pitch, then lock the opening arc",
          prompt: `Start pitching “${bookTitle}” (${genre}). In your first reply, only ask concise questions to align with me—do not generate full pitch options, an outline, or prose yet. Ask whether I already have specific ideas I want to include (such as protagonist identity/contrast, special advantage or core premise, romance/payoff preferences, or tropes to avoid), and explicitly let me know that if I want a full blind roll, I can simply reply "leave it all to the team". Once I share my settings—or confirm to leave it all to the team—propose 3 distinct hook directions (using 01 if team mode is active), compare their reader promise, protagonist contrast, and special advantage, and recommend one; after I pick a direction, build a golden-three-chapters outline tailored to this title and genre with each chapter's hook, conflict, turn, and ending pull. Do not draft prose yet.`
        },
        {
          number: "02",
          title: "Plan chapter 1 in five beats",
          description:
            "One core conflict, with at least 40% build-up before the turn",
          prompt: `Using the approved direction for “${bookTitle}” (${genre}), create a five-beat chapter card for chapter 1 (using 02 if team mode is active). Enforce no more than one core conflict, keep at least 40% of the chapter for setup and pressure before payoff, and specify the emotional curve, evidence, scene turns, crowd or antagonist reaction, and final hook. Do not write prose.`
        },
        {
          number: "03",
          title: "Write chapter 1 (automatic review and polish)",
          description:
            "Follow the built-in pacing card, then review and polish",
          prompt: `Using the approved chapter 1 card and any loaded exemplar rhythm card for “${bookTitle}” (${genre}), write the complete chapter 1 prose (using 03 if team mode is active). Before presenting the final proposal: if webnovel team mode is active, automatically invoke 04 to review reader retention, the P0 emotional ECG, AI cliches, conflict cap, build-up, and reaction echo, and if 04 finds any P0 issue, hand its list back to 03 for one targeted polish round; if in single-agent mode, run the same 6 P0 and anti-AI checks yourself and complete one polish pass before delivering.`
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
        description: "先聊你的设定或直接抽卡，再锁定卖点与前三章骨架",
        prompt: `请以「${bookTitle}」（${genre}）为题开启立项。第一轮请先与我简短交流确认需求，先不要直接展开完整卖点方案、大纲或写正文：先询问我是否已有自己想写的设定（例如主角人设与反差、金手指或核心脑洞、感情线/爽点偏好、想避开的雷点等），并明确告诉我，如果暂时没有想法或想完全抽卡，只需回复“全权交给团队”或“直接抽卡”即可全权交由团队发挥。等我补充设定或确认“全权交给团队/抽卡”后，再结合我的设定（或自主构思）提出 3 个差异化卖点方向（若当前处于团队模式请由 01 主导），比较读者承诺、主角反差和金手指并推荐一个；待我确认方向后，再按本书书名与题材定制黄金三章大纲，写明每章钩子、冲突、转折与章末追读点。立项阶段先不要写正文。`
      },
      {
        number: "02",
        title: "拆第 1 章五拍章纲",
        description: "锁死单章 ≤1 个核心冲突与先压后扬情绪曲线",
        prompt: `基于「${bookTitle}」（${genre}）已确认的卖点，制定第 1 章五拍章卡（若当前处于团队模式请由 02 主导）。严格限制为 1 个核心冲突，至少 40% 篇幅用于铺垫和加压后再兑现；逐拍标明情绪曲线、证据、场景转折、人群或反派反应和章末钩子。不要写正文。`
      },
      {
        number: "03",
        title: "写第 1 章正文（自动审修润色）",
        description: "按内置爆款节奏卡写稿，自动过追读审稿并润色",
        prompt: `依据「${bookTitle}」（${genre}）已确认的第 1 章章卡与已加载的题材节奏参考卡，写出完整第 1 章正文（若处于团队模式由 03 主笔）。交付最终提案前：若当前处于网文编辑室团队模式，必须自动调用 04 审查追读留存、P0 情绪心电图、AI 套话、单章冲突上限、蓄力铺垫与反应回声，若 04 发现任何 P0，必须交回 03 定向润色一轮后再交付；若为单主创模式，则先按同样 6 条 P0 红线与去 AI 味清单自检并完成一轮润色后再交最终稿。`
      }
    ]
  };
}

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
        "Built-in genre pacing suites enabled · Automatic reader review and polish after drafting",
      switchModels: "Switch dual models",
      dismissSteps: "Hide starter steps",
      steps: [
        {
          number: "01",
          title: "Set the hook and golden-three outline",
          description:
            "Chat through your ideas or let the team pitch, then lock the opening arc",
          prompt: `Start pitching “${bookTitle}” (${genre}). Read AGENTS.md first to honor the book's track preset and style anchor. In your first reply, only ask concise questions to align with me—do not generate full pitch options, an outline, or prose yet. Ask whether I already have specific ideas I want to include (such as protagonist identity/contrast, special advantage or core premise, preferred opening engine—e.g. craft/survival-ledger progression, brainhole light comedy, mystery/steady growth, high-tension romance, or fast confrontation—romance/payoff preferences, or tropes to avoid), and explicitly let me know that if I want a full blind roll, I can simply reply "leave it all to the team". Once I share my settings—or confirm to leave it all to the team—propose 3 distinct hook directions matched to this genre without forcing mechanical early deathmatches (using 01 if team mode is active), lock the rhythm tier (A/B/C) and opening engine, compare their reader promise, protagonist contrast, and special advantage (kept minimalist in one sentence: 1 clear trigger + 1 intuitive effect + 1 simple limit/boundary, no multi-tier color panels or 3 multi-party intel dumps), and recommend one; after I pick a direction, build a golden-three-chapters outline tailored to this title and genre with each chapter's 60-char hook, 25/75 event-vs-amplification focus, progression/conflict turn, and half-beat ending pull, keeping the opening 3 chapters to 3–5 core cast total (chapter 1 opening ~1,000 characters at 2–3, max 4) with clear situation and relationship anchoring and zero unforeshadowed drop-in characters. Do not draft prose yet.`
        },
        {
          number: "02",
          title: "Plan chapter 1 in five beats",
          description:
            "Genre-fit core goal, tight info budget, and flexible beat pacing",
          prompt: `Using the approved direction and AGENTS.md track preset for “${bookTitle}” (${genre}), create a five-beat chapter card with a 25/75 capacity budget for chapter 1 (using 02 if team mode is active). Enforce at most 1 core conflict or progression goal (<=35% plot skeleton, >=65% genre-fit amplification—such as hands-on crafting & survival ledgers, premise-irony banter, clue deduction, micro-sensory push-pull, or on-scene reactions, never forcing illogical filler fights—plus an explicit 1-sentence cut list for filler transit) and a tight information budget: 1 main scene (at most 1 natural transition), at most 1–2 actionable new clues, props, or gains that pay off in this chapter, and no unused future names or distant buyers. Keep the opening ~1,000 characters to 2–3 named cast (max 4), open with a sharp ~60-char hook then naturally ground the protagonist's situation and each character's relationship/reason for being there in short paragraphs (zero drop-in cast), and keep the special advantage to 1 trigger + 1 effect + 1 limit. Treat the five beats as a flexible pacing reference (conflict-payoff chapters usually devote ~40%–50% to setup and pressure before payoff, while craft/ledger and light-comedy chapters focus on hands-on problem-solving and tangible reward feedback, with genre and loaded exemplar rhythm taking priority over rigid quotas); ban pre-spoiling the trump card/villain secret before buildup, last-200-char scene teleportation, and payoff inflation that invalidates the chapter's deadline. Do not write prose.`
        },
        {
          number: "03",
          title: "Write chapter 1 (automatic review and polish)",
          description: "Follow the genre pacing card, then review and polish",
          prompt: `Using the approved chapter 1 card, AGENTS.md style/track anchors, and any loaded exemplar rhythm card for “${bookTitle}” (${genre}), write the complete chapter 1 prose (using 03 if team mode is active) with vertical-screen geometry: target ~2,050–2,500 Chinese characters, put a blank line between every paragraph, keep paragraphs crisp (zero >=100-char blocks in chapter 1, no 3 consecutive >=50-char wall paragraphs), ground situation and relationships cleanly, keep opening cast within 2–3 (max 4), obey single-scene POV (no mid-scene head-hopping; amplify genre-fit tactile details or visible on-scene micro-reactions without forcing genre-mismatched fights), and let genre/exemplar rhythm override generic templates. Before presenting the final proposal: if webnovel team mode is active, automatically invoke 04 to review measured prose geometry, reader retention, flexible emotional ECG & genre-fit rhythm, opening cast & information budget, situation/relationship grounding, minimalist special advantage, no forced filler fights, no pre-spoiled trump card, no last-200-char scene teleportation or payoff inflation, single-scene POV, and AI cliches, and if 04 finds any P0 issue, route structural overload to 02 to split/rebudget first or hand prose/wall/amplification issues back to 03 for one targeted polish round; if in single-agent mode, run the same P0, geometry, and anti-AI checks yourself and complete one polish pass before delivering.`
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
        description: "先聊你的设定或直接抽卡，再锁定题材开篇引擎与前三章骨架",
        prompt: `请以「${bookTitle}」（${genre}）为题开启立项，先读取本书 AGENTS.md 中的赛道预设与文风锚点。第一轮请先与我简短交流确认需求，先不要直接展开完整卖点方案、大纲或写正文：先询问我是否已有自己想写的设定（例如主角人设与反差、金手指或核心脑洞、偏好的开篇节奏引擎——如手艺经营算账发育、脑洞反差轻喜、悬念苟道探秘、强冲突快爽或高张力感情拉扯、以及想避开的雷点等），并明确告诉我，如果暂时没有想法或想完全抽卡，只需回复“全权交给团队”或“直接抽卡”即可全权交由团队发挥。等我补充设定或确认“全权交给团队/抽卡”后，再结合我的设定（或自主构思）提出 3 个差异化卖点方向（贴合本题材定位，若当前处于团队模式请由 01 主导，严禁违背经营/种田/苟道/轻喜题材一刀切硬塞开局死斗），标明推荐节奏档位（A/B/C）与开篇驱动引擎，比较读者承诺、主角反差和极简金手指（一句话说清“1 个明确触发条件 + 1 个直观效果 + 1 个简单限制/边界”，禁止多层彩色面板或一次倾倒 3 条多方情报链）并推荐一个；待我确认方向后，再按本书书名与题材定制黄金三章大纲，写明每章 60 字贴脸钩子、25/75 容量重点、推进/冲突转折与章末半秒追读点，前三章核心人物控制在 3–5 人（第 1 章前约千字 2–3 人、至多 4 人），交代清楚主角处境与人物关系，禁止无铺垫空降人物。立项阶段先不要写正文。`
      },
      {
        number: "02",
        title: "拆第 1 章五拍章纲",
        description: "锁死单章 ≤1 个核心目标/冲突与信息预算，贴合题材弹性推进",
        prompt: `基于「${bookTitle}」（${genre}）已确认的卖点与 AGENTS.md 赛道预设，制定第 1 章五拍章卡与 25/75 容量预算表（若当前处于团队模式请由 02 主导）。严格限制为 1 个核心冲突或核心推进目标并严控单章信息预算：主线步点占 ≤35%、重仓放大区占 ≥65%（按本书题材指定手艺工序与生存账本、脑洞反差吐槽、物证推理、同场反应特写或微表情拉扯，严禁违背题材强塞无脑打斗，并列出 1 句跳过的硬省略清单），以 1 个主场景为主（至多 1 次自然转场）、至多 1–2 个本章落地的新线索、产出或道具，不提前堆砌后续人名或远期买家；前约 1,000 字具名人物控制在 2–3 人（至多 4 人），前 60 字贴脸入局后用碎段自然锚定主角处境与每位出场人物的关系及在场理由，禁止空降人物，金手指保持“1 触发 + 1 效果 + 1 限制”。五拍作弹性节奏参考（冲突兑现章通常留出约 40%–50% 篇幅铺垫与加压，经营发育与脑洞轻喜章则聚焦实操突破与算账正反馈，题材与已加载节奏参考卡优先，不机械硬卡字数配比）；严禁先剧透底牌或反派秘密再假装蓄压，严禁最后约 200 字突然跨场景跳场硬凑钩子，严禁回报膨胀否定本章时限，章末半秒断章。不要写正文。`
      },
      {
        number: "03",
        title: "写第 1 章正文（自动审修润色）",
        description: "按内置题材节奏卡写稿，自动过追读审稿并润色",
        prompt: `依据「${bookTitle}」（${genre}）已确认的第 1 章章卡、AGENTS.md 赛道/文风锚点与已加载的题材节奏参考卡，写出完整第 1 章正文（若处于团队模式由 03 主笔）。严守手机竖屏几何（日常 2050–2500 字、每段之间空一行、第 1 章严禁 ≥100 字大段、禁连续 3 段 ≥50 字文字墙），用碎段自然锚定处境与人物关系，开篇千字具名人物控制在 2–3 人（至多 4 人），严守同一场景不跳入他人内心的 POV 边界并写透贴合题材的实操质感或同场反应特写（严禁强塞违背题材的无逻辑死斗），题材与标杆节奏优先于通用套路。交付最终提案前：若当前处于网文编辑室团队模式，必须自动调用 04 核查程序实测排版几何、追读留存、弹性情绪节奏与题材契合度、是否强塞违和打斗、开篇人物与信息预算、处境关系锚定、极简金手指、是否先剧透底牌、是否末段约 200 字突然跳场或回报膨胀、单一场景 POV 与 AI 套话，若 04 发现任何 P0（属事件超载先退 02 拆章重排预算，属文字墙/放大干瘪/AI 套话必须交回 03 定向润色一轮）后再交付；若为单主创模式，则先按同样 P0 几何红线与去 AI 味清单自检并完成一轮润色后再交最终稿。`
      }
    ]
  };
}

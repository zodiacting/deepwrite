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
        "5-step setup · Save together after alignment · Auto review after drafting",
      switchModels: "Switch dual models",
      dismissSteps: "Hide steps",
      steps: [
        {
          number: "01",
          title: "Story frame",
          description: "Pick hook, premise & engine via choices",
          prompt: `Start Step 1 (Story frame only) for “${bookTitle}” (${genre}). Read the selected genre suite, target readership and channel (men’s or women’s fiction), pacing preset, and style anchor in the book’s AGENTS.md. Work in concise, step-by-step turns and use ask_user_question choice cards for decisions whenever possible (at most 3 focused questions per card; if you offer a "Need tweaks" option, note that I can also type specific edits directly in the custom input box below, and if I pick "Need tweaks", immediately follow up with another ask_user_question card listing concrete dimensions to adjust). In your first reply, do NOT generate full pitch options, character sheets, an outline, or prose, and do NOT write any files yet. Instead, call ask_user_question to confirm: (1) target readership and channel (men's or women's fiction), (2) whether to leave it all to the team ("leave it all to the team" / blind roll) or use my own premise (remind me in the question text that I can enter my core idea directly in the custom input box below), and (3) preferred opening engine (craft/survival-ledger progression, brainhole light comedy, mystery/steady growth, high-tension romance, or fast confrontation). Once I answer, propose only 3 concise, distinct story-frame directions (using 01 if team mode is active), each kept to 4–5 short lines: rhythm tier (A/B/C) & opening engine, reader promise, one-sentence protagonist contrast, and minimalist special advantage (1 clear trigger + 1 intuitive effect + 1 simple limit/boundary, no multi-tier color panels or 3 multi-party intel dumps), without forcing mechanical early deathmatches. Do NOT write character sheets, golden-three outlines, chapter cards, prose, or save files in Step 1. End by calling ask_user_question so I can pick a frame, request a fresh batch, or choose "Need tweaks" (noting I can also type tweaks directly below; if I pick "Need tweaks", immediately pop a follow-up choice card asking which part to adjust).`
        },
        {
          number: "02",
          title: "Core cast",
          description: "Lock 3–5 cast & relationships first",
          prompt: `Start Step 2 (Core cast only) for “${bookTitle}” (${genre}) based on the story frame we just confirmed and the AGENTS.md genre suite, readership, pacing preset, and style anchor (using 01 if team mode is active). Focus strictly on designing the 3–5 core characters for the opening three chapters (with chapter 1 opening ~1,000 characters kept to 2–3 named cast, max 4, and zero unforeshadowed drop-in characters). For each core character, give only a concise profile: identity/situation, core desire & contrast, relationship & reason for being in chapter 1, and dramatic function. Keep the reply compact and scannable. Do NOT write the golden-three outline, chapter 1 card, or prose, and do NOT save files yet—we will save the frame, cast, and opening outline together after Step 3. End by calling ask_user_question so I can confirm the cast and move to Step 3, request a fresh cast set, or pick "Need tweaks" (noting I can also type character edits directly in the custom input box below; if I pick "Need tweaks", immediately follow up with an ask_user_question card listing which character or trait to adjust).`
        },
        {
          number: "03",
          title: "3-ch outline & save",
          description: "Approve opening arc, then save together",
          prompt: `Start Step 3 (Golden-three outline & batch save) for “${bookTitle}” (${genre}) based on our confirmed story frame and core cast, plus the AGENTS.md genre suite, readership, pacing preset, and style anchor (using 01 if team mode is active). First, present a concise golden-three-chapters outline in chat (do NOT save files before I approve): for each of chapters 1–3, state the ~60-char opening hook, 25/75 event-vs-amplification focus, progression/conflict turn, and half-beat ending pull, keeping the opening cast to the confirmed 3–5 core cast (chapter 1 ~1,000 chars at 2–3, max 4) and the special advantage to 1 trigger + 1 effect + 1 limit. Then call ask_user_question so I can approve and batch-save all three, rework the golden-three arc, or pick "Need tweaks" (noting I can also type specific edits directly in the custom input box below; if I pick "Need tweaks", immediately pop a follow-up choice card asking which chapter or earlier step to revise). Only AFTER I explicitly approve via the choice card or reply, batch-save the confirmed story frame, core cast, and golden-three outline into the book's workspace files (in team mode, use output_kind: "landing" with explicit sections for structured cards and submit via proposals). Do NOT write chapter 1 card or prose in Step 3.`
        },
        {
          number: "04",
          title: "Ch.1 beat card",
          description: "Set 1 goal, 25/75 budget & beats",
          prompt: `Start Step 4 (Chapter 1 five-beat card) for “${bookTitle}” (${genre}) using the approved and saved frame, cast, golden-three outline, and the AGENTS.md genre suite, readership, pacing preset, and style anchor (using 02 if team mode is active). State the payoff this card delivers for the chosen readership and channel (men's or women's fiction) and the visible progress that delivers it. Enforce at most 1 core conflict or progression goal (<=35% plot skeleton, >=65% genre-fit amplification—such as hands-on crafting & survival ledgers, premise-irony banter, clue deduction, micro-sensory push-pull, or on-scene reactions, never forcing illogical filler fights—plus an explicit 1-sentence cut list for filler transit) and a tight information budget: 1 main scene (at most 1 natural transition), at most 1–2 actionable new clues, props, or gains that pay off in this chapter, and no unused future names or distant buyers. Keep the opening ~1,000 characters to 2–3 named cast (max 4), open with a sharp ~60-char hook then naturally ground the protagonist's situation and each character's relationship/reason for being there in short paragraphs (zero drop-in cast), and keep the special advantage to 1 trigger + 1 effect + 1 limit. Treat the five beats as a flexible pacing reference (conflict-payoff chapters usually devote ~40%–50% to setup and pressure before payoff, while craft/ledger and light-comedy chapters focus on hands-on problem-solving and tangible reward feedback, with genre and loaded exemplar rhythm taking priority over rigid quotas); ban pre-spoiling the trump card/villain secret before buildup, last-200-char scene teleportation, and payoff inflation that invalidates the chapter's deadline. Present the chapter 1 card concisely and call ask_user_question so I can confirm and save the card, regenerate beats, or pick "Need tweaks" (noting I can also enter specific edits directly below; if I pick "Need tweaks", immediately pop a follow-up choice card asking which beat or aspect to adjust). Do not write prose.`
        },
        {
          number: "05",
          title: "Write chapter 1",
          description: "Draft by pacing card with auto polish",
          prompt: `Start Step 5 (Chapter 1 prose) for “${bookTitle}” (${genre}) using the approved chapter 1 card, the AGENTS.md genre suite, readership, pacing preset, and style anchor, and any loaded exemplar rhythm card. Write the complete chapter 1 prose (if team mode is active and the chapter 1 card is already approved, skip 02 and go straight to 03) in effortless, plain-spoken web-novel voice (close to the protagonist's grounded inner thoughts and natural dialogue, zero overwrought literary/pseudo-archaic polish like 'lowered his eyelids' or 'dark golden luster', zero anachronistic gaming jargon, and zero dry technical-manual paragraphs) with vertical-screen geometry: follow the book’s preset length range, or target ~2,050–2,500 Chinese characters if unspecified (1,900–2,750 is valid without trimming), put a blank line between every paragraph, keep paragraphs crisp (10–35 chars core, zero >=100-char blocks in chapter 1, no 3 consecutive >=50-char wall paragraphs), ground situation and relationships cleanly, keep opening cast within 2–3 (max 4), obey single-scene POV (no mid-scene head-hopping; amplify genre-fit details or visible on-scene micro-reactions without forcing genre-mismatched fights), and let genre/exemplar rhythm override generic templates. Before presenting the final proposal: if webnovel team mode is active, automatically invoke 04 (chain 03 -> 04 via depends_on in one spawn_subagent call when ready) to review measured prose geometry, reader retention, flexible emotional ECG & genre-fit rhythm, opening cast & information budget, situation/relationship grounding, minimalist special advantage, no forced filler fights, no pre-spoiled trump card, no last-200-char scene teleportation or payoff inflation, single-scene POV, and AI cliches / overwrought literary polish; if 04 finds any P0 issue, route structural overload to 02 to split/rebudget first or hand prose/wall/overwrought-polish/amplification issues back to 03 for one targeted polish round and then deliver directly without a second trim or re-review; if in single-agent mode, run the same P0, geometry, and anti-AI checks yourself and complete one polish pass before delivering.`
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
        description: "选项对齐频道与开篇引擎，先定卖点与金手指",
        prompt: `请为「${bookTitle}」（${genre}）开启第 1 步（只定故事框架），先核对本书 AGENTS.md 中已选的题材套件、受众频道（男频/女频）、赛道预设与文风锚点。全程坚持“一步一确认、克制篇幅、多用 ask_user_question 选项卡片（每卡至多 3 个聚焦问题；若提供‘需要微调’选项，须在说明或题干中提醒我也可直接点下方自定义输入一步写明修改意见，且我一旦点了‘需要微调’，立即再弹后续选项卡片追问具体要调哪一块）”。第一轮先不要生成完整卖点方案、人设卡、黄金三章大纲或正文，也不要落盘任何文件；直接调用 ask_user_question 选项卡片向我确认：（1）本书受众频道（男频/女频）；（2）是否“全权交给团队”/“直接抽卡”出方向，并在题干中提示我若已有设定可直接点下方自定义输入框填写核心想法；（3）偏好的开篇节奏引擎（实操积累、反差轻喜、悬念长线、强冲突快爽或高张力感情拉扯）。待我选完后，再结合我的回答（若处于团队模式请由 01 主导）仅提出 3 个精炼的差异化故事框架方向（每个方向控制在 4–5 行内：推荐节奏档位 A/B/C 与开篇驱动引擎、读者承诺、主角反差一句话、极简金手指一句话“1 个明确触发条件 + 1 个直观效果 + 1 个简单限制/边界”，禁止多层彩色面板或一次倾倒 3 条多方情报链，开局冲突强度服从已选推进引擎）。本步严禁展开完整人设、黄金三章大纲、章卡或正文，也不要落盘；给完 3 个框架方向后调用 ask_user_question 让我选定方向、换一批或选“需要微调”（同时提示也可在下方自定义输入直接说明修改点；若选“需要微调”，立刻再弹后续选项卡片列出可调维度）。`
      },
      {
        number: "02",
        title: "定核心人设",
        description: "基于已定框架敲定 3–5 名核心人物与关系",
        prompt: `请为「${bookTitle}」（${genre}）开启第 2 步（只定核心人设），承接我们刚确认的故事框架以及本书 AGENTS.md 中已选的题材套件、受众频道、赛道预设与文风锚点（若当前处于团队模式请由 01 主导）。本步只聚焦敲定前三章出场的 3–5 名核心人物（其中第 1 章前约千字在场具名人物控制在 2–3 人、至多 4 人，禁止无铺垫空降人物）：每位人物用简洁条目写清身份处境、核心欲望与反差、与主角的关系及第 1 章在场理由、在故事中的功能位，控制篇幅便于一眼审阅。本步不要写黄金三章大纲、不要拆第 1 章章卡、不要写正文，也暂不落盘文件（等第 3 步聊完后统一归档落盘）。给完核心人设后，调用 ask_user_question 选项卡片让我选择“人设定稿，进入第 3 步黄金三章”、“换一批核心人设”或“需要微调”（提示我也可直接点下方自定义输入写明修改点；若选“需要微调”，立刻再弹后续选项卡片追问要调整哪位人物或关系）。`
      },
      {
        number: "03",
        title: "定黄金三章并落盘",
        description: "敲定前三章骨架，确认后统一归档落盘",
        prompt: `请为「${bookTitle}」（${genre}）开启第 3 步（定黄金三章骨架并统一落盘），承接已确认的故事框架、核心人设以及本书 AGENTS.md 中已选的题材套件、受众频道、赛道预设与文风锚点（若当前处于团队模式请由 01 主导）。先在对话中给出精炼的黄金三章大纲（先不要调用写入工具落盘）：写明第 1–3 章每章的 60 字贴脸钩子、25/75 容量重点、推进/冲突转折与章末半秒追读点，人物严守已确认的 3–5 名核心人物（第 1 章前约千字 2–3 人、至多 4 人），金手指维持“1 触发 + 1 效果 + 1 限制”。给完黄金三章大纲后，调用 ask_user_question 选项卡片让我选择“确认定稿并统一落盘（框架 + 核心人设 + 黄金三章）”、“重新构思前三章走势”或“需要微调”（提示我也可直接点下方自定义输入写明修改点；若选“需要微调”，立刻再弹后续选项卡片追问要改哪一章或回改前两步）。只有在我明确确认定稿后，再将已确认的故事框架（世界观/书线/主设定）、核心人设与黄金三章大纲一次性归档落盘到作品文件（团队模式下建结构化短卡请使用 output_kind: "landing" 显式列出 sections 并通过提案提交）。本步不要拆第 1 章五拍章卡，也不要写正文。`
      },
      {
        number: "04",
        title: "拆第 1 章章卡",
        description: "锁死单章 ≤1 个核心目标与 25/75 预算",
        prompt: `请为「${bookTitle}」（${genre}）开启第 4 步（拆第 1 章五拍章卡），基于已确认落盘的框架、人设、黄金三章大纲以及本书 AGENTS.md 中已选的题材套件、受众频道、赛道预设与文风锚点，制定第 1 章五拍章卡与 25/75 容量预算表（若当前处于团队模式请由 02 主导）。按已确认的男频/女频受众与频道定位写明本章要兑现的读者承诺，并写清对应的可见进展。严格限制为 1 个核心冲突或核心推进目标并严控单章信息预算：主线步点占 ≤35%、重仓放大区占 ≥65%（按本书题材指定手艺工序与生存账本、脑洞反差吐槽、物证推理、同场反应特写或微表情拉扯，严禁违背题材强塞无脑打斗，并列出 1 句跳过的硬省略清单），以 1 个主场景为主（至多 1 次自然转场）、至多 1–2 个本章落地的新线索、产出或道具，不提前堆砌后续人名或远期买家；前约 1,000 字具名人物控制在 2–3 人（至多 4 人），前 60 字贴脸入局后用碎段自然锚定主角处境与每位出场人物的关系及在场理由，禁止空降人物，金手指保持“1 触发 + 1 效果 + 1 限制”。五拍作弹性节奏参考（冲突兑现章通常留出约 40%–50% 篇幅铺垫与加压，积累或轻喜驱动的章节则聚焦实操突破与算账正反馈，题材与已加载节奏参考卡优先，不机械硬卡字数配比）；严禁先剧透底牌或反派秘密再假装蓄压，严禁最后约 200 字突然跨场景跳场硬凑钩子，严禁回报膨胀否定本章时限，章末半秒断章。章卡给完后调用 ask_user_question 让我选择“确认并保存第 1 章章卡”、“重排本章节奏”或“需要微调”（提示我也可直接点下方自定义输入写明修改点；若选“需要微调”，立刻再弹后续选项卡片追问具体调整点）。不要写正文。`
      },
      {
        number: "05",
        title: "写第 1 章正文",
        description: "按题材节奏卡写稿，自动过追读审稿并润色",
        prompt: `请为「${bookTitle}」（${genre}）开启第 5 步（写第 1 章正文），依据已确认的第 1 章章卡、AGENTS.md 题材套件、受众频道、赛道预设和文风锚点，以及已加载的题材节奏参考卡，写出完整第 1 章正文（若处于团队模式且第 1 章章卡已就绪，直接跳过 02 由 03 主笔）。强制执行番茄大白话与去AI味规范（用零门槛平实口语大白话叙事，贴着主角接地气的俗人脑回路算账吐槽，砍掉雕琢修饰，严禁“垂下眼睑”“心头微凛”“纤毫毕现”“暗金冷泽”“阻滞感骤然暴增”等文青精修词、违和游戏术语如“容错率”及连续枯燥说明书段落，也不尬塞网络烂梗）。严守手机竖屏几何（字数按本书赛道预设，未指定时日常目标 2050–2500 字且 1900–2750 字内免删字、每段之间空一行、主力段 10–35 字、第 1 章严禁 ≥100 字大段、禁连续 3 段 ≥50 字文字墙），用碎段自然锚定处境与人物关系，开篇千字具名人物控制在 2–3 人（至多 4 人），严守同一场景不跳入他人内心的 POV 边界并写透贴合题材的实操爽感、鲜活对白或同场反应特写（严禁强塞违背题材的无逻辑死斗），题材与标杆节奏优先于通用套路。交付最终提案前：若当前处于网文编辑室团队模式，必须自动调用 04（就绪时建议在同一次 spawn_subagent 中用 depends_on 串联 03 -> 04）核查程序实测排版几何、追读留存、弹性情绪节奏与题材契合度、是否强塞违和打斗、开篇人物与信息预算、处境关系锚定、极简金手指、是否先剧透底牌、是否末段约 200 字突然跳场或回报膨胀、单一场景 POV 与 AI 套话/文青精修匠气，若 04 发现任何 P0（属事件超载先退 02 拆章重排预算，属文字墙/放大干瘪/AI 套话或文青精修腔交回 03 定向润色一轮）后直接读取全文落盘交付，严禁为百余字微差再派第 2 轮精简或二次送审 04；若为单主创模式，则先按同样 P0 几何红线与去 AI 味清单自检并完成一轮润色后再交最终稿。`
      }
    ]
  };
}

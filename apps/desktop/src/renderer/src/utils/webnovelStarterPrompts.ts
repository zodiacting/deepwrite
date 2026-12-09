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
          description: "Confirm channel, story slots & engine",
          prompt: `Start Step 1 (story frame only) for “${bookTitle}” (${genre}). Read the genre suite, readership/channel, pacing preset, and style anchor in AGENTS.md. First, use ask_user_question to confirm readership channel, at least 2–3 core slots chosen by the author or custom-entered (scarcity, allocation/cost rule, opposition/pressure; no skip), and opening engine. After the answer, propose 3 concise directions, each listing seven slots (scarcity, allocation/cost, opposition, evidence, on-scene carrier, time pressure, relationship tension), distinct on at least 3 slots pairwise, with different short-drama conflict carriers and avoided clichés. Do not create cast, outline, prose, or files. Ask the author to choose or revise a direction.`
        },
        {
          number: "02",
          title: "Core cast",
          description: "Lock 3–5 cast & relationships first",
          prompt: `Start Step 2 (Core cast only) for “${bookTitle}” (${genre}) based on the story frame we just confirmed and the AGENTS.md genre suite, readership, pacing preset, and style anchor. Focus strictly on designing the 3–5 core characters for the opening three chapters (with chapter 1 opening ~1,000 characters kept to 2–3 named cast, max 4, and zero unforeshadowed drop-in characters). For each core character, give only a concise profile: identity/situation, core desire & contrast, relationship & reason for being in chapter 1, and dramatic function. Keep the reply compact and scannable. Do NOT write the golden-three outline, chapter 1 card, or prose, and do NOT save files yet—we will save the frame, cast, and opening outline together after Step 3. End by calling ask_user_question so I can confirm the cast and move to Step 3, request a fresh cast set, or pick "Need tweaks" (noting I can also type character edits directly in the custom input box below; if I pick "Need tweaks", immediately follow up with an ask_user_question card listing which character or trait to adjust).`
        },
        {
          number: "03",
          title: "3-ch outline & save",
          description: "Approve opening arc, then save together",
          prompt: `Start Step 3 (Golden-three outline & batch save) for “${bookTitle}” (${genre}) based on our confirmed story frame and core cast, plus the AGENTS.md genre suite, readership, pacing preset, and style anchor. First, present a concise golden-three-chapters outline in chat (do NOT save files before I approve): for each of chapters 1–3, state the ~60-char opening hook, 25/75 event-vs-amplification focus, progression/conflict turn, and half-beat ending pull; for chapter 1, if there is a romance thread, specify who shares the flirtatious hook, what misunderstanding or transaction shapes it, and which core conflict it serves; otherwise use a conflict hook, keeping the opening cast to the confirmed 3–5 core cast (chapter 1 ~1,000 chars at 2–3, max 4) and the special advantage to 1 trigger + 1 effect + 1 limit. Then call ask_user_question so I can approve and batch-save all three, rework the golden-three arc, or pick "Need tweaks" (noting I can also type specific edits directly in the custom input box below; if I pick "Need tweaks", immediately pop a follow-up choice card asking which chapter or earlier step to revise). Only AFTER approval, batch-save the frame, cast, outline, and seven-slot contract (scarcity, allocation/cost, opposition, evidence, on-scene carrier, time pressure, relationship tension, banned clichés) between <!-- maomao:story-slots:start --> and <!-- maomao:story-slots:end --> in AGENTS.md. If a legacy book lacks this block, backfill it from confirmed facts and ask the author when any slot is unknown. Do NOT write chapter 1 card or prose in Step 3.`
        },
        {
          number: "04",
          title: "Ch.1 beat card",
          description: "Set 1 goal, 25/75 budget & beats",
          prompt: `Start Step 4 (Chapter 1 five-beat card) for “${bookTitle}” (${genre}) using the approved and saved frame, cast, golden-three outline, and the AGENTS.md genre suite, readership, pacing preset, and style anchor. State the payoff this card delivers for the chosen readership and channel (men's or women's fiction) and the visible progress that delivers it. Enforce at most 1 core conflict or progression goal (<=35% plot skeleton, >=65% genre-fit amplification—such as hands-on crafting & survival ledgers, premise-irony banter, clue deduction, on-scene reactions, or a specific action/line that changes the situation (max 2 characters), never forcing illogical filler fights—plus an explicit 1-sentence cut list for filler transit) and a tight information budget: 1 main scene (at most 1 natural transition), at most 1–2 actionable new clues, props, or gains that pay off in this chapter, and no unused future names or distant buyers. Keep the opening ~1,000 characters to 2–3 named cast (max 4), open with a sharp ~60-char hook then naturally ground the protagonist's situation and each character's relationship/reason for being there in short paragraphs (zero drop-in cast), and keep the special advantage to 1 trigger + 1 effect + 1 limit. Cite the persisted story-slots contract, name this chapter’s conflict carrier and hook formula ID, and do not repeat either loop or formula in consecutive chapters. Place four required fields near the top of the card: S4 contrast point (who acts or speaks against their identity/appearance), S13 emotional rise/fall and its information-gap misunderstanding, S22 foreshadow (the concrete earlier object or line advanced/resolved, or “none”), and S17 ending landing (the final action or line). Treat the five beats as a flexible pacing reference (conflict-payoff chapters usually devote ~40%–50% to setup and pressure before payoff, while craft/ledger and light-comedy chapters focus on hands-on problem-solving and tangible reward feedback, with genre and loaded exemplar rhythm taking priority over rigid quotas); ban pre-spoiling the trump card/villain secret before buildup, last-200-char scene teleportation, and payoff inflation that invalidates the chapter's deadline. Present the chapter 1 card concisely and call ask_user_question so I can confirm and save the card, regenerate beats, or pick “Need tweaks” (noting I can also enter specific edits directly below; if I pick “Need tweaks”, immediately pop a follow-up choice card asking which beat or aspect to adjust). Do not write prose.`
        },
        {
          number: "05",
          title: "Write chapter 1",
          description: "Draft by pacing card with auto polish",
          prompt: `Start Step 5 (Chapter 1 prose) for “${bookTitle}” (${genre}) using the approved chapter 1 card, the AGENTS.md genre suite, readership, pacing preset, and style anchor, and any loaded exemplar rhythm card. Write the complete chapter 1 prose in plain-spoken web-novel voice. Follow the writing card; the delivery receipt checks the prose. Use vertical-screen geometry: follow the book’s preset length range, or target ~2,050–2,500 Chinese characters if unspecified (1,900–2,750 is valid without trimming), put a blank line between every paragraph, keep paragraphs crisp (10–35 chars core, zero >=100-char blocks in chapter 1, no 3 consecutive >=50-char wall paragraphs), ground situation and relationships cleanly, keep opening cast within 2–3 (max 4), end on a paragraph of at most 45 characters, and obey single-scene POV (no mid-scene head-hopping; amplify genre-fit details or visible actions or dialogue that change the situation (at most two people) without forcing genre-mismatched fights), and let genre/exemplar rhythm override generic templates. Before presenting the final proposal, check the measured prose geometry, reader retention, flexible emotional rhythm and genre fit, opening cast and information budget, situation and relationship grounding, minimalist special advantage, absence of forced filler fights or a pre-spoiled trump card, the final 200 characters' scene continuity, single-scene POV, and AI clichés or overwrought polish. Fix any P0 issue, make one targeted polish pass, then deliver without a second trim.`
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
        prompt: `请为「${bookTitle}」（${genre}）开启第1步。先读 AGENTS.md 的题材套件、受众频道、赛道预设与文风锚点。首轮用 ask_user_question 确认男/女频、至少2–3个核心槽位（作者选择或自填）（稀缺物、分配/成本规则、主要压力源，不可跳过）及开篇引擎。收到回答后提出3个精炼方向，逐一列出七槽位（稀缺物、分配/成本、对立面、证据、现场冲突载体、时间压力、关系张力），方向至少三槽位两两不同、现场载体各异并列出避开俗套。不得生成角色、细纲、正文或文件。最后请作者选择或修改方向。`
      },
      {
        number: "02",
        title: "定核心人设",
        description: "基于已定框架敲定 3–5 名核心人物与关系",
        prompt: `请为「${bookTitle}」（${genre}）开启第 2 步（只定核心人设），承接我们刚确认的故事框架以及本书 AGENTS.md 中已选的题材套件、受众频道、赛道预设与文风锚点。本步只聚焦敲定前三章出场的 3–5 名核心人物（其中第 1 章前约千字在场具名人物控制在 2–3 人、至多 4 人，禁止无铺垫空降人物）：每位人物用简洁条目写清身份处境、核心欲望与反差、与主角的关系及第 1 章在场理由、在故事中的功能位，控制篇幅便于一眼审阅。本步不要写黄金三章大纲、不要拆第 1 章章卡、不要写正文，也暂不落盘文件（等第 3 步聊完后统一归档落盘）。给完核心人设后，调用 ask_user_question 选项卡片让我选择“人设定稿，进入第 3 步黄金三章”、“换一批核心人设”或“需要微调”（提示我也可直接点下方自定义输入写明修改点；若选“需要微调”，立刻再弹后续选项卡片追问要调整哪位人物或关系）。`
      },
      {
        number: "03",
        title: "定黄金三章并落盘",
        description: "敲定前三章骨架，确认后统一归档落盘",
        prompt: `请为「${bookTitle}」（${genre}）开启第 3 步（定黄金三章骨架并统一落盘），承接已确认的故事框架、核心人设以及本书 AGENTS.md 中已选的题材套件、受众频道、赛道预设与文风锚点。先在对话中给出精炼的黄金三章大纲（先不要调用写入工具落盘）：写明第 1–3 章每章的 60 字贴脸钩子、25/75 容量重点、推进/冲突转折与章末半秒追读点；第 1 章有感情线时，写明暧昧钩子涉及谁、什么误会或交易、绑定哪条核心冲突；没有感情线则写冲突钩子，人物严守已确认的 3–5 名核心人物（第 1 章前约千字 2–3 人、至多 4 人），金手指维持“1 触发 + 1 效果 + 1 限制”。给完黄金三章大纲后，调用 ask_user_question 选项卡片让我选择“确认定稿并统一落盘（框架 + 核心人设 + 黄金三章）”、“重新构思前三章走势”或“需要微调”（提示我也可直接点下方自定义输入写明修改点；若选“需要微调”，立刻再弹后续选项卡片追问要改哪一章或回改前两步）。只有在我确认后，将框架、人设、黄金三章和七槽位契约（稀缺物、分配/成本、对立、证据、现场载体、时间压力、关系张力、禁用俗套）写入 AGENTS.md 的 <!-- maomao:story-slots:start --> 至 <!-- maomao:story-slots:end --> 标记块。若旧书 AGENTS.md 缺少该块，用已确认事实补写，事实不足先询问作者。本步不要拆第 1 章五拍章卡，也不要写正文。`
      },
      {
        number: "04",
        title: "拆第 1 章章卡",
        description: "锁死单章 ≤1 个核心目标与 25/75 预算",
        prompt: `请为「${bookTitle}」（${genre}）开启第 4 步（拆第 1 章五拍章卡），基于已确认落盘的框架、人设、黄金三章大纲以及本书 AGENTS.md 中已选的题材套件、受众频道、赛道预设与文风锚点，制定第 1 章五拍章卡与 25/75 容量预算表。按已确认的男频/女频受众与频道定位写明本章要兑现的读者承诺，并写清对应的可见进展。引用 AGENTS.md 的“maomao:story-slots”标记块，声明本章冲突载体与钩子公式 ID，连续两章不得重复冲突循环或公式。严格限制为 1 个核心冲突或核心推进目标并严控单章信息预算：主线步点占 ≤35%、重仓放大区占 ≥65%（按本书题材指定手艺工序与生存账本、脑洞反差吐槽、物证推理、改变局面的具体动作或台词（最多 2 人），严禁违背题材强塞无脑打斗，并列出 1 句跳过的硬省略清单），以 1 个主场景为主（至多 1 次自然转场）、至多 1–2 个本章落地的新线索、产出或道具，不提前堆砌后续人名或远期买家；前约 1,000 字具名人物控制在 2–3 人（至多 4 人），前 60 字贴脸入局后用碎段自然锚定主角处境与每位出场人物的关系及在场理由，禁止空降人物，金手指保持“1 触发 + 1 效果 + 1 限制”。章卡前部必填四项：反差点（S4，哪个角色在哪个动作或哪句话上与身份/外表相反）、情绪起落与误会来源（S13，写出起落及信息差）、伏笔（S22，推进或回收的前文具体物件/原话，无则写“无”）、章末落点（S17，最后停在哪个动作或台词）。五拍作弹性节奏参考（冲突兑现章通常留出约 40%–50% 篇幅铺垫与加压，积累或轻喜驱动的章节则聚焦实操突破与算账正反馈，题材与已加载节奏参考卡优先，不机械硬卡字数配比）；严禁先剧透底牌或反派秘密再假装蓄压，严禁最后约 200 字突然跨场景跳场硬凑钩子，严禁回报膨胀否定本章时限，章末半秒断章。章卡给完后调用 ask_user_question 让我选择“确认并保存第 1 章章卡”、“重排本章节奏”或“需要微调”（提示我也可直接点下方自定义输入写明修改点；若选“需要微调”，立刻再弹后续选项卡片追问具体调整点）。不要写正文。`
      },
      {
        number: "05",
        title: "写第 1 章正文",
        description: "按题材节奏卡写稿，自动过追读审稿并润色",
        prompt: `请为「${bookTitle}」（${genre}）开启第 5 步（写第 1 章正文），依据已确认的第 1 章章卡、AGENTS.md 题材套件、受众频道、赛道预设和文风锚点，以及已加载的题材节奏参考卡，写出完整第 1 章正文。强制执行番茄大白话与去AI味规范：按写作版卡写，交稿时机检会查。严守手机竖屏几何（字数按本书赛道预设，未指定时日常目标 2050–2500 字且 1900–2750 字内免删字、每段之间空一行、主力段 10–35 字、第 1 章严禁 ≥100 字大段、禁连续 3 段 ≥50 字文字墙），开头 3 段内交代谁、在哪、出了什么事，开篇千字具名人物控制在 2–3 人（至多 4 人），末段 ≤45 字，严守同一场景不跳入他人内心的 POV 边界并写透贴合题材的实操爽感、鲜活对白或改变局面的具体动作或台词（最多 2 人，严禁强塞违背题材的无逻辑死斗），题材与标杆节奏优先于通用套路。交付最终提案前，按相同的 P0、几何红线与去 AI 味清单核查实测排版几何、追读留存、弹性情绪节奏与题材契合度、开篇人物与信息预算、处境关系锚定、极简金手指、打斗合理性、底牌揭示时机、末段场景连续性、单一场景 POV 与 AI 套话/文青精修匠气。修复 P0 后完成一轮定向润色，再交付。`
      }
    ]
  };
}

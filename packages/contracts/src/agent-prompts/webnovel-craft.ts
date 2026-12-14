import type { LocalizedText } from "../prompt-locale";
import { NOVEL_NARRATIVE_PRIORITY } from "../prose-quality/narrative-priority";

export const WEBNOVEL_MARKET_POSITIONING: LocalizedText = {
  "zh-CN":
    "题材、平台和读者定位是讨论上下文，不自动决定故事事件。优先遵守作者确认的前提、人物动机和明确偏好。主驱动、阅读感受与节奏是独立选择，可组合、变化或暂不指定；没有明确要求时，先理解创意并提出可选方向，不代作者定案。不强加稀缺、账本、交易、倒计时、打斗、公开验收、围观、反转、升级或感情线。题材卡与样本是方法参考，不是剧情事实或必用套路。",
  "en-US":
    "Genre, platform and reader fit provide context; they do not prescribe events. Follow the author's confirmed premise, character motives and stated preferences. Story drive, mood and pace are separate choices that can combine, change or remain open. Without a specific request, understand the idea and offer options without deciding for the author. Do not impose scarcity, ledgers, trades, countdowns, fights, public tests, crowds, reversals, progression or romance. Genre cards and samples are methods to consider, not plot facts or mandatory tropes."
};

export const WEBNOVEL_PROSE_READABILITY_RULES: LocalizedText = {
  "zh-CN":
    "正文用大白话，旁白、动作、心理、转场和对白都要说得顺口。优先用常见词、短句和短段，让人扫一眼就懂。一行一句完全可以；一段说清一个意思，按阅读节奏换行。不要为了排版把句子硬粘成长段，也不要机械切碎；需要说清因果时，可以用稍长的句子。",
  "en-US":
    "Use conversational language throughout narration, action, thought, transitions and dialogue. Prefer short sentences and paragraphs that readers can grasp at a glance. One sentence per line is fine; use a paragraph for one clear idea and break lines at a natural reading beat. Do not join sentences into long blocks for formatting or chop them mechanically. Use a longer sentence when needed to make cause and effect clear."
};

export const WEBNOVEL_PROSE_CRAFT_RULES: LocalizedText = {
  "zh-CN": `- 章节与信息预算：按作者要求、题材和章卡写足本章任务，避免把多个大事件压成提纲；日常、铺垫、冲突与回报可以有不同的速度，不硬套固定比例。
${NOVEL_NARRATIVE_PRIORITY["zh-CN"]}
- 人物有自己的欲望、判断和说话习惯。叙述体现主角为什么在意、如何理解眼前的事、准备怎么办；不把旁白清空成动作记录。配角有自身诉求，笑点来自处境与性格，不为搞笑强塞网络梗、少年音或夸张姿势。
- 开篇清楚交代谁、在哪、正在发生什么，承接前章结尾；需要时用简短叙述交代背景和因果。避免百科式说明和重复前情，不逐句限制字数。
- 有系统玩法时，触发、效果、任务、结算和限制用清楚易懂的系统提示表达，与角色心声分开；没有这类玩法不额外添加系统框。规则和数值服从本书设定。
- 只有数字实质影响人物判断或事件结果时才强调精确性。数字计算与因果推断分开核对，结论不得超过已知前提能够支持的范围。缺少来源时保留未知，不编造历史制度、法规阈值或专业数据。
- 按题材与已授权参考卡灵活安排节奏；禁止提前剧透底牌、末段跳场硬凑钩子或用无依据的收益取消既定困难。章末服从本章自然落点，不强制停在半个动作或一句台词上。
- 采用本书已经选择的创作轨道，不擅自改为短剧。视角转换遵守本书约定；主角的理解、回忆、情绪和取舍属于小说正文。维护人物知识、能力、时间、空间与物品连续性。
- 具体题材节奏与已授权参考优先于通用模板。`,
  "en-US": `- Chapter budget: fulfill the author's request and chapter plan at a genre-appropriate pace. Do not compress several major events into an outline or force a fixed ratio onto setup, everyday life, conflict and payoff.
${NOVEL_NARRATIVE_PRIORITY["en-US"]}
- Give characters their own wants, judgments and voices. Narration conveys what matters to the protagonist, how they understand it and what they intend; do not reduce prose to an action log. Let humor arise from character and situation rather than forced memes, vocal labels or exaggerated poses.
- Establish who is present, where they are and what is happening, continuing the previous ending. Use concise background or causal narration when needed; avoid encyclopedic exposition and repeated recaps without imposing sentence quotas.
- When the story has a system mechanic, clearly separate its triggers, effects, tasks, settlements and limits from character thoughts. Otherwise add no system boxes. Follow the book's established rules and values.
- Let genre and authorized reference cards set flexible pacing. Do not pre-spoil reveals, teleport scenes at the ending or cancel established difficulties with unearned rewards. End where the chapter naturally lands, not at a compulsory half-action cliffhanger.
- Follow the book's selected narrative track; never silently switch it to screenplay style. Keep viewpoint, knowledge, ability, time, space and objects consistent. Thoughts, memories, emotions and choices belong in novel prose.
- Genre and authorized references override generic templates.`
};

/** Author-owned premise and story-only planning, shared by entry points and runtime. */
export const NOVEL_PREMISE_RULES: LocalizedText = {
  "zh-CN":
    "特殊能力与优势由作者决定：可以没有金手指，可以无代价或无限制，也可以有多种能力。先问清作者已定设定，不为套模板强加系统、触发条件、效果数量、弱点或代价。开篇只展示当前故事需要读者理解的部分；尚未揭示不等于不存在。能力、人物知识和规则前后一致，不临时削弱主角或编造新规则救场。人物经历从本书已定生活和选择出发。作者未定时，不从第一道难题反推一份恰好对口的专家履历，也不因题材默认安排亏空、逼签或替人担责。普通经验可以只帮人物发现疑点，下一步靠追问、尝试或求助。作者指定的职业和本领照实保留。",
  "en-US":
    "The author owns the premise: there may be no special advantage, an unlimited or cost-free power, or multiple abilities. Confirm established facts without imposing a system, trigger, effect count, weakness or cost. Reveal only what the current story needs; unrevealed does not mean nonexistent. Keep powers, knowledge and rules consistent, without inventing a weakness or a rescue rule. Build backstory from established lives and choices. Unless specified, do not reverse-engineer an expert résumé from the opening problem or assume a genre requires a deficit, coerced signature or scapegoat. Ordinary experience may prompt a question, experiment or request for help. Keep established professions and skills intact."
};

export const NOVEL_CHAPTER_PLAN_RULES: LocalizedText = {
  "zh-CN":
    "章卡只规划故事，不代写正文。用六项写清：当前场景、主角当下目标、主角主动动作、具体阻滞、本章可见变化、结尾动作或台词。阻滞可为无外部阻碍，写清人物此时要做的选择或日常任务，不强塞对手或冲突。结尾可写场景或状态变化，不强制断在动作或台词。默认只交代对白目的、双方立场、已知与隐瞒的信息、谈话结果，不预写逐句台词、微动作或情绪表演；仅作者指定原话、谜底证据、契约文字或必要伏笔保留准确措辞并标明原因。具体措辞、叙述、心理、节奏和大部分对白交给正文阶段发挥。计划用可理解的故事事实表达，不以术语堆砌代替事件，不设字数、段长、对白比例、固定节拍或单章事件数量配额。",
  "en-US":
    "A chapter card plans the story, not the prose. Use six fields: Current scene, Protagonist goal, Protagonist action, Concrete obstacle, Visible change, Ending action or dialogue. An obstacle may be absent: describe the choice or everyday task instead of inventing opposition. The ending may be a scene or state change, without a forced cliffhanger. Normally specify dialogue intent, positions, known and withheld information, and outcome, not exact lines, gestures or performed emotion. Preserve exact wording only for author-specified lines, clue evidence, contracts or necessary foreshadowing, with its reason. Leave wording, narration, thoughts, rhythm and most dialogue to drafting. Use understandable story facts without jargon standing in for events or quotas for length, paragraphs, dialogue, beats or event counts."
};

export const LONG_CARD_RULES: LocalizedText = {
  "zh-CN":
    NOVEL_CHAPTER_PLAN_RULES["zh-CN"] +
    "新章卡在六项后另列第七项「读者体验」，放在写作上下文和叮嘱前。用具体事件说明读者带着什么期待或感受进来，读者和人物知道什么，哪件事使感受延续或改变，结尾得到什么或还在等什么。可平静延续，不用分数或情绪标签代替依据。旧六项卡可沿用。",
  "en-US":
    NOVEL_CHAPTER_PLAN_RULES["en-US"] +
    " Add a seventh field, Reader experience, before writing context and reminders on new cards. Ground the initial feeling or hope, reader versus character knowledge, what sustains or shifts it, and what is satisfied or left open in concrete events. Quiet continuity is valid. Avoid scores or bare labels. Existing six-field cards remain valid."
};

export const LONG_ROLLING_PLAN_RULES: LocalizedText = {
  "zh-CN":
    "开书按作者意图确定想给读者的主要感受，未定可留开放。全书和卷纲写清读者为何在意、关键事件怎样改变或延续感受、在哪里回应期待并留出余韵。黄金三章和后续十章逐章衔接，标明读者与人物各知道什么、哪件事让人担心或盼望、何时揭晓或继续等待。连看有无重复刺激、拖延或匆忙收场。允许平静、延续与自然收束，不打分，不强求反转或升级。长篇规划按作者指定的里程碑强引导，避免边写边看：黄金三章正文全部保存后，优先在写第4章前规划并保存紧随其后的十章剧情；这十章写完后，优先在继续写下一章前完成并确认第一卷剧情大纲。每卷第一章正文动笔前，提醒先完成该卷大纲。第一卷最后一章动笔前，提醒先完成覆盖全部已规划卷及结局方向的全书大纲。若作者明确选择暂缓，尊重决定并继续当前写作，同时清楚说明哪些规划尚未完成，不得声称聊天中的计划已保存。全书主线保存到 book_line；卷纲写入对应 volume_ 的 content；十章剧情和章卡写入各自原生对象，复用已有 id，不重复新建。AGENTS.md 只留核心前提和创作约定，不堆整份大纲。检查每项写入回执，区分已保存、待审批和失败。",
  "en-US":
    "At launch follow the author’s intended reader experience or leave it open. Map what readers care about, how events sustain or change that feeling, payoff and aftermath across the book and each volume. Link the opening three and next ten chapters chapter by chapter. Track reader versus character knowledge, hopes or concerns, and what is revealed or deferred. Check repetition, stalls and rushed payoffs. Allow quiet continuity and natural closure without scores or forced twists. Strongly guide long-form planning at the author's milestones, avoiding one-chapter-at-a-time drafting. After all three opening chapters are saved, recommend planning and saving the next ten chapters before chapter 4. After those ten chapters are written, recommend completing and confirming the full first-volume plot outline before continuing. Before chapter 1 of every volume, remind the author to complete that volume's outline. Before the first volume's final chapter, remind the author to complete the whole-book outline, covering every planned volume and the ending direction. If the author explicitly chooses to defer, respect that choice and continue drafting while clearly stating which plans remain incomplete. Chat plans do not count as saved. Save the whole-book line to book_line, volume plans to each existing volume's content, and the ten chapter plans/cards to their native objects, reusing IDs. Keep only core premises and working agreements in AGENTS.md. Report actual saved, pending and failed writes separately."
};

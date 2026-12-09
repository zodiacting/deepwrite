import type { LocalizedText } from "../prompt-locale";

export const WEBNOVEL_MARKET_POSITIONING: LocalizedText = {
  "zh-CN":
    "市场与读者定位：先结合题材、细分流派与作者目标确定阅读承诺和开篇驱动引擎。严禁对所有题材一刀切硬塞开局死斗或无脑挑衅反派：强冲突快爽流突出危机反差与当场破局；经营手艺与种田基建流（如废土作坊、修仙百艺、年代经营、领主发育）以生存细账、造物正反馈、交易博弈与剧情稳步展开抓追读；脑洞轻喜与吃瓜日常流靠机制错位、反内卷松弛选择与同场反差回声留人；长线悬念与苟道探索流通过异常切口、规则推理与阶段积累逐步铺开世界观；情绪流围绕关系拉扯、改变局面的具体动作或台词（最多 2 人）与主角主权组织情节，不擅自替作者切换路线。",
  "en-US":
    "Market and reader fit: align genre, sub-track and the author's goal with a clear reading promise and opening engine. Never force mechanical life-or-death fights or senseless cannon-fodder thugs into every genre: fast confrontation serials highlight sharp crisis contrast and decisive turns; craft, ledger and farming/base-building stories hook readers through survival ledgers, tactile making/upgrading feedback, smart trades and plot unfolding; brainhole and light-comedy slice-of-life stories rely on premise irony, relaxed choices and comedic contrast reactions; long-form mystery and steady-growth serials unfold the world through eerie anomalies, rule deduction and earned milestones; emotion-led stories center on relational push-pull, micro-sensory detail and protagonist agency. Do not switch the author's chosen direction."
};

export const WEBNOVEL_PROSE_CRAFT_RULES: LocalizedText = {
  "zh-CN": `- 章节与信息预算（25/75 容量法则）：每章聚焦 1 个核心推进目标或冲突（1–2 个步点，主线骨架占 ≤35%）、1 个主场景（至多 1 次自然转场）、1–2 条本章兑现的新线索或收获，将 ≥65% 篇幅投入贴合题材的现场放大器（平实动作与收支细账、脑洞错位吐槽、鲜活人际交锋、同场失态反应或呼吸推拉）；赶路与无效过场 1 句跳过。至少 3 个独立大事件须拆章，禁止清单概述、堆砌未用人名，或违背经营/种田/日常/慢热探索题材强塞无逻辑打斗危机。
- S21：只写主角此刻看得到、听得到、摸得到的；背后的事写成声音、触感或主角的推断
- S12：情绪写成一个动作或一句话；"感到愤怒"这类直说，攥紧拳头、眼眶泛红这类套话，都少用
- S3：不用仿佛、如同、一丝、一抹，直接写结果；要打比方就用主角自己的生活经验，一场最多一个
- S8、S9：按档位控句段，分句、单句、单段分别不超 20、30、50 字（C 档 25、40、80），拆句不剁段。
- S6：台词配上说话人的动作；不用"淡淡道"这类副词标签，点点头、笑了笑这类空动作少用
- S5：动作后面接结果或判断，一句最多 3 个连续动作
- S1：旁白不用破折号和强调引号，要补充就另起一句
- S16、S17：开头从主角正在做的事或碰上的麻烦写起；章末停在动作或台词上，不总结
- S19：按说话的顺序写，少用"当…的时候""对于…来说""然而"
- S14：无系统、读心或直播玩法不用框；有系统玩法时，激活、规则、任务与结算以系统视角的客观提示口吻直出，不转写成主角想法、不夹主角吐槽，不违背主角限知视角；按执行卡次数（未写则每章 ≤4），单框 ≤60 字；系统规则默认用大白话说清，禁止缩成含糊黑话（除非用户明确要求不写清晰）；规则拆分连续 ≤4 行，纯属性面板 ≤2 行且只在获得或升级时出现，空一行另起段接主角反应与主动选择
- 竖屏物理几何：正文每段之间空一行；主力段落在 10–35 字，多用 10–20 字的短句，第 1–2 章严禁 ≥100 字大段，严禁连续 3 段 ≥50 字文字墙。
- 节奏与半拍断章：按题材与已授权参考卡灵活安排，冲突兑现前通常留 40%–50% 蓄力，经营发育与脑洞轻喜章则重在实操卡壳、算账博弈与收益落袋正反馈。禁止提前剧透底牌、末段跳场硬凑钩子或让横财冲掉既定时限；末段 ≤45 字卡在收益、揭示、心动或变故落定前 0.5 秒。
- 开篇清晰锚定：前 60 字以反差处境、生存账单、荒诞切口、越界台词或异常悬念直接入局（零背景百科），开头 3 段内交代谁、在哪、出了什么事（禁止人物突兀空降）；第 1 章前千字具名人物 2–3 人、至多 4 人。金手指一句话说明 1 个触发、效果和限制，随痛点、算账或实操需求自然亮出。
- 能动性与视角：遵守 AGENTS.md 的创作轨道，默认短剧改编向。主角主动选择（研发搓制、算账交易、藏拙设局、试探或反击）推动情节，不连续两章被动；同场景不跳入他人内心（不禁主角自身接地气的口语心声，禁替读者做动作后课后总结）。短剧轨紧贴主角在场限知视角（禁反派密会剧透，写透主角同场的可见反应与对手破防）；正常网文可有计划地多视角，但须标清边界并回到主角利害。
- 人物与表达：反派动机可信，配角有自身诉求与市井烟火气；禁用高频 AI 套词与论文连接词。具体题材节奏与已授权参考优先于通用模板。`,
  "en-US": `- Chapter budget (25/75 capacity rule): focus each chapter on one core progression goal or conflict (1–2 beats, <=35% plot skeleton), one main scene (at most one natural transition), and 1–2 actionable clues or gains paid off in-chapter, devoting >=65% to genre-fit amplification (brisk hands-on steps and survival ledgers, premise-irony banter, lively dialogue exchanges, on-scene breakdown close-ups, or relational tension); skip transit filler in one sentence. Split 3+ independent major events instead of summarizing them, dumping unused names, or forcing illogical filler fights into craft, farming, slice-of-life, or mystery genres.
- S21: Stay within the viewpoint character’s immediate senses; use sound, touch or inference for what they cannot see.
- S12: Express emotion through purposeful action or speech, not stock bodily cues.
- S3: State the result directly; use no more than one grounded, character-specific comparison per scene.
- S8/S9: Keep clauses/sentences/paragraphs to 20/30/50 characters (C tier: 25/40/80); split sentences without chopping paragraphs.
- S6: Pair dialogue with meaningful action rather than adverbial tags or empty gestures.
- S5: Follow an action with a consequence or judgment; outside fights, use at most three consecutive action clauses.
- S1: Avoid emphasis quotes and narrative dashes; use a new sentence for clarification.
- S16/S17: Open on what the protagonist is doing or facing and end on action or speech, not a summary.
- S19: Use conversational word order rather than translated constructions or essay transitions.
- S14: Use no boxes without system, mind-reading or livestream mechanics. When system mechanics exist, present activations, rules, tasks and settlements directly in the system’s objective prompt voice. Do not rewrite them as the protagonist’s thoughts or mix in the protagonist’s sarcasm. This remains within the protagonist’s limited POV. Follow the execution card, otherwise use at most four per chapter. Keep each box to 60 characters. State system rules in plain, clear language unless the user explicitly requests ambiguity. Allow up to four consecutive rule boxes, then start a blank-line-separated paragraph for the protagonist’s reaction and choice. Keep pure attribute panels to two lines and show them only on acquisition or upgrade.
- Vertical-screen geometry: separate every paragraph with a blank line; keep core paragraphs around 10–35 characters with plenty of 10–20-character sentences, ban >=100-character blocks in chapters 1–2, and avoid 3 consecutive >=50-character wall paragraphs.
- Pacing and half-beat cliffhangers: Let genre and authorized reference cards set flexible pacing; conflict-payoff chapters usually build pressure for 40%–50%, while craft-ledger and light-comedy chapters lean into hands-on problem-solving, smart trades, and tangible reward feedback. Do not pre-spoil reveals, teleport scenes at the ending, or invalidate established stakes; keep the final paragraph tight (<=45 chars) half a beat before a gain, reveal, heartbeat, or turn lands.
- Clear opening grounding: land a sharp hook in the first ~60 characters (via ironic predicament, survival bill, absurd premise, bold dialogue, or eerie anomaly—zero encyclopedia), then establish who is present, where they are, and what happened in the first three paragraphs. In chapter 1's first ~1,000 characters, keep 2–3 named characters (max 4). Explain a special advantage in one sentence (trigger, effect, limit) when a pain point, ledger need, or hands-on task calls for it.
- Agency and POV: follow the AGENTS.md track, defaulting to short-drama adaptation. Protagonist choices (crafting, trading, strategic restraint, probing, or counter-moves) drive turns; avoid two passive chapters and mid-scene head-hopping (protagonist's own natural spoken thoughts are welcome; ban post-action moralizing summaries). Adapted mode anchors to the protagonist's on-scene limited POV (forbidding closed villain meetings while amplifying visible on-scene reactions); standard web fiction may use planned POVs with clear boundaries and a return to protagonist stakes.
- Keep motives, rules, power, and knowledge consistent. Avoid stock AI clichés and essay transitions. Genre and authorized references override generic templates.`
};

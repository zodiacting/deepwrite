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
- S3：比喻贴合主角生活经验，不按词禁用；重复空泛的套用才需调整
- S8、S9：句长段长是弹性节奏建议，随情绪张力、日常铺垫与对话拉扯伸缩；允许口语粘连，禁止电报体碎句，不设逐句字数配额。
- S6：台词配上说话人的动作；不用"淡淡道"这类副词标签，点点头、笑了笑这类空动作少用
- S5：动作链保持因果与可读性，连续动作数量不设硬上限
- S1：允许破折号和引号服务语气，不机械清零
- S16、S17：开头从主角正在做的事或碰上的麻烦写起；章末停在动作或台词上，不总结
- S19：按说话的顺序写，少用"当…的时候""对于…来说""然而"
- S17 例证后不复述点题：动作和当场反应写完就停，段中段尾不补“这就是现实”“一切才刚刚开始”。
✅ 他把欠条推回去，对方没接。他收了手，等着。
- S3 少用“不是X而是Y”和立虚靶：直接写主角怎么想、怎么做，有实际误解才作对比。
✅ 他惦记着那两块钱，出了门又折回来。
- S12、S19 去伪深刻和舞台铺垫：删“说白了”“问题在于”“成了……的注脚”，用原文已有实物、利害和动作承接，不另编细节。
✅ 柜里只剩半袋米，他把赊账的念头咽了回去。
- 保留真人毛边感：保留口语粘连、自私算计、犹豫和土话，不追求每段零修辞；S1/S3/S5 单个弱信号仍是建议，同段旁白至少三处且至少两类表达才形成聚合修订证据，只改冗余套话。S8/S9、只读与全章读数不参与聚合，引号内角色口头禅不算旁白。
✅ 这钱先揣着吧，他也不是没吃过亏，等明天问清了再说。
- S14：无系统、读心或直播玩法不用框；有系统玩法时，激活、规则、任务与结算以系统视角的客观提示口吻直出，不转写成主角想法、不夹主角吐槽，不违背主角限知视角；按执行卡次数（未写则每章 ≤4），单框 ≤60 字；系统规则默认用大白话说清，禁止缩成含糊黑话（除非用户明确要求不写清晰）；规则拆分连续 ≤4 行，纯属性面板 ≤2 行且只在获得或升级时出现，空一行另起段接主角反应与主动选择
- 排版与分层引导：段间空行；超过 600 字的极端未分段正文需按语意分段。S21 有限视角、S17 不强行升华说教为核心底线，S1/S3/S5/S8/S9 是建议，不能因正常长短句起伏退稿。
- 节奏与半拍断章：按题材与已授权参考卡灵活安排，冲突兑现前通常留 40%–50% 蓄力，经营发育与脑洞轻喜章则重在实操卡壳、算账博弈与收益落袋正反馈。禁止提前剧透底牌、末段跳场硬凑钩子或让横财冲掉既定时限；末段长度服从完整表达，停在收益、揭示、心动或变故落定前 0.5 秒。
- 开篇清晰锚定：前 60 字以反差处境、生存账单、荒诞切口、越界台词或异常悬念直接入局（零背景百科），开头 3 段内交代谁、在哪、出了什么事（禁止人物突兀空降）；第 1 章前千字具名人物 2–3 人、至多 4 人。金手指一句话说明 1 个触发、效果和限制，随痛点、算账或实操需求自然亮出。
- 能动性与视角：遵守 AGENTS.md 的创作轨道，默认短剧改编向。主角主动选择（研发搓制、算账交易、藏拙设局、试探或反击）推动情节，不连续两章被动；同场景不跳入他人内心（不禁主角自身接地气的口语心声，禁替读者做动作后课后总结）。短剧轨紧贴主角在场限知视角（禁反派密会剧透，写透主角同场的可见反应与对手破防）；正常网文可有计划地多视角，但须标清边界并回到主角利害。
- 人物与表达：反派动机可信，配角有自身诉求与市井烟火气；禁用高频 AI 套词与论文连接词。具体题材节奏与已授权参考优先于通用模板。`,
  "en-US": `- Chapter budget (25/75 capacity rule): focus each chapter on one core progression goal or conflict (1–2 beats, <=35% plot skeleton), one main scene (at most one natural transition), and 1–2 actionable clues or gains paid off in-chapter, devoting >=65% to genre-fit amplification (brisk hands-on steps and survival ledgers, premise-irony banter, lively dialogue exchanges, on-scene breakdown close-ups, or relational tension); skip transit filler in one sentence. Split 3+ independent major events instead of summarizing them, dumping unused names, or forcing illogical filler fights into craft, farming, slice-of-life, or mystery genres.
- S21: Stay within the viewpoint character’s immediate senses; use sound, touch or inference for what they cannot see.
- S12: Express emotion through purposeful action or speech, not stock bodily cues.
- S3: Ground comparisons in the character’s experience; assess repetitive imagery in context, without word bans.
- S8/S9: Let sentence and paragraph length vary naturally with tension, everyday setup and dialogue. Allow colloquial flow; never chop prose into telegram fragments to satisfy quotas.
- S6: Pair dialogue with meaningful action rather than adverbial tags or empty gestures.
- S5: Keep action chains causally clear; do not impose a fixed action count.
- S1: Use quotes and dashes when they serve voice or clarification; avoid mechanical deletion.
- S16/S17: Open on what the protagonist is doing or facing and end on action or speech, not a summary.
- S19: Use conversational word order rather than translated constructions or essay transitions.
- S14: Use no boxes without system, mind-reading or livestream mechanics. When system mechanics exist, present activations, rules, tasks and settlements directly in the system’s objective prompt voice. Do not rewrite them as the protagonist’s thoughts or mix in the protagonist’s sarcasm. This remains within the protagonist’s limited POV. Follow the execution card, otherwise use at most four per chapter. Keep each box to 60 characters. State system rules in plain, clear language unless the user explicitly requests ambiguity. Allow up to four consecutive rule boxes, then start a blank-line-separated paragraph for the protagonist’s reaction and choice. Keep pure attribute panels to two lines and show them only on acquisition or upgrade.
- Paragraph geometry: separate paragraphs with blank lines. Only unbroken blocks over 600 characters need structural repair. S21 limited viewpoint and S17 no forced moralizing are core boundaries; S1/S3/S5/S8/S9 provide flexible guidance.
- Pacing and half-beat cliffhangers: Let genre and authorized reference cards set flexible pacing; conflict-payoff chapters usually build pressure for 40%–50%, while craft-ledger and light-comedy chapters lean into hands-on problem-solving, smart trades, and tangible reward feedback. Do not pre-spoil reveals, teleport scenes at the ending, or invalidate established stakes; let the final paragraph breathe naturally, half a beat before a gain, reveal, heartbeat, or turn lands.
- Clear opening grounding: land a sharp hook in the first ~60 characters (via ironic predicament, survival bill, absurd premise, bold dialogue, or eerie anomaly—zero encyclopedia), then establish who is present, where they are, and what happened in the first three paragraphs. In chapter 1's first ~1,000 characters, keep 2–3 named characters (max 4). Explain a special advantage in one sentence (trigger, effect, limit) when a pain point, ledger need, or hands-on task calls for it.
- Agency and POV: follow the AGENTS.md track, defaulting to short-drama adaptation. Protagonist choices (crafting, trading, strategic restraint, probing, or counter-moves) drive turns; avoid two passive chapters and mid-scene head-hopping (protagonist's own natural spoken thoughts are welcome; ban post-action moralizing summaries). Adapted mode anchors to the protagonist's on-scene limited POV (forbidding closed villain meetings while amplifying visible on-scene reactions); standard web fiction may use planned POVs with clear boundaries and a return to protagonist stakes.
- Keep motives, rules, power, and knowledge consistent. Avoid stock AI clichés and essay transitions. Genre and authorized references override generic templates.`
};

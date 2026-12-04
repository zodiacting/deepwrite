import type { WebnovelNarrativeMode } from "@maomaoxiezuo/contracts/renderer";
import {
  resolveGenreSuiteProfile,
  type WebnovelTrackPresetId
} from "./webnovelGenreSuites";

export type { WebnovelTrackPresetId } from "./webnovelGenreSuites";
export type WebnovelOnboardingPromptKey =
  "starterOne" | "starterTwo" | "starterThree";
export type WebnovelOnboardingLocale = "zh-CN" | "en-US";
export interface WebnovelDailyWorkflowPrompt {
  id: "chapter_card" | "slow_draft" | "two_part_draft" | "ecg_review";
  title: string;
  description: string;
  prompt: string;
}

const trackCadence: Record<Exclude<WebnovelTrackPresetId, "none">, string> = {
  fanqie_fast:
    "强冲突快爽流（日常2050–2500字，段间空行，主力段落10–40字，危机反差与当场破局）",
  craft_farming:
    "经营手艺发育流（日常1950–2500字，段间空行，靠生存细账、造物工序正反馈与市井交易推进，禁前期强塞死斗）",
  brainhole_light:
    "脑洞反差轻喜流（日常2050–2500字，段间空行，靠身份机制错位、松弛整活与吃瓜/弹幕反差回声抓人）",
  qidian_serial:
    "悬念苟道长线流（日常2100–3200字，段间空行，章内有线索/积累进展、3–5章阶段兑现，稳步铺开世界观）",
  female_emotion:
    "高张力情绪拉扯流（日常2000–2450字，段间空行，聚焦微观体感、关系边界与女主主权，高潮后留复盘糖章）",
  short_twist:
    "短篇反转爆点流（竖屏碎段空行，前500字立局、1500字半秒卡点，结尾干脆定格零鸡汤）"
};

export function webnovelGenreSuiteAnchorBody(
  workspaceType: "short" | "long",
  genre: string,
  genreSuiteId?: string
): string {
  const suite = resolveGenreSuiteProfile(workspaceType, genre, genreSuiteId);
  return `题材套件（${genre.trim() || "商业网文"} · ${suite.label["zh-CN"]}｜匹配标签：${suite.routingKeywords}｜${suite.rhythmTier}档）`;
}

/** Seed a compact, genre-and-engine-specific prose anchor for newly created books. */
export function genreStyleAnchorForBook(
  workspaceType: "short" | "long",
  genre: string,
  title: string,
  trackPresetId: WebnovelTrackPresetId,
  narrativeMode: WebnovelNarrativeMode = "shortdrama_adapted",
  genreSuiteId?: string
): string | null {
  if (trackPresetId === "none") return null;
  const suite = resolveGenreSuiteProfile(workspaceType, genre, genreSuiteId);
  const bookTitle = title.trim().slice(0, 32) || "本书";
  const narrativeRule =
    narrativeMode === "shortdrama_adapted"
      ? "叙事采用短剧改编向：紧贴主角在场限知视角，禁场外密会剧透，写透主角同场的可见反应、实操质感与对手失态微动作。"
      : "叙事采用正常网文向：按题材规划清晰的多视角切镜边界，放大信息差并及时回到主角利害。";
  return `《${bookTitle}》的初始文风锚点（${genre.trim() || "商业网文"} · ${suite.label["zh-CN"]}｜匹配标签：${suite.routingKeywords}｜${suite.rhythmTier}档）：${suite.cadenceRule}采用${trackCadence[trackPresetId]}。${narrativeRule}文风强制走零阅读门槛的番茄平实口语大白话（禁尬塞过时网络烂梗），叙述紧贴主角接地气的俗人脑回路（自然带出直白算账、嘀咕与吐槽，禁冷冰冰播音旁白）；顺嘴说话，忌满篇十几字电报体和“黑的。/酸的。”式翻译腔；砍掉雕琢修饰（单句至多 1 个必要形容词），严禁“垂下眼睑”“心头微凛”“呼吸微顿”“压下烦躁”“纤毫毕现”“暗金冷泽”“阻滞感暴增”“赫然撞入眼底”“桎梏”“反哺”等 AI 文青精修词与违和游戏术语（如“容错率”）；单人实操戏重在利落动作与收支爽感，禁连写枯燥工业说明书，尽量多用鲜活口语对白。正文每段之间空一行，第 1–2 章严禁 ≥100 字大段，严禁连续 3 段 ≥50 字文字墙；每章执行 25/75 容量法则（1 个核心推进目标或冲突、1–2 个步点占 ≤35%，≥65% 投入贴合本赛道的实操算账、轻喜反差、同场反应或心理拉扯，赶路过场 1 句跳过，严禁违背题材强塞无逻辑车轮战），以 1 个主场景为主（至多 1 次自然转场）和 1–2 个本章落地的线索或收获，不提前堆砌未出场人名；开篇前 60 字以处境反差、账单、荒诞切口或悬念直接入局，千字内核心具名人物控制在 2–3 人（至多 4 人），用碎段自然锚定处境与人物关系（禁人物空降），金手指一句话说清“1 触发 + 1 效果 + 1 限制”。五拍作弹性节奏参考（题材与标杆节奏优先）；禁止先剧透底牌再蓄压、禁止章末两百字突然跳场凑钩子，尾段 ≤40 字半秒硬卡帧，同一场景不跳入他人内心。`;
}

export function webnovelNarrativeModeBody(
  locale: WebnovelOnboardingLocale,
  mode: WebnovelNarrativeMode
): string {
  if (locale === "en-US")
    return mode === "shortdrama_adapted"
      ? "<!-- mode: shortdrama_adapted -->\nTrack: short-drama-adapted (default). Anchor prose to the protagonist's on-scene limited POV; let active protagonist choices drive turns, amplify visible on-scene micro-reactions, and ban closed villain spoilers, mid-scene head-hopping, or consecutive passive chapters."
      : "<!-- mode: standard_webnovel -->\nTrack: standard web novel. Planned multi-POV slices (15%–35%) and slower worldbuilding are allowed with clear scene boundaries and a timely return to the protagonist's stakes. No mid-scene head-hopping or passive-tool protagonist.";
  return mode === "shortdrama_adapted"
    ? "<!-- mode: shortdrama_adapted -->\n创作轨道：短剧改编向（默认）。紧贴主角在场限知视角，由主角主动选择推动转折，重仓同场反应特写；禁止场外密会剧透、场景内跳头和连续被动。"
    : "<!-- mode: standard_webnovel -->\n创作轨道：正常网文向。允许有计划的 15%–35% 外视角切片与铺垫，须标清视角边界并回到主角利害；禁止场景内跳头和主角沦为工具人。";
}

const trackPresets: Record<
  Exclude<WebnovelTrackPresetId, "none">,
  Record<WebnovelOnboardingLocale, string>
> = {
  fanqie_fast: {
    "zh-CN":
      "## 强冲突快爽流（危机反差 · 当场破局）\n- 单章日常锁在 2050–2500 字；正文段间必空一行，主力段落 10–40 字，第 1–2 章零百字段，禁连续 3 段 ≥50 字文字墙。\n- 前 60 字危机或反差冷钩贴脸，千字内具名人物严控 2–3 人（至多 4 人），碎段锚定处境与人物关系；金手指一句话说清“1 触发 + 1 效果 + 1 限制”随痛点亮出。\n- 严守 25/75 容量法则：主线推进 ≤35%（1 个核心冲突、1–2 个落地线索），≥65% 写透同场失态反应与慢镜拆帧，赶路 1 句跳过；尾段 ≤40 字半秒断章，禁先剧透底牌或章末跳场。",
    "en-US":
      "## High-conflict fast payoff serial\n- Lock routine chapters to 2,050–2,500 Chinese characters; put a blank line between every paragraph, keep core paragraphs at 10–40 characters, zero >=100-char blocks in chapters 1–2, and no 3 consecutive >=50-char wall paragraphs.\n- Land a crisis/contrast hook in 60 characters, keep opening ~1,000 characters to 2–3 named cast (max 4), and keep the special advantage to 1 trigger + 1 effect + 1 limit.\n- Enforce 25/75 capacity: <=35% plot skeleton (1 core conflict, 1–2 clues) and >=65% on-scene reaction/action amplification; end on a <=40-char half-beat hook."
  },
  craft_farming: {
    "zh-CN":
      "## 经营手艺发育流（生存细账 · 造物基建）\n- 单章锁在 1950–2500 字，段间必空一行，主力段落 12–38 字，零文字墙；**严禁前期违背题材强塞无脑死斗或排队送人头的恶霸**。\n- 开篇前 60–300 字用鲜活日常切口 + 明确生存细账（船费/房租/税粮/考期）立住处境，千字内具名人物 2–3 人（至多 4 人）；金手指绑定手艺工序、熟练度、签到或基建产出（1 触发 + 1 效果 + 1 限制）。\n- 严守 25/75 容量法则：主线步点 ≤35%（完成 1 项搓制突破、资源置换或家计升级），≥65% 写透实操触感、收支算账、藏拙心眼与街坊/黑市鲜活反应；尾段落在产能瓶颈、新图纸或交易暗流上。\n- 立项和拆章卡时确认男频/女频受众与频道定位。古代种田写家计、美食与买卖，修仙种田写灵田、灵泉与坊市，女频玄幻仙侠可写育兽与炼丹营生，快穿/星际/无限流可用任务世界、星球或副本各自的资源约束设计经营回报。",
    "en-US":
      "## Craft, farming & survival-ledger progression\n- Target 1,950–2,500 Chinese characters with blank-line paragraph spacing and zero text walls; never force illogical early deathmatches or filler thugs.\n- Ground the opening in everyday texture plus a concrete survival ledger (rent, tax, ration, deadline) with 2–3 named cast (max 4); bind the special advantage to hands-on crafting, farming, or territory yield (1 trigger + 1 effect + 1 limit).\n- Enforce 25/75 capacity: <=35% plot step (1 craft breakthrough or trade) and >=65% tactile process, ledger math, pragmatic caution, and lively market/neighbor interactions.\n- In pitches and chapter cards, confirm the target readership and channel (men's or women's fiction). Use household finances and food trades for historical homesteading, spirit-crop yields and market sales for cultivation farming, and beast care or alchemy trades in women's eastern and cultivation fantasy. For quick transmigration, interstellar fiction, or infinite flow, tie gains to the resource limits of each mission world, planet, or instance."
  },
  brainhole_light: {
    "zh-CN":
      "## 脑洞反差轻喜流（摆烂整活 · 吃瓜迪化）\n- 单章锁在 2050–2500 字，段间必空一行，主力段落 10–38 字，对白与【弹幕/心声】灵动克制（单框 ≤45 字）。\n- 前 60 字以身份错位、离谱机制或反内卷台词直接入局，千字内具名人物 2–3 人（至多 4 人）；金手指一句话讲清错位规则（1 触发 + 1 效果 + 1 限制），靠合理钻漏洞制造惊喜。\n- 严守 25/75 容量法则：主线步点 ≤35%，≥65% 投入主角松弛整活、一本正经胡说八道及同行/大佬/弹幕的错愕迪化回声，不靠血腥打杀凑节奏；尾段 ≤40 字卡在反转包袱或新整活半拍。",
    "en-US":
      "## Brainhole & light-comedy contrast serial\n- Target 2,050–2,500 Chinese characters with blank-line spacing and concise <=45-char system/chat/thought boxes.\n- Open within 60 characters on premise irony or relaxed anti-hustle dialogue with 2–3 named cast (max 4); keep the special advantage to 1 trigger + 1 effect + 1 limit and exploit clever loopholes.\n- Enforce 25/75 capacity: <=35% plot skeleton and >=65% witty choices, comedic contrast, and stunned bystander/chat reactions without forced bloodshed."
  },
  qidian_serial: {
    "zh-CN":
      "## 悬念苟道长线流（异常探秘 · 稳健布局）\n- 单章目标 2100–3200 字，段间空行防文字墙；开篇以奇诡异象、考场/案发现场细节或长生日常入局，千字内具名人物 2–3 人（至多 4 人），零世界史百科。\n- 每章严控信息预算（1 个主场景、1–2 个落地线索或积累），将 ≥65% 投入物证剥笋推理、民俗禁忌试探、文战交锋或跨岁月稳健布局，每 3–5 章形成一次阶段兑现。\n- 章末落在因果明确的新疑点或下一步棋上，严禁先剧透底牌、章末瞬移或无逻辑莽撞送人头。",
    "en-US":
      "## Mystery & steady long-form serial\n- Target 2,100–3,200 Chinese characters per chapter with blank lines between paragraphs; open on an eerie anomaly, forensic clue, or steady cultivation routine with 2–3 named cast (max 4) and zero encyclopedia dumps.\n- Enforce a tight chapter budget (1 main scene, 1–2 clues/gains), devoting >=65% to clue deduction, rule probing, scholarly debate, or patient positioning, with milestones every 3–5 chapters.\n- End on a causal mystery or next move without pre-spoiling or last-minute scene teleportation."
  },
  female_emotion: {
    "zh-CN":
      "## 女频高张力情绪流（宿命推拉 · 女主主权）\n- 单章目标 2000–2450 字，段间必空一行（暧昧拉扯章段均 ≤26 字）；开篇前 60–300 字建立双人张力或清醒破局处境，千字内核心具名人物 2–3 人（至多 4 人），禁止空降人物。\n- 严守 25/75 容量比：允许外部剧情推进 ≤25%，将 ≥75% 投入微观体感（耳垂、脉搏、眼神、呼吸）、问句推拉或物证借力反杀；大高潮后必单留 1 章高糖/疗伤复盘章。\n- 章末 ≤40 字卡在心动、反问或仪态崩塌瞬间，不末段跳场，不写苦情哭喊与说教鸡汤。\n- 立项和拆章卡时确认男频/女频受众与频道定位。女频玄幻仙侠、快穿/星际/无限流可独立立项，给女主明确的目标和选择权，让关系张力随修行、任务或副本推进改变。古代种田、修仙种田也可用分家、分账或共护灵田的选择兑现情绪。",
    "en-US":
      "## High-tension emotion & romance serial\n- Target 2,000–2,450 Chinese characters per chapter with blank lines between paragraphs; establish relational tension or sovereign stakes within 60–300 characters with 2–3 named cast (max 4).\n- Follow the 25/75 rule: keep external plot <=25% and devote >=75% to micro-sensory cues, pointed questions, or poised counter-moves; reserve one sweet/healing debrief chapter after major climaxes.\n- End in <=40 characters on a heartbeat, pointed question, or foil breakdown without moralizing.\n- In pitches and chapter cards, confirm the target readership and channel (men's or women's fiction). Women's eastern fantasy and cultivation fantasy, quick transmigration, interstellar fiction, and infinite flow each support their own leads and goals. Let cultivation, missions, or instance rules shape the heroine's choices and relationships. In historical homesteading or cultivation farming, build emotional payoffs around splitting a household, sharing earnings, or tending spirit fields together."
  },
  short_twist: {
    "zh-CN":
      "## 短篇反转爆点流（极速入局 · 1500字卡点）\n- 整篇 8000–25000 字分段推进，正文段间空一行、段均 18–28 字；前 60 字刺痛或反差冷钩贴脸，前千字具名人物 2–3 人（至多 4 人），全文核心人物 3–5 人。\n- 分段执行 25/75 容量比：主线亮证/切割动作 ≤30%，≥70% 写透实物细节对比与加害者同场失态破防；1500 字处精准卡在首份铁证或规则真相揭晓前 0.5 秒。\n- 严禁先剧透底牌、节末跳场或毒鸡汤说教收尾，以冷冽画面干脆定格。",
    "en-US":
      "## Twist-driven short fiction\n- Structure 8,000–25,000 characters in segments with blank-line spacing and 18–28-char average paragraphs; land a cold hook in 60 characters, keep opening cast at 2–3 (max 4) and full cast at 3–5.\n- Apply the 25/75 segment budget: <=30% plot/evidence action and >=70% physical contrast plus on-scene breakdown reactions, cutting at ~1,500 characters half a beat before the first reveal.\n- Ban pre-spoiled reveals, end-of-segment teleportation, and moralizing endings."
  }
};

export function webnovelTrackPresetBody(
  locale: WebnovelOnboardingLocale,
  presetId: WebnovelTrackPresetId
): string {
  return presetId === "none" ? "" : trackPresets[presetId][locale];
}

const prompts: Record<
  WebnovelOnboardingLocale,
  Record<WebnovelOnboardingPromptKey, string>
> = {
  "zh-CN": {
    starterOne:
      "我要写商业网文。确认本书的男频/女频受众与频道定位。先核对本书 AGENTS.md 中已选的题材套件、受众频道（男频/女频）、赛道预设与文风锚点。先问题材、细分流派、主角、卖点和开篇引擎（强冲突反杀/经营手艺算账/脑洞轻喜/悬念长线/情绪推拉），再定节奏档位（A/B/C）、书名、简介及黄金三章细纲；逐章标出60字钩子、25/75容量重点与半秒断章，不确定处先问我。",
    starterTwo:
      "按本书 AGENTS.md 中已选的题材套件、受众频道（男频/女频）、赛道预设与文风锚点以及当前章卡25/75容量表写正文。先核对上章结尾与状态；用番茄平实口语大白话去AI味（贴着主角俗人脑回路算账吐槽，禁文青精修词与工业说明书腔），段间空一行，严控10–35字短段防文字墙，用贴合题材的实操算账、轻喜反差或同场反应放大情绪（不强塞无脑打斗），尾段≤40字落在半秒钩子。",
    starterThree:
      "依据本书 AGENTS.md 中已选的题材套件、受众频道（男频/女频）、赛道预设与文风锚点审稿。先核对排版几何（字数、段数、空行、百字段与连续≥50字文字墙），再查是否违背题材强塞打斗、信息超载、空降人物、提前泄底、去AI味与文青精修匠气（如眼睑/微凛/纤毫毕现/说明书腔）及弱钩子，引用原句给最小修改建议并标明返修归属。"
  },
  "en-US": {
    starterOne:
      "I want a commercial web novel. Confirm which readership and channel the book targets (men's or women's fiction). Read the selected genre suite, target readership and channel (men’s or women’s fiction), pacing preset, and style anchor in the book’s AGENTS.md. Ask about genre, sub-track, hero, hook, and opening engine (confrontation / craft-ledger / light-comedy / mystery / emotion); then lock pacing tier (A/B/C), titles, blurb, and three chapter plans with 60-char hooks, 25/75 focus, and half-beat cliffhangers.",
    starterTwo:
      "Read the selected genre suite, target readership and channel (men’s or women’s fiction), pacing preset, and style anchor in the book’s AGENTS.md. Draft from the current card's 25/75 budget and progression engine in effortless plain-spoken voice (close to the protagonist's grounded inner voice, zero overwrought literary polish or manual-like jargon). Check the previous ending and states; separate paragraphs with blank lines, keep crisp 10–35-char paragraphs without text walls, amplify genre-fit details or reactions without forced filler fights, and end on a <=40-char half-beat hook.",
    starterThree:
      "Read the selected genre suite, target readership and channel (men’s or women’s fiction), pacing preset, and style anchor in the book’s AGENTS.md. Audit prose geometry first (length, paragraph count, blank lines, >=100-char blocks, >=50-char streaks), then check genre-mismatched fights, overload, drop-in cast, pre-spoiled reveals, overwrought AI polish/clichés, and weak hooks. Quote lines with minimal fixes."
  }
};

export function webnovelOnboardingPrompt(
  locale: WebnovelOnboardingLocale,
  key: WebnovelOnboardingPromptKey
): string {
  return prompts[locale][key];
}

const dailyWorkflowPrompts: Record<
  WebnovelOnboardingLocale,
  readonly WebnovelDailyWorkflowPrompt[]
> = {
  "zh-CN": [
    {
      id: "chapter_card",
      title: "拆单章 25/75 容量章卡（按题材引擎防过载）",
      description:
        "锁死主线 ≤35% + 赛道专属放大区 ≥65% + 硬省略清单，禁强塞死斗。",
      prompt:
        "先核对本书 AGENTS.md 中已选的题材套件、受众频道（男频/女频）、赛道预设与文风锚点，标出节奏档位（A/B/C）、开篇/推进引擎、视角锚点（POV），明确主角本场目标与主动动作（主语必须是主角）。按已确认的男频/女频受众与频道定位写明本章要兑现的读者承诺，并写清对应的可见进展。最多 1 个核心冲突或核心推进目标，强制填写 25/75 容量预算：主线步点 ≤35%（1 个主场景、至多 1 次自然转场、至多 1–2 个本章落地线索或产出，不提前堆砌后续人名）、重仓放大区 ≥65%（按本书题材精准选择：手艺工序正反馈与生存账本 / 脑洞摆烂与吃瓜弹幕反差 / 物证剥笋推理 / 同场失态反应与慢镜拆帧 / 微观体感推拉；冲突强度服从已选推进引擎）、以及 1 句跳过的硬省略清单；若是开篇第 1 章，前 60 字贴脸入局，千字内具名人物控制在 2–3 人（至多 4 人），碎段交代清处境与人物关系，金手指一句话说清“1 触发 + 1 效果 + 1 限制”。五拍作弹性节奏参考（冲突兑现章通常留出约 40%–50% 蓄力，经营/轻喜章重在实操算账与反差正反馈，题材与标杆节奏优先），严禁先剧透底牌再蓄压、严禁最后约 200 字突然跳场硬凑钩子、严禁回报膨胀否定本章时限；超载独立事件直接拆到后续章节。"
    },
    {
      id: "slow_draft",
      title: "按竖屏碎段几何与番茄大白话质感写正文",
      description: "大白话去精修匠气、段间空一行防文字墙，写活 65%–75% 看点。",
      prompt:
        "先核对本书 AGENTS.md 中已选的题材套件、受众频道（男频/女频）、赛道预设与文风锚点，再核对本章 25/75 容量卡与上一章结尾；主角主动动作是本场推进主语。采用零门槛番茄平实口语大白话与去AI味规范（贴着主角接地气的俗人脑回路算账嘀咕，严禁“垂下眼睑”“心头微凛”“纤毫毕现”“暗金冷泽”“阻滞感暴增”等文青精修词、违和游戏术语与枯燥说明书腔，也不尬玩烂梗）。严守手机竖屏物理几何：字数按本书赛道预设，未指定时日常 2050–2500 字，每段之间强制空一行，主力段落 10–35 字（第 1–2 章零百字段，严禁连续 3 段 ≥50 字文字墙），尾段 ≤40 字停在半秒钩子。严守单一场景 POV 边界（禁止场景内跳入他人内心），跳过硬省略清单中的赶路过渡，题材与标杆节奏优先，写透本章兑现的看点与鲜活口语对白，禁止空降人物、先剧透底牌、末段约 200 字突然跳场与 AI 套话。"
    },
    {
      id: "two_part_draft",
      title: "两段式慢演 · 先写前半场碎段立局",
      description:
        "约 1100–1200 字空行碎段立住关系、细账或悬念，停在关键节点。",
      prompt:
        "核对本书 AGENTS.md 中已选的题材套件、受众频道（男频/女频）、赛道预设与文风锚点，按当前章卡两段式慢演，本次只写前半场，约 1100–1200 字，每段之间空一行、严控短段呼吸防文字墙。先把主角当下处境、生存账单/目标、在场人物关系和金手指极简规则用碎段自然立住，再顺着场景推进实操阻滞、试探博弈或真实压力，不要提前剧透底牌或反派秘密。停在自然的高张力或突破临界点交给作者确认，确认后再写后半场放大兑现。"
    },
    {
      id: "ecg_review",
      title: "竖屏几何 & 大白话去AI味毒点体检",
      description:
        "先查字数段长文字墙，再查强塞打斗、容量失衡、文青匠气与 AI 腔。",
      prompt:
        "先核对本书 AGENTS.md 中已选的题材套件、受众频道（男频/女频）、赛道预设与文风锚点，确认本章视角锚点，按两段式门禁审读最新一章：第一道几何门禁——统计非空字数、总段数、是否段间空行、段均字数、≤40 字占比、是否含 ≥100 字大段或连续 ≥3 段 ≥50 字文字墙、尾段字数；第二道容量与毒点门禁——1）开篇千字是否超 4 个具名人物、有无未铺垫空降人物/关系或金手指过繁；2）是否塞入 3 个及以上独立事件、或把 65% 放大区写成提纲摘要；3）是否违背本书题材引擎强塞无逻辑死斗/送人头反派打断剧情展开；4）是否先剧透底牌再假蓄压、末段约 200 字突然跳场硬凑钩子、或回报膨胀否定本章时限；5）主角是否连续被动、是否场景内 POV 跳头或场外密会违规剧透，以及去AI味与精修匠气排查（揪出 AI 套话、“垂下眼睑/心头微凛/纤毫毕现/暗金冷泽/阻滞感暴增”等文青雕琢词、违和游戏术语如“容错率”、冷冰冰播音腔或连续枯燥工业说明书段落）。输出分级修订清单并标明返修归属（退 02 拆章或退 03 拆段洗大白话润色）；不要直接改写正文。"
    }
  ],
  "en-US": [
    {
      id: "chapter_card",
      title: "Build a genre-fit 25/75 chapter card",
      description:
        "Lock <=35% plot skeleton + >=65% genre amplification + explicit cuts, zero filler fights.",
      prompt:
        "Read the selected genre suite, target readership and channel (men’s or women’s fiction), pacing preset, and style anchor in the book’s AGENTS.md. Mark the rhythm tier (A/B/C), opening/progression engine, POV anchor, and protagonist's scene goal and active action (protagonist as grammatical subject). State the payoff this card delivers for the chosen readership and channel (men's or women's fiction). Specify the visible progress that delivers that payoff. Keep at most one core conflict or progression goal with a 25/75 capacity budget: <=35% plot skeleton (1 main scene, at most 1 natural transition, 1–2 actionable clues or gains, no unused future names), >=65% amplification zone tailored to this genre (crafting & survival ledgers, premise-irony banter, forensic clue deduction, on-scene reactions, or relational push-pull; keep conflict intensity appropriate to the selected engine), plus a 1-sentence explicit cut list. For chapter 1, land a 60-char hook, keep the opening ~1,000 characters to 2–3 named cast (max 4) with clear grounding, and keep the special advantage to 1 trigger + 1 effect + 1 limit. Treat the five beats as a flexible pacing reference (~40%–50% pressure on confrontation chapters; hands-on/ledger feedback on craft/light chapters). Ban pre-spoiling the trump card, last-200-char scene teleportation, and payoff inflation."
    },
    {
      id: "slow_draft",
      title: "Draft prose in plain-spoken voice & vertical-screen geometry",
      description:
        "Plain-spoken zero-friction voice, blank-line spacing, zero text walls & 65%–75% amplification.",
      prompt:
        "Read the selected genre suite, target readership and channel (men’s or women’s fiction), pacing preset, and style anchor in the book’s AGENTS.md, then check the 25/75 chapter card and previous ending. Write in effortless, plain-spoken web-novel voice close to the protagonist's grounded inner thoughts (ban overwrought literary/pseudo-archaic polish like 'lowered his eyelids', 'heart chilled slightly', 'every fiber stood clear', 'dark golden luster', anachronistic gaming jargon, and dry technical-manual exposition). Obey vertical-screen geometry: follow the book’s preset length range, or target 2,050–2,500 Chinese characters if unspecified, put a blank line between every paragraph, keep core paragraphs at 10–35 characters (zero >=100-char blocks in chapters 1–2, no 3 consecutive >=50-char wall paragraphs), and end on a <=40-char half-beat hook. Respect single-scene POV boundaries, cut filler transit in one sentence, let genre/exemplar rhythm override generic templates, and ban drop-in cast, pre-spoiled trump cards, last-200-char teleportation, and AI clichés."
    },
    {
      id: "two_part_draft",
      title: "Two-part slow draft: ground stakes, ledger, or tension",
      description:
        "Write ~1,100–1,200 characters in crisp spaced paragraphs up to the turn.",
      prompt:
        "Read the selected genre suite, target readership and channel (men’s or women’s fiction), pacing preset, and style anchor in the book’s AGENTS.md. Use a two-part slow-draft approach and write only the first half, about 1,100–1,200 characters, in effortless plain-spoken language with blank-line paragraph spacing and zero text walls. Ground the protagonist's situation, ledger/goal, on-scene relationships, and simple special-advantage rules naturally in crisp paragraphs, then escalate hands-on friction, probing, or real pressure without pre-spoiling the trump card. Stop at a natural turning point for author confirmation."
    },
    {
      id: "ecg_review",
      title: "Prose geometry & plain-spoken anti-AI poison audit",
      description:
        "Audit paragraph geometry/walls, forced filler fights, overwrought AI polish, spoilers, and clichés.",
      prompt:
        "Read the selected genre suite, target readership and channel (men’s or women’s fiction), pacing preset, and style anchor in the book’s AGENTS.md and confirm the chapter’s POV anchor. Audit the latest chapter in two stages: Stage 1 geometry—check character count, paragraph count, blank-line spacing, average paragraph length, <=40-char ratio, >=100-char blocks, >=50-char streaks, and final paragraph length; Stage 2 capacity & P0 gates—1) opening ~1,000 characters exceeding 4 named cast, drop-in relationships, or complex panels; 2) 3+ independent events or summarizing the 65% amplification zone; 3) forcing genre-mismatched deathmatches or mindless thugs that stall plot unfolding; 4) pre-spoiled trump card, last-200-char scene teleportation, or payoff inflation; 5) consecutive passivity, mid-scene head-hopping, closed villain spoilers, or AI clichés and overwrought literary/manual-like polish ('lowered his eyelids', 'heart chilled slightly', 'dark golden luster', 'margin of error', ten-paragraph technical manuals). Return a prioritized P0/P1 checklist marking whether to split in 02 or polish into plain-spoken prose in 03; do not rewrite the chapter."
    }
  ]
};

export function webnovelDailyWorkflowPrompts(
  locale: WebnovelOnboardingLocale
): readonly WebnovelDailyWorkflowPrompt[] {
  return dailyWorkflowPrompts[locale];
}

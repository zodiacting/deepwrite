import type { WebnovelNarrativeMode } from "@maomaoxiezuo/contracts/renderer";

export type WebnovelOnboardingPromptKey =
  "starterOne" | "starterTwo" | "starterThree";
export type WebnovelOnboardingLocale = "zh-CN" | "en-US";
export interface WebnovelDailyWorkflowPrompt {
  id: "chapter_card" | "slow_draft" | "two_part_draft" | "ecg_review";
  title: string;
  description: string;
  prompt: string;
}
export type WebnovelTrackPresetId =
  "fanqie_fast" | "qidian_serial" | "female_emotion" | "short_twist" | "none";

/** Seed a compact, book-specific prose anchor only for newly created books. */
export function genreStyleAnchorForBook(
  workspaceType: "short" | "long",
  genre: string,
  title: string,
  trackPresetId: WebnovelTrackPresetId,
  narrativeMode: WebnovelNarrativeMode = "shortdrama_adapted"
): string | null {
  if (trackPresetId === "none") return null;
  const normalized = genre.normalize("NFKC").toLowerCase();
  const family = /悬疑|推理|怪谈|suspense|mystery/u.test(normalized)
    ? "悬疑"
    : /女频|女性|言情|women|romance/u.test(normalized)
      ? "女频"
      : /历史|古言|架空|朝代|history|historical/u.test(normalized)
        ? "历史"
        : /玄幻|仙侠|修仙|高武|fantasy|xianxia/u.test(normalized)
          ? "玄幻"
          : /都市|现代|职场|urban|contemporary/u.test(normalized)
            ? "都市"
            : workspaceType === "short"
              ? "短篇"
              : "商业网文";
  const genreCadence: Record<string, string> = {
    历史: "用身份、利益和时代规矩制造选择压力，细节落在算账反杀与同场失态反应。",
    玄幻: "让升级服从清楚的规则、代价和对手反制，跳过冗长招式对轰，直出慢镜结果帧。",
    都市: "以职业、资源或羁绊落地冲突，让人物口吻带市井锋芒与当下感。",
    女频: "围绕关系边界、微观体感与主动选择推进，一件事剥多层情绪拉扯。",
    悬疑: "按现场物证、博弈试探与连环反问递进，设定晚于危机半拍亮出。",
    短篇: "每段只保留推动情绪或改变物证信息的内容，70%篇幅砸向同场破防反差。",
    商业网文: "让具体目标、阻力和选择承担叙事，避免脱离人物的设定说明。"
  };
  const trackCadence: Record<Exclude<WebnovelTrackPresetId, "none">, string> = {
    fanqie_fast:
      "番茄竖屏快节奏（日常2050–2500字，段间必空一行，主力段落10–40字）",
    qidian_serial:
      "起点长线（章内有进展、章间有积累与阶段回报，段间空行防文字墙）",
    female_emotion:
      "强情绪关系流（每章聚焦微观感官与关系拉扯，高潮后留情绪复盘章）",
    short_twist: "短篇反转流（竖屏碎段空行，1500字强卡点，结尾干脆定格零鸡汤）"
  };
  const bookTitle = title.trim().slice(0, 32) || "本书";
  const narrativeRule =
    narrativeMode === "shortdrama_adapted"
      ? "叙事采用短剧改编向：紧贴主角在场限知视角，禁场外密会剧透，大力写透主角同场的对手失态与现场反应特写。"
      : "叙事采用正常网文向：按题材规划清晰的多视角切镜边界，放大信息差并及时回到主角利害。";
  return `《${bookTitle}》的初始文风锚点（${family}）：${genreCadence[family]}${trackCadence[trackPresetId]}。${narrativeRule}正文每段之间空一行，第 1–2 章严禁 ≥100 字大段，严禁连续 3 段 ≥50 字文字墙；每章执行 25/75 容量法则（1 个核心冲突/1–2 个步点占 ≤35%，≥65% 投入同场反应、动作拆帧、生存细账或心理拉扯，赶路过场 1 句跳过），以 1 个主场景为主（至多 1 次自然转场）和 1–2 个本章落地的线索，不提前堆砌未出场人名；开篇前 60 字冷钩贴脸，千字内核心具名人物控制在 2–3 人（至多 4 人），用碎段自然锚定处境与人物关系（禁人物空降），金手指一句话说清“1 触发 + 1 效果 + 1 限制”。五拍作弹性节奏参考（冲突兑现章通常留出约 40%–50% 蓄力，题材与标杆节奏优先）；禁止先剧透底牌再蓄压、禁止章末两百字突然跳场凑钩子，尾段 ≤40 字半秒硬卡帧，同一场景不跳入他人内心。`;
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
      "## 番茄免费快节奏\n- 单章日常锁在 2050–2500 字（仅推演大反转高潮可放宽）；正文段间必空一行，主力段落 10–40 字，第 1–2 章零百字段，禁连续 3 段 ≥50 字文字墙。\n- 前 60 字冷钩贴脸，千字内具名人物严控 2–3 人（至多 4 人），碎段锚定处境与人物关系；金手指一句话说清“1 触发 + 1 效果 + 1 限制”随痛点亮出。\n- 严守 25/75 容量法则：主线推进 ≤35%（1 个核心冲突、1–2 个落地线索），≥65% 写透同场失态反应、动作拆帧或生存细账，赶路 1 句跳过；尾段 ≤40 字半秒断章，禁先剧透底牌或章末跳场。",
    "en-US":
      "## Fast free-to-read serial\n- Lock routine chapters to 2,050–2,500 Chinese characters; put a blank line between every paragraph, keep core paragraphs at 10–40 characters, zero >=100-char blocks in chapters 1–2, and no 3 consecutive >=50-char wall paragraphs.\n- Land a hook in 60 characters, keep the opening ~1,000 characters to 2–3 named cast (max 4) with clear broken-paragraph relationship grounding, and keep the special advantage to 1 trigger + 1 effect + 1 limit.\n- Enforce the 25/75 capacity rule: <=35% plot skeleton (1 core conflict, 1–2 clues) and >=65% on-scene reaction/action amplification, skipping transit in 1 sentence; end on a <=40-char half-beat hook without pre-spoiling or teleporting."
  },
  qidian_serial: {
    "zh-CN":
      "## 起点订阅长线\n- 单章目标 2500–3500 字，段间空行防文字墙；开篇尽快立住主角处境、人物关系与极简规则边界，千字内核心具名人物控制在 2–3 人（至多 4 人），不提前堆砌远期人名与设定百科。\n- 每章严控信息预算（1 个主场景为主、1–2 个本章落地线索），推进主线或关键支线，每 3–5 章形成一次阶段兑现，每卷兑现核心承诺并升级新问题。\n- 章末落在因果明确的下一步，不靠末段突然跳场凑悬念；保持人物动机、能力代价和伏笔账目一致，避免注水回顾与先剧透再假蓄压。",
    "en-US":
      "## Long-form subscription serial\n- Target 2,500–3,500 Chinese characters per chapter with blank lines between paragraphs; ground the protagonist's situation, relationships, and a simple rule limit early, keep the opening ~1,000 characters to 2–3 named cast (max 4), and avoid dumping distant names or encyclopedias.\n- Enforce a chapter information budget (1 main scene, 1–2 actionable clues); advance the main plot or key subplot each chapter, deliver a milestone every 3–5 chapters, and escalate volume stakes.\n- End on a causal next step without last-minute scene teleportation. Track motives, ability costs, and clues consistently; avoid padding and pre-spoiled buildup."
  },
  female_emotion: {
    "zh-CN":
      "## 女频强情绪流\n- 单章目标 2000–2450 字，段间必空一行（暧昧拉扯章段均 ≤26 字）；开篇前 60–300 字建立关系张力或生存困境，千字内核心具名人物 2–3 人（至多 4 人），禁止无铺垫空降人物。\n- 严守 25/75 容量比：允许外部剧情推进 ≤25%，将 ≥75% 投入微观体感（耳垂、脉搏、眼神、呼吸）与一件事剥五层心理拉扯；大高潮完结后必单留 1 章高糖/疗伤复盘章。\n- 章末 ≤40 字卡在心动、反问或对照组破防瞬间，不末段跳场，不重复哭喊与标签化鸡汤。",
    "en-US":
      "## Emotion-led women’s fiction\n- Target 2,000–2,450 Chinese characters per chapter with blank lines between paragraphs; establish relational tension or survival stakes within 60–300 characters, keep the opening ~1,000 characters to 2–3 named cast (max 4), and ban unforeshadowed drop-in characters.\n- Follow the 25/75 rule: keep external plot <=25% and devote >=75% to micro-sensory cues and layered emotional push-pull; always reserve one sweet/healing debrief chapter after a major climax.\n- End in <=40 characters on a heartbeat, pointed question, or foil reaction without scene teleportation or preachy monologues."
  },
  short_twist: {
    "zh-CN":
      "## 短篇反转爆点\n- 整篇 8000–25000 字分段推进，正文段间空一行、段均 18–28 字；前 60 字冷钩贴脸，前千字核心具名人物 2–3 人（至多 4 人），全文核心人物精简到 3–5 人。\n- 分段执行 25/75 容量比：主线亮证动作 ≤30%，≥70% 写透实物细节对比与加害者同场失态破防；1500 字处精准卡在首份铁证揭晓前 0.5 秒。\n- 严禁先剧透底牌、节末跳场或毒鸡汤说教收尾，以冷冽画面干脆定格。",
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
      "我要写商业网文。先问题材、主角、卖点和读者，再定节奏档位（A/B/C）、书名、简介及黄金三章细纲；逐章标出60字冷钩、25/75容量重点与半秒断章，不确定处先问我。",
    starterTwo:
      "按当前章卡25/75容量表写正文。先核对上章结尾与状态；段间空一行，严控10–40字短段防文字墙，用动作对白与同场失态反应放大情绪，尾段≤40字落在半秒钩子。",
    starterThree:
      "先核对排版几何（字数、段数、空行、百字段与连续≥50字文字墙），再查信息超载、空降人物、提前泄底、AI套话与弱钩子，引用原句给最小修改建议并标明返修归属。"
  },
  "en-US": {
    starterOne:
      "I want a commercial web novel. Ask about genre, hero, hook, and audience; then lock pacing tier (A/B/C), titles, blurb, and three chapter plans with 60-char hooks, 25/75 focus, and half-beat cliffhangers. Ask about unknowns.",
    starterTwo:
      "Draft from the current card's 25/75 budget. Check the previous ending and states; separate paragraphs with blank lines, keep crisp 10–40-char paragraphs without text walls, amplify on-scene reactions, and end on a <=40-char half-beat hook.",
    starterThree:
      "Audit prose geometry first (length, paragraph count, blank lines, >=100-char blocks, >=50-char streaks), then check overload, drop-in cast, pre-spoiled reveals, AI clichés, and weak hooks. Quote lines with minimal fixes."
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
      title: "拆单章 25/75 容量章卡（防过载）",
      description: "锁死主线 ≤35% + 放大区 ≥65% + 硬省略清单与半秒断章。",
      prompt:
        "先读取本书 AGENTS.md 创作轨道，标出节奏档位（A/B/C）、视角锚点（POV），明确主角本场目标与主动动作（主语必须是主角）。最多 1 个核心冲突，强制填写 25/75 容量预算：主线步点 ≤35%（1 个主场景、至多 1 次自然转场、至多 1–2 个本章落地线索，不提前堆砌后续人名）、重仓情绪放大区 ≥65%（明确靠哪类同场失态反应/慢镜拆帧/生存账本/微表情拉扯撑满）、以及 1 句跳过的硬省略清单；若是开篇第 1 章，前 60 字冷钩贴脸，千字内具名人物控制在 2–3 人（至多 4 人），碎段交代清处境与人物关系，金手指一句话说清“1 触发 + 1 效果 + 1 限制”。五拍作弹性节奏参考（冲突兑现章通常留出约 40%–50% 蓄力，题材与标杆节奏优先），严禁先剧透底牌再蓄压、严禁最后约 200 字突然跳场硬凑钩子、严禁回报膨胀否定本章时限；超载独立事件直接拆到后续章节。"
    },
    {
      id: "slow_draft",
      title: "按竖屏碎段几何写高张力正文",
      description: "段间空一行、防文字墙，把 65%–75% 现场情绪放大写透。",
      prompt:
        "先读取本书 AGENTS.md 创作轨道、视角锚点和风格锚点，再核对本章 25/75 容量卡与上一章结尾；主角主动动作是本场推进主语。严守手机竖屏物理几何：日常 2050–2500 字，每段之间强制空一行，主力段落 10–40 字（第 1–2 章零百字段，严禁连续 3 段 ≥50 字文字墙），尾段 ≤40 字停在半秒钩子。严守单一场景 POV 边界（禁止场景内跳入他人内心，短剧轨大力写透主角同场的对手失态微动作与现场回声），跳过硬省略清单中的赶路过渡，题材与标杆节奏优先（低对白种田/求生不硬套围观吵架），禁止空降人物、先剧透底牌、末段约 200 字突然跳场与 AI 套话。"
    },
    {
      id: "two_part_draft",
      title: "两段式慢演 · 先写前半场碎段蓄压",
      description: "约 1100–1200 字空行碎段立住关系与真实压力，停在高张力点。",
      prompt:
        "按当前章卡两段式慢演，本次只写前半场，约 1100–1200 字，每段之间空一行、严控短段呼吸防文字墙。先把主角当下处境、在场人物关系和金手指极简规则用碎段自然立住，再顺着场景推进真实压力与细节张力，不要提前剧透底牌或反派秘密。停在自然的高张力节点交给作者确认，确认后再写后半场放大兑现。"
    },
    {
      id: "ecg_review",
      title: "竖屏几何 & 25/75 容量毒点体检",
      description: "先查字数段长文字墙，再查容量失衡、泄底跳场、POV 与 AI 腔。",
      prompt:
        "先读取本书 AGENTS.md 创作轨道与视角锚点，按两段式门禁审读最新一章：第一道几何门禁——统计非空字数、总段数、是否段间空行、段均字数、≤40 字占比、是否含 ≥100 字大段或连续 ≥3 段 ≥50 字文字墙、尾段字数；第二道容量与毒点门禁——1）开篇千字是否超 4 个具名人物、有无未铺垫空降人物/关系或金手指过繁；2）是否塞入 3 个及以上独立事件、或把 65% 情绪放大区写成提纲摘要；3）是否先剧透底牌再假蓄压、末段约 200 字突然跳场硬凑钩子、或回报膨胀否定本章时限；4）主角是否连续被动、是否场景内 POV 跳头或场外密会违规剧透；5）是否违背题材标杆节奏，以及 AI 套话。输出分级修订清单并标明返修归属（退 02 拆章或退 03 拆段润色）；不要直接改写正文。"
    }
  ],
  "en-US": [
    {
      id: "chapter_card",
      title: "Build a 25/75 capacity chapter card",
      description:
        "Lock <=35% plot skeleton + >=65% amplification + explicit cuts and half-beat hook.",
      prompt:
        "Read the book's AGENTS.md narrative track first. Mark the rhythm tier (A/B/C), POV anchor, and protagonist's scene goal and active action (protagonist as grammatical subject). Keep at most one core conflict with a 25/75 capacity budget: <=35% plot skeleton (1 main scene, at most 1 natural transition, 1–2 actionable clues, no unused future names), >=65% amplification zone (specifying on-scene micro-reactions, slow-motion action beats, survival ledgers, or relational push-pull), plus a 1-sentence explicit cut list. For chapter 1, land a 60-char hook, keep the opening ~1,000 characters to 2–3 named cast (max 4) with clear broken-paragraph grounding, and keep the special advantage to 1 trigger + 1 effect + 1 limit. Treat the five beats as a flexible pacing reference (~40%–50% pressure on payoff chapters; genre/exemplar priority). Ban pre-spoiling the trump card, last-200-char scene teleportation, and payoff inflation; split overloaded events to later chapters."
    },
    {
      id: "slow_draft",
      title: "Draft prose with vertical-screen geometry",
      description:
        "Blank-line spacing, zero text walls, and full 65%–75% on-scene amplification.",
      prompt:
        "Read this book's AGENTS.md narrative track, POV anchor and style anchor, then check the 25/75 chapter card and previous ending. Obey vertical-screen geometry: target 2,050–2,500 Chinese characters, put a blank line between every paragraph, keep core paragraphs at 10–40 characters (zero >=100-char blocks in chapters 1–2, no 3 consecutive >=50-char wall paragraphs), and end on a <=40-char half-beat hook. Respect single-scene POV boundaries (no mid-scene head-hopping; amplify visible on-scene antagonist reactions), cut filler transit in one sentence, let genre/exemplar rhythm override generic templates, and ban drop-in cast, pre-spoiled trump cards, last-200-char teleportation, and AI clichés."
    },
    {
      id: "two_part_draft",
      title: "Two-part slow draft: ground stakes & pressure",
      description:
        "Write ~1,100–1,200 characters in crisp spaced paragraphs up to high tension.",
      prompt:
        "Use a two-part slow-draft approach and write only the first half, about 1,100–1,200 characters, with blank-line paragraph spacing and zero text walls. Ground the protagonist's situation, on-scene relationships, and simple special-advantage rules naturally in crisp paragraphs, then escalate real pressure without pre-spoiling the trump card or villain secret. Stop at a natural high-tension point for author confirmation."
    },
    {
      id: "ecg_review",
      title: "Prose geometry & 25/75 P0 reader-poison audit",
      description:
        "Audit paragraph geometry/walls first, then capacity balance, spoilers, POV, and clichés.",
      prompt:
        "Read this book's AGENTS.md narrative track and POV anchor. Audit the latest chapter in two stages: Stage 1 geometry—check character count, paragraph count, blank-line spacing, average paragraph length, <=40-char ratio, >=100-char blocks, >=50-char streaks, and final paragraph length; Stage 2 capacity & P0 gates—1) opening ~1,000 characters exceeding 4 named cast, drop-in relationships, or complex special-advantage panels; 2) 3+ independent events or summarizing the 65% amplification zone; 3) pre-spoiled trump card, last-200-char scene teleportation, or payoff inflation invalidating deadlines; 4) consecutive passivity, mid-scene head-hopping, or closed villain spoilers; 5) violating genre/exemplar rhythm or using AI clichés. Return a prioritized P0/P1 checklist marking whether to split in 02 or polish in 03; do not rewrite the chapter."
    }
  ]
};

export function webnovelDailyWorkflowPrompts(
  locale: WebnovelOnboardingLocale
): readonly WebnovelDailyWorkflowPrompt[] {
  return dailyWorkflowPrompts[locale];
}

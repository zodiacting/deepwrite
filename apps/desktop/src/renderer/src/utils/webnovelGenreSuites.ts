import type { WebnovelNarrativeMode } from "@maomaoxiezuo/contracts/renderer";

export type WebnovelTrackPresetId =
  | "fanqie_fast"
  | "craft_farming"
  | "brainhole_light"
  | "qidian_serial"
  | "female_emotion"
  | "short_twist"
  | "none";

export type WebnovelRhythmTier = "A" | "B" | "C";

export interface WebnovelGenreSuiteProfile {
  id: string;
  workspaceTypes: readonly ("long" | "short")[];
  genres: readonly string[];
  label: { "zh-CN": string; "en-US": string };
  hint: { "zh-CN": string; "en-US": string };
  trackPresetId: Exclude<WebnovelTrackPresetId, "none">;
  narrativeMode: WebnovelNarrativeMode;
  rhythmTier: WebnovelRhythmTier;
  routingKeywords: string;
  cadenceRule: string;
}

export const WEBNOVEL_GENRE_SUITES: readonly WebnovelGenreSuiteProfile[] = [
  {
    id: "wasteland_craft",
    workspaceTypes: ["long"],
    genres: ["科幻", "末世"],
    label: {
      "zh-CN": "废土手艺 · 黑作坊与生存细账（推荐）",
      "en-US": "Wasteland craft · workshop & survival ledger"
    },
    hint: {
      "zh-CN":
        "零强行死斗：日常切口 + 每日扣费账单 + 手搓造物正反馈 + 市井黑市算账",
      "en-US":
        "Zero forced fights: daily survival bills, tactile crafting & black-market trades"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "废土 手艺 黑作坊 经营 生存细账",
    cadenceRule:
      "以底层生活切口与每日生存扣费账单入局（严禁开篇强塞死斗或无脑恶霸），靠手搓造物工序正反馈、藏拙留一分后手与黑市人情算账稳步推进世界观与势力跃迁。"
  },
  {
    id: "apocalypse_hoarding",
    workspaceTypes: ["long"],
    genres: ["末世", "科幻"],
    label: {
      "zh-CN": "末日基建 · 囤货安全屋与庇护经营",
      "en-US": "Apocalypse shelter · hoarding & base building"
    },
    hint: {
      "zh-CN":
        "灾前倒计时囤货 / 异界领地包租基建，靠物资差与安全屋规则掌控全局",
      "en-US":
        "Pre-disaster hoarding and shelter management with resource leverage"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "末世 囤货 经营 种田 求生",
    cadenceRule:
      "围绕灾变倒计时、物资盘点与安全屋/领地升级建立踏实爽感，用明确底线与利益交换筛选同伴，不圣母也不无故找架打。"
  },
  {
    id: "apocalypse_convoy",
    workspaceTypes: ["long"],
    genres: ["末世", "科幻"],
    label: {
      "zh-CN": "灾变求生 · 限次解析与高危突围",
      "en-US": "Cataclysm survival · limited-quota deduction"
    },
    hint: {
      "zh-CN": "生死二选一贴脸 + 限次情报额度博弈 + 极速碎段突围",
      "en-US": "High-stakes survival choices with limited-use intel quotas"
    },
    trackPresetId: "fanqie_fast",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "末日 求生 解析",
    cadenceRule:
      "以高危环境抉择与限次外挂额度博弈抓追读，用表里反差陷阱与干脆果断的止损行动替代冗长打斗。"
  },
  {
    id: "xianxia_goudao",
    workspaceTypes: ["long"],
    genres: ["仙侠", "武侠"],
    label: {
      "zh-CN": "长生苟道 · 修仙百艺与稳健发育（推荐）",
      "en-US": "Immortal longevity · hundred arts & steady growth"
    },
    hint: {
      "zh-CN": "灵植炼丹制符算账发育、藏拙避祸，拒绝开局莽撞死斗",
      "en-US": "Steady alchemy/talisman ledger growth and low-profile survival"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "仙侠 修仙 苟道 长生 百艺",
    cadenceRule:
      "以灵田药庐收支细账、熟练度/百艺突破与稳健藏拙入局（严禁开局无脑惹强敌死斗），非必要不出手，出手必隔绝因果一击了结。"
  },
  {
    id: "xianxia_honghuang_light",
    workspaceTypes: ["long"],
    genres: ["仙侠"],
    label: {
      "zh-CN": "洪荒神话 · 跟脚反差与反套路轻喜",
      "en-US": "Mythic Honghuang · ironic origin & light comedy"
    },
    hint: {
      "zh-CN": "奇葩跟脚化形、拜师整活与同门迪化脑补，轻松反差驱动推进",
      "en-US":
        "Ironic mythic origins, playful discipleship, and comedic misunderstandings"
    },
    trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "仙侠 洪荒 脑洞 轻喜",
    cadenceRule:
      "用跟脚身份错位、现代思维整活与大能同门的迪化反应推进主线，在松弛幽默中暗攒先天灵宝与量劫气运。"
  },
  {
    id: "xianxia_sect_clash",
    workspaceTypes: ["long"],
    genres: ["仙侠", "武侠"],
    label: {
      "zh-CN": "宗门争锋 · 资源破局与逆袭杀伐",
      "en-US": "Sect rivalry · resource contention & decisive rise"
    },
    hint: {
      "zh-CN": "围绕灵脉丹药名额博弈，规则与底牌克制实现越阶反杀",
      "en-US": "Resource-driven sect conflicts and sharp trump-card reversals"
    },
    trackPresetId: "fanqie_fast",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "仙侠 玄幻 退婚 打脸",
    cadenceRule:
      "让冲突严格围绕功法、丹药、秘境名额等硬资源展开，铺足压迫后跳过冗余招式对轰，直出破防结果与战利品转化。"
  },
  {
    id: "xuanhuan_scholar",
    workspaceTypes: ["long"],
    genres: ["玄幻"],
    label: {
      "zh-CN": "儒道文战 · 寒门科举与圣道立言（推荐）",
      "en-US": "Scholarly fantasy · exams, poetry & law"
    },
    hint: {
      "zh-CN": "寒门温情日常起笔 + 县试考场与法理文战震动士林，零强塞恶霸",
      "en-US":
        "Warm humble roots leading into literary exams and courtroom debates"
    },
    trackPresetId: "qidian_serial",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "玄幻 儒道 科举 权谋 历史",
    cadenceRule:
      "从寒门家计与考期倒计时平实切入（不硬塞上门逼债恶霸），靠科举制度台阶、诗文异象与朝堂法理交锋层层破圈。"
  },
  {
    id: "xuanhuan_longevity",
    workspaceTypes: ["long"],
    genres: ["玄幻", "奇幻"],
    label: {
      "zh-CN": "异兽长生 · 每日加点与纪元幕后",
      "en-US": "Longevity & daily stats · behind-the-scenes watcher"
    },
    hint: {
      "zh-CN": "时间站主角这边，日常稳健肝属性、结善缘、见证时代更替",
      "en-US":
        "Time-compounded growth, quiet protection, and era-spanning mysteries"
    },
    trackPresetId: "qidian_serial",
    narrativeMode: "standard_webnovel",
    rhythmTier: "A",
    routingKeywords: "玄幻 长生 苟道",
    cadenceRule:
      "突出时间积累与境界日增的确定性正反馈，在护佑身边人与暗中排雷中铺开宏大纪元悬念。"
  },
  {
    id: "xuanhuan_slay",
    workspaceTypes: ["long"],
    genres: ["玄幻"],
    label: {
      "zh-CN": "镇魔杀伐 · 妖魔收录与冷峻立威",
      "en-US": "Demon-slaying · dark compendium & iron authority"
    },
    hint: {
      "zh-CN": "暗黑荒野/官署压迫入局，延迟亮挂，跳帧斩杀立威",
      "en-US":
        "Gritty dark fantasy with delayed cheat reveal and instant-cut kills"
    },
    trackPresetId: "fanqie_fast",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "玄幻 妖魔 镇魔",
    cadenceRule:
      "用极短冷峻感官句定死乱世险境，谈判施压写足，动手一帧切出斩落结果与收录结算。"
  },
  {
    id: "urban_brainhole_chill",
    workspaceTypes: ["long"],
    genres: ["都市", "其他"],
    label: {
      "zh-CN": "都市脑洞 · 反差摆烂与轻喜人情（推荐）",
      "en-US": "Urban brainhole · chill anti-hustle & wit"
    },
    hint: {
      "zh-CN":
        "绝境错位系统 / 恋综摆烂 / 县城人情返利，靠松弛反套路与弹幕破防出彩",
      "en-US":
        "Ironic system loopholes, variety-show chill choices, and lively reactions"
    },
    trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "都市 脑洞 摆烂 恋综 轻喜",
    cadenceRule:
      "前60字以职场/病房/节目组的荒诞对话或反差账单切入，靠钻规则漏洞、拒绝内卷的松弛选择与旁人/弹幕错愕回声拉满追读。"
  },
  {
    id: "urban_daily_career",
    workspaceTypes: ["long"],
    genres: ["都市", "现实"],
    label: {
      "zh-CN": "都市日常 · 重生年代与事业经营",
      "en-US": "Urban slice-of-life · career & hometown business"
    },
    hint: {
      "zh-CN": "返乡躺平创业 / 基层选调晋升 / 档口美食，重在烟火气与账目跃升",
      "en-US":
        "Grounded career/business milestones, human warmth, and financial clarity"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "都市 日常 经营 种田 年代",
    cadenceRule:
      "以真实生活账单、行业门道与人情往来推进剧情，让每一笔收益、名额或政绩落地有声，杜绝悬浮装逼与无脑打架。"
  },
  {
    id: "urban_gaowu_concept",
    workspaceTypes: ["long"],
    genres: ["都市"],
    label: {
      "zh-CN": "都市高武 · 概念觉醒与护短群像",
      "en-US": "Urban martial · concept talent & fiercely loyal crew"
    },
    hint: {
      "zh-CN": "概念机制奇招破局 + 损友叔辈疯批护短 + 热血越阶反打脸",
      "en-US":
        "Clever ability mechanics, ride-or-die guildmates, and explosive comebacks"
    },
    trackPresetId: "fanqie_fast",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "都市 高武 天赋 公会",
    cadenceRule:
      "把高武升级绑定鲜活群像烟火气与新奇能力开发，文戏插科打诨护短，武戏干脆暴烈。"
  },
  {
    id: "suspense_folklore_detective",
    workspaceTypes: ["long"],
    genres: ["悬疑"],
    label: {
      "zh-CN": "民俗刑侦 · 走阴禁忌与法医探案（推荐）",
      "en-US": "Folklore & forensics · eerie cases & deduction"
    },
    hint: {
      "zh-CN": "破庙奇遇/尸检反常物证切入，单元诡案剥笋推进 + 轻喜算账调剂",
      "en-US":
        "Folklore taboos or forensic anomalies driving brisk unit mysteries"
    },
    trackPresetId: "qidian_serial",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "悬疑 灵异 走阴 法医 刑侦",
    cadenceRule:
      "用生活化奇遇或专业验尸细节切入悬念，按单元案件“异常委托→物证/禁忌排雷→真相反转与功德到账”稳步推进，严禁无脑厮杀。"
  },
  {
    id: "suspense_death_game",
    workspaceTypes: ["long"],
    genres: ["悬疑"],
    label: {
      "zh-CN": "规则死考 · 噩梦游戏与高智博弈",
      "en-US": "Death game · rule horror & mind games"
    },
    hint: {
      "zh-CN": "矛盾规则贴脸 + 现场试探反推漏洞 + 幕后控场逆转",
      "en-US":
        "Contradictory rules, high-IQ live probing, and hidden-rule reversals"
    },
    trackPresetId: "fanqie_fast",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "悬疑 规则怪谈 死考",
    cadenceRule:
      "设定晚于危机半拍，靠微观物证与当场试错反推隐藏规则，用连环追问击碎虚假安全感。"
  },
  {
    id: "suspense_guoyun",
    workspaceTypes: ["long"],
    genres: ["悬疑"],
    label: {
      "zh-CN": "国运民俗 · 跨国直播与古卷设局",
      "en-US": "National-fate livestream · folklore trap design"
    },
    hint: {
      "zh-CN":
        "限字民俗规则设计 + 闯关者误判踩坑 + 多视角公屏震惊（推荐正常网文向）",
      "en-US": "Folklore rule crafting with multi-POV livestream shockwaves"
    },
    trackPresetId: "qidian_serial",
    narrativeMode: "standard_webnovel",
    rhythmTier: "B",
    routingKeywords: "国运 民俗 中式恐怖",
    cadenceRule:
      "以古卷短句设局与四重信息差反应套娃撑满张力，严控公屏弹幕精炼不水字数。"
  },
  {
    id: "history_prodigal",
    workspaceTypes: ["long"],
    genres: ["历史", "军事"],
    label: {
      "zh-CN": "历史脑洞 · 毒士阳谋与家门崛起（推荐）",
      "en-US": "Historical brainhole · ruthless wit & family rise"
    },
    hint: {
      "zh-CN": "律法/经济算账反客为主，或每日加点护姐兴家、朝堂舌战震百官",
      "en-US":
        "Legal/economic outmaneuvering, family protection, and court debates"
    },
    trackPresetId: "qidian_serial",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "历史 毒士 权谋 败家",
    cadenceRule:
      "用身份礼法与利益账本制造选择压力，让常规计策先碰壁，再以反常识阳谋或实打实的家底增长撬动格局。"
  },
  {
    id: "history_folk_farming",
    workspaceTypes: ["long"],
    genres: ["历史"],
    label: {
      "zh-CN": "古代市井 · 醒木说书与寒门经营",
      "en-US": "Ancient slice-of-life · teahouse & trade"
    },
    hint: {
      "zh-CN": "市井茶楼/工坊手艺起家，群像鲜活，细水长流攒人脉与家业",
      "en-US": "Vibrant street-level craft, storytelling, and steady rise"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "历史 经营 种田 市井",
    cadenceRule:
      "扎根市井衣食住行与行会规矩，靠一张巧嘴或独门手艺聚拢人气银钱，拒绝开局造反打仗。"
  },
  {
    id: "fantasy_lord",
    workspaceTypes: ["long"],
    genres: ["奇幻", "游戏"],
    label: {
      "zh-CN": "全民领主 · 基建钞能力与词条发育（推荐）",
      "en-US": "Lord & game progression · territory & affix build"
    },
    hint: {
      "zh-CN":
        "开局机制反差（无兵营给巨款 / 极品词条打捞），靠资源置换与基建碾压",
      "en-US":
        "Asymmetric starting perks, territory building, and economic snowballing"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "奇幻 领主 基建 游戏 词条",
    cadenceRule:
      "通过区域频道对比、领地物资调配、流民忠诚度经营与副本词条搭配制造高频发育爽感。"
  },
  {
    id: "game_arena_light",
    workspaceTypes: ["long"],
    genres: ["游戏"],
    label: {
      "zh-CN": "竞技副本 · 赛场首秀与系统整活",
      "en-US": "Esports & sports · clutch debut & system antics"
    },
    hint: {
      "zh-CN": "赛点危机替补登场 + 离谱神技反差翻盘 + 教练解说破防",
      "en-US":
        "Clutch match debuts, absurd skill mechanics, and caster reactions"
    },
    trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "游戏 竞技 脑洞 系统",
    cadenceRule: "聚焦赛场关键回合博弈与场边观众解说反应，节奏明快带冷幽默。"
  },
  {
    id: "romance_modern",
    workspaceTypes: ["long"],
    genres: ["言情"],
    label: {
      "zh-CN": "现言豪门 · 暧昧推拉与作精/先婚后爱（推荐）",
      "en-US": "Modern romance · high-tension push-pull"
    },
    hint: {
      "zh-CN": "双主角零帧同框破冰，高频问句试探、微表情拉扯与高甜护短",
      "en-US":
        "Immediate leads chemistry, pointed questions, and micro-sensory tension"
    },
    trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "言情 现言 职场 暧昧 先婚后爱",
    cadenceRule:
      "开篇前300字双主角直接同框建立关系张力，允许外部事件极简，把75%篇幅砸进呼吸、眼神、称谓变化与清醒主权。"
  },
  {
    id: "romance_apocalypse",
    workspaceTypes: ["long"],
    genres: ["言情", "末世"],
    label: {
      "zh-CN": "末世穿书 · 清醒自救与反派救赎",
      "en-US": "Dark salvation · survival & villain redemption"
    },
    hint: {
      "zh-CN":
        "拒绝恶毒女配剧本，低感叹克制张力，一边攒物资自救一边驯服危险男主",
      "en-US":
        "Self-rescue in danger, restrained tension, and taming a perilous lead"
    },
    trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "末世 言情 救赎 阴湿",
    cadenceRule:
      "用克制感官对比写活危险亲密感与求生账目，高潮后必留室内疗伤升温章。"
  },
  {
    id: "ancient_melon",
    workspaceTypes: ["long"],
    genres: ["古言"],
    label: {
      "zh-CN": "古言脑洞 · 读心吃瓜与满朝团宠（推荐）",
      "en-US": "Historical brainhole · mind-reading & court gossip"
    },
    hint: {
      "zh-CN":
        "替兄上朝/认亲现场心声泄露，表面端庄稳重 vs 内心吃瓜吐槽引爆全场",
      "en-US":
        "Leaked inner monologue turning solemn court/family scenes into comedy"
    },
    trackPresetId: "brainhole_light",
    narrativeMode: "standard_webnovel",
    rhythmTier: "B",
    routingKeywords: "古言 读心 吃瓜 脑洞 轻喜",
    cadenceRule:
      "以【心声吃瓜框】与满朝权贵憋笑破防的错位反应为核心放大器，轻松改写炮灰命运，零苦情受虐。"
  },
  {
    id: "ancient_revenge",
    workspaceTypes: ["long"],
    genres: ["古言"],
    label: {
      "zh-CN": "宫斗宅斗 · 清醒设局与逃离强权",
      "en-US": "Court & manor intrigue · sharp traps & sovereignty"
    },
    hint: {
      "zh-CN": "请君入瓮物证封喉，或深宅步步筹谋破局，礼法压迫与宿命感拉满",
      "en-US":
        "Evidence-backed traps, poised counter-strikes, and deep emotional pull"
    },
    trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "古言 宅斗 真假千金 复仇",
    cadenceRule:
      "拒绝苦情挨打，以宗法账目物证借力打力，写足门第仪态崩塌与上位者失控。"
  },
  {
    id: "era_farming",
    workspaceTypes: ["long"],
    genres: ["年代"],
    label: {
      "zh-CN": "年代种田 · 家属院签到与科研致富（推荐）",
      "en-US": "Period slice-of-life · compound warmth & career rise"
    },
    hint: {
      "zh-CN": "七零八零筒子楼烟火气、空间签到/学霸进修、闷声攒钱与对照组破防",
      "en-US":
        "1970s–80s neighborhood warmth, steady income ledger, and foil contrast"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "年代 种田 边关 发配 经营",
    cadenceRule:
      "用票证物价、锅灶饭香与邻里人情立住年代质感，主角顺风顺水搞事业攒家底，靠实打实的好日子让对照组眼红。"
  },
  {
    id: "short_family_slap",
    workspaceTypes: ["short"],
    genres: ["世情", "其他"],
    label: {
      "zh-CN": "世情反杀 · 清醒止损与证据封喉（推荐）",
      "en-US": "Social & family · clean break & hard evidence"
    },
    hint: {
      "zh-CN":
        "前60字偏心/夺功刺痛入局，1500字亮出首份铁证卡点，层层反噬零鸡汤",
      "en-US":
        "Immediate betrayal hook, 1,500-char evidence cliffhanger, zero moralizing"
    },
    trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "短篇 世情 打脸",
    cadenceRule:
      "前500字钉死付出与背叛落差，1500字精准卡在不可逆切割与铁证露角前0.5秒，70%篇幅写加害者失态反噬。"
  },
  {
    id: "short_melon_light",
    workspaceTypes: ["short"],
    genres: ["世情", "科幻", "其他"],
    label: {
      "zh-CN": "短篇脑洞 · 弹幕剧透与读心轻喜反杀",
      "en-US": "Short brainhole · bullet-chat spoilers & witty turn"
    },
    hint: {
      "zh-CN": "眼前突发弹幕/读心剧透，顺水推舟把算计当场送回对方脸上",
      "en-US":
        "Sudden bullet-chat/mind-read spoilers enabling witty instant turnarounds"
    },
    trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "短篇 脑洞 吃瓜 读心 弹幕",
    cadenceRule:
      "用极简弹幕/心声框点破眼前骗局，主角不动声色借力反将一军，节奏轻快解气。"
  },
  {
    id: "short_wife_chasing",
    workspaceTypes: ["short"],
    genres: ["追妻"],
    label: {
      "zh-CN": "追妻断舍离 · 彻底抽身与不可逆代价（推荐）",
      "en-US": "Clean-break reckoning · irreversible departure"
    },
    hint: {
      "zh-CN": "冷静办妥注销/离职/离婚手续离场，绝不回头原谅",
      "en-US": "Calm, irreversible exit followed by cascading regret"
    },
    trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "短篇 追妻 情绪",
    cadenceRule:
      "删去哭诉内耗，用平静签署的回执单与空荡房间引爆对方迟来的恐慌崩塌。"
  },
  {
    id: "short_mystery_rules",
    workspaceTypes: ["short"],
    genres: ["悬疑", "科幻"],
    label: {
      "zh-CN": "短篇悬疑 · 异常规则与细思极恐反转（推荐）",
      "en-US": "Short mystery · eerie rules & chilling twist"
    },
    hint: {
      "zh-CN": "日常违和感切入，1500字触发隐藏死线，草蛇灰线终局颠覆",
      "en-US": "Everyday uncanny detail escalating to a 1,500-char rule twist"
    },
    trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "短篇 悬疑 规则怪谈",
    cadenceRule:
      "每段埋1处可回溯感官违和细节，1500字翻出第一层恐怖真相，结尾冷冽定格。"
  }
];

export function genreSuitesForSelection(
  workspaceType: "short" | "long",
  genre: string
): readonly WebnovelGenreSuiteProfile[] {
  const normalized = genre.trim();
  const exact = WEBNOVEL_GENRE_SUITES.filter(
    (suite) =>
      suite.workspaceTypes.includes(workspaceType) &&
      suite.genres.includes(normalized)
  );
  if (exact.length > 0) return exact;
  return WEBNOVEL_GENRE_SUITES.filter((suite) =>
    suite.workspaceTypes.includes(workspaceType)
  ).slice(0, 4);
}

export function resolveGenreSuiteProfile(
  workspaceType: "short" | "long",
  genre: string,
  suiteId?: string | null
): WebnovelGenreSuiteProfile {
  const candidates = genreSuitesForSelection(workspaceType, genre);
  return (
    (suiteId
      ? WEBNOVEL_GENRE_SUITES.find(
          (suite) =>
            suite.id === suiteId && suite.workspaceTypes.includes(workspaceType)
        )
      : undefined) ?? candidates[0]!
  );
}

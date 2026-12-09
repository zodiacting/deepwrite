import type { WebnovelGenreSuiteProfile } from "../webnovelGenreSuites";

export const apocalypseOpeners: readonly WebnovelGenreSuiteProfile[] = [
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
    genres: ["末世", "科幻", "种田"],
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
    routingKeywords: "末日基建 末日 求生 囤货 车队",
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
  }
];

export const suspenseOpeners: readonly WebnovelGenreSuiteProfile[] = [
  {
    id: "suspense_folklore_detective",
    workspaceTypes: ["long"],
    genres: ["悬疑"],
    label: {
      "zh-CN": "民俗刑侦 · 走阴禁忌与法医探案（推荐）",
      "en-US": "Folklore & forensics · eerie cases & deduction"
    },
    hint: {
      "zh-CN": "偶遇线索与未知代价/尸检反常物证切入，单元诡案剥笋推进 + 轻喜算账调剂",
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
  }
];

export const fantasyGameOpeners: readonly WebnovelGenreSuiteProfile[] = [
  {
    id: "fantasy_lord",
    workspaceTypes: ["long"],
    genres: ["奇幻", "游戏", "种田"],
    label: {
      "zh-CN": "全民领主 · 基建钞能力与词条发育（推荐）",
      "en-US": "Lord & game progression · territory & affix build"
    },
    hint: {
      "zh-CN":
        "开局机制反差（资源缺口与意外筹码 / 极品词条打捞），靠资源置换与基建碾压",
      "en-US":
        "Asymmetric starting perks, territory building, and economic snowballing"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "全民领主 基建钞能力 词条发育",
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
      "zh-CN": "临场变局与临危接手 + 离谱神技反差翻盘 + 教练解说破防",
      "en-US":
        "Clutch match debuts, absurd skill mechanics, and caster reactions"
    },
    trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "竞技副本 赛场首秀 系统整活 电竞",
    cadenceRule: "聚焦赛场关键回合博弈与场边观众解说反应，节奏明快带冷幽默。"
  }
];

export const additionalScifiSuspenseFantasyGameSuites: readonly WebnovelGenreSuiteProfile[] =
  [
    {
      id: "scifi_female_interstellar_farming",
      workspaceTypes: ["long"],
      genres: ["科幻", "种田", "言情"],
      label: {
        "zh-CN": "女频星际 · 古地球美食种田与精神力治愈",
        "en-US": "Women's interstellar farming · Earth cuisine and healing"
      },
      hint: {
        "zh-CN": "以稀缺作物与即时生存需求起步，慢慢搭起育种与供餐生意",
        "en-US":
          "Earth crops and cooking grow into an interstellar farming business with healing stakes"
      },
      trackPresetId: "craft_farming",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "女频星际 古地球美食 星际 科幻",
      cadenceRule:
        "每章核算种苗、产量与供餐成本，精神力治愈随具体食材和人物反应逐步验证，先兑现一份订单或一项育种进展。"
    },
    {
      id: "scifi_female_mecha_academy",
      workspaceTypes: ["long"],
      genres: ["科幻", "言情"],
      label: {
        "zh-CN": "女频星际 · 废柴军校单兵与机甲大赛大女主",
        "en-US":
          "Women's interstellar mecha · academy underdog and tournament rise"
      },
      hint: {
        "zh-CN": "让被低估的军校生靠机甲实测与团队决策改写排名",
        "en-US":
          "An underestimated cadet earns her place through mecha trials and team decisions"
      },
      trackPresetId: "fanqie_fast",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "女频星际 废柴军校 机甲大赛 星际 科幻",
      cadenceRule:
        "开篇亮出一项军事训练或机甲测试的硬限制，由女主选策略并承担取舍，用比分或队友行动兑现突破，保留下一场的明确压力。"
    },
    {
      id: "scifi_deep_space_cyber",
      workspaceTypes: ["long"],
      genres: ["科幻"],
      label: {
        "zh-CN": "硬核科幻 · 深空舰队文明争霸与赛博义体",
        "en-US": "Hard sci-fi · deep-space fleets and cybernetic bodies"
      },
      hint: {
        "zh-CN": "深空资源约束与义体代价共同推动文明谈判和舰队抉择",
        "en-US":
          "Resource limits and costly augmentations shape fleet decisions and first contact"
      },
      trackPresetId: "qidian_serial",
      narrativeMode: "standard_webnovel",
      rhythmTier: "B",
      routingKeywords: "硬核科幻 深空舰队 赛博朋克",
      cadenceRule:
        "每章从一条可验证的技术约束或通信异常推进，一次只展开一个文明决策，用补给、延迟或义体代价兑现它的后果。"
    },
    {
      id: "apocalypse_female_hoarding_solo",
      workspaceTypes: ["long"],
      genres: ["末世", "种田", "言情"],
      label: {
        "zh-CN": "女频末世 · 天灾空间百亿囤货与独美/旅馆经营",
        "en-US": "Women's apocalypse · independent survival and a shelter inn"
      },
      hint: {
        "zh-CN": "从灾前清单到灾后旅馆，把库存、入住规则和人情边界写清",
        "en-US":
          "Track stockpiles, house rules, and personal boundaries in a post-disaster inn"
      },
      trackPresetId: "craft_farming",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "女频末世 末日 求生 囤货",
      cadenceRule:
        "首章用预警时限与库存缺口立局，逐章兑现补给、床位或客源的变化，由女主掌握交易与收留规则，以经营代价推动人际抉择。"
    },
    {
      id: "suspense_female_infinite_flow",
      workspaceTypes: ["long"],
      genres: ["悬疑", "快穿", "言情"],
      label: {
        "zh-CN": "女频无限流 · 诡异副本高智大女主与危险搭档",
        "en-US":
          "Women's infinite flow · eerie instances and a dangerous partner"
      },
      hint: {
        "zh-CN": "一条规则、一处例外，引女主主动试探副本和搭档的底线",
        "en-US":
          "A sharp heroine tests uncanny instance rules and her uneasy alliance"
      },
      trackPresetId: "qidian_serial",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "女频无限流 悬疑 规则怪谈 死考",
      cadenceRule:
        "每个副本先给一条可试探的规则和一处可回溯的例外，女主用选择验证推理，同场写搭档如何改变风险，通关留下跨副本线索。"
    },
    {
      id: "suspense_female_forensic",
      workspaceTypes: ["long"],
      genres: ["悬疑", "言情"],
      label: {
        "zh-CN": "女频刑侦 · 单元奇案推理与双强宿命搭档",
        "en-US": "Women's forensic mystery · case files and an expert duo"
      },
      hint: {
        "zh-CN": "从可复核的物证到搭档交锋，用专业判断推进单元奇案",
        "en-US":
          "Trace verifiable evidence while two experts learn to trust each other's judgment"
      },
      trackPresetId: "qidian_serial",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "悬疑 刑侦 法医 尸检 暧昧",
      cadenceRule:
        "先给可复核的尸检或现场细节，再让两位搭档用不同专业提出并筛掉假设，默契与分歧随证据推进，结案交代关键因果。"
    },
    {
      id: "fantasy_female_villainess",
      workspaceTypes: ["long"],
      genres: ["奇幻", "言情"],
      label: {
        "zh-CN": "女频西幻 · 恶役千金/魔法药剂经营与公爵推拉",
        "en-US": "Women's Western fantasy · villainess, potions, and a duke"
      },
      hint: {
        "zh-CN": "用药剂铺翻转恶役名声，让契约和谈判牵动人物关系",
        "en-US":
          "A villainess uses her potion shop to reclaim her reputation and bargain with a duke"
      },
      trackPresetId: "female_emotion",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "C",
      routingKeywords: "西幻 恶役 奇幻 女频玄幻 暧昧 经营",
      cadenceRule:
        "用药剂订单或契约危机开篇，女主自己定价格、承诺与关系边界，用一次交付或拒绝推动信誉和同场情绪。"
    },
    {
      id: "fantasy_mystic_steampunk",
      workspaceTypes: ["long"],
      genres: ["奇幻", "悬疑"],
      label: {
        "zh-CN": "诡秘奇幻 · 蒸汽朋克序列魔药与神秘学探秘",
        "en-US":
          "Occult fantasy · steampunk, potion ranks, and arcane mysteries"
      },
      hint: {
        "zh-CN": "用蒸汽城区的一桩异常带出魔药规则与使用代价",
        "en-US":
          "A steampunk district's anomaly reveals a potion rule and its cost"
      },
      trackPresetId: "qidian_serial",
      narrativeMode: "standard_webnovel",
      rhythmTier: "B",
      routingKeywords: "诡秘奇幻 蒸汽魔药 西幻 规则怪谈",
      cadenceRule:
        "以生活中一处可复核的异常开场，每章验证一条规则或承担一次魔药代价，阶段揭谜回扣先前物证并留下可追的新疑点。"
    },
    {
      id: "game_fourth_calamity",
      workspaceTypes: ["long"],
      genres: ["游戏", "奇幻", "种田"],
      label: {
        "zh-CN": "第四天灾 · 幕后游戏策划与召唤玩家种田基建",
        "en-US": "Fourth calamity · summoning players to build a settlement"
      },
      hint: {
        "zh-CN": "把领地需求写成玩家任务，靠出乎意料的完成方式推进基建",
        "en-US":
          "Settlement needs become player quests with surprising solutions"
      },
      trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "第四天灾 幕后游戏策划 全民领主",
      cadenceRule:
        "每章发布一项有资源上限的领地任务，写玩家的意外解法与策划者的取舍，用落地建筑或产能回报承接下一轮任务。"
    },
    {
      id: "game_female_vrmmo_esports",
      workspaceTypes: ["long"],
      genres: ["游戏", "言情"],
      label: {
        "zh-CN": "女频游戏 · 全息生活玩家种田基建 / 电竞双强甜爽",
        "en-US": "Women's gaming · VR homesteading or competitive romance"
      },
      hint: {
        "zh-CN": "从全息生产与交易，或双强战术配合中兑现成长与糖点",
        "en-US":
          "Earn visible progress and chemistry through VR trades or esports teamwork"
      },
      trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "女频游戏 全息 电竞双强",
      cadenceRule:
        "选定生活经营或赛场主轴，每章只解一个产能或战术瓶颈，通过同场协作与兑现过的承诺写关系推进。"
    }
  ];

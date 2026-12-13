import type { WebnovelGenreSuiteProfile } from "../webnovelGenreSuites";

export const apocalypseOpeners: readonly WebnovelGenreSuiteProfile[] = [
  {
    id: "wasteland_craft",
    workspaceTypes: ["long"],
    genres: ["科幻", "末世"],
    label: {"zh-CN": "废土手艺 · 技艺与生活", "en-US": "Wasteland craft · ingenuity and life"},
 hint: {"zh-CN": "手艺怎样让废土生活有了新的可能？", "en-US": "Explore Wasteland craft · ingenuity and life through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "废土 手艺 黑作坊 经营 生活",
    cadenceRule:
      "可选视角：手艺怎样让废土生活有了新的可能？"
  },
  {
    id: "apocalypse_hoarding",
    workspaceTypes: ["long"],
    genres: ["末世", "科幻", "种田"],
    label: {"zh-CN": "末日基建 · 囤货安全屋与庇护经营", "en-US": "Apocalypse shelter · hoarding & base building"},
 hint: {"zh-CN": "一处能躲避危险的地方怎样变成家？", "en-US": "Explore Apocalypse shelter · hoarding & base building through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "末日基建 末日 求生 囤货 车队",
    cadenceRule:
      "可选视角：一处能躲避危险的地方怎样变成家？"
  },
  {
    id: "apocalypse_convoy",
    workspaceTypes: ["long"],
    genres: ["末世", "科幻"],
    label: {"zh-CN": "灾变求生 · 限次解析与高危突围", "en-US": "Cataclysm survival · limited-quota deduction"},
 hint: {"zh-CN": "熟悉的环境失效后，人如何决定去留？", "en-US": "Explore Cataclysm survival · limited-quota deduction through the characters’ own choices."},
 trackPresetId: "fanqie_fast",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "末日 求生 解析",
    cadenceRule:
      "可选视角：熟悉的环境失效后，人如何决定去留？"
  }
];

export const suspenseOpeners: readonly WebnovelGenreSuiteProfile[] = [
  {
    id: "suspense_folklore_detective",
    workspaceTypes: ["long"],
    genres: ["悬疑"],
    label: {"zh-CN": "民俗刑侦 · 走阴禁忌与法医探案", "en-US": "Folklore & forensics · eerie cases & deduction"},
 hint: {"zh-CN": "同一件怪事，在当地人与调查者眼中有何不同？", "en-US": "Explore Folklore & forensics · eerie cases & deduction through the characters’ own choices."},
 trackPresetId: "qidian_serial",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "悬疑 灵异 走阴 法医 刑侦",
    cadenceRule:
      "可选视角：同一件怪事，在当地人与调查者眼中有何不同？"
  },
  {
    id: "suspense_death_game",
    workspaceTypes: ["long"],
    genres: ["悬疑"],
    label: {"zh-CN": "规则死考 · 噩梦游戏与高智博弈", "en-US": "Death game · rule horror & mind games"},
 hint: {"zh-CN": "人在不完全了解规则时会相信什么？", "en-US": "Explore Death game · rule horror & mind games through the characters’ own choices."},
 trackPresetId: "fanqie_fast",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "悬疑 规则怪谈 死考",
    cadenceRule:
      "可选视角：人在不完全了解规则时会相信什么？"
  },
  {
    id: "suspense_guoyun",
    workspaceTypes: ["long"],
    genres: ["悬疑"],
    label: {"zh-CN": "国运民俗 · 跨国直播与古卷设局", "en-US": "National-fate livestream · folklore trap design"},
 hint: {"zh-CN": "民俗中的不同理解如何影响共同命运？", "en-US": "Explore National-fate livestream · folklore trap design through the characters’ own choices."},
 trackPresetId: "qidian_serial",
    narrativeMode: "standard_webnovel",
    rhythmTier: "B",
    routingKeywords: "国运 民俗 中式恐怖",
    cadenceRule:
      "可选视角：民俗中的不同理解如何影响共同命运？"
  }
];

export const fantasyGameOpeners: readonly WebnovelGenreSuiteProfile[] = [
  {
    id: "fantasy_lord",
    workspaceTypes: ["long"],
    genres: ["奇幻", "游戏", "种田"],
    label: {"zh-CN": "全民领主 · 基建钞能力与词条发育", "en-US": "Lord & game progression · territory & affix build"},
 hint: {"zh-CN": "领地里的不同人想过怎样的生活？", "en-US": "Explore Lord & game progression · territory & affix build through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "全民领主 基建钞能力 词条发育",
    cadenceRule:
      "可选视角：领地里的不同人想过怎样的生活？"
  },
  {
    id: "game_arena_light",
    workspaceTypes: ["long"],
    genres: ["游戏"],
    label: {"zh-CN": "竞技副本 · 赛场首秀与系统整活", "en-US": "Esports & sports · clutch debut & system antics"},
 hint: {"zh-CN": "赛场上的临场判断会带来什么意外？", "en-US": "Explore Esports & sports · clutch debut & system antics through the characters’ own choices."},
 trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "竞技副本 赛场首秀 系统整活 电竞",
    cadenceRule: "可选视角：赛场上的临场判断会带来什么意外？"
  }
];

export const additionalScifiSuspenseFantasyGameSuites: readonly WebnovelGenreSuiteProfile[] =
  [
    {
      id: "scifi_female_interstellar_farming",
      workspaceTypes: ["long"],
      genres: ["科幻", "种田", "言情"],
      label: {"zh-CN": "女频星际 · 古地球美食种田与精神力治愈", "en-US": "Women's interstellar farming · Earth cuisine and healing"},
 hint: {"zh-CN": "熟悉的味道在陌生文明里意味着什么？", "en-US": "Explore Women's interstellar farming · Earth cuisine and healing through the characters’ own choices."},
 trackPresetId: "craft_farming",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "女频星际 古地球美食 星际 科幻",
      cadenceRule:
        "可选视角：熟悉的味道在陌生文明里意味着什么？"
    },
    {
      id: "scifi_female_mecha_academy",
      workspaceTypes: ["long"],
      genres: ["科幻", "言情"],
      label: {"zh-CN": "女频星际 · 废柴军校单兵与机甲大赛大女主", "en-US": "Women's interstellar mecha · academy underdog and tournament rise"},
 hint: {"zh-CN": "她如何从学习中找到自己的长处？", "en-US": "Explore Women's interstellar mecha · academy underdog and tournament rise through the characters’ own choices."},
 trackPresetId: "fanqie_fast",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "女频星际 废柴军校 机甲大赛 星际 科幻",
      cadenceRule:
        "可选视角：她如何从学习中找到自己的长处？"
    },
    {
      id: "scifi_deep_space_cyber",
      workspaceTypes: ["long"],
      genres: ["科幻"],
      label: {"zh-CN": "硬核科幻 · 深空舰队文明争霸与赛博义体", "en-US": "Hard sci-fi · deep-space fleets and cybernetic bodies"},
 hint: {"zh-CN": "技术改变了哪些原以为不变的生活常识？", "en-US": "Explore Hard sci-fi · deep-space fleets and cybernetic bodies through the characters’ own choices."},
 trackPresetId: "qidian_serial",
      narrativeMode: "standard_webnovel",
      rhythmTier: "B",
      routingKeywords: "硬核科幻 深空舰队 赛博朋克",
      cadenceRule:
        "可选视角：技术改变了哪些原以为不变的生活常识？"
    },
    {
      id: "apocalypse_female_hoarding_solo",
      workspaceTypes: ["long"],
      genres: ["末世", "种田", "言情"],
      label: {"zh-CN": "女频末世 · 天灾空间百亿囤货与独美/旅馆经营", "en-US": "Women's apocalypse · independent survival and a shelter inn"},
 hint: {"zh-CN": "独处和结伴之间，她会如何选择？", "en-US": "Explore Women's apocalypse · independent survival and a shelter inn through the characters’ own choices."},
 trackPresetId: "craft_farming",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "女频末世 末日 求生 囤货",
      cadenceRule:
        "可选视角：独处和结伴之间，她会如何选择？"
    },
    {
      id: "suspense_female_infinite_flow",
      workspaceTypes: ["long"],
      genres: ["悬疑", "快穿", "言情"],
      label: {"zh-CN": "女频无限流 · 诡异副本高智大女主与危险搭档", "en-US": "Women's infinite flow · eerie instances and a dangerous partner"},
 hint: {"zh-CN": "陌生规则下，同行者为何能够互相信任？", "en-US": "Explore Women's infinite flow · eerie instances and a dangerous partner through the characters’ own choices."},
 trackPresetId: "qidian_serial",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "女频无限流 悬疑 规则怪谈 死考",
      cadenceRule:
        "可选视角：陌生规则下，同行者为何能够互相信任？"
    },
    {
      id: "suspense_female_forensic",
      workspaceTypes: ["long"],
      genres: ["悬疑", "言情"],
      label: {"zh-CN": "女频刑侦 · 单元奇案推理与双强宿命搭档", "en-US": "Women's forensic mystery · case files and an expert duo"},
 hint: {"zh-CN": "案件中的不同声音如何改变她对事实的判断？", "en-US": "Explore Women's forensic mystery · case files and an expert duo through the characters’ own choices."},
 trackPresetId: "qidian_serial",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "悬疑 刑侦 法医 尸检 暧昧",
      cadenceRule:
        "可选视角：案件中的不同声音如何改变她对事实的判断？"
    },
    {
      id: "fantasy_female_villainess",
      workspaceTypes: ["long"],
      genres: ["奇幻", "言情"],
      label: {"zh-CN": "女频西幻 · 恶役千金/魔法药剂经营与公爵推拉", "en-US": "Women's Western fantasy · villainess, potions, and a duke"},
 hint: {"zh-CN": "面对他人早有的成见，她如何定义自己？", "en-US": "Explore Women's Western fantasy · villainess, potions, and a duke through the characters’ own choices."},
 trackPresetId: "female_emotion",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "C",
      routingKeywords: "西幻 恶役 奇幻 女频玄幻 暧昧 经营",
      cadenceRule:
        "可选视角：面对他人早有的成见，她如何定义自己？"
    },
    {
      id: "fantasy_mystic_steampunk",
      workspaceTypes: ["long"],
      genres: ["奇幻", "悬疑"],
      label: {"zh-CN": "诡秘奇幻 · 蒸汽朋克序列魔药与神秘学探秘", "en-US": "Occult fantasy · steampunk, potion ranks, and arcane mysteries"},
 hint: {"zh-CN": "世界日常的表面下隐藏了怎样的秩序？", "en-US": "Explore Occult fantasy · steampunk, potion ranks, and arcane mysteries through the characters’ own choices."},
 trackPresetId: "qidian_serial",
      narrativeMode: "standard_webnovel",
      rhythmTier: "B",
      routingKeywords: "诡秘奇幻 蒸汽魔药 西幻 规则怪谈",
      cadenceRule:
        "可选视角：世界日常的表面下隐藏了怎样的秩序？"
    },
    {
      id: "game_fourth_calamity",
      workspaceTypes: ["long"],
      genres: ["游戏", "奇幻", "种田"],
      label: {"zh-CN": "第四天灾 · 幕后游戏策划与召唤玩家种田基建", "en-US": "Fourth calamity · summoning players to build a settlement"},
 hint: {"zh-CN": "玩家的自由意志怎样改变设计者的预期？", "en-US": "Explore Fourth calamity · summoning players to build a settlement through the characters’ own choices."},
 trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "第四天灾 幕后游戏策划 全民领主",
      cadenceRule:
        "可选视角：玩家的自由意志怎样改变设计者的预期？"
    },
    {
      id: "game_female_vrmmo_esports",
      workspaceTypes: ["long"],
      genres: ["游戏", "言情"],
      label: {"zh-CN": "女频游戏 · 全息生活玩家种田基建 / 电竞双强甜爽", "en-US": "Women's gaming · VR homesteading or competitive romance"},
 hint: {"zh-CN": "虚拟世界里建立的关系怎样影响真实生活？", "en-US": "Explore Women's gaming · VR homesteading or competitive romance through the characters’ own choices."},
 trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "女频游戏 全息 电竞双强",
      cadenceRule:
        "可选视角：虚拟世界里建立的关系怎样影响真实生活？"
    }
  ];

import type { WebnovelGenreSuiteProfile } from "../webnovelGenreSuites";

export const wuxiaMilitaryRealismSuites: readonly WebnovelGenreSuiteProfile[] =
  [
    {
      id: "wuxia_inn_storyteller",
      workspaceTypes: ["long"],
      genres: ["武侠"],
      label: {"zh-CN": "综武轻喜 · 江湖客栈经营与说书盘点签到", "en-US": "Martial-arts comedy · innkeeping and storytelling"},
 hint: {"zh-CN": "来往江湖人的传闻与真相有什么不同？", "en-US": "Explore Martial-arts comedy · innkeeping and storytelling through the characters’ own choices."},
 trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "武侠 江湖 客栈 历史 轻喜 经营",
      cadenceRule:
        "可选视角：来往江湖人的传闻与真相有什么不同？"
    },
    {
      id: "wuxia_dark_blade",
      workspaceTypes: ["long"],
      genres: ["武侠", "悬疑"],
      label: {"zh-CN": "硬派武侠 · 锦衣卫/六扇门诡案与冷峻刀客", "en-US": "Hard-edged martial arts · strange cases and a lone blade"},
 hint: {"zh-CN": "江湖道义和身负的职责何时会相悖？", "en-US": "Explore Hard-edged martial arts · strange cases and a lone blade through the characters’ own choices."},
 trackPresetId: "fanqie_fast",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "武侠 锦衣卫 江湖 妖魔 镇魔 刑侦",
      cadenceRule:
        "可选视角：江湖道义和身负的职责何时会相悖？"
    },
    {
      id: "wuxia_female_jianghu",
      workspaceTypes: ["long"],
      genres: ["武侠", "言情"],
      label: {"zh-CN": "女频武侠 · 飒爽侠女闯江湖与宿敌双强推拉", "en-US": "Women's martial arts · a wandering heroine and her rival"},
 hint: {"zh-CN": "各有追求的人如何理解彼此的坚持？", "en-US": "Explore Women's martial arts · a wandering heroine and her rival through the characters’ own choices."},
 trackPresetId: "female_emotion",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "C",
      routingKeywords: "武侠 江湖 女频玄幻 暧昧 大女主",
      cadenceRule:
        "可选视角：各有追求的人如何理解彼此的坚持？"
    },
    {
      id: "military_spy_wartime",
      workspaceTypes: ["long"],
      genres: ["军事", "历史"],
      label: {"zh-CN": "谍战抗战 · 敌后潜伏博弈与军工手搓强军", "en-US": "Wartime espionage · undercover loyalties and industrial logistics"},
 hint: {"zh-CN": "长期隐藏身份如何影响人与人的信任？", "en-US": "Explore Wartime espionage · undercover loyalties and industrial logistics through the characters’ own choices."},
 trackPresetId: "qidian_serial",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "军事 谍战 抗战 历史 毒士 权谋",
      cadenceRule:
        "可选视角：长期隐藏身份如何影响人与人的信任？"
    },
    {
      id: "military_modern_special",
      workspaceTypes: ["long"],
      genres: ["军事", "都市"],
      label: {"zh-CN": "现代军旅 · 新兵连逆袭与特种演习锋芒", "en-US": "Modern military fiction · recruit comeback and field exercises"},
 hint: {"zh-CN": "个人理想如何在集体生活里改变？", "en-US": "Explore Modern military fiction · recruit comeback and field exercises through the characters’ own choices."},
 trackPresetId: "fanqie_fast",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "军事 军旅 都市 高武 热血",
      cadenceRule:
        "可选视角：个人理想如何在集体生活里改变？"
    },
    {
      id: "realism_profession_growth",
      workspaceTypes: ["long"],
      genres: ["现实", "都市"],
      label: {"zh-CN": "现实行业 · 基层晋升与医疗/律政硬核职场", "en-US": "Workplace realism · advancement in medicine or law"},
 hint: {"zh-CN": "一个人如何学会为自己的专业判断负责？", "en-US": "Explore Workplace realism · advancement in medicine or law through the characters’ own choices."},
 trackPresetId: "qidian_serial",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "现实行业 都市日常 职场",
      cadenceRule:
        "可选视角：一个人如何学会为自己的专业判断负责？"
    },
    {
      id: "realism_female_healing",
      workspaceTypes: ["long"],
      genres: ["现实", "言情"],
      label: {"zh-CN": "现实女频 · 女性觉醒重启与烟火治愈群像", "en-US": "Women's realist fiction · starting over and everyday healing"},
 hint: {"zh-CN": "当原来的生活不再合适，她想怎样重新开始？", "en-US": "Explore Women's realist fiction · starting over and everyday healing through the characters’ own choices."},
 trackPresetId: "female_emotion",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "C",
      routingKeywords: "现实 职场 言情 现言 情绪 大女主",
      cadenceRule:
        "可选视角：当原来的生活不再合适，她想怎样重新开始？"
    }
  ];

export const shortSuites: readonly WebnovelGenreSuiteProfile[] = [
  {
    id: "short_family_slap",
    workspaceTypes: ["short"],
    genres: ["世情", "其他"],
    label: {"zh-CN": "世情反杀 · 清醒止损与自我选择", "en-US": "Social & family · clean break & hard evidence"},
 hint: {"zh-CN": "被忽视的家庭成员如何表达真实意愿？", "en-US": "Explore Social & family · clean break & hard evidence through the characters’ own choices."},
 trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "短篇 世情 打脸",
    cadenceRule:
      "可选视角：被忽视的家庭成员如何表达真实意愿？"
  },
  {
    id: "short_melon_light",
    workspaceTypes: ["short"],
    genres: ["世情", "科幻", "其他"],
    label: {"zh-CN": "短篇脑洞 · 弹幕剧透与读心轻喜反杀", "en-US": "Short brainhole · bullet-chat spoilers & witty turn"},
 hint: {"zh-CN": "多知道一点，会怎样改变日常误会？", "en-US": "Explore Short brainhole · bullet-chat spoilers & witty turn through the characters’ own choices."},
 trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "短篇 脑洞 吃瓜 读心 弹幕",
    cadenceRule:
      "可选视角：多知道一点，会怎样改变日常误会？"
  },
  {
    id: "short_wife_chasing",
    workspaceTypes: ["short"],
    genres: ["追妻"],
    label: {"zh-CN": "追妻断舍离 · 彻底抽身与不可逆代价", "en-US": "Clean-break reckoning · irreversible departure"},
 hint: {"zh-CN": "一段关系结束后，双方各自真正失去了什么？", "en-US": "Explore Clean-break reckoning · irreversible departure through the characters’ own choices."},
 trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "追妻断舍离 追妻 火葬场",
    cadenceRule:
      "可选视角：一段关系结束后，双方各自真正失去了什么？"
  },
  {
    id: "short_mystery_rules",
    workspaceTypes: ["short"],
    genres: ["悬疑", "科幻"],
    label: {"zh-CN": "短篇悬疑 · 异常规则与细思极恐反转", "en-US": "Short mystery · eerie rules & chilling twist"},
 hint: {"zh-CN": "什么细节会让人重新理解已经发生的事？", "en-US": "Explore Short mystery · eerie rules & chilling twist through the characters’ own choices."},
 trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "短篇悬疑 规则怪谈 死考",
    cadenceRule:
      "可选视角：什么细节会让人重新理解已经发生的事？"
  },
  {
    id: "short_ancient_swap_revenge",
    workspaceTypes: ["short"],
    genres: ["世情", "追妻", "其他"],
    label: {"zh-CN": "古言短篇 · 换嫁和离与宫斗重生极速反杀", "en-US": "Short historical romance · marriage swap and swift revenge"},
 hint: {"zh-CN": "古代礼俗下，她能够为自己做何选择？", "en-US": "Explore Short historical romance · marriage swap and swift revenge through the characters’ own choices."},
 trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "古言短篇 换嫁和离 古言 宅斗",
    cadenceRule:
      "可选视角：古代礼俗下，她能够为自己做何选择？"
  },
  {
    id: "short_xianxia_regret",
    workspaceTypes: ["short"],
    genres: ["追妻", "其他"],
    label: {"zh-CN": "仙侠短篇 · 替身挖灵根与全师门火葬场反杀", "en-US": "Short cultivation fantasy · sacrificed stand-in and sect regret"},
 hint: {"zh-CN": "修行与旧情之间，何者值得留下？", "en-US": "Explore Short cultivation fantasy · sacrificed stand-in and sect regret through the characters’ own choices."},
 trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "短篇 仙侠 替身 火葬场 无情道 追妻",
    cadenceRule:
      "可选视角：修行与旧情之间，何者值得留下？"
  },
  {
    id: "short_apocalypse_hoarding_slap",
    workspaceTypes: ["short"],
    genres: ["科幻", "世情"],
    label: {"zh-CN": "末世科幻短篇 · 重生囤货断亲与极寒反杀", "en-US": "Short apocalypse sci-fi · deep freeze, stockpiles, and a clean break"},
 hint: {"zh-CN": "环境剧变会让人重新认识谁？", "en-US": "Explore Short apocalypse sci-fi · deep freeze, stockpiles, and a clean break through the characters’ own choices."},
 trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "末世科幻短篇 囤货断亲 末世",
    cadenceRule:
      "可选视角：环境剧变会让人重新认识谁？"
  },
  {
    id: "short_era_farming_contrast",
    workspaceTypes: ["short"],
    genres: ["世情", "其他"],
    label: {"zh-CN": "年代种田短篇 · 极品分家逆袭与真假千金对照", "en-US": "Short period homestead · a household split and switched heiresses"},
 hint: {"zh-CN": "时代改变了一个家庭的哪些期待？", "en-US": "Explore Short period homestead · a household split and switched heiresses through the characters’ own choices."},
 trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "年代种田短篇 年代 分家 真假千金",
    cadenceRule:
      "可选视角：时代改变了一个家庭的哪些期待？"
  },
  {
    id: "short_sweet_pushpull",
    workspaceTypes: ["short"],
    genres: ["追妻", "世情", "其他"],
    label: {"zh-CN": "甜宠短篇 · 先婚后爱与双向暗恋高糖反转", "en-US": "Short sweet romance · marriage first and mutual pining"},
 hint: {"zh-CN": "彼此的喜欢是怎样被慢慢察觉的？", "en-US": "Explore Short sweet romance · marriage first and mutual pining through the characters’ own choices."},
 trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "甜宠短篇 暧昧推拉 先婚后爱",
    cadenceRule:
      "可选视角：彼此的喜欢是怎样被慢慢察觉的？"
  }
];

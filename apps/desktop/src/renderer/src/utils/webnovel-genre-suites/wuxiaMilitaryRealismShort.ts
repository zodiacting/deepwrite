import type { WebnovelGenreSuiteProfile } from "../webnovelGenreSuites";

export const wuxiaMilitaryRealismSuites: readonly WebnovelGenreSuiteProfile[] =
  [
    {
      id: "wuxia_inn_storyteller",
      workspaceTypes: ["long"],
      genres: ["武侠"],
      label: {
        "zh-CN": "综武轻喜 · 江湖客栈经营与说书盘点签到（推荐）",
        "en-US": "Martial-arts comedy · innkeeping and storytelling"
      },
      hint: {
        "zh-CN": "从临场交易与口述消息引出江湖传闻，用客栈规则化解笑料",
        "en-US":
          "An innkeeper turns martial-world rumors and house rules into comedy"
      },
      trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "武侠 江湖 客栈 历史 轻喜 经营",
      cadenceRule:
        "每章用一桌客人、一则说书传闻或一次有限签到立局，让掌柜的处置带来实收和人情回声，传闻只留下一条可追线索。"
    },
    {
      id: "wuxia_dark_blade",
      workspaceTypes: ["long"],
      genres: ["武侠", "悬疑"],
      label: {
        "zh-CN": "硬派武侠 · 锦衣卫/六扇门诡案与冷峻刀客",
        "en-US": "Hard-edged martial arts · strange cases and a lone blade"
      },
      hint: {
        "zh-CN": "从官衙的一件异案切入，靠证据、规矩与快刀破局",
        "en-US": "An investigator follows hard evidence through an uncanny case"
      },
      trackPresetId: "fanqie_fast",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "武侠 锦衣卫 江湖 妖魔 镇魔 刑侦",
      cadenceRule:
        "先立案发矛盾与追查时限，用物证和江湖规矩逼出对手选择，行动段直写结果及后果，让结案兑现先前证据。"
    },
    {
      id: "wuxia_female_jianghu",
      workspaceTypes: ["long"],
      genres: ["武侠", "言情"],
      label: {
        "zh-CN": "女频武侠 · 飒爽侠女闯江湖与宿敌双强推拉",
        "en-US": "Women's martial arts · a wandering heroine and her rival"
      },
      hint: {
        "zh-CN": "侠女因自己的承诺踏进江湖，在与宿敌并肩或翻脸时兑现情义",
        "en-US":
          "A wandering heroine tests loyalty and chemistry against a capable rival"
      },
      trackPresetId: "female_emotion",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "C",
      routingKeywords: "武侠 江湖 女频玄幻 暧昧 大女主",
      cadenceRule:
        "每场先给侠女独立目的与承诺，借同场交手、交换筹码或守约写双强拉扯，把胜负与关系推进落在各自选择的代价上。"
    },
    {
      id: "military_spy_wartime",
      workspaceTypes: ["long"],
      genres: ["军事", "历史"],
      label: {
        "zh-CN": "谍战抗战 · 敌后潜伏博弈与军工手搓强军（推荐）",
        "en-US":
          "Wartime espionage · undercover loyalties and industrial logistics"
      },
      hint: {
        "zh-CN": "用身份压力、有限情报和物资短缺写敌后的选择与代价",
        "en-US":
          "Cover identities, imperfect intel, and scarce supplies drive wartime suspense"
      },
      trackPresetId: "qidian_serial",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "军事 谍战 抗战 历史 毒士 权谋",
      cadenceRule:
        "每章只推进一项情报判断或供应难题，通过人物的信任选择和承担的代价兑现悬念，阶段回收早先埋下的身份线索。"
    },
    {
      id: "military_modern_special",
      workspaceTypes: ["long"],
      genres: ["军事", "都市"],
      label: {
        "zh-CN": "现代军旅 · 新兵连逆袭与特种演习锋芒",
        "en-US":
          "Modern military fiction · recruit comeback and field exercises"
      },
      hint: {
        "zh-CN": "用新兵连可见的训练目标、队友磨合与演习考核写成长",
        "en-US":
          "A recruit earns trust through training benchmarks and team exercises"
      },
      trackPresetId: "fanqie_fast",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "军事 军旅 都市 高武 热血",
      cadenceRule:
        "一章聚焦一项可观察的考核与团队分工，先给个人短板和时间压力，再用成绩、信任或资格变化兑现训练成果。"
    },
    {
      id: "realism_profession_growth",
      workspaceTypes: ["long"],
      genres: ["现实", "都市"],
      label: {
        "zh-CN": "现实行业 · 基层晋升与医疗/律政硬核职场（推荐）",
        "en-US": "Workplace realism · advancement in medicine or law"
      },
      hint: {
        "zh-CN": "让一件具体业务难题带出岗位约束、责任与向上成长",
        "en-US":
          "Concrete cases reveal workplace procedures, accountability, and advancement"
      },
      trackPresetId: "qidian_serial",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "现实行业 都市日常 职场",
      cadenceRule:
        "每章锁定一个业务判断，交代流程、权限与责任，靠事后反馈兑现专业进步，晋升随累计成果和组织关系变化自然到来。"
    },
    {
      id: "realism_female_healing",
      workspaceTypes: ["long"],
      genres: ["现实", "言情"],
      label: {
        "zh-CN": "现实女频 · 女性觉醒重启与烟火治愈群像",
        "en-US": "Women's realist fiction · starting over and everyday healing"
      },
      hint: {
        "zh-CN": "在工作、照护和邻里往来里找到重启的支点",
        "en-US":
          "Work, care, and neighborhood ties help a woman rebuild her life"
      },
      trackPresetId: "female_emotion",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "C",
      routingKeywords: "现实 职场 言情 现言 情绪 大女主",
      cadenceRule:
        "从排班、预算或照护等一项实际困难起步，让人物通过行动改变生活分工和边界，用能被看见的互助兑现情绪。"
    }
  ];

export const shortSuites: readonly WebnovelGenreSuiteProfile[] = [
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
    routingKeywords: "追妻断舍离 追妻 火葬场",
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
    routingKeywords: "短篇悬疑 规则怪谈 死考",
    cadenceRule:
      "每段埋1处可回溯感官违和细节，1500字翻出第一层恐怖真相，结尾冷冽定格。"
  },
  {
    id: "short_ancient_swap_revenge",
    workspaceTypes: ["short"],
    genres: ["世情", "追妻", "其他"],
    label: {
      "zh-CN": "古言短篇 · 换嫁和离与宫斗重生极速反杀",
      "en-US": "Short historical romance · marriage swap and swift revenge"
    },
    hint: {
      "zh-CN": "换嫁或和离当场立局，以旧契和亲眼反应切出反杀",
      "en-US":
        "A wedding swap or divorce turns on a document and a public reversal"
    },
    trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "古言短篇 换嫁和离 古言 宅斗",
    cadenceRule:
      "前500字钉住婚约胁迫与女主去留，1500字卡在关键契书将出未出，回收一条早埋的证据并在同场兑现结果。"
  },
  {
    id: "short_xianxia_regret",
    workspaceTypes: ["short"],
    genres: ["追妻", "其他"],
    label: {
      "zh-CN": "仙侠短篇 · 替身挖灵根与全师门火葬场反杀",
      "en-US": "Short cultivation fantasy · sacrificed stand-in and sect regret"
    },
    hint: {
      "zh-CN": "从替身身份与灵根被夺的代价入局，清算旧师门",
      "en-US":
        "A sacrificed stand-in makes her former sect face the cost of its choices"
    },
    trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "短篇 仙侠 替身 火葬场 无情道 追妻",
    cadenceRule:
      "前500字明确女主被当成替身的来由与眼前损失，1500字卡在断契将落的一刻，后段用师门自己选择的后果兑现反杀。"
  },
  {
    id: "short_apocalypse_hoarding_slap",
    workspaceTypes: ["short"],
    genres: ["科幻", "世情"],
    label: {
      "zh-CN": "末世科幻短篇 · 重生囤货断亲与极寒反杀",
      "en-US":
        "Short apocalypse sci-fi · deep freeze, stockpiles, and a clean break"
    },
    hint: {
      "zh-CN": "以降温时限和旧账开局，用库存差与断亲回执兑现反击",
      "en-US":
        "A freeze deadline brings stockpiles and family betrayals into sharp relief"
    },
    trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "末世科幻短篇 囤货断亲 末世",
    cadenceRule:
      "前500字立住极寒时限和背叛旧账，1500字卡在断亲回执或库存差揭晓前，后段用早先建立的物资约束兑现取舍。"
  },
  {
    id: "short_era_farming_contrast",
    workspaceTypes: ["short"],
    genres: ["世情", "其他"],
    label: {
      "zh-CN": "年代种田短篇 · 极品分家逆袭与真假千金对照",
      "en-US":
        "Short period homestead · a household split and switched heiresses"
    },
    hint: {
      "zh-CN": "分家账当面算清，让一笔可见产出压过亲缘偏见",
      "en-US":
        "A household ledger and tangible earnings expose a family's favoritism"
    },
    trackPresetId: "short_twist",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "年代种田短篇 年代 分家 真假千金",
    cadenceRule:
      "前500字用分家单或口粮立住不公，1500字卡在第一笔收成或销路揭晓前，用同一张账单回收家计与人物对照。"
  },
  {
    id: "short_sweet_pushpull",
    workspaceTypes: ["short"],
    genres: ["追妻", "世情", "其他"],
    label: {
      "zh-CN": "甜宠短篇 · 先婚后爱与双向暗恋高糖反转",
      "en-US": "Short sweet romance · marriage first and mutual pining"
    },
    hint: {
      "zh-CN": "用婚约的实际边界和一件被误读的旧物做双向暗恋回收",
      "en-US":
        "An agreed marriage boundary and a misunderstood keepsake reveal mutual affection"
    },
    trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "甜宠短篇 暧昧推拉 先婚后爱",
    cadenceRule:
      "前500字立住婚约边界与两人各自误会，1500字卡在旧物将被认出的半拍，结尾用双向主动选择兑现先前藏着的心意。"
  }
];

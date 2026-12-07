import type { WebnovelGenreSuiteProfile } from "../webnovelGenreSuites";

export const xianxiaGoudao: WebnovelGenreSuiteProfile = {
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
};

export const xuanhuanXianxiaSuites: readonly WebnovelGenreSuiteProfile[] = [
  xianxiaGoudao,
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
    routingKeywords: "仙侠 洪荒神话 跟脚反差",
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
    routingKeywords: "仙侠 宗门争锋 宗门大比 秘境名额 退婚 打脸",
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
    routingKeywords: "玄幻 儒道文战 寒门科举",
    cadenceRule:
      "从寒门家计与考期倒计时平实切入（不硬塞上门逼债恶霸），靠科举制度台阶、诗文异象与朝堂法理交锋层层破圈。"
  },
  {
    id: "xuanhuan_brainhole",
    workspaceTypes: ["long"],
    genres: ["玄幻", "仙侠"],
    label: {
      "zh-CN": "玄幻脑洞 · 迪化反差、收徒返利与奇葩词条",
      "en-US":
        "Fantasy brainhole · misunderstanding comedy, disciple rebates & odd affixes"
    },
    hint: {
      "zh-CN":
        "收徒百倍返利 / 满级大号伪装杂役 / 离谱规则词条，靠信息差迪化脑补与反套路碾压出彩",
      "en-US":
        "Disciple investment rebates, disguised powerhouse misunderstandings, and absurd rule affixes"
    },
    trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "玄幻脑洞 迪化 收徒返利 奇葩词条 反套路 玄幻 轻喜",
    cadenceRule:
      "前60字以离谱脑洞规则或身份错位切入（如给废柴徒弟送一碗面触发百倍暴击、杂役随手画符被长老奉为剑意残篇）；一句话钉清脑洞规则的1触发+1效果+1限制，把65%以上篇幅留给正经大佬迪化脑补、主角表面淡定内心算账吐槽与降维反差结果。"
  },
  {
    id: "xianxia_classic_trials",
    workspaceTypes: ["long"],
    genres: ["仙侠", "玄幻"],
    label: {
      "zh-CN": "传统修仙 · 凡人起步、宗门大比与闯秘境",
      "en-US": "Classic cultivation · sect tournament & secret-realm trials"
    },
    hint: {
      "zh-CN":
        "凡人拜师入外门、宗门大比爆冷夺丹、结伴闯秘境黄雀反杀与摸尸转战力",
      "en-US":
        "Mortal-origin rise through sect tournaments, treacherous secret realms, and loot conversion"
    },
    trackPresetId: "qidian_serial",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "传统修仙 凡人流 宗门大比 闯秘境 秘境夺宝 筑基 仙侠",
    cadenceRule:
      "以凡人灵根受限、外门资源紧缺或筑基丹名额倒计时入局（禁背诵大陆修真史）；紧扣「外门筹备→宗门大比借规则/底牌爆冷（写足赌盘赔率与看台长老神色）→结伴闯秘境识破假盟友、借禁制妖兽黄雀反杀→战后当场摸尸开储物袋转化为破境战力」，越阶必有破防机制与代价，保留大境界威压。"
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
    rhythmTier: "B",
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
    id: "xuanhuan_female_rise",
    workspaceTypes: ["long"],
    genres: ["玄幻", "言情"],
    label: {
      "zh-CN": "女频玄幻 · 废柴大女主与炼丹御兽逆袭",
      "en-US": "Women's eastern fantasy · alchemy and beast-taming comeback"
    },
    hint: {
      "zh-CN": "从被收走的丹炉或被低估的灵兽切入，女主用本事夺回资源与选择权",
      "en-US":
        "Reclaim independence through alchemy and an overlooked beast companion"
    },
    trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "女频玄幻 玄幻言情 炼丹 御兽 逆袭 女主主权",
    cadenceRule:
      "从一笔被克扣的药材配额写起，让女主主动选方、试丹或结契，每章兑现一项能力或资源，关系转折须尊重她的目标与边界。"
  },
  {
    id: "xuanhuan_female_transmigration",
    workspaceTypes: ["long"],
    genres: ["玄幻", "快穿"],
    label: {
      "zh-CN": "女频玄幻 · 穿书恶毒女配与全员读心逆天",
      "en-US": "Women's eastern fantasy · the mind-read villainess"
    },
    hint: {
      "zh-CN": "穿成原书女配后应付近在眼前的坏结局，心声被听见却引发另一层误会",
      "en-US":
        "A doomed villainess upends the plot when others hear her thoughts"
    },
    trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "女频玄幻 穿书 读心 吃瓜 团宠 轻喜",
    cadenceRule:
      "开场只亮出一个原著死局和一条读心限制，让女主借信息差做选择，用同场角色的错愕和行动变化兑现反转。"
  },
  {
    id: "xuanhuan_beast_taming",
    workspaceTypes: ["long"],
    genres: ["玄幻", "奇幻"],
    label: {
      "zh-CN": "御兽玄幻 · 隐藏进化路线与全系契约育成",
      "en-US": "Beast-taming fantasy · hidden evolution paths"
    },
    hint: {
      "zh-CN": "从低价契约幼兽起步，用饲料、训练和进化材料做出育成正反馈",
      "en-US":
        "Raise an overlooked beast through feeding, training, and one hidden evolution path"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "玄幻 御兽玄幻 异兽培育",
    cadenceRule:
      "每章完成一项可观察的育成突破，写清饲料与材料收支、契约限制和幼兽反应，以试炼验证积累，避免只报面板数值。"
  },
  {
    id: "xianxia_farming",
    workspaceTypes: ["long"],
    genres: ["仙侠", "种田"],
    label: {
      "zh-CN": "修仙种田 · 灵田灵泉洞府经营与杂役发育",
      "en-US": "Cultivation farming · spirit fields, spring & cave estate"
    },
    hint: {
      "zh-CN": "以杂役的灵田账起步，靠灵泉催生、坊市出货与护田阵法稳住家底",
      "en-US":
        "Grow a cultivation homestead through spirit crops, market sales, and field wards"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "修仙种田 灵田 灵植 灵泉 洞府 仙侠 种田 经营",
    cadenceRule:
      "严禁前期强塞死斗。以杂役的灵田收支细账开篇，让灵泉催生培育逐茬兑现，写实坊市藏拙出货与阵法护田，每章落一个产出、交易或防护进展。"
  },
  {
    id: "xianxia_clan_building",
    workspaceTypes: ["long"],
    genres: ["仙侠", "种田"],
    label: {
      "zh-CN": "家族修仙 · 破落仙族种田基建与培养后辈",
      "en-US": "Cultivation clan · estate building and the next generation"
    },
    hint: {
      "zh-CN":
        "用破落仙族的灵田账、护山阵与弟子培养，把一代人的积累交到下一代手上",
      "en-US":
        "Rebuild a dwindling clan through fields, wards, and training young cultivators"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "standard_webnovel",
    rhythmTier: "B",
    routingKeywords: "家族修仙 修仙种田 宗门基建 灵田 仙侠 长生",
    cadenceRule:
      "严禁前期强塞死斗。由族产盘点与后辈修行成本切入，每章推进一项灵田、阵法或学堂建设，让家族资源分配与后辈选择产生后续回报。"
  },
  {
    id: "xianxia_female_group_pet",
    workspaceTypes: ["long"],
    genres: ["仙侠", "言情"],
    label: {
      "zh-CN": "女频仙侠 · 穿书小师妹团宠与沙雕卷王师门",
      "en-US": "Women's cultivation fantasy · beloved junior and chaotic sect"
    },
    hint: {
      "zh-CN": "小师妹用出人意料的办法过试炼，顺手把原书师门的坏结局拧回来",
      "en-US":
        "A book-traveling junior turns sect trials into comedy and changes her seniors' fate"
    },
    trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "女频仙侠 仙侠言情 小师妹 团宠 穿书 轻喜",
    cadenceRule:
      "每章用一件试炼或师门日常让小师妹主动解难，靠师兄姐的回馈表现团宠，笑点过后留下原著命运改变的证据。"
  },
  {
    id: "xianxia_female_sword_redemption",
    workspaceTypes: ["long"],
    genres: ["仙侠", "言情"],
    label: {
      "zh-CN": "女频仙侠 · 弃徒无情道大女主与清冷宿命拉扯",
      "en-US":
        "Women's cultivation fantasy · castoff disciple and fated reckoning"
    },
    hint: {
      "zh-CN": "从断师契或交回旧剑切入，一步步写出女剑修自己选的修行路",
      "en-US":
        "A castoff swordswoman claims her own path as her former sect faces regret"
    },
    trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "女频仙侠 仙侠言情 无情道 火葬场 大女主 宿命",
    cadenceRule:
      "先交代斩断旧约的代价，再用修行抉择与同场重逢拧紧张力。每次旧人示好都由女主决定边界，并让选择改变她下一步的修行。"
  }
];

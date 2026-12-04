import type { WebnovelGenreSuiteProfile } from "../webnovelGenreSuites";

export const farmingHistoryOpeners: readonly WebnovelGenreSuiteProfile[] = [
  {
    id: "history_prodigal",
    workspaceTypes: ["long"],
    genres: ["历史"],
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
    id: "ancient_farming_homestead",
    workspaceTypes: ["long"],
    genres: ["种田", "古言", "历史"],
    label: {
      "zh-CN": "古代种田 · 农门分家致富与美食空间经商（推荐）",
      "en-US": "Historical homestead · household split and food trade"
    },
    hint: {
      "zh-CN": "一锅饭、一张分家单起势，写出空间产出、食材成本与第一批回头客",
      "en-US":
        "Start with a household split, then grow a food stall through margins and repeat customers"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "古代种田 农门 分家 空间 美食 种田 经营",
    cadenceRule:
      "严禁前期强塞死斗。先算分家后的口粮、灶具和本钱，以空间产出与美食摆摊建立正反馈，用回头客、契书与供货瓶颈续章。"
  }
];

export const farmingHistoryEraSuites: readonly WebnovelGenreSuiteProfile[] = [
  {
    id: "history_folk_farming",
    workspaceTypes: ["long"],
    genres: ["历史", "种田"],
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
    routingKeywords: "古代市井 农门 古代种田 开荒 经营",
    cadenceRule:
      "扎根市井衣食住行与行会规矩，靠一张巧嘴或独门手艺聚拢人气银钱，拒绝开局造反打仗。"
  },
  {
    id: "era_farming",
    workspaceTypes: ["long"],
    genres: ["年代", "种田"],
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
    id: "ancient_famine_exile",
    workspaceTypes: ["long"],
    genres: ["种田", "古言", "历史"],
    label: {
      "zh-CN": "流放逃荒 · 搬空库房囤货与边关种田基建",
      "en-US": "Exile and famine · stockpiles and frontier homesteading"
    },
    hint: {
      "zh-CN": "用有限载重、每日口粮和边关开荒次序串起生存经营",
      "en-US":
        "Survive exile through ration planning, limited storage, and frontier farming"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "古代种田 逃荒 流放 空间 囤货 开荒 种田",
    cadenceRule:
      "严禁前期强塞死斗。用抄家倒计时立起物资取舍，按日兑现口粮、水源与落脚点，抵达后从第一块能收成的地推进基建。"
  },
  {
    id: "history_frontier_farming",
    workspaceTypes: ["long"],
    genres: ["历史", "种田"],
    label: {
      "zh-CN": "古代种田（男频）· 荒年打猎屯田与攀科技争霸",
      "en-US": "Historical frontier farming · hunting, settlement & technology"
    },
    hint: {
      "zh-CN": "从荒年一季收支入手，以屯田、工坊和村社协作逐步扩张",
      "en-US":
        "Grow from a hungry settlement to productive fields and workshops"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "古代种田 荒年 开荒 历史 种田 基建 经营",
    cadenceRule:
      "严禁前期强塞死斗。先用猎获、种粮和劳力缺口锚定荒年困局，每次技艺升级先写材料限制与小规模验证，再兑现产量或议价权。"
  },
  {
    id: "history_imperial_exam",
    workspaceTypes: ["long"],
    genres: ["历史"],
    label: {
      "zh-CN": "寒门科举 · 六元及第与古代清流升官记",
      "en-US": "Imperial examinations · from humble scholar to upright official"
    },
    hint: {
      "zh-CN": "以束脩与考期作开篇硬账，功名每进一阶便换一道制度难题",
      "en-US":
        "Exam fees and deadlines drive a rise through the ranks and into public office"
    },
    trackPresetId: "qidian_serial",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "历史 科举 权谋 寒门 家计",
    cadenceRule:
      "并排推进家计与科举时限，每次应试交代一条制度约束。入仕后用具体政务与人情债检验名声和选择，阶段兑现落到处境变化。"
  },
  {
    id: "ancient_female_power",
    workspaceTypes: ["long"],
    genres: ["古言", "悬疑"],
    label: {
      "zh-CN": "古言权谋 · 女仵作探案与大女主朝堂博弈",
      "en-US": "Historical intrigue · woman coroner and court politics"
    },
    hint: {
      "zh-CN": "让女仵作用物证赢得发言权，让每桩案子在朝堂留下回音",
      "en-US":
        "Follow a woman coroner whose evidence changes the balance at court"
    },
    trackPresetId: "qidian_serial",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "古言 仵作 法医 刑侦 权谋 大女主",
    cadenceRule:
      "每案先给可复核的物证和一道查验阻力，由女主主动追证。破案须兑现现实得失，并让朝堂势力随判案结果改变筹码。"
  },
  {
    id: "era_female_military_marriage",
    workspaceTypes: ["long"],
    genres: ["年代", "种田", "言情"],
    label: {
      "zh-CN": "女频年代 · 穿书七零随军养崽与对照组逆袭",
      "en-US": "Women's period fiction · 1970s army-family homestead"
    },
    hint: {
      "zh-CN": "在随军家属院落脚，从养崽、票证和副业写出自己的日子",
      "en-US":
        "Build an independent household around childcare, ration coupons, and side income"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "年代 随军 种田 穿书 经营",
    cadenceRule:
      "用票证、口粮和托育安排写清第一笔家计，女主每章解决一件实际难题，用孩子和邻里关系的变化兑现选择。"
  },
  {
    id: "era_male_hunting_business",
    workspaceTypes: ["long"],
    genres: ["年代", "都市", "种田"],
    label: {
      "zh-CN": "男频年代 · 赶山渔猎致富与改开实业倒爷",
      "en-US":
        "Men's period fiction · mountain harvests and reform-era business"
    },
    hint: {
      "zh-CN": "从山货第一单赚出本钱，沿供货、运输与销路做到实业",
      "en-US":
        "Turn a first mountain-goods sale into a supply and workshop business"
    },
    trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "年代 赶山 倒爷 种田 经营",
    cadenceRule:
      "用一趟赶山的季节约束与进城盘费开篇，每章写清采购、损耗、信用或销路的一项变化，攒出扩大经营的条件。"
  }
];

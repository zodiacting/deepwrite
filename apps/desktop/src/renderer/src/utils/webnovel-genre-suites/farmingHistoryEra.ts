import type { WebnovelGenreSuiteProfile } from "../webnovelGenreSuites";

export const farmingHistoryOpeners: readonly WebnovelGenreSuiteProfile[] = [
  {
    id: "history_prodigal",
    workspaceTypes: ["long"],
    genres: ["历史"],
    label: {"zh-CN": "历史脑洞 · 毒士阳谋与家门崛起", "en-US": "Historical brainhole · ruthless wit & family rise"},
 hint: {"zh-CN": "身份和礼法怎样影响一个外来者的判断？", "en-US": "Explore Historical brainhole · ruthless wit & family rise through the characters’ own choices."},
 trackPresetId: "qidian_serial",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "历史 毒士 权谋 败家",
    cadenceRule:
      "可选视角：身份和礼法怎样影响一个外来者的判断？"
  },
  {
    id: "ancient_melon",
    workspaceTypes: ["long"],
    genres: ["古言"],
    label: {"zh-CN": "古言脑洞 · 读心吃瓜与满朝团宠", "en-US": "Historical brainhole · mind-reading & court gossip"},
 hint: {"zh-CN": "知道别人没说出口的心思，会如何改变相处？", "en-US": "Explore Historical brainhole · mind-reading & court gossip through the characters’ own choices."},
 trackPresetId: "brainhole_light",
    narrativeMode: "standard_webnovel",
    rhythmTier: "B",
    routingKeywords: "古言 读心 吃瓜 脑洞 轻喜",
    cadenceRule:
      "可选视角：知道别人没说出口的心思，会如何改变相处？"
  },
  {
    id: "ancient_revenge",
    workspaceTypes: ["long"],
    genres: ["古言"],
    label: {"zh-CN": "宫斗宅斗 · 清醒设局与逃离强权", "en-US": "Court & manor intrigue · sharp traps & sovereignty"},
 hint: {"zh-CN": "在家族与地位的牵制下，她能为自己决定什么？", "en-US": "Explore Court & manor intrigue · sharp traps & sovereignty through the characters’ own choices."},
 trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "古言 宅斗 真假千金 复仇",
    cadenceRule:
      "可选视角：在家族与地位的牵制下，她能为自己决定什么？"
  },
  {
    id: "ancient_farming_homestead",
    workspaceTypes: ["long"],
    genres: ["种田", "古言", "历史"],
    label: {"zh-CN": "古代种田 · 农门分家致富与美食空间经商", "en-US": "Historical homestead · household split and food trade"},
 hint: {"zh-CN": "怎样在乡土生活中找到自己的营生与归属？", "en-US": "Explore Historical homestead · household split and food trade through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "古代种田 农门 分家 空间 美食 种田 经营",
    cadenceRule:
      "可选视角：怎样在乡土生活中找到自己的营生与归属？"
  }
];

export const farmingHistoryEraSuites: readonly WebnovelGenreSuiteProfile[] = [
  {
    id: "history_folk_farming",
    workspaceTypes: ["long"],
    genres: ["历史", "种田"],
    label: {"zh-CN": "古代市井 · 醒木说书与寒门经营", "en-US": "Ancient slice-of-life · teahouse & trade"},
 hint: {"zh-CN": "市井中不同人的故事如何交织？", "en-US": "Explore Ancient slice-of-life · teahouse & trade through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "古代市井 农门 古代种田 开荒 经营",
    cadenceRule:
      "可选视角：市井中不同人的故事如何交织？"
  },
  {
    id: "era_farming",
    workspaceTypes: ["long"],
    genres: ["年代", "种田"],
    label: {"zh-CN": "年代种田 · 家属院签到与科研致富", "en-US": "Period slice-of-life · compound warmth & career rise"},
 hint: {"zh-CN": "时代变化怎样进入普通人的日常生活？", "en-US": "Explore Period slice-of-life · compound warmth & career rise through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "年代 种田 边关 发配 经营",
    cadenceRule:
      "可选视角：时代变化怎样进入普通人的日常生活？"
  },
  {
    id: "ancient_famine_exile",
    workspaceTypes: ["long"],
    genres: ["种田", "古言", "历史"],
    label: {"zh-CN": "流放逃荒 · 搬空库房囤货与边关种田基建", "en-US": "Exile and famine · stockpiles and frontier homesteading"},
 hint: {"zh-CN": "离开故乡的人怎样决定下一站？", "en-US": "Explore Exile and famine · stockpiles and frontier homesteading through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "古代种田 逃荒 流放 空间 囤货 开荒 种田",
    cadenceRule:
      "可选视角：离开故乡的人怎样决定下一站？"
  },
  {
    id: "history_frontier_farming",
    workspaceTypes: ["long"],
    genres: ["历史", "种田"],
    label: {"zh-CN": "古代种田（男频）· 荒年打猎屯田与攀科技争霸", "en-US": "Historical frontier farming · hunting, settlement & technology"},
 hint: {"zh-CN": "边地的自然与风俗如何影响人们扎根？", "en-US": "Explore Historical frontier farming · hunting, settlement & technology through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "古代种田 荒年 开荒 历史 种田 基建 经营",
    cadenceRule:
      "可选视角：边地的自然与风俗如何影响人们扎根？"
  },
  {
    id: "history_imperial_exam",
    workspaceTypes: ["long"],
    genres: ["历史"],
    label: {"zh-CN": "寒门科举 · 六元及第与古代清流升官记", "en-US": "Imperial examinations · from humble scholar to upright official"},
 hint: {"zh-CN": "读书人的抱负会怎样经受现实考验？", "en-US": "Explore Imperial examinations · from humble scholar to upright official through the characters’ own choices."},
 trackPresetId: "qidian_serial",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "历史 科举 权谋 寒门 家计",
    cadenceRule:
      "可选视角：读书人的抱负会怎样经受现实考验？"
  },
  {
    id: "ancient_female_power",
    workspaceTypes: ["long"],
    genres: ["古言", "悬疑"],
    label: {"zh-CN": "古言权谋 · 女仵作探案与大女主朝堂博弈", "en-US": "Historical intrigue · woman coroner and court politics"},
 hint: {"zh-CN": "处于权力边缘的人如何影响大局？", "en-US": "Explore Historical intrigue · woman coroner and court politics through the characters’ own choices."},
 trackPresetId: "qidian_serial",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "古言 仵作 法医 刑侦 权谋 大女主",
    cadenceRule:
      "可选视角：处于权力边缘的人如何影响大局？"
  },
  {
    id: "era_female_military_marriage",
    workspaceTypes: ["long"],
    genres: ["年代", "种田", "言情"],
    label: {"zh-CN": "女频年代 · 穿书七零随军养崽与对照组逆袭", "en-US": "Women's period fiction · 1970s army-family homestead"},
 hint: {"zh-CN": "陌生环境中的家庭成员如何建立新生活？", "en-US": "Explore Women's period fiction · 1970s army-family homestead through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "年代 随军 种田 穿书 经营",
    cadenceRule:
      "可选视角：陌生环境中的家庭成员如何建立新生活？"
  },
  {
    id: "era_male_hunting_business",
    workspaceTypes: ["long"],
    genres: ["年代", "都市", "种田"],
    label: {"zh-CN": "男频年代 · 赶山渔猎致富与改开实业倒爷", "en-US": "Men's period fiction · mountain harvests and reform-era business"},
 hint: {"zh-CN": "地方经验在时代转折中有了什么新用处？", "en-US": "Explore Men's period fiction · mountain harvests and reform-era business through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "年代 赶山 倒爷 种田 经营",
    cadenceRule:
      "可选视角：地方经验在时代转折中有了什么新用处？"
  }
];

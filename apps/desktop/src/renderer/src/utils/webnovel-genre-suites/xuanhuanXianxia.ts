import type { WebnovelGenreSuiteProfile } from "../webnovelGenreSuites";

export const xianxiaGoudao: WebnovelGenreSuiteProfile = {
  id: "xianxia_goudao",
  workspaceTypes: ["long"],
  genres: ["仙侠", "武侠"],
  label: {"zh-CN": "长生苟道 · 修仙百艺与稳健发育", "en-US": "Immortal longevity · hundred arts & steady growth"},
 hint: {"zh-CN": "漫长岁月里，谨慎修行的人珍惜什么？", "en-US": "Explore Immortal longevity · hundred arts & steady growth through the characters’ own choices."},
 trackPresetId: "craft_farming",
  narrativeMode: "shortdrama_adapted",
  rhythmTier: "A",
  routingKeywords: "仙侠 修仙 苟道 长生 百艺",
  cadenceRule:
    "可选视角：漫长岁月里，谨慎修行的人珍惜什么？"
};

export const xuanhuanXianxiaSuites: readonly WebnovelGenreSuiteProfile[] = [
  xianxiaGoudao,
  {
    id: "xianxia_honghuang_light",
    workspaceTypes: ["long"],
    genres: ["仙侠"],
    label: {"zh-CN": "洪荒神话 · 跟脚反差与反套路轻喜", "en-US": "Mythic Honghuang · ironic origin & light comedy"},
 hint: {"zh-CN": "神话人物身上的反差从何而来？", "en-US": "Explore Mythic Honghuang · ironic origin & light comedy through the characters’ own choices."},
 trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "仙侠 洪荒神话 跟脚反差",
    cadenceRule:
      "可选视角：神话人物身上的反差从何而来？"
  },
  {
    id: "xianxia_sect_clash",
    workspaceTypes: ["long"],
    genres: ["仙侠", "武侠"],
    label: {"zh-CN": "宗门争锋 · 资源破局与逆袭杀伐", "en-US": "Sect rivalry · resource contention & decisive rise"},
 hint: {"zh-CN": "同门之间的竞争如何影响传承与情谊？", "en-US": "Explore Sect rivalry · resource contention & decisive rise through the characters’ own choices."},
 trackPresetId: "fanqie_fast",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "仙侠 宗门争锋 宗门大比 秘境名额 退婚 打脸",
    cadenceRule:
      "可选视角：同门之间的竞争如何影响传承与情谊？"
  },
  {
    id: "xuanhuan_scholar",
    workspaceTypes: ["long"],
    genres: ["玄幻"],
    label: {"zh-CN": "儒道文战 · 寒门科举与圣道立言", "en-US": "Scholarly fantasy · exams, poetry & law"},
 hint: {"zh-CN": "读书人的理想怎样走进现实？", "en-US": "Explore Scholarly fantasy · exams, poetry & law through the characters’ own choices."},
 trackPresetId: "qidian_serial",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "玄幻 儒道文战 寒门科举",
    cadenceRule:
      "可选视角：读书人的理想怎样走进现实？"
  },
  {
    id: "xuanhuan_brainhole",
    workspaceTypes: ["long"],
    genres: ["玄幻", "仙侠"],
    label: {"zh-CN": "玄幻脑洞 · 迪化反差、收徒返利与奇葩词条", "en-US": "Fantasy brainhole · misunderstanding comedy, disciple rebates & odd affixes"},
 hint: {"zh-CN": "不同的人会如何解释超出常理的能力？", "en-US": "Explore Fantasy brainhole · misunderstanding comedy, disciple rebates & odd affixes through the characters’ own choices."},
 trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "玄幻脑洞 迪化 收徒返利 奇葩词条 反套路 玄幻 轻喜",
    cadenceRule:
      "可选视角：不同的人会如何解释超出常理的能力？"
  },
  {
    id: "xianxia_classic_trials",
    workspaceTypes: ["long"],
    genres: ["仙侠", "玄幻"],
    label: {"zh-CN": "传统修仙 · 凡人起步、宗门大比与闯秘境", "en-US": "Classic cultivation · sect tournament & secret-realm trials"},
 hint: {"zh-CN": "凡人如何理解修行路上的得失？", "en-US": "Explore Classic cultivation · sect tournament & secret-realm trials through the characters’ own choices."},
 trackPresetId: "qidian_serial",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "传统修仙 凡人流 宗门大比 闯秘境 秘境夺宝 筑基 仙侠",
    cadenceRule:
      "可选视角：凡人如何理解修行路上的得失？"
  },
  {
    id: "xuanhuan_longevity",
    workspaceTypes: ["long"],
    genres: ["玄幻", "奇幻"],
    label: {"zh-CN": "异兽长生 · 每日加点与纪元幕后", "en-US": "Longevity & daily stats · behind-the-scenes watcher"},
 hint: {"zh-CN": "非人的时间尺度怎样改变对世间的看法？", "en-US": "Explore Longevity & daily stats · behind-the-scenes watcher through the characters’ own choices."},
 trackPresetId: "qidian_serial",
    narrativeMode: "standard_webnovel",
    rhythmTier: "B",
    routingKeywords: "玄幻 长生 苟道",
    cadenceRule:
      "可选视角：非人的时间尺度怎样改变对世间的看法？"
  },
  {
    id: "xuanhuan_slay",
    workspaceTypes: ["long"],
    genres: ["玄幻"],
    label: {"zh-CN": "镇魔杀伐 · 妖魔收录与冷峻立威", "en-US": "Demon-slaying · dark compendium & iron authority"},
 hint: {"zh-CN": "面对未知威胁，人如何认识自身力量的边界？", "en-US": "Explore Demon-slaying · dark compendium & iron authority through the characters’ own choices."},
 trackPresetId: "fanqie_fast",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "玄幻 妖魔 镇魔",
    cadenceRule:
      "可选视角：面对未知威胁，人如何认识自身力量的边界？"
  },
  {
    id: "xuanhuan_female_rise",
    workspaceTypes: ["long"],
    genres: ["玄幻", "言情"],
    label: {"zh-CN": "女频玄幻 · 废柴大女主与炼丹御兽逆袭", "en-US": "Women's eastern fantasy · alchemy and beast-taming comeback"},
 hint: {"zh-CN": "她如何找到适合自己的成长道路？", "en-US": "Explore Women's eastern fantasy · alchemy and beast-taming comeback through the characters’ own choices."},
 trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "女频玄幻 玄幻言情 炼丹 御兽 逆袭 女主主权",
    cadenceRule:
      "可选视角：她如何找到适合自己的成长道路？"
  },
  {
    id: "xuanhuan_female_transmigration",
    workspaceTypes: ["long"],
    genres: ["玄幻", "快穿"],
    label: {"zh-CN": "女频玄幻 · 穿书恶毒女配与全员读心逆天", "en-US": "Women's eastern fantasy · the mind-read villainess"},
 hint: {"zh-CN": "得知原有命运后，她还愿意扮演原来的角色吗？", "en-US": "Explore Women's eastern fantasy · the mind-read villainess through the characters’ own choices."},
 trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "女频玄幻 穿书 读心 吃瓜 团宠 轻喜",
    cadenceRule:
      "可选视角：得知原有命运后，她还愿意扮演原来的角色吗？"
  },
  {
    id: "xuanhuan_beast_taming",
    workspaceTypes: ["long"],
    genres: ["玄幻", "奇幻"],
    label: {"zh-CN": "御兽玄幻 · 隐藏进化路线与全系契约育成", "en-US": "Beast-taming fantasy · hidden evolution paths"},
 hint: {"zh-CN": "人与异兽如何在相处中彼此改变？", "en-US": "Explore Beast-taming fantasy · hidden evolution paths through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "玄幻 御兽玄幻 异兽培育",
    cadenceRule:
      "可选视角：人与异兽如何在相处中彼此改变？"
  },
  {
    id: "xianxia_farming",
    workspaceTypes: ["long"],
    genres: ["仙侠", "种田"],
    label: {"zh-CN": "修仙种田 · 灵田灵泉洞府经营与杂役发育", "en-US": "Cultivation farming · spirit fields, spring & cave estate"},
 hint: {"zh-CN": "培育灵物如何改变修行者的生活与心境？", "en-US": "Explore Cultivation farming · spirit fields, spring & cave estate through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "修仙种田 灵田 灵植 灵泉 洞府 仙侠 种田 经营",
    cadenceRule:
      "可选视角：培育灵物如何改变修行者的生活与心境？"
  },
  {
    id: "xianxia_clan_building",
    workspaceTypes: ["long"],
    genres: ["仙侠", "种田"],
    label: {"zh-CN": "家族修仙 · 破落仙族种田基建与培养后辈", "en-US": "Cultivation clan · estate building and the next generation"},
 hint: {"zh-CN": "每一代人如何理解家族延续的意义？", "en-US": "Explore Cultivation clan · estate building and the next generation through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "standard_webnovel",
    rhythmTier: "B",
    routingKeywords: "家族修仙 修仙种田 宗门基建 灵田 仙侠 长生",
    cadenceRule:
      "可选视角：每一代人如何理解家族延续的意义？"
  },
  {
    id: "xianxia_female_group_pet",
    workspaceTypes: ["long"],
    genres: ["仙侠", "言情"],
    label: {"zh-CN": "女频仙侠 · 穿书小师妹团宠与沙雕卷王师门", "en-US": "Women's cultivation fantasy · beloved junior and chaotic sect"},
 hint: {"zh-CN": "性格不同的同门怎样成为彼此的牵挂？", "en-US": "Explore Women's cultivation fantasy · beloved junior and chaotic sect through the characters’ own choices."},
 trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "B",
    routingKeywords: "女频仙侠 仙侠言情 小师妹 团宠 穿书 轻喜",
    cadenceRule:
      "可选视角：性格不同的同门怎样成为彼此的牵挂？"
  },
  {
    id: "xianxia_female_sword_redemption",
    workspaceTypes: ["long"],
    genres: ["仙侠", "言情"],
    label: {"zh-CN": "女频仙侠 · 弃徒无情道大女主与清冷宿命拉扯", "en-US": "Women's cultivation fantasy · castoff disciple and fated reckoning"},
 hint: {"zh-CN": "她的求道之心与人间眷恋如何相处？", "en-US": "Explore Women's cultivation fantasy · castoff disciple and fated reckoning through the characters’ own choices."},
 trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "女频仙侠 仙侠言情 无情道 火葬场 大女主 宿命",
    cadenceRule:
      "可选视角：她的求道之心与人间眷恋如何相处？"
  }
];

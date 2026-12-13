import type { WebnovelGenreSuiteProfile } from "../webnovelGenreSuites";

export const urbanRomanceSuites: readonly WebnovelGenreSuiteProfile[] = [
  {
    id: "urban_brainhole_chill",
    workspaceTypes: ["long"],
    genres: ["都市", "其他"],
    label: {"zh-CN": "都市脑洞 · 反差摆烂与轻喜人情", "en-US": "Urban brainhole · chill anti-hustle & wit"},
 hint: {"zh-CN": "不按常理生活的人会如何影响身边人？", "en-US": "Explore Urban brainhole · chill anti-hustle & wit through the characters’ own choices."},
 trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "都市 脑洞 摆烂 恋综 轻喜",
    cadenceRule:
      "可选视角：不按常理生活的人会如何影响身边人？"
  },
  {
    id: "urban_brainhole_concept",
    workspaceTypes: ["long"],
    genres: ["都市", "科幻"],
    label: {"zh-CN": "都市脑洞 · 概念规则、万物修改与奇葩系统", "en-US": "Urban brainhole · concept rules, reality edits & quirky systems"},
 hint: {"zh-CN": "特殊能力落入普通生活，会带来哪些始料未及的变化？", "en-US": "Explore Urban brainhole · concept rules, reality edits & quirky systems through the characters’ own choices."},
 trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "都市脑洞 概念规则 奇葩系统 万物修改 系统漏洞 都市 脑洞",
    cadenceRule:
      "可选视角：特殊能力落入普通生活，会带来哪些始料未及的变化？"
  },
  {
    id: "urban_daily_career",
    workspaceTypes: ["long"],
    genres: ["都市"],
    label: {"zh-CN": "都市日常 · 重生年代与事业经营", "en-US": "Urban slice-of-life · career & hometown business"},
 hint: {"zh-CN": "再来一次，主角怎样看待原来的职业与生活？", "en-US": "Explore Urban slice-of-life · career & hometown business through the characters’ own choices."},
 trackPresetId: "craft_farming",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "都市日常 职业经营 市井实业",
    cadenceRule:
      "可选视角：再来一次，主角怎样看待原来的职业与生活？"
  },
  {
    id: "urban_gaowu_concept",
    workspaceTypes: ["long"],
    genres: ["都市"],
    label: {"zh-CN": "都市高武 · 概念觉醒与护短群像", "en-US": "Urban martial · concept talent & fiercely loyal crew"},
 hint: {"zh-CN": "个人能力改变后，原有的人际关系还能维持吗？", "en-US": "Explore Urban martial · concept talent & fiercely loyal crew through the characters’ own choices."},
 trackPresetId: "fanqie_fast",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "都市 高武 天赋 公会",
    cadenceRule:
      "可选视角：个人能力改变后，原有的人际关系还能维持吗？"
  },
  {
    id: "romance_modern",
    workspaceTypes: ["long"],
    genres: ["言情"],
    label: {"zh-CN": "现言豪门 · 暧昧推拉与作精/先婚后爱", "en-US": "Modern romance · high-tension push-pull"},
 hint: {"zh-CN": "地位差异如何影响两人表达真心的方式？", "en-US": "Explore Modern romance · high-tension push-pull through the characters’ own choices."},
 trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "言情 现言 职场 暧昧 先婚后爱",
    cadenceRule:
      "可选视角：地位差异如何影响两人表达真心的方式？"
  },
  {
    id: "romance_apocalypse",
    workspaceTypes: ["long"],
    genres: ["言情", "末世"],
    label: {"zh-CN": "末世穿书 · 清醒自救与反派救赎", "en-US": "Dark salvation · survival & villain redemption"},
 hint: {"zh-CN": "知道故事走向是否真的能理解眼前的人？", "en-US": "Explore Dark salvation · survival & villain redemption through the characters’ own choices."},
 trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "末世 言情 救赎 阴湿",
    cadenceRule:
      "可选视角：知道故事走向是否真的能理解眼前的人？"
  },
  {
    id: "quick_transmigration_slap",
    workspaceTypes: ["long"],
    genres: ["快穿", "言情", "其他"],
    label: {"zh-CN": "女频快穿 · 炮灰逆袭系统与多世界精准打脸", "en-US": "Women's quick transmigration · multi-world underdog reversals"},
 hint: {"zh-CN": "被轻视的人换了处境会怎样重新选择？", "en-US": "Explore Women's quick transmigration · multi-world underdog reversals through the characters’ own choices."},
 trackPresetId: "fanqie_fast",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "女频快穿 任务反杀 真假千金",
    cadenceRule:
      "可选视角：被轻视的人换了处境会怎样重新选择？"
  },
  {
    id: "quick_transmigration_redemption",
    workspaceTypes: ["long"],
    genres: ["快穿", "言情"],
    label: {"zh-CN": "女频快穿 · 攻略黑化反派与切片男主宿命局", "en-US": "Women's quick transmigration · villain redemption across worlds"},
 hint: {"zh-CN": "跨过不同世界，人还能认出彼此吗？", "en-US": "Explore Women's quick transmigration · villain redemption across worlds through the characters’ own choices."},
 trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "女频快穿 治愈救赎 攻略",
    cadenceRule:
      "可选视角：跨过不同世界，人还能认出彼此吗？"
  }
];

export const additionalUrbanRomanceSuites: readonly WebnovelGenreSuiteProfile[] =
  [
    {
      id: "urban_metaphysics_livestream",
      workspaceTypes: ["long"],
      genres: ["都市", "言情", "悬疑"],
      label: {"zh-CN": "都市玄学 · 直播算命捉鬼与科学普法（男女通吃）", "en-US": "Urban occult livestream · ghost cases and legal literacy"},
 hint: {"zh-CN": "面对同一种异象，信与不信的人如何相处？", "en-US": "Explore Urban occult livestream · ghost cases and legal literacy through the characters’ own choices."},
 trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "C",
      routingKeywords: "都市 玄学 算命 捉鬼 普法 直播",
      cadenceRule:
        "可选视角：面对同一种异象，信与不信的人如何相处？"
    },
    {
      id: "urban_daily_intel_tycoon",
      workspaceTypes: ["long"],
      genres: ["都市"],
      label: {"zh-CN": "都市神豪 · 每日情报与低买高卖实业逆袭", "en-US": "Urban tycoon · daily intel and hands-on business"},
 hint: {"zh-CN": "拥有更多选择以后，主角真正想追求什么？", "en-US": "Explore Urban tycoon · daily intel and hands-on business through the characters’ own choices."},
 trackPresetId: "fanqie_fast",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "都市神豪 每日情报 系统",
      cadenceRule:
        "可选视角：拥有更多选择以后，主角真正想追求什么？"
    },
    {
      id: "urban_entertainment",
      workspaceTypes: ["long"],
      genres: ["都市", "言情"],
      label: {"zh-CN": "都市文娱 · 娱乐圈逆袭与全能幕后大佬", "en-US": "Entertainment industry · comeback from behind the scenes"},
 hint: {"zh-CN": "台前的形象与幕后创作有什么差别？", "en-US": "Explore Entertainment industry · comeback from behind the scenes through the characters’ own choices."},
 trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "都市文娱 娱乐圈逆袭 综艺",
      cadenceRule:
        "可选视角：台前的形象与幕后创作有什么差别？"
    },
    {
      id: "urban_doctor_appraisal",
      workspaceTypes: ["long"],
      genres: ["都市"],
      label: {"zh-CN": "都市神医鉴宝 · 传承异瞳与市井奇人显圣", "en-US": "Urban hidden master · healer and antiques appraiser"},
 hint: {"zh-CN": "特殊眼光如何影响人与人之间的信任？", "en-US": "Explore Urban hidden master · healer and antiques appraiser through the characters’ own choices."},
 trackPresetId: "fanqie_fast",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "都市 神医 鉴宝 系统 打脸",
      cadenceRule:
        "可选视角：特殊眼光如何影响人与人之间的信任？"
    },
    {
      id: "urban_female_career_divorce",
      workspaceTypes: ["long"],
      genres: ["都市", "言情", "现实"],
      label: {"zh-CN": "女频都市 · 离婚重启事业与清醒大女主逆袭", "en-US": "Women's urban fiction · divorce and a career restart"},
 hint: {"zh-CN": "离开一段关系后，她怎样重新定义自己？", "en-US": "Explore Women's urban fiction · divorce and a career restart through the characters’ own choices."},
 trackPresetId: "female_emotion",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "C",
      routingKeywords: "言情 现言 职场 大女主 都市 情绪",
      cadenceRule:
        "可选视角：离开一段关系后，她怎样重新定义自己？"
    },
    {
      id: "romance_modern_brainhole",
      workspaceTypes: ["long"],
      genres: ["言情", "都市"],
      label: {"zh-CN": "现言脑洞 · 真假千金穿书与发疯反套路轻喜", "en-US": "Modern romance comedy · switched heiresses and a plot-aware heroine"},
 hint: {"zh-CN": "如果被安排的身份不合身，她会怎么活？", "en-US": "Explore Modern romance comedy · switched heiresses and a plot-aware heroine through the characters’ own choices."},
 trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "现言脑洞 现言 暧昧",
      cadenceRule:
        "可选视角：如果被安排的身份不合身，她会怎么活？"
    },
    {
      id: "romance_campus_reunion",
      workspaceTypes: ["long"],
      genres: ["言情"],
      label: {"zh-CN": "青春甜虐 · 校园双向救赎与破镜重圆拉扯", "en-US": "Youth romance · mutual healing and a second chance"},
 hint: {"zh-CN": "多年以后，两人还理解当年那次选择吗？", "en-US": "Explore Youth romance · mutual healing and a second chance through the characters’ own choices."},
 trackPresetId: "female_emotion",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "C",
      routingKeywords: "言情 现言 暧昧 救赎 情绪",
      cadenceRule:
        "可选视角：多年以后，两人还理解当年那次选择吗？"
    },
    {
      id: "beastworld_farming",
      workspaceTypes: ["long"],
      genres: ["种田", "言情", "奇幻", "其他"],
      label: {"zh-CN": "女频兽世 · 远古蛮荒种田基建与兽夫甜宠", "en-US": "Women's beastworld fantasy · frontier homestead and sweet romance"},
 hint: {"zh-CN": "不同族群怎样理解家与陪伴？", "en-US": "Explore Women's beastworld fantasy · frontier homestead and sweet romance through the characters’ own choices."},
 trackPresetId: "craft_farming",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "兽世 古代种田 开荒 种田 基建 言情",
      cadenceRule:
        "可选视角：不同族群怎样理解家与陪伴？"
    }
  ];

import type { WebnovelGenreSuiteProfile } from "../webnovelGenreSuites";

export const urbanRomanceSuites: readonly WebnovelGenreSuiteProfile[] = [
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
        "错位规则 / 松弛选择 / 人情往来，靠松弛反套路与弹幕破防出彩",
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
    id: "urban_brainhole_concept",
    workspaceTypes: ["long"],
    genres: ["都市", "科幻"],
    label: {
      "zh-CN": "都市脑洞 · 概念规则、万物修改与奇葩系统",
      "en-US": "Urban brainhole · concept rules, reality edits & quirky systems"
    },
    hint: {
      "zh-CN":
        "概念级异能 / 万物词条修改 / 离谱系统规则漏洞，用日常小物撬动超凡反转",
      "en-US":
        "Concept-level powers, item-tag edits, and loophole exploits turning mundane scenes upside down"
    },
    trackPresetId: "brainhole_light",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "都市脑洞 概念规则 奇葩系统 万物修改 系统漏洞 都市 脑洞",
    cadenceRule:
      "前60字抛出现实痛点与违背常识的脑洞规则（以可见规则变化承接现实压力）；每章只玩透1个规则漏洞或升级组合，65%篇幅写活普通场景瞬间颠覆的错愕回声与实打实的收益落地，禁堆砌晦涩设定说明。"
  },
  {
    id: "urban_daily_career",
    workspaceTypes: ["long"],
    genres: ["都市"],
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
    routingKeywords: "都市日常 职业经营 市井实业",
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
    id: "romance_modern",
    workspaceTypes: ["long"],
    genres: ["言情"],
    label: {
      "zh-CN": "现言豪门 · 暧昧推拉与作精/先婚后爱（推荐）",
      "en-US": "Modern romance · high-tension push-pull"
    },
    hint: {
      "zh-CN":
        "双主角零帧同框破冰，高频问句试探、改变局面的具体动作或台词（最多 2 人）与高甜护短",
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
    id: "quick_transmigration_slap",
    workspaceTypes: ["long"],
    genres: ["快穿", "言情", "其他"],
    label: {
      "zh-CN": "女频快穿 · 炮灰逆袭系统与多世界精准打脸（推荐）",
      "en-US": "Women's quick transmigration · multi-world underdog reversals"
    },
    hint: {
      "zh-CN": "每个世界一纸任务和一个眼前刁难，用可验证的证据当场兑现反杀",
      "en-US":
        "One mission and one immediate pressure point per world, with evidence-led reversals"
    },
    trackPresetId: "fanqie_fast",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "A",
    routingKeywords: "女频快穿 任务反杀 真假千金",
    cadenceRule:
      "每个世界先钉死原主损失、任务边界和眼前选择，用行动与证据兑现反击，结算只保留会影响下一世界的一项收获或代价。"
  },
  {
    id: "quick_transmigration_redemption",
    workspaceTypes: ["long"],
    genres: ["快穿", "言情"],
    label: {
      "zh-CN": "女频快穿 · 攻略黑化反派与切片男主宿命局",
      "en-US": "Women's quick transmigration · villain redemption across worlds"
    },
    hint: {
      "zh-CN": "跨世界用反复出现的细节揭开身份，用主动选择推进信任与宿命",
      "en-US":
        "Recurring clues connect a fragmented love interest across worlds"
    },
    trackPresetId: "female_emotion",
    narrativeMode: "shortdrama_adapted",
    rhythmTier: "C",
    routingKeywords: "女频快穿 治愈救赎 攻略",
    cadenceRule:
      "每个世界先给女主自己的目标和可退出的任务界限；用兑现过的信任选择写救赎，每次跨界保留一条可回证的身份线索。"
  }
];

export const additionalUrbanRomanceSuites: readonly WebnovelGenreSuiteProfile[] =
  [
    {
      id: "urban_metaphysics_livestream",
      workspaceTypes: ["long"],
      genres: ["都市", "言情", "悬疑"],
      label: {
        "zh-CN": "都市玄学 · 直播算命捉鬼与科学普法（男女通吃）",
        "en-US": "Urban occult livestream · ghost cases and legal literacy"
      },
      hint: {
        "zh-CN": "直播间先抛异常，线下取证又把弹幕吓出来的结论翻回去",
        "en-US":
          "Uncanny livestream calls lead to verifiable clues and comic reversals"
      },
      trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "C",
      routingKeywords: "都市 玄学 算命 捉鬼 普法 直播",
      cadenceRule:
        "一场连麦给一个可核对的异常，线下查证推动反转，弹幕只放大观点变化和普法回声，避免长篇玄学设定。"
    },
    {
      id: "urban_daily_intel_tycoon",
      workspaceTypes: ["long"],
      genres: ["都市"],
      label: {
        "zh-CN": "都市神豪 · 每日情报与低买高卖实业逆袭",
        "en-US": "Urban tycoon · daily intel and hands-on business"
      },
      hint: {
        "zh-CN": "每天一条有限情报，从小额赚差价到亲手搭起供销链",
        "en-US": "Use one bounded tip at a time to build a real supply business"
      },
      trackPresetId: "fanqie_fast",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "都市神豪 每日情报 系统",
      cadenceRule:
        "把每日情报写成能验证且有时限的一笔选择，交代本金、成交和亏损边界，每轮收益落到一项真实经营筹码。"
    },
    {
      id: "urban_entertainment",
      workspaceTypes: ["long"],
      genres: ["都市", "言情"],
      label: {
        "zh-CN": "都市文娱 · 娱乐圈逆袭与全能幕后大佬",
        "en-US": "Entertainment industry · comeback from behind the scenes"
      },
      hint: {
        "zh-CN": "从综艺救场到作品爆红，让幕后手艺经现场与观众双重检验",
        "en-US":
          "Creative problem-solving turns a production setback into a breakout hit"
      },
      trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "都市文娱 娱乐圈逆袭 综艺",
      cadenceRule:
        "从一次档期、经费或舞台事故切入，兑现作品制作的一项关键选择，再用同行和观众的可见反馈抬高下一轮机会。"
    },
    {
      id: "urban_doctor_appraisal",
      workspaceTypes: ["long"],
      genres: ["都市"],
      label: {
        "zh-CN": "都市神医鉴宝 · 传承异瞳与市井奇人显圣",
        "en-US": "Urban hidden master · healer and antiques appraiser"
      },
      hint: {
        "zh-CN": "用市井误判起势，靠有边界的异瞳与复核结果立信誉",
        "en-US":
          "A bounded gift turns marketplace misjudgments into a reputation for skill"
      },
      trackPresetId: "fanqie_fast",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "都市 神医 鉴宝 系统 打脸",
      cadenceRule:
        "一次只处理一件疑难物品或委托，先露出可观察的矛盾，再用独立复核兑现判断与口碑，让能力的限制留到后续起作用。"
    },
    {
      id: "urban_female_career_divorce",
      workspaceTypes: ["long"],
      genres: ["都市", "言情", "现实"],
      label: {
        "zh-CN": "女频都市 · 离婚重启事业与清醒大女主逆袭",
        "en-US": "Women's urban fiction · divorce and a career restart"
      },
      hint: {
        "zh-CN": "从一份签字文件切入，用订单、团队与边界重建生活",
        "en-US":
          "Signed papers open a story of reclaiming work, income, and personal boundaries"
      },
      trackPresetId: "female_emotion",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "C",
      routingKeywords: "言情 现言 职场 大女主 都市 情绪",
      cadenceRule:
        "用签字后的时间、收入与照护缺口锚定重启，让女主每章靠谈判或专业决策拿回一项选择权，旧关系的余波由现实代价呈现。"
    },
    {
      id: "romance_modern_brainhole",
      workspaceTypes: ["long"],
      genres: ["言情", "都市"],
      label: {
        "zh-CN": "现言脑洞 · 真假千金穿书与发疯反套路轻喜",
        "en-US":
          "Modern romance comedy · switched heiresses and a plot-aware heroine"
      },
      hint: {
        "zh-CN": "在认亲现场识破套路，把亲友和读者的预期当场翻面",
        "en-US":
          "A plot-aware heroine turns a family reveal into a comic reversal"
      },
      trackPresetId: "brainhole_light",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "B",
      routingKeywords: "现言脑洞 现言 暧昧",
      cadenceRule:
        "每次反套路先立住原剧情期待与女主的现实诉求，用一句选择或一件证物翻面，让亲友反应改变她接下来的处境。"
    },
    {
      id: "romance_campus_reunion",
      workspaceTypes: ["long"],
      genres: ["言情"],
      label: {
        "zh-CN": "青春甜虐 · 校园双向救赎与破镜重圆拉扯",
        "en-US": "Youth romance · mutual healing and a second chance"
      },
      hint: {
        "zh-CN": "从成人重逢里的旧物递回校园，用同一细节兑现两次情绪",
        "en-US":
          "A reunion revisits school memories through objects whose meanings change"
      },
      trackPresetId: "female_emotion",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "C",
      routingKeywords: "言情 现言 暧昧 救赎 情绪",
      cadenceRule:
        "当下重逢先立各自的目标与拒绝理由，校园回忆由同场物件触发并在本章回到眼前选择；修复关系要有可观察的兑现。"
    },
    {
      id: "beastworld_farming",
      workspaceTypes: ["long"],
      genres: ["种田", "言情", "奇幻", "其他"],
      label: {
        "zh-CN": "女频兽世 · 远古蛮荒种田基建与兽夫甜宠",
        "en-US":
          "Women's beastworld fantasy · frontier homestead and sweet romance"
      },
      hint: {
        "zh-CN": "从过冬缺粮和第一处落脚点做起，用共建与互助兑现甜宠",
        "en-US":
          "Food and shelter projects build trust and affection on a wild frontier"
      },
      trackPresetId: "craft_farming",
      narrativeMode: "shortdrama_adapted",
      rhythmTier: "A",
      routingKeywords: "兽世 古代种田 开荒 种田 基建 言情",
      cadenceRule:
        "以储粮和住处缺口开局，逐章兑现一项开荒、种植或储藏成果，用分工、照料与女主可选择的关系边界推进甜宠。"
    }
  ];

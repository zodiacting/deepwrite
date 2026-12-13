// Only selected questions enter the book. The catalog is not a plot generator.
export const driveFamilies = [
  [
    "处境",
    "Survival",
    ["生存困境", "Survival", "眼下什么让人难以维持生活？"],
    ["逆境翻身", "Reversal", "哪种选择能摆脱原有处境？"],
    ["环境适应", "Adaptation", "如何在陌生环境找到位置？"]
  ],
  [
    "成长",
    "Growth",
    ["能力成长", "Ability", "能做到过去做不到的什么事？"],
    ["技艺精进", "Mastery", "经验如何改变判断与手法？"],
    ["认知蜕变", "Insight", "什么经历让人重新看待自己？"]
  ],
  [
    "探索",
    "Discovery",
    ["世界探索", "Exploration", "前方有什么值得亲自去看？"],
    ["未知发现", "Discovery", "新发现改变了什么认识？"],
    ["奇观体验", "Wonder", "怎样的亲身感受令人惊叹？"]
  ],
  [
    "悬念",
    "Mystery",
    ["谜团破解", "Puzzle", "不同解释中哪个更符合已知事实？"],
    ["身份秘密", "Identity", "一个人隐藏了哪一面？"],
    ["认知颠覆", "Reframing", "以前相信的事还能成立吗？"]
  ],
  [
    "博弈",
    "Power",
    ["权力争夺", "Influence", "谁能影响接下来的决定？"],
    ["阵营博弈", "Alliances", "立场为什么会发生变化？"],
    ["身份跃迁", "Status", "他人眼中的位置如何改变？"]
  ],
  [
    "创造",
    "Creation",
    ["从无到有", "Making", "什么原来不可能的事成为可能？"],
    ["事业扩张", "Enterprise", "事业发展给生活带来什么？"],
    ["秩序建设", "Community", "人们能共同创造怎样的生活？"]
  ],
  [
    "羁绊",
    "Bonds",
    ["关系建立", "Connection", "陌生人为什么愿意靠近？"],
    ["信任变化", "Trust", "什么让彼此愿意相信或开始怀疑？"],
    ["群体归属", "Belonging", "哪里才是自己人？"]
  ],
  [
    "情感",
    "Love",
    ["情感萌生", "Attraction", "喜欢是怎样发生的？"],
    ["情感选择", "Commitment", "面对分歧，两人如何选择？"],
    ["情感修复", "Reconciliation", "关系还有没有修复的可能？"]
  ],
  [
    "命运",
    "Fate",
    ["自我实现", "Identity quest", "想成为什么样的人？"],
    ["遗憾弥补", "Regret", "还有什么机会重新选择？"],
    ["命运抗争", "Defiance", "人能改变怎样的命运？"]
  ],
  [
    "对抗",
    "Conflict",
    ["竞争胜负", "Rivalry", "胜负对各方意味着什么？"],
    ["复仇雪耻", "Revenge", "如何回应曾经的伤害？"],
    ["守护责任", "Protection", "愿意为谁或什么坚持？"]
  ],
  [
    "反差",
    "Contrast",
    ["规则应用", "Rules", "既有设定还有哪些可能？"],
    ["认知错位", "Misreading", "同一件事为何被不同理解？"],
    ["身份反差", "Duality", "他人印象与真实情况相遇会怎样？"]
  ],
  [
    "生活",
    "Life",
    ["日常陪伴", "Companionship", "怎样的相处值得期待？"],
    ["治愈与安顿", "Healing", "什么让人逐渐安心？"],
    ["生活奇趣", "Delight", "平常日子哪里有趣？"]
  ]
] as const;
export const drives = driveFamilies.flatMap(([family, en, a, b, c]) =>
  [a, b, c].map(([name, title, question]) => ({
    family,
    en,
    name,
    title,
    question
  }))
);
export const experiences = [
  "成就",
  "掌控",
  "智力",
  "创造",
  "探索",
  "情感",
  "归属",
  "解气",
  "喜剧",
  "治愈",
  "共鸣",
  "震撼",
  "敬畏",
  "审美"
];
export const tempos = ["舒缓", "渐进", "明快", "紧凑", "张弛交替"];
export const tagGroups = [
  [
    "设定",
    "穿越",
    "重生",
    "穿书",
    "架空",
    "时间循环",
    "异世界",
    "平行世界",
    "身份互换",
    "前世今生",
    "无系统",
    "无金手指",
    "系统",
    "天赋",
    "无敌",
    "模拟器"
  ],
  [
    "人物",
    "谨慎",
    "冒险",
    "善于观察",
    "直率",
    "乐观",
    "笨拙",
    "理想主义",
    "务实",
    "利他",
    "独行",
    "幕后",
    "成长型",
    "普通人"
  ],
  [
    "关系",
    "群像",
    "师徒",
    "同门",
    "家族",
    "伙伴",
    "宿敌",
    "青梅竹马",
    "双向暗恋",
    "破镜重圆",
    "先婚后爱",
    "无感情线",
    "欢喜冤家"
  ],
  [
    "氛围",
    "幽默",
    "温暖",
    "轻松",
    "热血",
    "苍凉",
    "浪漫",
    "诡谲",
    "史诗",
    "烟火气",
    "现实感",
    "梦幻",
    "荒诞",
    "怀旧",
    "沉浸",
    "克制"
  ]
];
export interface StoryChoice {
  primary: string;
  secondary: string;
  mood: string;
  tempo: string;
  tags: string[];
  preferences: string;
  avoid: string;
}
export function blankChoice(): StoryChoice {
  return {
    primary: "",
    secondary: "",
    mood: "",
    tempo: "",
    tags: [],
    preferences: "",
    avoid: ""
  };
}
export function choiceBody(c: StoryChoice) {
  const primary = drives.find((d) => d.name === c.primary);
  const secondary =
    primary && drives.find((d) => d.name === c.secondary && d !== primary);
  const tags = [...new Set(c.tags)].filter((tag) =>
    tagGroups.some((group) => group.slice(1).includes(tag))
  );
  const clean = (text: string) =>
    text
      .replace(/[\r\n<>\u2028\u2029]/gu, " ")
      .trim()
      .slice(0, 400);
  return [
    "## 本书阅读期待",
    "以作者明确要求和已发生的事实为先。驱动是长期期待，可随阶段变化，不是逐章任务；题材只作背景，不指定开局、冲突或解法。",
    c.primary === "auto"
      ? "规划时依据作者创意推荐不同的驱动并解释差异，等作者选择；不要代为定案。"
      : primary
        ? `主驱动：${primary.name}。${primary.question}`
        : "自由创作，未指定主驱动。",
    secondary && `副驱动：${secondary.name}。${secondary.question}`,
    experiences.includes(c.mood) && `阅读感受：${c.mood}`,
    tempos.includes(c.tempo) && `叙事节奏：${c.tempo}`,
    tags.length && `作者标签：${tags.join("、")}`,
    clean(c.preferences) && `作者偏好：${clean(c.preferences)}`,
    clean(c.avoid) && `作者要求避免：${clean(c.avoid)}`
  ]
    .filter(Boolean)
    .join("\n");
}

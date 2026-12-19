import { registerFeatureMessages } from "../i18n";
export const storyT = registerFeatureMessages("components.fusionStories", {
  "zh-CN": {
    choose: "保留开篇",
    rewrite:
      "保留开篇中的处境和人物目标，按六步重新设计后续，补出每次选择的代价，让最后一步回应开篇。",
    remix: "重组长线",
    indexed: "{n} 本可组合",
    guide:
      "每本按正文进度分六段，找出每段相对突出的情节类型。每次取三本，各出两步。下面是新故事的写法建议，不代表原书情节。",
    useRhythm: "用这条长线创作",
    reroll: "重新组合",
    act0: "起因",
    act1: "入局",
    act2: "升级",
    act3: "转向",
    act4: "决战",
    act5: "余波",
    beat0: "给主角一个今晚就会失去的东西。想留下它，得先向最不愿求的人开口。",
    beat1:
      "把两条出路同时摆在桌上。主角刚保住自己的资格，搭档的名字就被划掉了。",
    beat2: "让对手来谈合作。双方各交一件把柄，再把决定权交给一个谁也不信的人。",
    beat3: "让同伴拿走本该平分的好处。主角亲手替他打过掩护，现在只能一起担责。",
    beat4:
      "把一个旧秘密藏在谁都能看到的日用品里。只有曾经用过它的人知道哪里不对。",
    beat5: "让最希望事情平息的人拿出证据。真相说出口，他自己先失去退路。",
    beat6:
      "主角照着对手的安排走完每一步，只改了最后领东西的人。把反应写给旁观者看。",
    beat7:
      "把救人的机会交给主角，代价是放弃已经到手的成果。让被救的人知道这笔账。",
    beat8:
      "让一直替别人收拾残局的人先走。留下的人得亲自处理那件小事，才知道失去了什么。",
    beat9: "让一份旧约到期。欠债人带着当年的承诺回来，对方最想要的却已经变了。",
    beat10: "安排一次久别重逢。用座次、称呼和谁来付钱，写出这些年谁换了位置。",
    beat11:
      "让刚到手的好处引来另一批索要同样待遇的人。主角得解释，为什么当初只救了一个。",
    route: "三卷故事线 · 人物变化、伏笔与结局",
    volume: "第 {n} 卷",
    growth: "人物变化",
    plant: "埋下伏笔",
    payoff: "回收伏笔",
    ending: "结局",
    move: "中后段借鉴",
    longIntro: "从三本书的开篇和中后段取材。三卷情节与结局均为新编。",
    longGenre: "{genre} · 三卷故事",
    outline: "章节与长线提纲",
    middle: "中段",
    late: "后段",
    prior: "相似前文",
    tail: "原稿末段",
    index:
      "全文语义索引 {books} 本 · {characters} 字 · {windows} 段 · 跨章相似线索 {links} 条 · 三卷方案 {routes} 组。相似不代表因果，原稿末段可能仍在连载。",
    missing: "{n} 本没有完整语义索引，请检查本机编码器后重扫。",
    noStory: "扫描完成，暂无可用故事",
    plans: "三书融梗",
    more: "更多写法",
    count: "{count} 组故事",
    intro: "从三本书的首章选段提炼写法，情节和开篇为新编。",
    genre: "{genre} · 新编开篇",
    use: "用这个故事创作",
    try: "试写这个故事",
    synopsis: "故事简介",
    emotion: "情绪变化",
    chapters: "前三章提纲",
    chapter: "第 {n} 章",
    sources: "三本书分别贡献了什么？",
    source: "第 {n} 本",
    take: "原书看点",
    adapt: "新故事里",
    batch: "维护端自动分析 · 最多 {n} 组，将发送选段至已配置模型，可能计费。",
    progress: "正在分析第 {n} 组",
    stop: "停止分析",
    paused: "已停止，已完成的故事已保留。",
    finished: "本轮自动分析结束",
    error: "分析未完成。请检查维护账号、模型或原稿，重新扫描可继续。",
    excluded: "未通过核对 {n} 组",
    login: "登录维护账号",
    back: "返回工作台"
  },
  "en-US": {
    choose: "Keep opening",
    rewrite:
      "Keep the opening and the lead’s goal. Rework the story in six beats, show the cost of each choice and resolve the opening in the last beat.",
    remix: "Remix story arcs",
    indexed: "{n} books",
    guide:
      "Each book is scored in six sections for unusually prominent story beats. Three books supply two beats each. These are new writing suggestions, not plot summaries.",
    useRhythm: "Write this arc",
    reroll: "Remix again",
    act0: "Trigger",
    act1: "Entry",
    act2: "Escalation",
    act3: "Turn",
    act4: "Climax",
    act5: "Aftermath",
    beat0:
      "Give the lead something they could lose tonight. Keeping it means asking the last person they trust for help.",
    beat1:
      "Offer two exits. Saving the lead’s place on the list costs their partner theirs.",
    beat2:
      "The rival offers a deal. Each side surrenders leverage to someone neither trusts.",
    beat3:
      "An ally takes the whole reward. The lead gave them cover and now shares the blame.",
    beat4:
      "Hide an old secret in a common object. Only someone who used it knows what changed.",
    beat5:
      "The person who most wants peace reveals the proof, losing their own way out.",
    beat6:
      "Follow the rival’s plan exactly, changing only who collects the prize. Show a witness noticing.",
    beat7:
      "A rescue costs the lead a hard-won reward. Let the person they saved learn the price.",
    beat8:
      "Let the fixer walk away. Those left must handle a minor chore and discover what they lost.",
    beat9:
      "An old promise comes due. The debtor returns with what the other person no longer wants.",
    beat10:
      "Stage a reunion. Show the shift in power with seats, greetings and who pays.",
    beat11:
      "A second group demands the same help. The lead must explain why they saved only one person.",
    route: "Three volumes · Character arc, setup and ending",
    volume: "Volume {n}",
    growth: "Character arc",
    plant: "Setup",
    payoff: "Payoff",
    ending: "Ending",
    move: "Later influence",
    longIntro:
      "Inspired by openings and later scenes in three books. All volumes and endings are new.",
    longGenre: "{genre} · Three volumes",
    outline: "Chapters and long arc",
    middle: "Middle",
    late: "Late",
    prior: "Earlier match",
    tail: "Last passage",
    index:
      "Full-text index: {books} books · {characters} characters · {windows} passages · {links} earlier matches · {routes} long plans. Similarity is not causality. The source may be unfinished.",
    missing: "{n} incomplete indexes. Check the local encoder and rescan.",
    noStory: "Scan complete. No stories available yet.",
    plans: "Three-book stories",
    more: "More techniques",
    count: "{count} stories",
    intro:
      "Chinese stories inspired by first-chapter excerpts from three books. All plots and openings are new.",
    genre: "{genre} · New opening",
    use: "Write this story",
    try: "Try this story",
    synopsis: "Synopsis",
    emotion: "Emotional arc",
    chapters: "First three chapters",
    chapter: "Chapter {n}",
    sources: "What each book contributes",
    source: "Book {n}",
    take: "Source insight",
    adapt: "In this story",
    batch:
      "Maintenance · Up to {n} groups. Excerpts go to the configured model and may incur charges.",
    progress: "Analyzing group {n}",
    stop: "Stop",
    paused: "Stopped. Completed stories were kept.",
    finished: "Automatic analysis finished",
    error:
      "Analysis incomplete. Check the account, model and sources, then rescan to resume.",
    excluded: "{n} groups excluded",
    login: "Sign in for maintenance",
    back: "Back to workbench"
  }
});

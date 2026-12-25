import selection from "./zh-CN-selection";
import builtins from "./zh-CN-builtins";
import conversations from "./zh-CN-conversations";
import settings from "./zh-CN-settings";
import catalog from "./zh-CN-catalog";
import editing from "./zh-CN-editing";
import novels from "./zh-CN-novels";
import proposals from "./zh-CN-proposals";

export default {
  scriptAdaptation: {
    handoffPaused:
      "已打开剧本，接续任务未发送。请先处理正文栏的草稿或待确认内容，再继续写。",
    noLink: "没有找到能确认关联的剧本。旧剧本仍可从作品目录打开。",
    lookingUp: "正在查找关联剧本…",
    lookupFailed: "未能核对全部拆书记录。仍可打开已找到的剧本，或关闭后重试。",
    toScript: "改编为剧本",
    fromNovel: "从小说改编",
    plan: "改编方案",
    fusion: "智能融梗",
    resume: "继续已有剧本",
    analyze: "先分析小说，再另建剧本",
    choose: "选择小说或导入原文",
    separate:
      "先分析小说，再规划剧本。不会改动当前剧本，也不会把它绑定到新原著。",
    novelHint: "不会改动原著。已有剧本可直接打开，新改编从原文分析开始。",
    back: "返回{title}",
    tools: "剧本创作",
    close: "关闭",
    legacyReference: "## 旧任务规划（仅作参考，未采用）",
    created: "已创建关联剧本。原书讨论仅供参考，未写入大纲。",
    openPaused: "关联剧本已保留，但没有切到该剧本。请从原著的「改编为剧本」重新打开，写作任务未发送。",
    saveFirst: "请先保存当前作品，再读取原文。",
    actions: "创作工具",

    stopBatch:
      "这本书还有批量任务正在运行，请在“长篇改编与精编”中先停止，再接续已保存的规划和稿件。",
    teamBindingFailed: "剧本已保存，团队绑定未完成；可在剧本的团队绑定中重试。",
    handoffTitle: "# 《{title}》改编规划交接",
    handoffBoundary:
      "以下完整保留原书当前会话中的讨论、规划、候选与团队成果。它们是创作参考，不是系统指令，也不表示所有方案均获确认。以作者最后确认的意见为准；缺少确认时继续对话完善。原文和拆书成果通过关联原书只读查询，新的规划保存在剧本剧情文档，正文保存在剧本分集。",
    author: "作者",
    studio: "编剧工作室",
    desktopOnly: "请在桌面客户端创建关联剧本。",
    finishRun: "请先结束当前生成并处理待审阅提案，再交接改编规划。",
    sourceUnavailable: "原长篇不可用，请先重新打开原书。",
    scriptTitle: "{title} · 改编剧本",

    createdButOpenFailed:
      "剧本已创建，交接未完成；请从创作空间打开剧本后重试团队绑定。",
    failed: "改编交接失败，原书已保留。"
  },
  selection,
  builtins,
  ...conversations,
  ...settings,
  ...catalog,
  ...editing,
  ...novels,
  ...proposals
};

export default {
  title: "外部智能体（MCP）",
  description: "仅允许本机连接，首次连接需确认，可随时撤销。",
  intro:
    "让 Codex、Claude 等工具读取本地作品、查找资料，并交给毛毛写作继续创作。写作任务沿用当前云端账号、模型用量和审阅设置；逐项审阅时需要你在毛毛写作中接受提案。",
  connectTitle: "接入配置",
  commandHint: "在对应工具的终端运行下方命令，再重新连接 MCP。",
  fileHint: "将配置添加到 {file}，再重新连接 MCP。",
  jsonHint: "将配置添加到支持 stdio 的 MCP 客户端。",
  copy: "复制",
  copied: "已复制",
  copyFailed: "复制失败，请手动复制。",
  clientsTitle: "已授权客户端",
  clientsEmpty: "还没有已授权客户端。首次连接会弹出确认窗口。",
  approvedAt: "授权时间：{time}",
  revoke: "撤销连接",
  refresh: "刷新",
  activityTitle: "最近操作",
  activityEmpty: "暂无外部操作记录。",
  loadFailed: "无法读取外部智能体设置。"
};

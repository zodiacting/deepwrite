export default {
  title: "External agents (MCP)",
  description:
    "Local connections only. Confirm each client on first connection and revoke it at any time.",
  intro:
    "Let tools such as Codex and Claude read local works, find reference material, and delegate writing to 毛毛写作. Tasks use the current cloud account, model quota and approval settings. In review mode, accept proposals in 毛毛写作.",
  connectTitle: "Connection configuration",
  commandHint: "Run the command in the tool’s terminal, then reconnect MCP.",
  fileHint: "Add the configuration to {file}, then reconnect MCP.",
  jsonHint: "Add this configuration to an MCP client supporting stdio.",
  copy: "Copy",
  copied: "Copied",
  copyFailed: "Could not copy. Please copy the text manually.",
  clientsTitle: "Authorized clients",
  clientsEmpty:
    "No authorized clients yet. A confirmation dialog appears on first connection.",
  approvedAt: "Authorized: {time}",
  revoke: "Revoke connection",
  refresh: "Refresh",
  activityTitle: "Recent operations",
  activityEmpty: "No external operations yet.",
  loadFailed: "Could not load external agent settings."
};

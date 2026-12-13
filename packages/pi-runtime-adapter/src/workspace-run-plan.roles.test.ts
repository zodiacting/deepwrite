import { expect, it } from "vitest";
import { planWorkspaceRun } from "./workspace-run-plan";
import { buildRunTools } from "./run-tools";
import { buildLongConversationRoleRules } from "./prompts-long";
import { profile, workspace } from "./long-agent-tools.test-support";
import type { AgentRunInput } from "./runtime-types";

const input: AgentRunInput = {
  sessionId: "same-session",
  runId: "run",
  prompt: "写正文",
  longAgentProfile: profile("long"),
  workspaceContext: { longWorkspace: workspace("long", "draft", "chapter_one") }
};
it("separates cached agents for auto and each explicit role on the same session", () => {
  const keys = [undefined, "auto", "planning", "drafting", "review"].map(
    (role) =>
      planWorkspaceRun(
        {
          ...input,
          ...(role
            ? {
                conversationRole: role as NonNullable<
                  AgentRunInput["conversationRole"]
                >
              }
            : {})
        },
        { toolExecutionHooks: {} }
      ).agentKey
  );
  expect(keys[0]).toBe(keys[1]);
  expect(new Set(keys.slice(1)).size).toBe(4);
});
it("exposes only read and question tools to explicit review runs", () => {
  const tools = buildRunTools({ ...input, conversationRole: "review" }, {
    toolExecutionHooks: {}
  } as never);
  expect(tools.map((tool) => tool.name)).toEqual(
    expect.arrayContaining(["read", "list", "search"])
  );
  expect(tools.map((tool) => tool.name)).not.toEqual(
    expect.arrayContaining(["edit"])
  );
  expect(tools.map((tool) => tool.name)).not.toContain(
    "propose_continuity_commit"
  );
  expect(tools.map((tool) => tool.name)).not.toContain(
    "open_adaptation_workspace"
  );
});
it("adds plain language requirements and immutable channel boundaries", () => {
  expect(buildLongConversationRoleRules("planning")).toContain(
    "人物、目标、选择、因果与变化"
  );
  expect(buildLongConversationRoleRules("planning")).toContain(
    "不预写逐句台词"
  );
  expect(buildLongConversationRoleRules("drafting")).toContain("禁止修改");
  expect(buildLongConversationRoleRules("review")).toContain("只读");
  expect(buildLongConversationRoleRules("auto")).toBe("");
});

it("preloads reviewer cards even for a neutral explicit-review prompt", async () => {
  const { selectRelevantSkillReferences } =
    await import("./workspace-skill-references");
  const entry = {
    id: "cloud:review",
    title: "review",
    content: "entry",
    source: "attached-skill" as const
  };
  const cards = ["anti-ai-review.md", "reader-poison-checklist.md"].map(
    (name) => ({
      ...entry,
      id: `${entry.id}:ref:${name}`,
      title: `references/${name}`,
      content: name
    })
  );
  const run = {
    ...input,
    prompt: "继续",
    conversationRole: "review" as const,
    workspaceContext: {
      ...input.workspaceContext,
      attachedSkills: [entry, ...cards]
    }
  };
  expect(selectRelevantSkillReferences(run, [entry])).toEqual(cards);
});

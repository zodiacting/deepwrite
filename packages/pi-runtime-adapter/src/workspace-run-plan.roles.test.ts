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

it("waits for long auto-save receipts before the next turn", () => {
  const run = { ...input, writeApprovalMode: "auto-approve" as const };
  const plan = planWorkspaceRun(run, { toolExecutionHooks: {} });
  expect(plan.pausesForWriteApproval).toBe(true);
  expect(
    planWorkspaceRun(
      {
        runId: "run",
        sessionId: "session",
        prompt: "hello",
        writeApprovalMode: "auto-approve"
      },
      { toolExecutionHooks: {} }
    ).pausesForWriteApproval
  ).toBe(false);
});

it("limits delivery checks to unambiguous single-chapter author instructions", async () => {
  const { requestedChapterWrite } = await import("./required-chapter-write");
  for (const prompt of [
    "把第一章章卡写完",
    "生成第1章的章卡",
    "完善当前章卡",
    "写章卡"
  ]) {
    expect(requestedChapterWrite({ ...input, prompt })).toMatchObject({
      fileId: "file_chapter_one:card"
    });
  }
  for (const prompt of [
    "写第一章",
    "把第一章正文写完",
    "继续写正文",
    "续写本章正文"
  ]) {
    expect(requestedChapterWrite({ ...input, prompt })).toMatchObject({
      fileId: "file_chapter_one:body"
    });
  }
  for (const prompt of [
    "章卡写完了吗？",
    "只讨论章卡",
    "写章卡，不保存",
    "写正文，只在聊天里展示",
    "不要写正文",
    "先看一眼第一章章卡",
    "写第二章章卡",
    "写第一章和第二章的章卡",
    "写第一章章卡的建议"
  ]) {
    expect(requestedChapterWrite({ ...input, prompt })).toBeUndefined();
  }
  expect(
    requestedChapterWrite({ ...input, conversationRole: "review" })
  ).toBeUndefined();
  expect(
    requestedChapterWrite({ ...input, conversationRole: "planning" })
  ).toBeUndefined();
  expect(
    requestedChapterWrite({
      ...input,
      conversationRole: "drafting",
      prompt: "写章卡"
    })
  ).toBeUndefined();
});

it("requires a nonempty write for the same book and chapter file before counting a saved receipt", async () => {
  const { requiredChapterWrite } = await import("./required-chapter-write");
  const { bookId } = input.workspaceContext!.longWorkspace!;
  const watch = requiredChapterWrite({ ...input, prompt: "把第一章章卡写完" }, {
    onWriteApprovalSettled: () => {}
  } as never)!;
  for (const [book, fileId, content] of [
    [bookId, "file_chapter_one:body", "正文"],
    [bookId, "file_chapter_two:card", "章卡"],
    ["another_book", "file_chapter_one:card", "章卡"],
    [bookId, "file_chapter_one:card", "  "]
  ]) {
    watch.observe({
      type: "long.mutation_proposal",
      payload: {
        bookId: book,
        toolCallId: "other",
        batch: { documentWrites: [{ fileId, content }] }
      }
    } as never);
    expect(watch.status()).toBe(false);
  }
});

import {
  FULL_EPISODE_SCREENPLAY_STYLE_ANCHOR,
  upsertStyleAnchorInAgentsMd
} from "@maomaoxiezuo/contracts";
import { PiAgentRuntimeAdapter } from "./adapter";
import { emptyContextRefs } from "./kernel/context";
import { screenplayWorkspace, scriptAgentProfile } from "./index.test-support";
import {
  shortProfile,
  shortWorkspace,
  toolByName,
  resultText
} from "./short-agent-tools.test-support";
import { writingContextRole } from "./writing-context-policy";
import { selectedSkillMethodsForChild } from "./workspace-selected-skills";
import { expect, it, describe } from "vitest";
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

describe("one selected-skill boundary through a writing conversation", () => {
  const anchor = upsertStyleAnchorInAgentsMd(
    "",
    "她把门闩插回去，听着那阵脚步声走远。",
    "author_prose"
  );
  if (!anchor.ok) throw new Error("fixture");
  const agentsMd = anchor.content;
  const skill = (key: string, name: string, path = "") => ({
    id: `cloud:maomao-${key}${path ? ":ref:deadbeef1234" : ""}`,
    title: `云端技能 · ${name}${path ? ` / references/${path}.md` : ""}`,
    content: `PRIVATE_${name}_BODY`,
    source: "attached-skill" as const,
    kind: "other" as const
  });
  const custom = skill("my-story-design", "作者自选");
  function fixture(type: "short" | "long" | "script") {
    const script = type === "script";
    const planKey = script
      ? "drama-story-design"
      : type === "long"
        ? "webnovel-long-pacing"
        : "webnovel-short-structure";
    const writingKey = script ? "drama-screenplay" : `webnovel-${type}-prose`;
    const planning = skill(planKey, "人物动机");
    const writing = skill(writingKey, "对话语气");
    const review = script
      ? skill("drama-quality-review", "观众知情")
      : skill(
          writingKey,
          "读者知情",
          `anti-ai-review${type === "short" ? "-short" : ""}`
        );
    const handbook =
      type === "short"
        ? {
            ...skill(writingKey, "标题", "title-and-opening-templates"),
            id: `${writing.id}:ref:aabbccddeeff`
          }
        : skill(
            planKey,
            "因果衔接",
            script ? "adaptation-craft" : "volume-arc-design"
          );
    const market =
      type === "short"
        ? []
        : [
            skill(
              script ? "drama-market-radar" : "webnovel-long-market",
              "读者市场"
            )
          ];
    const cards = [planning, ...market, handbook, writing, review];
    const attachedSkills = [...cards, custom].map((card) =>
      card !== writing
        ? card
        : {
            ...card,
            content: `${card.content}\n\n【可按任务通过 load_skill 读取以下附带内容，资源名对应原技能中的文件引用】\n- ${review.title}（ID：${review.id}）`
          }
    );
    const profiles = script
      ? { scriptAgentProfile: scriptAgentProfile() }
      : type === "short"
        ? { agentProfile: shortProfile() }
        : { longAgentProfile: profile("long") };
    const book = script
      ? { scriptWorkspace: screenplayWorkspace() }
      : type === "short"
        ? {
            shortWorkspace: {
              ...shortWorkspace("draft"),
              agentsMd
            }
          }
        : {
            longWorkspace: {
              ...workspace("long", "draft", "chapter_one"),
              agentsMd
            }
          };
    const run: AgentRunInput = {
      runId: "method-check",
      sessionId: "shared",
      prompt: "继续",
      ...profiles,
      contextCompactionSettings: { enabled: true, budgetTokens: 160_000 },
      workspaceContext: { ...book, attachedSkills }
    };
    return {
      run,
      cards,
      expected: {
        planning: [planning, ...market, handbook],
        drafting: [writing],
        review: [review]
      }
    };
  }
  function assemble(run: AgentRunInput) {
    const plan = planWorkspaceRun(run, { toolExecutionHooks: {} });
    const assembly = plan.build({
      runtime: new PiAgentRuntimeAdapter().describe(),
      requestUserInput: () => {
        throw Error("unexpected question");
      },
      parentSignal: new AbortController().signal
    } as unknown as Parameters<typeof plan.build>[0]);
    return {
      plan,
      assembly,
      prepare: () =>
        assembly.prepareInstructions?.({
          signal: new AbortController().signal,
          emit: () => {}
        })
    };
  }
  for (const type of ["short", "long", "script"] as const) {
    it.each(["planning", "drafting", "review"] as const)(
      `${type} %s: first turn, named reads, summary restore and channel change`,
      async (stage) => {
        const { run, cards, expected } = fixture(type);
        run.conversationRole = stage === "review" ? "drafting" : stage;
        run.prompt =
          stage === "review"
            ? "只审稿，不改。她不愿开门的动机要藏住。"
            : stage === "planning"
              ? "只做规划，接在前八件事后面"
              : "继续，保留心理，安静收尾。";
        const { plan, assembly, prepare } = assemble(run);
        const before = JSON.stringify(run.workspaceContext?.attachedSkills);
        const instructions = await prepare();
        const initial = [
          instructions,
          assembly.systemPrompt,
          JSON.stringify(plan.userMessageContent(true))
        ].join("\n");
        expect(initial).toContain(custom.content);
        if (type === "script")
          expect(initial.includes(FULL_EPISODE_SCREENPLAY_STYLE_ANCHOR)).toBe(
            stage === "drafting"
          );
        else
          expect(initial.includes("她把门闩插回去")).toBe(stage === "drafting");
        const loader = toolByName(assembly.tools, "load_skill");
        const restored = await plan.contextPolicy?.rehydrate?.(
          { ...emptyContextRefs(), skills: cards.map((c) => c.title) },
          5_000
        );
        expect(restored).toBeTruthy();
        for (const card of cards) {
          const visible = expected[stage].includes(card);
          if (!visible) {
            expect(initial).not.toContain(card.content);
            expect(initial).not.toContain(card.id + "）");
            expect(initial).not.toContain(card.title);
          } else if (!card.id.includes(":ref:") || stage === "review")
            expect(instructions).toContain(card.content);
          expect(restored!.includes(card.content)).toBe(visible);
          for (const name of [
            card.id,
            card.title,
            card.title.split(" · ")[1]!
          ]) {
            const body = resultText(await loader.execute("test", { name }));
            expect(body.includes(card.content), name).toBe(visible);
            expect(body).not.toContain(
              "可按任务通过 load_skill 读取以下附带内容"
            );
          }
        }
        expect(JSON.stringify(run.workspaceContext?.attachedSkills)).toBe(
          before
        );
        if (stage === "review") {
          expect(plan.agentKey).not.toBe(
            assemble({ ...run, prompt: "继续" }).plan.agentKey
          );
          expect(
            assemble({ ...run, conversationRole: "planning" }).plan.agentKey
          ).not.toBe(plan.agentKey);
        }
      }
    );
  }
  it.each(["short", "long", "script"] as const)(
    "%s local changes keep author text with or without methods",
    async (type) => {
      const { run, expected } = fixture(type);
      run.conversationRole = "drafting";
      run.prompt = "只改这句台词，保留原句‘你别等我了’和安静的结尾。";
      const attached = assemble(run);
      const instructions = await attached.prepare();
      expect(instructions).toContain(expected.drafting[0]!.content);
      expect(instructions).not.toContain(expected.review[0]!.content);
      expect(JSON.stringify(attached.plan.userMessageContent(true))).toContain(
        "你别等我了"
      );
      run.workspaceContext!.attachedSkills = [];
      const unbound = assemble(run);
      expect((await unbound.prepare()) ?? "").not.toContain("PRIVATE_");
      expect(JSON.stringify(unbound.plan.userMessageContent(true))).toContain(
        "你别等我了"
      );
      const review = assemble({
        ...run,
        conversationRole: "planning",
        prompt: "只审稿，不改"
      });
      expect(review.assembly.systemPrompt).not.toContain(
        FULL_EPISODE_SCREENPLAY_STYLE_ANCHOR
      );
    }
  );
  it("validates hidden entries before writing, but never falls back to their methods", async () => {
    const { run, expected } = fixture("script");
    run.conversationRole = "drafting";
    run.workspaceContext!.attachedSkills = [expected.planning[0]!];
    expect(
      selectedSkillMethodsForChild(run, { id: "prose_writer", name: "writer" })
    ).toBe("");
    expect(await assemble(run).prepare()).not.toContain("人物动机");
    run.workspaceContext!.attachedSkills = [
      {
        ...expected.planning[0]!,
        content:
          " \n\n【可按任务通过 load_skill 读取以下附带内容，资源名对应原技能中的文件引用】\n- 空入口"
      }
    ];
    await expect(assemble(run).prepare()).rejects.toThrow("未能加载");
    run.workspaceContext!.attachedSkills = [];
    expect(assemble(run).prepare()).toBeUndefined();
  });
  it.each(["这部小说怎么改编成剧本？", "先写分集大纲", "只谈改编，不写剧本"])(
    "does not select screenplay examples for %s",
    (prompt) => {
      const { run } = fixture("script");
      expect(writingContextRole({ ...run, prompt })).toBe("planning");
    }
  );
  it.each([
    "按原著写第一场",
    "写第一集",
    "Continue episode one",
    "继续",
    "只改这一句台词"
  ])("recognizes legacy script drafting: %s", (prompt) => {
    const { run } = fixture("script");
    expect(writingContextRole({ ...run, prompt })).toBe("drafting");
    expect(writingContextRole({ ...run, prompt: prompt + "，只给大纲" })).toBe(
      "planning"
    );
    expect(
      writingContextRole({ ...run, prompt, conversationRole: "planning" })
    ).toBe("planning");
  });
});

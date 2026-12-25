import { upsertStyleAnchorInAgentsMd } from "@maomaoxiezuo/contracts";
import { expect, it } from "vitest";
import { fauxAssistantMessage, fauxToolCall } from "@earendil-works/pi-ai";
import { screenplayWorkspace, scriptAgentProfile } from "./index.test-support";
import { AgentUserInputBroker } from "./user-input-broker";
import { ConversationAgentCache } from "./kernel/run-agent";
import { AgentRunKernel } from "./kernel/run-kernel";
import type { AgentRunPlan } from "./kernel/run-plan";
import type { AgentRunInput, AgentRuntimeEvent } from "./runtime-types";
import {
  otherWritingRole,
  restrictWritingMutations,
  writingTransferTool
} from "./writing-handoff";
import { runWritingWorkspace } from "./writing-handoff-run";
import { shortProfile, shortWorkspace } from "./short-agent-tools.test-support";
import { profile, workspace } from "./long-agent-tools.test-support";

const input: AgentRunInput = {
  runId: "run",
  sessionId: "session",
  conversationRole: "planning",
  prompt: "写三集",
  scriptAgentProfile: scriptAgentProfile(),
  workspaceContext: { scriptWorkspace: screenplayWorkspace() },
  conversationHistory: [
    {
      role: "assistant",
      content: "SOURCE_PRIVATE",
      createdAt: new Date().toISOString()
    }
  ],
  writingHandoffHistory: [
    {
      role: "assistant",
      content: "RECEIVER_ONLY",
      createdAt: new Date().toISOString()
    }
  ]
};

async function simulate(
  source: AgentRunInput,
  action?: string,
  stop?: AbortController,
  resume = true
) {
  const kernel = new AgentRunKernel({
    agents: new ConversationAgentCache(new Map(), {}),
    userInputBroker: new AgentUserInputBroker(),
    idleTimeoutMs: 0,
    tokensPerSecond: 0,
    evaluationMode: false,
    retryPolicy: { delaysMs: [] },
    describe: () => ({
      mode: "local-faux",
      provider: "example",
      model: "fixture"
    })
  });
  const plans: AgentRunPlan[] = [];
  const tools: string[][] = [];
  const instructions: string[] = [];
  const runner = {
    run(plan: AgentRunPlan) {
      plans.push(plan);
      const first = plans.length === 1;
      return kernel.run({
        ...plan,
        build: (context) => {
          const result = plan.build(context);
          tools.push(result.tools.map((tool) => tool.name));
          const prepare = result.prepareInstructions;
          if (prepare)
            result.prepareInstructions = async (request) => {
              const text = await prepare(request);
              instructions.push(text);
              return text;
            };
          return result;
        },
        fauxResponses: () =>
          first && action
            ? [
                fauxAssistantMessage(
                  fauxToolCall(action, {
                    task: "仅携带已定事实",
                    continue_previous: resume
                  }),
                  { stopReason: "toolUse" }
                ),
                fauxAssistantMessage("错误：重复调用")
              ]
            : [fauxAssistantMessage("最终回复")]
      });
    }
  };
  const events: AgentRuntimeEvent[] = [];
  for await (const event of runWritingWorkspace(runner, source, {
    toolExecutionHooks: {}
  })) {
    events.push(event);
    if (event.type === "agent.tool_completed") stop?.abort();
  }
  return { events, plans, tools, instructions };
}

it.each(["planning", "drafting"] as const)(
  "executes a real Pi transfer from %s without sharing history or approval ownership",
  async (role) => {
    const other = role === "planning" ? "drafting" : "planning";
    const { events, plans, tools } = await simulate(
      {
        ...input,
        conversationRole: role,
        prompt: role === "planning" ? "写三集" : "讨论人物动机"
      },
      `handoff_to_${other}`
    );
    expect(
      events.filter((e) => e.type === "agent.tool_completed")
    ).toMatchObject([{ payload: { isError: false } }]);
    expect(
      events.filter(
        (e) => e.type === "agent.completed" || e.type === "agent.error"
      )
    ).toMatchObject([
      { type: "agent.completed", payload: { content: "最终回复" } }
    ]);
    expect(plans).toHaveLength(2);
    expect(plans[0]?.target).not.toHaveProperty("writingHandoffHistory");
    expect(plans[1]?.target).toMatchObject({
      conversationRole: other,
      conversationHistory: input.writingHandoffHistory,
      writeApprovalMode: "request-approval"
    });
    expect(plans[1]?.agentKey).toBeUndefined();
    expect(JSON.stringify(plans[1]?.userMessageContent(true))).toContain(
      "仅携带已定事实"
    );
    expect(JSON.stringify(plans[1]?.target)).not.toContain("SOURCE_PRIVATE");
    expect(tools[0]).toContain(`handoff_to_${other}`);
    expect(
      tools[1]?.some(
        (name) =>
          name.startsWith("handoff_") || name === "open_adaptation_workspace"
      )
    ).toBe(false);
    expect(
      events.every((e) => e.runId === "run" && e.sessionId === "session")
    ).toBe(true);
    const turns = events.filter((e) => e.type === "agent.turn_started");
    expect(new Set(turns.map((e) => e.payload.turnId)).size).toBe(2);
  }
);

it("does not run a classifier or transfer for an ordinary answer", async () => {
  const { plans, events } = await simulate(input);
  expect(plans).toHaveLength(1);
  expect(events.filter((e) => e.type === "agent.turn_started")).toHaveLength(1);
});

it("stops before the second model call without a false success", async () => {
  const abort = new AbortController();
  const { events, plans } = await simulate(
    { ...input, signal: abort.signal },
    "handoff_to_drafting",
    abort
  );
  expect(plans).toHaveLength(1);
  expect(
    events.filter(
      (e) => e.type === "agent.completed" || e.type === "agent.error"
    )
  ).toMatchObject([
    { type: "agent.error", payload: { code: "pi_agent.aborted" } }
  ]);
});

it("allows explicit writing workspaces but never review, legacy auto, or mixed batches", async () => {
  expect(
    otherWritingRole({ ...input, conversationRole: "auto" })
  ).toBeUndefined();
  expect(otherWritingRole({ ...input, prompt: "只审稿" })).toBeUndefined();
  expect(
    otherWritingRole({
      ...input,
      agentProfile: shortProfile(),
      workspaceContext: { shortWorkspace: shortWorkspace("draft") }
    })
  ).toBe("drafting");
  expect(
    otherWritingRole({
      ...input,
      longAgentProfile: profile("long"),
      workspaceContext: { longWorkspace: workspace("long", "draft") }
    })
  ).toBe("drafting");
  const mixed = fauxAssistantMessage([
    fauxToolCall("handoff_to_drafting", { task: "写三集" }),
    fauxToolCall("create", {})
  ]);
  const tool = writingTransferTool(
    "drafting",
    () => [mixed],
    () => {
      throw new Error("must not run");
    }
  );
  await expect(tool.execute("call", { task: "写三集" })).rejects.toThrow(
    "单独调用"
  );
  const edit = { ...tool, name: "edit" };
  await expect(
    restrictWritingMutations(input, [edit])[0]!.execute("c", {
      document: "body"
    })
  ).rejects.toThrow("handoff_to_drafting");
  await expect(
    restrictWritingMutations({ ...input, conversationRole: "drafting" }, [
      edit
    ])[0]!.execute("c", { kind: "character" })
  ).rejects.toThrow("handoff_to_planning");
});

it.each(["long", "short", "script"] as const)(
  "%s uses the actual other role's selected skill, without unrelated samples",
  async (type) => {
    const anchor = upsertStyleAnchorInAgentsMd(
      "",
      "她把门闩插回去，听着那阵脚步声走远。",
      "author_prose"
    );
    if (!anchor.ok) throw new Error("fixture");
    const profiles =
      type === "long"
        ? { longAgentProfile: profile("long") }
        : type === "short"
          ? { agentProfile: shortProfile() }
          : { scriptAgentProfile: scriptAgentProfile() };
    const book =
      type === "long"
        ? {
            longWorkspace: {
              ...workspace("long", "draft", "chapter_one"),
              agentsMd: anchor.content
            }
          }
        : type === "short"
          ? {
              shortWorkspace: {
                ...shortWorkspace("draft"),
                agentsMd: anchor.content
              }
            }
          : { scriptWorkspace: screenplayWorkspace() };
    const planning =
      type === "script"
        ? "drama-story-design"
        : type === "long"
          ? "webnovel-long-pacing"
          : "webnovel-short-structure";
    const writing =
      type === "script" ? "drama-screenplay" : `webnovel-${type}-prose`;
    const attachedSkills = [planning, writing].map((key) => ({
      id: `cloud:maomao-${key}`,
      title: `云端技能 · ${key}`,
      content: `SAMPLE_${key}`,
      source: "attached-skill" as const,
      kind: "other" as const
    }));
    const { events, plans, instructions } = await simulate(
      {
        runId: "run",
        sessionId: "session",
        prompt: "请试写开场，不要写入",
        conversationRole: "planning",
        writingHandoffHistory: input.writingHandoffHistory!,
        ...profiles,
        workspaceContext: { ...book, attachedSkills }
      },
      "handoff_to_drafting",
      undefined,
      false
    );
    expect(events.filter((e) => e.type === "agent.error")).toEqual([]);
    const reads = events.flatMap((e) =>
      e.type === "agent.tool_requested" && e.payload.toolName === "load_skill"
        ? [e.payload.toolCallId]
        : []
    );
    // Both selections are validated each time. Only the visible method enters the model instructions.
    expect(new Set(reads).size).toBe(4);
    expect(instructions[0]).toContain(`SAMPLE_${planning}`);
    expect(instructions[0]).not.toContain(`SAMPLE_${writing}`);
    expect(instructions[1]).toContain(`SAMPLE_${writing}`);
    expect(instructions[1]).not.toContain(`SAMPLE_${planning}`);
    expect(plans[1]?.target.conversationHistory).toEqual([]);
  }
);

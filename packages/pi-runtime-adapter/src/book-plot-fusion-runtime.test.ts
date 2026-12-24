import { describe, expect, it } from "vitest";
import type { ContextPolicy } from "./kernel/context";
import {
  assistant,
  manager,
  user
} from "./kernel/context/context.test-support";
import type { AgentRunInput } from "./runtime-types";
import { WORKSPACE_TOOL_COMPACTORS } from "./workspace-context-policy";
import {
  fusionCacheTarget,
  fusionSystemRules,
  fusionUserMessage,
  protectFusionPrefix
} from "./book-plot-fusion-runtime";

const runPayload = {
  book: { projectType: "short" as const, projectId: "book_bpf" },
  generation: 4,
  scopeKey: "short:book_bpf:draft",
  activeNodeIds: ["node_style", "node_source"],
  corpusRootHash: "a".repeat(64),
  corpusMode: "base" as const,
  corpusMessage:
    '<fusion_source_corpus generation="4">热原文</fusion_source_corpus>',
  treeHash: "b".repeat(64),
  treeMessage: '<plot_tree_state generation="4">当前树</plot_tree_state>',
  cacheRetention: "long" as const
};

function input(overrides: Partial<AgentRunInput> = {}): AgentRunInput {
  return {
    runId: "run_bpf",
    sessionId: "session_bpf",
    prompt: "请讨论这个情节",
    bookPlotFusionRun: runPayload,
    ...overrides
  };
}

function message(content: string) {
  return { role: "user" as const, content, timestamp: 1 };
}

const policy: ContextPolicy = {
  settings: {
    enabled: true,
    budgetTokens: 64_000
  },
  task: "short-plot",
  toolCompactors: {}
};

describe("native book plot-fusion runtime", () => {
  it("uses a stable generation and corpus key for provider cache reuse", () => {
    expect(fusionCacheTarget(input())).toEqual({
      cacheRetention: "long",
      cacheSessionKey: `bpf:session_bpf:g4:${"a".repeat(64)}`
    });
  });

  it("prepends trusted corpus and tree state without dropping image blocks", () => {
    const content = [
      { type: "text" as const, text: "用户指令" },
      { type: "image" as const, data: "fixture", mimeType: "image/png" }
    ];
    const result = fusionUserMessage(input(), content);
    expect(Array.isArray(result)).toBe(true);
    if (!Array.isArray(result)) throw new Error("Expected multimodal content");
    expect(result[0]).toMatchObject({
      type: "text",
      text: expect.stringContaining("热原文")
    });
    expect(result.at(-1)).toEqual(content[1]);
  });

  it("pins current-generation prefix and tree state while allowing old generations to compact", () => {
    const wrapped = protectFusionPrefix(policy, input());
    expect(
      wrapped?.isPinnedMessage?.(message(runPayload.corpusMessage), 2)
    ).toBe(true);
    expect(
      wrapped?.isPinnedMessage?.(message(runPayload.treeMessage!), 3)
    ).toBe(true);
    expect(
      wrapped?.isPinnedMessage?.(
        message(
          '<fusion_source_corpus generation="3">旧代次</fusion_source_corpus>'
        ),
        1
      )
    ).toBe(false);
    expect(wrapped?.isPinnedMessage?.(message("普通用户历史"), 4)).toBe(false);
  });

  it("keeps the Main-injected hot prefix intact while compacting a cold-read result", async () => {
    const prefix = user(fusionUserMessage(input(), "本轮要求") as string);
    const prefixBytes = JSON.stringify(prefix);
    const toolCall = {
      type: "toolCall" as const,
      id: "cold-read-call",
      name: "read_fusion_source_block",
      arguments: { block_id: "cold-block" }
    };
    const coldRead = {
      role: "toolResult" as const,
      toolCallId: toolCall.id,
      toolName: toolCall.name,
      content: [
        {
          type: "text" as const,
          text: `原文码点：0–7000/7000\n${"冷读原文".repeat(2_000)}`
        }
      ],
      isError: false,
      timestamp: 4
    };
    const toolTurn = assistant();
    toolTurn.content = [toolCall];
    const policyWithFusion = protectFusionPrefix(
      {
        ...policy,
        settings: { enabled: true, budgetTokens: 5_000 },
        manual: {},
        toolCompactors: WORKSPACE_TOOL_COMPACTORS
      },
      input()
    );
    if (!policyWithFusion) throw new Error("Expected a fusion context policy");
    const { agent, guard } = manager(
      [
        prefix,
        assistant("已经讨论的选择"),
        toolTurn,
        coldRead,
        user("较早讨论".repeat(3_000)),
        assistant("当前讨论".repeat(1_500))
      ],
      { policy: policyWithFusion }
    );

    await guard.beforeRun();

    const retained = agent.state.messages.filter(
      (candidate) => candidate.role !== "system"
    );
    expect(JSON.stringify(retained[0])).toBe(prefixBytes);
    const compactedColdRead = retained.find(
      (candidate) => candidate.role === "toolResult"
    );
    expect(compactedColdRead).toBeDefined();
    expect(JSON.stringify(compactedColdRead)).toContain("原文页已移出上下文");
    expect(JSON.stringify(compactedColdRead)).not.toContain("冷读原文");
  });

  it("only activates fusion-specific system rules when Main injected a run", () => {
    expect(fusionSystemRules(input())).toContain("不照抄原句或专名");
    const { bookPlotFusionRun: _run, ...withoutFusion } = input();
    expect(fusionSystemRules(withoutFusion)).toBe("");
  });
});

import { describe, expect, it, vi } from "vitest";
import {
  createAssistantMessageEventStream,
  fauxAssistantMessage,
  fauxToolCall,
  type AssistantMessage
} from "@earendil-works/pi-ai";
import type { Model } from "@earendil-works/pi-ai";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import { PiAgentRuntimeAdapter } from "./adapter";
import * as provider from "./provider-runtime";
import type { AgentRuntimeEvent } from "./runtime-types";
import { planWorkspaceRun } from "./workspace-run-plan";
import { writingInput } from "./subagent-workspace-handoff.test-support";
import { resultText, toolByName } from "./short-agent-tools.test-support";
import { inspectTranscript } from "./transcript.test-support";

const model: Model<"openai-completions"> = {
  id: "dispatch-test-model",
  name: "Dispatch test",
  provider: "dispatch-test",
  api: "openai-completions",
  baseUrl: "https://example.test",
  reasoning: false,
  input: ["text"],
  contextWindow: 128_000,
  maxTokens: 10_000,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
};
const target = { kind: "plot_stage", id: "plot_design" };
const verbatim = "  First part 🪶\n\nLast line.  \n";

function setup(
  teams: boolean,
  dispatch: boolean,
  locale: "zh-CN" | "en-US" = "zh-CN"
) {
  const base = writingInput("short", "plot_design");
  const stage = planWorkspaceRun(
    {
      ...base,
      teamDispatchOnly: dispatch,
      promptLocale: locale,
      ...(teams
        ? {
            subagentDefinitions: base.subagentDefinitions!.map((member) => ({
              ...member,
              agentMode: member.id === "reader" ? "pure-read" : "standard"
            }))
          }
        : { subagentDefinitions: [] })
    },
    { toolExecutionHooks: {} }
  );
  const calls: ReturnType<typeof inspectTranscript>[] = [];
  const responses = [
    fauxAssistantMessage(fauxToolCall("read", target), {
      stopReason: "toolUse"
    }),
    fauxAssistantMessage(
      fauxToolCall("edit", {
        ...target,
        overwrite_mode: "replace_all",
        content: "Written by standard member."
      }),
      { stopReason: "toolUse" }
    ),
    fauxAssistantMessage("The draft was updated."),
    fauxAssistantMessage(
      fauxToolCall("submit_team_result", {
        section_id: "plot",
        content: verbatim
      }),
      { stopReason: "toolUse" }
    ),
    fauxAssistantMessage("Delivered.")
  ];
  const built = stage.build({
    model,
    thinkingLevel: "off",
    runtime: { provider: model.provider, model: model.id, mode: "provider" },
    parentSignal: new AbortController().signal,
    requestUserInput: async () => {
      throw new Error("Unexpected user input");
    },
    getParentMessages: () => [],
    onContextCompacted: () => {},
    onWriteApprovalSettled: () => {},
    spawnStreamFn: (_model, transcript) => {
      const message = responses[calls.length];
      if (!message) throw new Error("Unexpected model call");
      calls.push(inspectTranscript(transcript));
      const stream = createAssistantMessageEventStream();
      stream.push({
        type: "done",
        reason: message.stopReason === "toolUse" ? "toolUse" : "stop",
        message
      });
      return stream;
    }
  });
  return { ...built, calls };
}

describe("strict team-lead run assembly", () => {
  it("restricts the parent, preserves standard child writes and persists a pure-read result verbatim", async () => {
    const { tools, systemPrompt, calls } = setup(true, true);
    expect(systemPrompt).toContain("【团队总编纯调度硬约束】");
    expect(systemPrompt).toContain("聊天回复");
    const edit = toolByName(tools, "edit");
    const spawn = toolByName(tools, "spawn_subagent");
    expect(spawn.description).toContain("禁止根据交接摘要起草或改写");
    await expect(
      edit.execute("parent-freehand", {
        ...target,
        content: "Team lead prose"
      })
    ).rejects.toThrow("团队总编");

    const run = (subagentId: string) =>
      spawn.execute(`spawn-${subagentId}`, {
        tasks: [
          {
            subagent_id: subagentId,
            task: "完成剧情。",
            ...(subagentId === "reader"
              ? { sections: [{ id: "plot", task: "交付完整剧情。" }] }
              : {})
          }
        ]
      });
    expect(resultText(await run("creator"))).toContain(
      "The draft was updated."
    );
    expect(calls[0]!.systemPrompt).not.toContain("【团队总编纯调度硬约束】");
    expect(
      JSON.stringify(
        calls[0]!.tools?.find(({ name }) => name === "edit")?.parameters
      )
    ).not.toContain("source_result_id");
    expect(
      resultText(
        await toolByName(tools, "read").execute("verify-child-write", target)
      )
    ).toContain("Written by standard member.");

    const delegated = await run("reader");
    const resultId = /成果 ID：([^；]+)/u.exec(resultText(delegated))?.[1];
    expect(resultId).toBeTruthy();
    expect(calls[3]!.tools?.some(({ name }) => name === "edit")).toBe(false);
    expect(
      (
        await edit.execute("save-child-text", {
          ...target,
          source_result_id: resultId,
          source_section_id: "plot",
          overwrite_mode: "replace_all"
        })
      ).details
    ).toMatchObject({ text: verbatim });
  });

  it("adds localized team-lead rules only with delegation and retains single-agent schemas", () => {
    const strict = setup(true, true, "en-US");
    expect(strict.systemPrompt).toContain("[Strict team-lead dispatch rule]");
    expect(toolByName(strict.tools, "spawn_subagent").description).toContain(
      "Persist finished"
    );
    const normal = setup(true, false);
    expect(normal.systemPrompt).not.toContain("【团队总编纯调度硬约束】");
    expect(toolByName(normal.tools, "spawn_subagent").description).toContain(
      "优先将 source_result_id"
    );
    const single = setup(false, true);
    expect(single.systemPrompt).not.toContain("【团队总编纯调度硬约束】");
    for (const tool of ["edit", "create"]) {
      expect(
        JSON.stringify(toolByName(single.tools, tool).parameters)
      ).not.toContain("source_result_id");
    }
  });

  it("keeps a child's inherited reasoning while the parent delegates in its fast gear", async () => {
    const config: AgentProviderRuntimeConfig = {
      id: "fixture",
      label: model.name,
      provider: model.provider,
      modelId: model.id,
      api: model.api,
      apiKey: "test-key",
      baseUrl: model.baseUrl,
      reasoning: true,
      defaultThinkingLevel: "high",
      thinkingLevelOptions: ["low", "high"],
      temperatureOptions: [0.2, 0.7, 1]
    };
    const reasoning: string[] = [];
    const parentResponses = [
      fauxAssistantMessage(fauxToolCall("read", target), {
        stopReason: "toolUse"
      }),
      fauxAssistantMessage(
        fauxToolCall("spawn_subagent", {
          tasks: [{ subagent_id: "creator", task: "交付剧情规划。" }]
        }),
        { stopReason: "toolUse" }
      ),
      fauxAssistantMessage("Ready.")
    ];
    function responseStream(response: AssistantMessage) {
      const stream = createAssistantMessageEventStream();
      stream.push({
        type: "done",
        reason: response.stopReason === "toolUse" ? "toolUse" : "stop",
        message: {
          ...response,
          api: model.api,
          provider: model.provider,
          model: model.id
        }
      });
      return stream;
    }

    const runtimes = vi
      .spyOn(provider, "buildWorkspaceProviderRuntimes")
      .mockReturnValue({
        model: { ...model, reasoning: true },
        streamFn: (_model, _context, options) => {
          reasoning.push(`parent:${options?.reasoning}`);
          return responseStream(parentResponses.shift()!);
        },
        spawnStreamFn: (_model, _context, options) => {
          reasoning.push(`child:${options?.reasoning}`);
          return responseStream(fauxAssistantMessage("已完成剧情规划。"));
        }
      });
    try {
      const runtime = new PiAgentRuntimeAdapter({
        retryPolicy: { delaysMs: [] }
      });
      const events: AgentRuntimeEvent[] = [];
      for await (const event of runtime.start({
        ...writingInput("short", "plot_design"),
        runtimeConfig: config,
        teamDispatchOnly: true
      })) {
        events.push(event);
      }
      expect(events.at(-1)?.type).toBe("agent.completed");
      expect(
        events.find((event) => event.type === "subagent.completed")?.payload
      ).toMatchObject({ status: "completed" });
      expect(reasoning).toEqual([
        "parent:high",
        "parent:low",
        "child:high",
        "parent:low"
      ]);
    } finally {
      runtimes.mockRestore();
    }
  });
});

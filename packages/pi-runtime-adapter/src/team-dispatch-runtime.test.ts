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
import { toolByName } from "./short-agent-tools.test-support";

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
function setup(locale: "zh-CN" | "en-US") {
  const stage = planWorkspaceRun(
    {
      ...writingInput("short", "plot_design"),
      teamDispatchOnly: true,
      promptLocale: locale
    },
    { toolExecutionHooks: {} }
  );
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
    spawnStreamFn: () => {
      throw new Error("Unexpected team model call.");
    }
  });
  return built;
}

describe("single-agent workspace run assembly", () => {
  it.each(["zh-CN", "en-US"] as const)(
    "keeps direct proposal tools with legacy team flags (%s)",
    async (locale) => {
      const { tools, systemPrompt } = setup(locale);
      const names = tools.map(({ name }) => name);
      expect(names).toEqual(expect.arrayContaining(["read", "edit", "create"]));
      expect(names).not.toContain("spawn_subagent");
      expect(names).not.toContain("read_team_result");
      expect(systemPrompt).not.toMatch(
        /spawn_subagent|Strict team-lead|团队总编纯调度/u
      );
      expect(systemPrompt).toContain(
        locale === "en-US" ? "Complete the writing" : "由你直接完成"
      );
      await toolByName(tools, "read").execute("read-plan", target);
      const proposal = await toolByName(tools, "edit").execute("edit-plan", {
        ...target,
        content: "Updated plan",
        summary: "Align the plan.",
        overwrite_mode: "replace_all"
      });
      expect(JSON.stringify(proposal.details)).toContain("Updated plan");
    }
  );

  it("rejects stale model calls to the former team tool without spawning another model", async () => {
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
      expect(events.some(({ type }) => type.startsWith("subagent."))).toBe(
        false
      );
      expect(
        events.find(
          (event) =>
            event.type === "agent.tool_completed" &&
            event.payload.toolName === "spawn_subagent"
        )
      ).toMatchObject({
        payload: { isError: true }
      });
      expect(reasoning).toEqual(["parent:high", "parent:high", "parent:high"]);
    } finally {
      runtimes.mockRestore();
    }
  });
});

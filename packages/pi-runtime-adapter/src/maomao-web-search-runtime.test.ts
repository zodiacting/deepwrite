import { describe, expect, it } from "vitest";
import type { StreamFn } from "@earendil-works/pi-agent-core";
import type { AgentProviderRuntimeConfig } from "@maomaoxiezuo/contracts";
import { buildProviderRuntime } from "./provider-runtime";
import { buildMaomaoWebSearchTool } from "./maomao-web-search-tool";
import { buildRunTools } from "./run-tools";
import { writingInput } from "./subagent-workspace-handoff.test-support";
import { planExtrasRun } from "./extras/run-plan";
import { chatNormalTask } from "./extras/agents/chat.test-support";

const config: AgentProviderRuntimeConfig = {
  id: "cloud-writing",
  label: "Cloud writer",
  provider: "maomao",
  modelId: "cloud-model",
  api: "openai-completions",
  baseUrl: "https://cloud.example.test",
  apiKey: "invalid-desktop-token",
  reasoning: false,
  defaultThinkingLevel: "off",
  thinkingLevelOptions: ["low"],
  temperatureOptions: [0.1, 0.7, 1]
};
const runtime = {
  provider: "maomao",
  model: config.modelId,
  mode: "provider" as const
};
const provider = buildProviderRuntime(config);

describe("cloud search runtime registration", () => {
  it.each(["short", "script"] as const)(
    "mounts a real tool in an enabled %s workspace",
    (kind) => {
      const input = {
        ...writingInput(kind),
        runtimeConfig: config,
        webSearchEnabled: true
      };
      const options = {
        model: provider.model,
        streamFn: provider.streamFn as StreamFn,
        thinkingLevel: "off" as const,
        parentRuntime: runtime,
        requestUserInput: async () => {
          throw new Error("Unexpected user request");
        },
        getParentMessages: () => [],
        toolExecutionHooks: {},
        portableToolSchemaProfile: "writing-workspace" as const
      };
      expect(buildRunTools(input, options).map(({ name }) => name)).toContain(
        "web_search"
      );
      expect(
        buildRunTools({ ...input, webSearchEnabled: false }, options).map(
          ({ name }) => name
        )
      ).not.toContain("web_search");
    }
  );

  it("mounts the same tool in normal chat only when enabled", () => {
    for (const enabled of [false, true]) {
      const plan = planExtrasRun({
        runId: "run",
        spec: {
          sessionId: "session",
          task: chatNormalTask(enabled),
          runtimeConfig: config,
          conversation: { message: "公开资料" }
        }
      });
      const tools = plan.build({
        model: provider.model,
        thinkingLevel: "off",
        runtime,
        spawnStreamFn: provider.streamFn as StreamFn,
        parentSignal: new AbortController().signal,
        requestUserInput: async () => {
          throw new Error("Unexpected user request");
        },
        getParentMessages: () => [],
        onContextCompacted: () => {},
        onWriteApprovalSettled: () => {}
      }).tools;
      expect(tools.some(({ name }) => name === "web_search")).toBe(enabled);
    }
  });

  it.each(["openai-completions", "openai-responses"] as const)(
    "serializes search as an independent callable tool with %s",
    async (api) => {
      const currentConfig = { ...config, api };
      const current = buildProviderRuntime(currentConfig);
      let gatewayBody: Record<string, unknown> | undefined;
      const stream = await current.streamFn(
        current.model,
        {
          systemPrompt: "Search public facts when needed.",
          messages: [{ role: "user", content: "公开资料", timestamp: 0 }],
          tools: [buildMaomaoWebSearchTool(currentConfig)]
        },
        {
          fetch: async (_url, init) => {
            gatewayBody = JSON.parse(String(init?.body));
            return new Response(null, { status: 400 });
          }
        }
      );
      await stream.result();
      const request = gatewayBody?.requestBody as {
        tools: Array<Record<string, unknown>>;
      };
      expect(request.tools).toHaveLength(1);
      expect(request.tools[0]?.type).toBe("function");
      const declaration =
        api === "openai-completions"
          ? request.tools[0]?.function
          : request.tools[0];
      expect(declaration).toMatchObject({ name: "web_search" });
    }
  );
});

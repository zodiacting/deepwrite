import { describe, expect, it, vi } from "vitest";
import type { AgentTool, StreamFn } from "@earendil-works/pi-agent-core";
import {
  createModels,
  fauxAssistantMessage,
  fauxProvider,
  fauxToolCall,
  type Api,
  type Context,
  type FauxResponseStep,
  type Model
} from "@earendil-works/pi-ai";
import {
  DEFAULT_LIBRARY_AGENT_PROFILES,
  createShortWorkspaceContentRevision,
  type LibraryAgentWorkspaceSnapshot,
  type SubagentAgentMode,
  type AgentProviderRuntimeConfig,
  CLOUD_WEB_SEARCH_PER_RUN_LIMIT
} from "@maomaoxiezuo/contracts";
import { scriptAgentProfile, screenplayWorkspace } from "../index.test-support";
import {
  profile as longProfile,
  workspace as longWorkspace
} from "../long-agent-tools.test-support";
import { buildEffectiveSystemPrompt } from "../prompts-system";
import { buildRunTools } from "../run-tools";
import { buildWorkspaceSubagentTestTools } from "../subagent-workspace-handoff.test-support";
import type { AgentRunInput } from "../runtime-types";
import {
  shortProfile,
  shortWorkspace
} from "../short-agent-tools.test-support";
import { inspectTranscript } from "../transcript.test-support";
import { webSearchPromptFor } from "./prompt";
import { afterEach } from "vitest";

const config: AgentProviderRuntimeConfig = {
  id: "cloud-test",
  label: "Cloud test",
  provider: "maomao",
  modelId: "cloud-test",
  api: "openai-completions",
  baseUrl: "https://cloud.example.test",
  apiKey: "invalid-test-token",
  reasoning: false,
  defaultThinkingLevel: "off",
  thinkingLevelOptions: ["off"],
  temperatureOptions: [0.1, 0.7, 1]
};
const contextOf = (searching: boolean) =>
  searching
    ? {
        runtimeConfig: config,
        webSearchEnabled: true
      }
    : {};

const libraryWorkspace: LibraryAgentWorkspaceSnapshot = {
  domain: "material",
  libraryId: "materials",
  title: "情节素材库",
  kind: "plot",
  libraryType: "short",
  readOnly: false,
  projectRevision: 1,
  overview: "情节参考",
  overviewDocumentId: "overview",
  overviewRevision: createShortWorkspaceContentRevision("情节参考"),
  entries: []
};

function member(agentMode: SubagentAgentMode) {
  return {
    id: `member_${agentMode.replace("-", "_")}`,
    name: `成员-${agentMode}`,
    description: "测试成员",
    systemPrompt: "完成委派。",
    enabled: true,
    agentMode,
    modelMode: "inherit" as const
  };
}

function harness(
  responses: FauxResponseStep[] = [fauxAssistantMessage("完成")]
) {
  const faux = fauxProvider({
    api: `mounting-${Math.random()}`,
    provider: `mounting-${Math.random()}`,
    tokensPerSecond: 0,
    models: [{ id: "test-model", name: "Test", reasoning: true }]
  });
  faux.setResponses(responses);
  const models = createModels();
  models.setProvider(faux.provider);
  const contexts: Context[] = [];
  const streamFn: StreamFn = (model, context, options) => {
    contexts.push(inspectTranscript(context));
    return models.streamSimple(model, context, options);
  };
  return {
    contexts,
    streamFn,
    model: faux.getModel("test-model") as Model<Api>
  };
}

function options(
  runtime: ReturnType<typeof harness>,
  mode: "provider" | "local-faux" = "provider"
) {
  return {
    ...runtime,
    parentRuntime: { provider: "test", model: "test-model", mode },
    thinkingLevel: "off" as const,
    toolExecutionHooks: {},
    requestUserInput: vi.fn(),
    getParentMessages: () => [],
    portableToolSchemaProfile: "writing-workspace" as const
  };
}

const names = (tools: readonly Pick<AgentTool, "name">[]) =>
  tools.map(({ name }) => name);
const SEARCH = "web_search";
const FETCH = "web_fetch";
const WEB_PAIR = [SEARCH];
const webOf = (tools: readonly Pick<AgentTool, "name">[]) =>
  names(tools)
    .filter((name) => name === SEARCH || name === FETCH)
    .sort();

function mainInputs(searching: boolean): Record<string, AgentRunInput> {
  const base = { sessionId: "session", runId: "run", prompt: "你好" };
  return {
    短篇: {
      ...base,
      agentProfile: shortProfile(),
      workspaceContext: { shortWorkspace: shortWorkspace() },
      ...contextOf(searching)
    },
    剧本: {
      ...base,
      scriptAgentProfile: scriptAgentProfile(),
      workspaceContext: { scriptWorkspace: screenplayWorkspace() },
      ...contextOf(searching)
    },
    长篇: {
      ...base,
      longAgentProfile: longProfile("long"),
      workspaceContext: { longWorkspace: longWorkspace("long", "plot_design") },
      ...contextOf(searching)
    },
    素材库: {
      ...base,
      libraryAgentProfile: DEFAULT_LIBRARY_AGENT_PROFILES.find(
        (entry) => entry.domain === "material"
      )!,
      workspaceContext: { libraryWorkspace },
      ...contextOf(searching)
    },
    技能库: {
      ...base,
      libraryAgentProfile: DEFAULT_LIBRARY_AGENT_PROFILES.find(
        (entry) => entry.domain === "skill"
      )!,
      workspaceContext: {
        libraryWorkspace: {
          ...libraryWorkspace,
          domain: "skill",
          kind: "general",
          entries: []
        }
      },
      ...contextOf(searching)
    },
    技能转子智能体编写: {
      ...base,
      workspaceContext: {
        subagentAuthoring: {
          parentAgentId: "script",
          parentAgentLabel: "剧本",
          outputMode: "handoff",
          skills: [],
          existingSubagentNames: []
        }
      },
      ...contextOf(searching)
    } as AgentRunInput
  };
}

afterEach(() => vi.restoreAllMocks());

describe("cloud search mounting boundaries", () => {
  it.each(Object.keys(mainInputs(true)))(
    "mounts only authenticated search for %s when enabled",
    (kind) => {
      const input = mainInputs(true)[kind]!;
      expect(buildEffectiveSystemPrompt("毛毛写作 base", input)).toContain(
        "【联网搜索能力】"
      );
      expect(
        buildEffectiveSystemPrompt("毛毛写作 base", {
          ...input,
          webSearchEnabled: false
        })
      ).not.toContain("【联网搜索能力】");
      expect(webOf(buildRunTools(input, options(harness())))).toEqual(WEB_PAIR);
      expect(
        webOf(
          buildRunTools(
            { ...input, webSearchEnabled: false },
            options(harness())
          )
        )
      ).toEqual([]);
      const { runtimeConfig: _config, ...withoutConfig } = input;
      expect(webOf(buildRunTools(withoutConfig, options(harness())))).toEqual(
        []
      );
      expect(
        webOf(
          buildRunTools(
            { ...input, runtimeConfig: { ...config, provider: "other" } },
            options(harness())
          )
        )
      ).toEqual([]);
      expect(webSearchPromptFor([{ name: SEARCH }])).toContain(
        "网络能力仅限本轮列出的 web_search"
      );
      expect(webSearchPromptFor([{ name: FETCH }])).toBeUndefined();
    }
  );

  const cases = (["短篇", "剧本", "长篇"] as const).flatMap((kind) =>
    (["standard", "pure-read", "pure-bare"] as const).flatMap((mode) =>
      [false, true].map((enabled) => ({ kind, mode, enabled }))
    )
  );
  it.each(cases)(
    "$kind $mode inherits cloud search only when enabled=$enabled",
    async ({ kind, mode, enabled }) => {
      const runtime = harness();
      const input = {
        ...mainInputs(true)[kind]!,
        webSearchEnabled: enabled,
        subagentDefinitions: [member(mode)]
      };
      const { parentTools, spawnTool } = buildWorkspaceSubagentTestTools(
        input,
        options(runtime)
      );
      expect(names(parentTools)).not.toContain("spawn_subagent");
      expect(webOf(parentTools)).toEqual(enabled ? WEB_PAIR : []);
      const result = await spawnTool!.execute("spawn", {
        tasks: [{ subagent_id: member(mode).id, task: "检查这一段" }]
      } as never);
      expect(JSON.stringify(result)).not.toContain("执行失败");
      const context = runtime.contexts[0]!;
      expect(context).toBeDefined();
      const getsSearch = enabled && mode !== "pure-bare";
      expect(webOf(context.tools ?? [])).toEqual(getsSearch ? WEB_PAIR : []);
      expect(context.systemPrompt?.includes("【联网搜索能力】")).toBe(
        getsSearch
      );
      expect(context.systemPrompt).not.toContain(FETCH);
      if (mode === "pure-bare") expect(context.tools ?? []).toEqual([]);
    }
  );

  it("shares the cloud cache and per-run budget between parent and children", async () => {
    const fetcher = vi.spyOn(globalThis, "fetch").mockImplementation(
      async () =>
        new Response(
          JSON.stringify({
            success: true,
            data: { query: "public", results: [] }
          }),
          { status: 200 }
        )
    );
    const runtime = harness([
      fauxAssistantMessage(
        fauxToolCall(SEARCH, { query: "shared-public-query" }),
        { stopReason: "toolUse" }
      ),
      fauxAssistantMessage("核对完成")
    ]);
    const { parentTools, spawnTool } = buildWorkspaceSubagentTestTools(
      { ...mainInputs(true).短篇!, subagentDefinitions: [member("standard")] },
      options(runtime)
    );
    const search = parentTools.find(({ name }) => name === SEARCH)!;
    await search.execute("parent-search", {
      query: "shared-public-query"
    } as never);
    await spawnTool!.execute("spawn", {
      tasks: [{ subagent_id: member("standard").id, task: "查证公开事实" }]
    } as never);
    expect(fetcher).toHaveBeenCalledTimes(1);
    for (let i = 1; i < CLOUD_WEB_SEARCH_PER_RUN_LIMIT; i++)
      await search.execute(`search-${i}`, {
        query: `public-query-${i}`
      } as never);
    expect(fetcher).toHaveBeenCalledTimes(CLOUD_WEB_SEARCH_PER_RUN_LIMIT);
    await expect(
      search.execute("over-budget", { query: "new-public-query" } as never)
    ).rejects.toThrow("上限");
  });
});

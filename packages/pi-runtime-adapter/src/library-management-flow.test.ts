import { describe, expect, it, vi } from "vitest";
import { type StreamFn } from "@earendil-works/pi-agent-core";
import {
  createModels,
  fauxProvider,
  type Api,
  type Model
} from "@earendil-works/pi-ai";
import {
  DEFAULT_LIBRARY_AGENT_PROFILES,
  createShortWorkspaceContentRevision,
  type LibraryAgentWorkspaceSnapshot
} from "@maomaoxiezuo/contracts";
import { libraryExecutor } from "./library-management-tools/test-support";
import { libraryManagementParentPrompt } from "./library-management-runtime";
import { buildRunTools } from "./run-tools";
import { shortProfile, shortWorkspace } from "./short-agent-tools.test-support";
import { scriptAgentProfile, screenplayWorkspace } from "./index.test-support";
import { profile, workspace } from "./long-agent-tools.test-support";
import type { AgentRunInput } from "./runtime-types";

const runtime = {
  provider: "flow-test",
  model: "test",
  mode: "provider" as const
};
const managerWorkspace: LibraryAgentWorkspaceSnapshot = {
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
function input(
  kind: "short" | "script" | "long",
  team: boolean
): AgentRunInput {
  return {
    sessionId: "session",
    runId: "run",
    prompt: "将刚才的情节记录为素材",
    ...(kind === "short"
      ? {
          agentProfile: shortProfile(),
          workspaceContext: { shortWorkspace: shortWorkspace() }
        }
      : kind === "script"
        ? {
            scriptAgentProfile: scriptAgentProfile(),
            workspaceContext: { scriptWorkspace: screenplayWorkspace() }
          }
        : {
            longAgentProfile: profile("long"),
            workspaceContext: {
              longWorkspace: workspace("long", "plot_design")
            }
          }),
    subagentDefinitions: team
      ? [
          {
            id: "writer",
            name: "写作成员",
            description: "处理写作任务",
            systemPrompt: "完成写作任务",
            enabled: true,
            agentMode: "standard",
            modelMode: "inherit"
          }
        ]
      : [],
    libraryManagement: {
      scope: { bookId: "book", bookType: kind },
      libraries: [
        {
          domain: "material",
          libraryId: "materials",
          title: "情节素材库",
          readOnly: false
        }
      ],
      managers: DEFAULT_LIBRARY_AGENT_PROFILES.map((profile) => ({
        domain: profile.domain,
        description: "管理已确认的资料"
      }))
    },
    libraryManagementCommandExecutor: libraryExecutor(managerWorkspace)
  };
}
function provider() {
  const faux = fauxProvider({
    api: "flow-test",
    provider: "flow-test",
    tokensPerSecond: 0,
    models: [{ id: "test", name: "Test", reasoning: true }]
  });
  const models = createModels();
  models.setProvider(faux.provider);
  return {
    faux,
    model: faux.getModel("test") as Model<Api>,
    streamFn: models.streamSimple.bind(models) as StreamFn
  };
}

describe("creative workspace library tools", () => {
  it.each(["short", "script", "long"] as const)(
    "provides library management and one question tool in %s with legacy team settings",
    (kind) => {
      const { model, streamFn } = provider();
      for (const team of [false, true]) {
        const run = input(kind, team);
        const options = {
          model,
          streamFn,
          thinkingLevel: "off" as const,
          parentRuntime: runtime,
          toolExecutionHooks: {},
          portableToolSchemaProfile: "default" as const,
          getParentMessages: () => [],
          requestUserInput: vi.fn()
        };
        const tools = buildRunTools(run, options);
        expect(
          tools.filter((tool) => tool.name === "ask_user_question")
        ).toHaveLength(1);
        expect(new Set(tools.map((tool) => tool.name)).size).toBe(tools.length);
        expect(tools.some((tool) => tool.name === "library_write")).toBe(true);
        expect(tools.some((tool) => tool.name === "spawn_subagent")).toBe(
          false
        );
        expect(libraryManagementParentPrompt(run)).toContain("library_write");
        run.libraryManagement!.managers = [];
        expect(libraryManagementParentPrompt(run)).toBe("");
        expect(
          buildRunTools(run, options).some((tool) =>
            tool.name.startsWith("library_")
          )
        ).toBe(false);
      }
    }
  );
});

import { describe, expect, it, vi } from "vitest";
import { inspectTranscript } from "./transcript.test-support";
import type { StreamFn } from "@earendil-works/pi-agent-core";
import {
  createModels,
  fauxProvider,
  fauxAssistantMessage,
  fauxToolCall,
  type Api,
  type Model,
  type Context
} from "@earendil-works/pi-ai";
import { buildWorkspaceSubagentTestTools } from "./subagent-workspace-handoff.test-support";
import { shortProfile, shortWorkspace } from "./short-agent-tools.test-support";

function harness() {
  const faux = fauxProvider({
    api: "material-context-test",
    provider: "material-context-test",
    tokensPerSecond: 0,
    models: [{ id: "test-model", name: "Test", reasoning: true }]
  });
  faux.setResponses([
    fauxAssistantMessage(
      fauxToolCall("load_skill", { name: "cloud:selected-method:ref:case" })
    ),
    fauxAssistantMessage(
      fauxToolCall("load_skill", { name: "cloud:not-authorized:ref:secret" })
    ),
    fauxAssistantMessage("完成")
  ]);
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
const definition = {
  id: "writer",
  name: "写手",
  description: "写作",
  systemPrompt: "完成委派",
  enabled: true,
  agentMode: "standard" as const,
  modelMode: "inherit" as const
};

describe("subagent material context", () => {
  it.each(["standard", "pure-read"] as const)(
    "passes materials and selected skill methods to a %s member in the isolated subagent runtime",
    async (agentMode) => {
      const runtime = harness();
      const { spawnTool } = buildWorkspaceSubagentTestTools(
        {
          sessionId: "session",
          runId: "run",
          prompt: "父对话私有内容",
          agentProfile: shortProfile(),
          subagentDefinitions: [{ ...definition, agentMode }],
          workspaceContext: {
            shortWorkspace: shortWorkspace("character_design"),
            materialReadNotice: "测试读取提示",
            attachedSkills: [
              {
                id: "cloud:selected-method",
                title: "所选方法",
                kind: "other",
                source: "attached-skill",
                content: "SELECTED_CHILD_METHOD"
              },
              {
                id: "cloud:selected-method:ref:case",
                title: "参考",
                kind: "other",
                source: "attached-skill",
                content: "UNREAD_CHILD_REFERENCE"
              }
            ],
            attachedMaterials: [
              {
                id: "character-reference",
                title: "人物参考",
                kind: "character",
                source: "attached-material",
                content: "参考摘要\n\n" + "不应全文注入".repeat(100)
              },
              {
                id: "plot-reference",
                title: "跨阶段剧情参考",
                kind: "plot",
                source: "attached-material",
                content: "剧情"
              }
            ]
          }
        },
        {
          ...runtime,
          parentRuntime: {
            provider: "test",
            model: "test-model",
            mode: "provider"
          },
          thinkingLevel: "off",
          toolExecutionHooks: {},
          requestUserInput: vi.fn(),
          getParentMessages: () => [
            { role: "user", content: "父对话私有内容", timestamp: 1 }
          ],
          portableToolSchemaProfile: "writing-workspace"
        }
      );
      const progress: unknown[] = [];
      await spawnTool!.execute(
        "call",
        { subagent_id: "writer", task: "检查人物" } as never,
        undefined,
        (update) => progress.push(update)
      );
      expect(JSON.stringify(progress)).not.toContain("SELECTED_CHILD_METHOD");
      expect(JSON.stringify(progress)).not.toContain("UNREAD_CHILD_REFERENCE");
      expect(JSON.stringify(runtime.contexts[1]!.messages)).toContain(
        "UNREAD_CHILD_REFERENCE"
      );
      expect(JSON.stringify(runtime.contexts[2]!.messages)).toContain(
        "没有找到可读取的同名已附加技能"
      );
      expect(JSON.stringify(progress)).not.toContain(definition.systemPrompt);
      expect(JSON.stringify(progress)).toContain("model_call");
      const context = runtime.contexts[0]!;
      const text = JSON.stringify(context.messages);
      expect(text).toContain("人物参考");
      expect(text).toContain("character-reference");
      expect(text).toContain("测试读取提示");
      expect(text).toContain("mode=read");
      expect(text).toContain("检查人物");
      expect(text).toContain("跨阶段剧情参考");
      expect(text).not.toContain("父对话私有内容");
      expect(text).toContain("SELECTED_CHILD_METHOD");
      expect(text).not.toContain("UNREAD_CHILD_REFERENCE");
      expect(text).not.toContain("不应全文注入".repeat(100));
      expect(context.tools?.map((tool) => tool.name)).toContain(
        "query_linked_material_entries"
      );
      expect(context.tools?.map((tool) => tool.name)).toContain("load_skill");
    }
  );
});

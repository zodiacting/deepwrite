// @vitest-environment deepwrite-renderer
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ModelConfig } from "@maomaoxiezuo/contracts/renderer";
import { BindingNode, renderBindings } from "./bookBindings.test-support";
import AgentTeamMemberModelSelect from "./AgentTeamMemberModelSelect.vue";

const models: ModelConfig[] = [
  {
    id: "cloud-writer-model",
    label: "云端写作模型",
    provider: "maomao",
    modelId: "openai-compatible:tokenshop::gemini-4-carbon",
    api: "openai-completions",
    baseUrl: "https://cloud.example.test",
    reasoning: true,
    defaultThinkingLevel: "medium",
    thinkingLevelOptions: ["low", "medium", "high"],
    temperatureOptions: [0.1, 0.7, 1],
    hasApiKey: true,
    managedBy: "maomao-writing"
  }
];

const cleanups: Array<() => void> = [];

beforeEach(() => {
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 800 })
  );
  for (const name of ["Node", "HTMLElement", "HTMLButtonElement"]) {
    vi.stubGlobal(name, BindingNode);
  }
});

afterEach(() => {
  cleanups.splice(0).forEach((dispose) => dispose());
  vi.unstubAllGlobals();
});

function mountSelect(role?: "planning" | "drafting", memberName?: string) {
  const onSelect = vi.fn();
  const view = renderBindings(AgentTeamMemberModelSelect, {
    memberName: memberName ?? (role === "drafting" ? "正文写手" : "大纲策划"),
    ...(role ? { role } : {}),
    modelId: null,
    models,
    disabled: false,
    onSelect
  });
  cleanups.push(() => view.app.unmount());
  const state = (
    view.vm.$ as unknown as {
      setupState: { updateModel: (value: string | number) => void };
    }
  ).setupState;
  return { ...view, state, onSelect };
}

describe("AgentTeamMemberModelSelect", () => {
  it("defaults drafting members to thinking off + vivid temperature", () => {
    const view = mountSelect("drafting");
    view.state.updateModel("cloud-writer-model");
    expect(view.onSelect).toHaveBeenCalledWith({
      modelId: "cloud-writer-model",
      thinkingLevel: "off",
      temperature: 1
    });
  });

  it("defaults planning members to deep reasoning", () => {
    const view = mountSelect("planning");
    view.state.updateModel("cloud-writer-model");
    expect(view.onSelect).toHaveBeenCalledWith({
      modelId: "cloud-writer-model",
      thinkingLevel: "high"
    });
  });

  it("defaults review members to balanced reasoning so review rounds stay crisp", () => {
    const view = mountSelect("planning", "04 毒点与追读审稿编辑");
    view.state.updateModel("cloud-writer-model");
    expect(view.onSelect).toHaveBeenCalledWith({
      modelId: "cloud-writer-model",
      thinkingLevel: "medium"
    });
  });

  it("falls back to model default when role is omitted", () => {
    const view = mountSelect();
    view.state.updateModel("cloud-writer-model");
    expect(view.onSelect).toHaveBeenCalledWith({
      modelId: "cloud-writer-model",
      thinkingLevel: "medium"
    });
  });
});

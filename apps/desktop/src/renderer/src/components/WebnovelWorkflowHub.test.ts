// @vitest-environment deepwrite-renderer
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import {
  BindingNode,
  activate,
  renderBindings
} from "./bookBindings.test-support";
import WebnovelWorkflowHub from "./WebnovelWorkflowHub.vue";

const cleanup: Array<() => void> = [];
const book = {
  id: "book-1",
  title: "示例长篇",
  workspaceType: "long" as const,
  linkedSkillIdsByKind: {
    general: ["cloud:maomao-webnovel-exemplars"],
    plot: [],
    style: [],
    other: []
  }
};

afterEach(() => {
  cleanup.splice(0).forEach((dispose) => dispose());
  vi.unstubAllGlobals();
});

describe("WebnovelWorkflowHub", () => {
  it("shows live book bindings and dispatches localized daily prompts", async () => {
    vi.stubGlobal("window", {});
    const dispatchPrompt = vi.fn();
    const openSetup = vi.fn();
    const createBook = vi.fn();
    const view = renderBindings(WebnovelWorkflowHub, {
      activeBook: book,
      models: [],
      preferences: {
        enabled: true,
        onboardingDismissed: true,
        planning: { modelId: null },
        drafting: { modelId: null }
      },
      agentTeamCatalog: { teams: [], bookBindings: {} },
      cloudSkillNames: [
        { id: "maomao-webnovel-exemplars", name: "拆书结构库" }
      ],
      onDispatchPrompt: dispatchPrompt,
      onOpenSetup: openSetup,
      onCreateBook: createBook
    });
    cleanup.push(() => view.app.unmount());
    await nextTick();
    const nodes = view.nodes().filter((node) => node instanceof BindingNode);
    expect(nodes.some((node) => node.text.includes("拆书结构库已绑定"))).toBe(
      true
    );
    expect(nodes.filter((node) => node.tagName === "ARTICLE")).toHaveLength(4);
    const create = nodes.find((node) => node.text.includes("新建作品"));
    expect(create).toBeDefined();
    activate(create!);
    expect(createBook).toHaveBeenCalledOnce();
    const send = nodes.find((node) => node.text === "直接发送");
    activate(send!);
    expect(dispatchPrompt).toHaveBeenCalledWith(
      expect.objectContaining({
        sendImmediately: true,
        prompt: expect.stringContaining("最多 1 个核心冲突")
      })
    );
  });
});

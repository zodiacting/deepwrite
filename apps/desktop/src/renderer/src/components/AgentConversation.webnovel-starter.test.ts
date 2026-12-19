// @vitest-environment deepwrite-renderer
import { nextTick } from "vue";
import { createPinia } from "pinia";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ModelConfig } from "@maomaoxiezuo/contracts/renderer";
import {
  activate,
  BindingNode,
  renderBindings
} from "./bookBindings.test-support";
import {
  DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
  updateDualModelWorkflowPreferences,
  useDualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";

vi.mock("./ConversationMessageList.vue", () => ({
  default: {
    props: ["messages"],
    template:
      '<section><slot v-if="messages.length === 0" name="empty" /></section>'
  }
}));
vi.mock("./ConversationComposer.vue", () => ({
  default: {
    template: "<div />",
    setup(_props: unknown, { expose }: { expose(value: object): void }) {
      expose({ focusInput() {} });
      return {};
    }
  }
}));
vi.mock("./ConversationHistoryMenu.vue", () => ({
  default: { template: "<div />" }
}));
vi.mock("./AppIcon.vue", () => ({ default: { template: "<i />" } }));

import AgentConversation from "./AgentConversation.vue";

const cleanup: Array<() => void> = [];
afterEach(() => {
  cleanup.splice(0).forEach((dispose) => dispose());
  updateDualModelWorkflowPreferences(DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES);
  vi.unstubAllGlobals();
});

const starterModels = [
  {
    id: "planning-model",
    provider: "maomao",
    managedBy: "maomao-writing",
    defaultThinkingLevel: "high",
    thinkingLevelOptions: ["off", "medium", "high"],
    temperatureOptions: [0.3, 0.7, 1]
  },
  {
    id: "drafting-model",
    provider: "maomao",
    managedBy: "maomao-writing",
    defaultThinkingLevel: "off",
    thinkingLevelOptions: ["off", "low"],
    temperatureOptions: [0.5, 0.85, 1]
  }
] as unknown as ModelConfig[];

function mount(overrides: Record<string, unknown> = {}) {
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1000, innerHeight: 800 })
  );
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("Node", BindingNode);
  vi.stubGlobal("HTMLElement", BindingNode);
  vi.stubGlobal("HTMLButtonElement", BindingNode);
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const props = {
    messages: [],
    conversationHistory: [],
    currentSessionId: "session-1",
    draft: "",
    responding: false,
    canSend: true,
    canSendAttachments: false,
    canStop: false,
    runtimeAvailable: true,
    models: starterModels,
    selectedModelId: "planning-model",
    thinkingLevel: "off",
    webSearchEnabled: false,
    temperature: 0.7,
    approvalMode: "manual",
    agentTeamMode: "normal",
    contextTitle: "Book",
    bookTitle: "Rain Letter",
    stageLabel: "Draft",
    agentLabel: "Writer",
    agentId: undefined,
    agentWorkspaceType: "long",
    agentBookGenre: "悬疑",
    libraryDomain: undefined,
    librarySkills: undefined,
    availableSkills: [],
    availableMaterials: [],
    editorReferences: [],
    leftCollapsed: false,
    rightCollapsed: false,
    ...overrides
  };
  const view = renderBindings(AgentConversation, props, createPinia());
  cleanup.push(() => view.app.unmount());
  return view;
}

async function runTask(
  view: ReturnType<typeof mount>,
  id: string,
  brief?: string
) {
  const step = await vi.waitFor(() => {
    const item = view.nodes().find((node) => node.props["data-step"] === id);
    expect(item).toBeDefined();
    return item!;
  });
  await activate(step);
  await nextTick();
  if (brief !== undefined) {
    const input = view.nodes().find((node) => node.tagName === "TEXTAREA")!;
    input.value = brief;
    input.dispatchEvent(new Event("input"));
    await nextTick();
  }
  await activate(
    view.nodes().find((node) => node.props.class === "guide-start")!
  );
}
describe("AgentConversation webnovel starter", () => {
  it.each([
    ["planning-model", "核对书名和下方草稿"],
    ["", "先在输入框下方选一个可用模型"]
  ])(
    "shows the next action for a staged fusion draft with model %s",
    async (selectedModelId, hint) => {
      const view = mount({
        selectedModelId,
        conversationRole: "planning",
        draft: "【长篇向导 · 融梗试推】\n我选的方案"
      });
      await nextTick();
      expect(view.nodes().some((n) => n.text.includes(hint!))).toBe(true);
      expect(view.nodes().some((n) => n.props["data-step"])).toBe(false);
    }
  );
  it.each([true, false])(
    "routes fusion to planning with runtimeAvailable=%s",
    async (runtimeAvailable) => {
      const view = mount({ runtimeAvailable, conversationRole: "drafting" });
      const emit = vi.spyOn(view.vm.$, "emit");
      await runTask(view, "fusion", "破案 + 美食经营");
      expect(emit).toHaveBeenCalledWith("workflowPrompt", {
        prompt: expect.stringMatching(/破案 \+ 美食经营[\s\S]*"悬疑"/),
        role: "planning",
        sendImmediately: runtimeAvailable
      });
      expect(emit).not.toHaveBeenCalledWith("update:draft", expect.anything());
    }
  );

  it.each([{ responding: true }, { selectedModelId: "" }])(
    "blocks fusion without a ready model or while busy: %j",
    async (overrides) => {
      const view = mount(overrides);
      const emit = vi.spyOn(view.vm.$, "emit");
      await runTask(view, "fusion", "破案 + 美食经营");
      expect(emit).not.toHaveBeenCalledWith(
        "workflowPrompt",
        expect.anything()
      );
    }
  );

  it("keeps both conversation areas visible and switches without creating a new chat", async () => {
    const view = mount({
      conversationRole: "planning",
      draftingAvailable: false
    });
    const emit = vi.spyOn(view.vm.$, "emit");
    const tabs = view
      .nodes()
      .filter((node) => node.props["aria-pressed"] !== undefined);
    expect(tabs).toHaveLength(2);
    expect(tabs.map((node) => node.props["aria-pressed"])).toEqual([
      true,
      false
    ]);
    expect(
      view
        .nodes()
        .map((node) => node.text)
        .join(" ")
    ).toContain("规划栏");
    expect(
      view
        .nodes()
        .map((node) => node.text)
        .join(" ")
    ).toContain("正文栏");
    await activate(tabs[1]!);
    expect(emit).toHaveBeenCalledWith("openRoleConversation", "drafting");
    expect(emit).not.toHaveBeenCalledWith("newConversation", "drafting");
  });

  it("keeps the drafting tab selected and blocks switching during generation", () => {
    const view = mount({ conversationRole: "drafting", responding: true });
    const tabs = view
      .nodes()
      .filter((node) => node.props["aria-pressed"] !== undefined);
    expect(tabs.map((node) => node.props["aria-pressed"])).toEqual([
      false,
      true
    ]);
    expect(tabs.every((node) => node.props.disabled)).toBe(true);
  });

  it("does not add long-form tabs to ordinary or short-form conversations", () => {
    for (const agentWorkspaceType of [undefined, "short", "script"]) {
      const view = mount({ agentWorkspaceType });
      expect(
        view.nodes().filter((node) => node.props["aria-pressed"] !== undefined)
      ).toHaveLength(0);
    }
  });

  it.each(["idea", "scan", "cast", "chapter_card", "voice"])(
    "sends opening action %s when the composer is empty but ready",
    async (id) => {
      const view = mount({ canSend: false, canSendAttachments: true });
      const emit = vi.spyOn(view.vm.$, "emit");
      await runTask(view, id);
      expect(emit).toHaveBeenCalledWith(
        "workflowPrompt",
        expect.objectContaining({
          role: id === "voice" ? "drafting" : "planning",
          sendImmediately: true
        })
      );
    }
  );

  it.each([
    { canSend: false, canSendAttachments: false },
    { canSend: false, canSendAttachments: true, runtimeAvailable: false }
  ])(
    "does not auto-send when the workspace is unavailable: %j",
    async (overrides) => {
      const view = mount(overrides);
      const emit = vi.spyOn(view.vm.$, "emit");
      await runTask(view, "idea");
      expect(emit).toHaveBeenCalledWith(
        "workflowPrompt",
        expect.objectContaining({ sendImmediately: false })
      );
    }
  );

  it("keeps the short-form five-step starter", async () => {
    const view = mount({ agentWorkspaceType: "short" });
    await nextTick();
    const text = view
      .nodes()
      .map((node) => node.text)
      .join(" ");
    expect(text).toContain("定故事框架");
    expect(text).toContain("定核心人设");
    expect(text).toContain("定黄金三章并落盘");
    expect(text).toContain("拆第1章章卡");
    expect(text).toContain("写第1章正文");
    expect(text).toContain("Rain Letter");

    const emit = vi.spyOn(view.vm.$, "emit");
    const steps = view
      .nodes()
      .filter((node) => node.props["data-starter-step"]);
    expect(steps).toHaveLength(5);
    expect(steps.every((step) => !step.props.disabled)).toBe(true);

    await activate(steps[4]!);
    await nextTick();
    expect(emit).toHaveBeenCalledWith(
      "update:draft",
      expect.stringContaining("第5步")
    );
    expect(emit).toHaveBeenCalledWith("send", []);
    expect(steps.every((step) => !step.props.disabled)).toBe(true);
  });

  it("keeps all opening steps available when a prompt cannot be sent", async () => {
    const view = mount({
      agentWorkspaceType: "short",
      canSend: false,
      canSendAttachments: false
    });
    await nextTick();
    const steps = view
      .nodes()
      .filter((node) => node.props["data-starter-step"]);
    expect(steps.every((step) => !step.props.disabled)).toBe(true);
    await activate(steps[1]!);
    await nextTick();
    expect(steps.every((step) => !step.props.disabled)).toBe(true);
  });

  it("hides screenplay steps and uses the long-form workflow card instead of duplicate inline steps", async () => {
    const screenplay = mount({ agentWorkspaceType: "script" });
    await nextTick();
    expect(
      screenplay.nodes().some((node) => node.text.includes("拆第1章章卡"))
    ).toBe(false);

    const activeConversation = mount({
      messages: [{ id: "message-1", role: "user", content: "已开始" }]
    });
    await nextTick();
    const pills = activeConversation
      .nodes()
      .filter((node) =>
        String(node.props.class ?? "").includes("webnovel-starter-pill")
      );
    expect(pills).toHaveLength(0);
    await vi.waitFor(() =>
      expect(
        activeConversation
          .nodes()
          .some((node) =>
            String(node.props.class ?? "").includes("long-workflow-card")
          )
      ).toBe(true)
    );
    expect(activeConversation.nodes().some((n) => n.props["data-step"])).toBe(
      false
    );
  });

  it("keeps the current model through all starter steps despite enabled legacy slots", async () => {
    useDualModelWorkflowPreferences().preferences.value = {
      enabled: true,
      onboardingDismissed: true,
      planning: { modelId: "planning-model", thinkingLevel: "high" },
      drafting: {
        modelId: "drafting-model",
        thinkingLevel: "off",
        temperature: 0.85
      }
    };
    const view = mount({ models: starterModels });
    await nextTick();

    const emitted: Array<[string, unknown]> = [];
    vi.spyOn(view.vm.$, "emit").mockImplementation(
      (event: string, ...args: unknown[]) => {
        emitted.push([event, args[0]]);
      }
    );

    await runTask(view, "idea");
    expect(view.nodes().filter((node) => node.props["data-step"])).toHaveLength(
      13
    );
    expect(
      view.nodes().some((node) => node.props.class === "webnovel-starter-step")
    ).toBe(false);
    await nextTick();
    expect(emitted.map(([event, payload]) => [event, payload])).toEqual([
      [
        "workflowPrompt",
        expect.objectContaining({ role: "planning", sendImmediately: true })
      ]
    ]);

    emitted.length = 0;
    await runTask(view, "chapter_card");
    await nextTick();
    expect(emitted.map(([event, payload]) => [event, payload])).toEqual([
      [
        "workflowPrompt",
        expect.objectContaining({ role: "planning", sendImmediately: true })
      ]
    ]);

    emitted.length = 0;
    await runTask(view, "voice");
    await nextTick();
    expect(emitted.map(([event, payload]) => [event, payload])).toEqual([
      [
        "workflowPrompt",
        expect.objectContaining({ role: "drafting", sendImmediately: true })
      ]
    ]);

    emitted.length = 0;
    const busyView = mount({ models: starterModels, responding: true });
    await nextTick();
    const busyEmit = vi.spyOn(busyView.vm.$, "emit");
    await runTask(busyView, "voice");
    expect(busyEmit).not.toHaveBeenCalledWith(
      "workflowPrompt",
      expect.anything()
    );
    await nextTick();
    expect(busyEmit).not.toHaveBeenCalledWith("selectModel", expect.anything());
    expect(busyEmit).not.toHaveBeenCalledWith("send", expect.anything());
  });
});

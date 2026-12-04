// @vitest-environment deepwrite-renderer
import { nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ModelConfig } from "@maomaoxiezuo/contracts/renderer";
import {
  activate,
  BindingNode,
  renderBindings
} from "./bookBindings.test-support";
import {
  DEFAULT_DUAL_MODEL_WORKFLOW_PREFERENCES,
  updateDualModelWorkflowPreferences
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
    defaultThinkingLevel: "high",
    thinkingLevelOptions: ["off", "medium", "high"],
    temperatureOptions: [0.3, 0.7, 1]
  },
  {
    id: "drafting-model",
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
  const view = renderBindings(AgentConversation, {
    messages: [],
    conversationHistory: [],
    currentSessionId: "session-1",
    draft: "",
    responding: false,
    canSend: true,
    canSendAttachments: false,
    canStop: false,
    runtimeAvailable: true,
    models: [],
    selectedModelId: "",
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
  });
  cleanup.push(() => view.app.unmount());
  return view;
}

describe("AgentConversation webnovel starter", () => {
  it.each(["long", "short"] as const)(
    "shows all five linear steps for an empty %s conversation and sends a selected step",
    async (agentWorkspaceType) => {
      const view = mount({ agentWorkspaceType });
      await nextTick();
      const text = view
        .nodes()
        .map((node) => node.text)
        .join(" ");
      expect(text).toContain("定故事框架");
      expect(text).toContain("定核心人设");
      expect(text).toContain("定黄金三章并落盘");
      expect(text).toContain("拆第 1 章章卡");
      expect(text).toContain("写第 1 章正文");
      expect(text).toContain("Rain Letter");

      const emit = vi.spyOn(view.vm.$, "emit");
      const step = view
        .nodes()
        .filter((node) => node.props.class === "webnovel-starter-step")[3];
      await activate(step!);
      await nextTick();
      expect(emit).toHaveBeenCalledWith(
        "update:draft",
        expect.stringContaining("悬疑")
      );
      expect(emit).toHaveBeenCalledWith("send", []);
    }
  );

  it("hides the webnovel steps for screenplay, keeps compact inline steps during active conversations, and allows dismissing them", async () => {
    const screenplay = mount({ agentWorkspaceType: "script" });
    await nextTick();
    expect(
      screenplay.nodes().some((node) => node.text.includes("拆第 1 章章卡"))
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
    expect(pills).toHaveLength(5);

    const emit = vi.spyOn(activeConversation.vm.$, "emit");
    await activate(pills[3]!);
    await nextTick();
    expect(emit).toHaveBeenCalledWith(
      "update:draft",
      expect.stringContaining("五拍章卡")
    );
    expect(emit).toHaveBeenCalledWith("send", []);

    const dismiss = activeConversation
      .nodes()
      .find((node) => node.props.class === "webnovel-starter-dismiss");
    await activate(dismiss!);
    await nextTick();
    expect(
      activeConversation
        .nodes()
        .some((node) =>
          String(node.props.class ?? "").includes("webnovel-starter-pill")
        )
    ).toBe(false);
  });

  it("routes starter steps 01–04 to planning and step 05 to drafting before sending when dual-model is enabled", async () => {
    updateDualModelWorkflowPreferences({
      enabled: true,
      onboardingDismissed: true,
      planning: { modelId: "planning-model", thinkingLevel: "high" },
      drafting: {
        modelId: "drafting-model",
        thinkingLevel: "off",
        temperature: 0.85
      }
    });
    const view = mount({ models: starterModels });
    await nextTick();

    const emitted: Array<[string, unknown]> = [];
    vi.spyOn(view.vm.$, "emit").mockImplementation(
      (event: string, ...args: unknown[]) => {
        emitted.push([event, args[0]]);
      }
    );

    const steps = view
      .nodes()
      .filter((node) => node.props.class === "webnovel-starter-step");
    expect(steps).toHaveLength(5);

    await activate(steps[0]!);
    await nextTick();
    expect(emitted.map(([event, payload]) => [event, payload])).toEqual([
      ["update:draft", expect.any(String)],
      ["selectModel", "planning-model"],
      ["selectThinking", "high"],
      ["send", []]
    ]);

    emitted.length = 0;
    await activate(steps[3]!);
    await nextTick();
    expect(emitted.map(([event, payload]) => [event, payload])).toEqual([
      ["update:draft", expect.any(String)],
      ["selectModel", "planning-model"],
      ["selectThinking", "high"],
      ["send", []]
    ]);

    emitted.length = 0;
    await activate(steps[4]!);
    await nextTick();
    expect(emitted.map(([event, payload]) => [event, payload])).toEqual([
      ["update:draft", expect.any(String)],
      ["selectModel", "drafting-model"],
      ["selectThinking", "off"],
      ["selectTemperature", 0.85],
      ["send", []]
    ]);

    emitted.length = 0;
    const busyView = mount({ models: starterModels, responding: true });
    await nextTick();
    const busyEmit = vi.spyOn(busyView.vm.$, "emit");
    const busyStep = busyView
      .nodes()
      .filter((node) => node.props.class === "webnovel-starter-step")[4];
    await activate(busyStep!);
    await nextTick();
    expect(busyEmit).not.toHaveBeenCalledWith("selectModel", expect.anything());
    expect(busyEmit).not.toHaveBeenCalledWith("send", expect.anything());
  });
});

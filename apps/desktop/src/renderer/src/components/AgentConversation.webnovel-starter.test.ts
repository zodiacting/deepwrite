// @vitest-environment deepwrite-renderer
import { nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  activate,
  BindingNode,
  renderBindings
} from "./bookBindings.test-support";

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
  vi.unstubAllGlobals();
});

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
    "shows all three linear steps for an empty %s conversation and sends a selected step",
    async (agentWorkspaceType) => {
      const view = mount({ agentWorkspaceType });
      await nextTick();
      const text = view
        .nodes()
        .map((node) => node.text)
        .join(" ");
      expect(text).toContain("定卖点与黄金三章大纲");
      expect(text).toContain("拆第 1 章五拍章纲");
      expect(text).toContain("写第 1 章正文（自动审修润色）");
      expect(text).toContain("Rain Letter");

      const emit = vi.spyOn(view.vm.$, "emit");
      const step = view
        .nodes()
        .filter((node) => node.props.class === "webnovel-starter-step")[1];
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
      screenplay.nodes().some((node) => node.text.includes("五拍章纲"))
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
    expect(pills).toHaveLength(3);

    const emit = vi.spyOn(activeConversation.vm.$, "emit");
    await activate(pills[1]!);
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
});

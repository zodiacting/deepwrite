// @vitest-environment deepwrite-renderer
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import {
  BindingNode,
  activate,
  renderBindings
} from "./bookBindings.test-support";
import WebnovelWorkflowHub from "./WebnovelWorkflowHub.vue";

vi.mock("./PopupSelect.vue", async () => {
  const { defineComponent, h } = await import("vue");
  return {
    default: defineComponent({
      props: ["options", "modelValue"],
      emits: ["update:modelValue"],
      setup(props, { emit }) {
        return () =>
          h(
            "div",
            (props.options as Array<{ value: string; label: string }>).map(
              (option) =>
                h(
                  "button",
                  {
                    class: "popup-select-option",
                    onClick: () => emit("update:modelValue", option.value)
                  },
                  option.label
                )
            )
          );
      }
    })
  };
});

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
    const windowStub = Object.assign(new EventTarget(), {
      innerWidth: 1000,
      innerHeight: 800
    });
    vi.stubGlobal("window", windowStub);
    vi.stubGlobal("document", Object.assign(new EventTarget(), {
      addEventListener() {},
      removeEventListener() {}
    }));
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
    expect(nodes.some((node) => node.text.includes("创作轨道"))).toBe(true);
    expect(
      nodes.some((node) => node.text.includes("未设定，默认短剧改编向"))
    ).toBe(true);
    expect(
      nodes.some(
        (node) =>
          node.props.class === "popup-select" ||
          node.props.class?.toString().includes("popup-select")
      )
    ).toBe(true);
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

  it("persists a narrative-mode change and rolls back after a failed write", async () => {
    const windowStub = Object.assign(new EventTarget(), {
      innerWidth: 1000,
      innerHeight: 800
    });
    const writeAgentsMd = vi.fn(async () => ({}));
    const api = {
      long: {
        readAgentsMd: vi.fn(async ({ bookId }: { bookId: string }) => ({
          bookId,
          content: "# Book",
          truncated: false
        })),
        writeAgentsMd
      }
    };
    Object.assign(windowStub, { maomaoxiezuo: api });
    vi.stubGlobal("window", windowStub);
    vi.stubGlobal(
      "document",
      Object.assign(new EventTarget(), {
        addEventListener() {},
        removeEventListener() {}
      })
    );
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
      cloudSkillNames: []
    });
    cleanup.push(() => view.app.unmount());
    await nextTick();
    const nodeText = (node: BindingNode): string =>
      `${node.text}${node.children.map(nodeText).join("")}`;
    const chooseMode = async (label: string) => {
      const option = view.nodes().find(
        (node) =>
          node.tagName === "BUTTON" &&
          String(node.props.class).includes("popup-select-option") &&
          nodeText(node).includes(label)
      );
      expect(option).toBeDefined();
      activate(option!);
      await nextTick();
    };
    await chooseMode("正常网文向");
    expect(writeAgentsMd).toHaveBeenCalledWith(
      expect.objectContaining({
        bookId: "book-1",
        content: expect.stringContaining("mode: standard_webnovel")
      })
    );

    writeAgentsMd.mockRejectedValueOnce(new Error("write failed"));
    await chooseMode("短剧改编向");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(
      view.nodes().some((node) => node.text.includes("正常网文向"))
    ).toBe(true);
  });
});

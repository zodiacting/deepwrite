// @vitest-environment deepwrite-renderer
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import type { MaomaoxiezuoApi } from "@maomaoxiezuo/contracts/renderer";
import {
  activate,
  BindingNode,
  renderBindings
} from "../../components/bookBindings.test-support";
import type { WritableBook } from "../../utils/bookAgentsMd";
import { uiMessage } from "../../ui-feedback";
import WriteStyleAnchorBar from "./WriteStyleAnchorBar.vue";

vi.mock("../../components/PopupSelect.vue", async () => {
  const { defineComponent, h } = await import("vue");
  return {
    default: defineComponent({
      props: [
        "modelValue",
        "options",
        "accessibleLabel",
        "disabled",
        "placeholder"
      ],
      emits: ["update:modelValue", "change"],
      setup(props) {
        return () =>
          h("button", {
            class: "test-book-select",
            value: props.modelValue,
            options: props.options,
            disabled: props.disabled,
            "aria-label": props.accessibleLabel
          });
      }
    })
  };
});
vi.mock("../../ui-feedback", () => ({
  uiMessage: {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn()
  }
}));

const books: WritableBook[] = [
  { id: "short-id", title: "Short book", workspaceType: "short" },
  { id: "long-id", title: "Long book", workspaceType: "long" }
];
const cleanup: (() => void)[] = [];

afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function mount(
  api: MaomaoxiezuoApi,
  writableBooks = books,
  activeBookKey: string | null = "long:long-id"
) {
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  vi.stubGlobal("window", { maomaoxiezuo: api });
  Object.assign(BindingNode.prototype, {
    getRootNode: () => ({ activeElement: null })
  });
  const view = renderBindings(WriteStyleAnchorBar, {
    writableBooks,
    activeBookKey,
    sampleTexts: [`“甲乙”${"正文".repeat(70)}`],
    analysisMarkdown: "## 可复用文风指纹\n先写动作，再用短句收束情绪。"
  });
  cleanup.push(() => view.app.unmount());
  return view;
}

function createApi(readContent = "# Existing rules") {
  const writeAgentsMd = vi.fn().mockResolvedValue(undefined);
  const api = {
    long: {
      readAgentsMd: vi.fn().mockResolvedValue({
        bookId: "long-id",
        content: readContent,
        truncated: false
      }),
      writeAgentsMd
    }
  } as unknown as MaomaoxiezuoApi;
  return { api, writeAgentsMd };
}

describe("WriteStyleAnchorBar", () => {
  it("defaults to the active book, previews measured text, and merges the anchor", async () => {
    const { api, writeAgentsMd } = createApi();
    const view = mount(api);
    const selector = view
      .nodes()
      .find((node) => node.props.class === "test-book-select");
    expect(selector?.props.value).toBe("long:long-id");
    expect(selector?.props.options).toEqual([
      { value: "short:short-id", label: "Short book" },
      { value: "long:long-id", label: "Long book" }
    ]);
    expect(
      view.nodes().some((node) => node.text.includes("平均句长 144.0"))
    ).toBe(true);

    const save = view
      .nodes()
      .find((node) => node.tag === "button" && node.text === "写入文风指纹");
    await activate(save!);
    await nextTick();

    expect(api.long.readAgentsMd).toHaveBeenCalledWith({ bookId: "long-id" });
    expect(writeAgentsMd).toHaveBeenCalledTimes(1);
    expect(writeAgentsMd.mock.calls[0]?.[0]).toMatchObject({
      bookId: "long-id"
    });
    const written = writeAgentsMd.mock.calls[0]?.[0] as {
      bookId: string;
      content: string;
    };
    const content = written.content;
    expect(content).toContain("# Existing rules");
    expect(content).toContain("【实测定量节奏指纹】");
    expect(content).toContain("【使用边界】");
  });

  it("falls back to the first book and disables saving when there is no target", async () => {
    const { api } = createApi();
    const view = mount(api, books, "missing");
    expect(
      view.nodes().find((node) => node.props.class === "test-book-select")
        ?.props.value
    ).toBe("short:short-id");

    const noBooks = mount(api, [], null);
    expect(
      noBooks
        .nodes()
        .find((node) => node.tag === "button" && node.text === "写入文风指纹")
        ?.props.disabled
    ).toBe(true);
  });

  it("reports AGENTS.md capacity failures in a toast without writing", async () => {
    const { api, writeAgentsMd } = createApi("x".repeat(10_001));
    const view = mount(api);
    const save = view
      .nodes()
      .find((node) => node.tag === "button" && node.text === "写入文风指纹");
    await activate(save!);
    await nextTick();

    expect(uiMessage.warning).toHaveBeenCalledWith(
      "AGENTS.md 超过 10,000 字，请先精简。"
    );
    expect(writeAgentsMd).not.toHaveBeenCalled();
  });
});

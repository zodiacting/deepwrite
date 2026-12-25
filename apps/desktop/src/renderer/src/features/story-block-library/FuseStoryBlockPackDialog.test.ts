// @vitest-environment deepwrite-renderer
import { describe, expect, it, vi } from "vitest";
import FuseStoryBlockPackDialog from "./FuseStoryBlockPackDialog.vue";
import {
  activate,
  bindingText,
  useBindingInteractions
} from "../../components/bookBindings.test-support";

const render = useBindingInteractions();

describe("FuseStoryBlockPackDialog", () => {
  it("lets the author create a new fusion work", async () => {
    const createNew = vi.fn();
    const view = render(FuseStoryBlockPackDialog, {
      pack: {
        packId: "pack-1",
        packRevision: 3,
        title: "参考剧情块集",
        blockCount: 2
      },
      books: [],
      busy: false,
      onCreateNew: createNew
    });
    const button = view
      .nodes()
      .find(
        (node) =>
          node.tag === "button" && bindingText(node).includes("新建融梗作品")
      );
    expect(button).toBeDefined();
    await activate(button!);
    expect(createNew).toHaveBeenCalledExactlyOnceWith();
    expect(
      view.nodes().some((node) => bindingText(node).includes("参考剧情块集"))
    ).toBe(true);
  });

  it("adds selected blocks to the explicitly chosen existing work", async () => {
    const addExisting = vi.fn();
    const book = {
      projectType: "script" as const,
      projectId: "script-1",
      title: "现有剧本"
    };
    const view = render(FuseStoryBlockPackDialog, {
      pack: {
        packId: "pack-1",
        packRevision: 3,
        title: "参考剧情块集",
        blockCount: 1
      },
      books: [book],
      busy: false,
      onAddExisting: addExisting
    });
    const state = (
      view.vm.$ as unknown as { setupState: Record<string, unknown> }
    ).setupState;
    state.selectedKey = "script:script-1";
    const add = view
      .nodes()
      .find(
        (node) =>
          node.tag === "button" &&
          bindingText(node).includes("加入并打开智能融梗")
      );
    expect(add).toBeDefined();
    await activate(add!);
    expect(addExisting).toHaveBeenCalledExactlyOnceWith(book);
  });
});

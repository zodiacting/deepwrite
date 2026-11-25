import { createRenderer, nextTick, ssrContextKey } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CloudSkillCatalogItem } from "@maomaoxiezuo/contracts/renderer";
import ComposerCloudSkills from "./ComposerCloudSkills.vue";
import {
  cloudSkillReferences,
  selectCloudSkills,
  selectedCloudSkillIds,
  updateCloudSkillCatalog
} from "../stores/cloudSkillSelection";

vi.mock("../ui-feedback", () => ({ uiMessage: { warning: vi.fn() } }));

const renderer = createRenderer({
  patchProp: () => {},
  insert: () => {},
  remove: () => {},
  createElement: () => ({}),
  createText: () => ({}),
  createComment: () => ({}),
  setText: () => {},
  setElementText: () => {},
  parentNode: () => null,
  nextSibling: () => null
});
const unmounts: Array<() => void> = [];
afterEach(() => {
  unmounts.splice(0).forEach((unmount) => unmount());
  selectCloudSkills("composer-session", []);
  updateCloudSkillCatalog([]);
  vi.unstubAllGlobals();
});

function mount() {
  const app = renderer.createApp(
    { ...ComposerCloudSkills, render: () => null },
    { sessionId: "composer-session", disabled: false }
  );
  app.provide(ssrContextKey, { modules: new Set() });
  const vm = app.mount({});
  unmounts.push(() => app.unmount());
  return (
    vm.$ as unknown as {
      setupState: { refresh(): Promise<void> };
    }
  ).setupState;
}

describe("composer cloud skill discovery", () => {
  it("shares mounted and refreshed catalog metadata with slash references without selecting or loading skills", async () => {
    const item: CloudSkillCatalogItem = {
      skillId: "screenwriter",
      name: "分场写作",
      summary: "场景与对白",
      status: "published",
      slug: "",
      tags: [],
      defaultChannel: "stable",
      latestByChannel: {}
    };
    const listCatalog = vi.fn().mockResolvedValue({ items: [item] });
    const syncCatalog = vi.fn().mockResolvedValue({ items: [item] });
    const loadRuntimeSkills = vi.fn();
    vi.stubGlobal("window", {
      maomaoxiezuo: {
        maomaoCloudSkills: { listCatalog, syncCatalog, loadRuntimeSkills }
      }
    });
    const state = mount();
    await nextTick();
    expect(listCatalog).toHaveBeenCalledOnce();
    expect(selectedCloudSkillIds("composer-session")).toEqual([]);
    selectCloudSkills("composer-session", [item.skillId]);
    const references = () =>
      cloudSkillReferences(selectedCloudSkillIds("composer-session"));
    expect(references()).toEqual([
      { id: "cloud:screenwriter", label: "分场写作", detail: "场景与对白" }
    ]);
    syncCatalog.mockResolvedValue({
      items: [{ ...item, name: "分场写作新版" }]
    });
    await state.refresh();
    expect(references()[0]?.label).toBe("分场写作新版");
    syncCatalog.mockResolvedValue({ items: [] });
    await state.refresh();
    expect(references()).toEqual([]);
    expect(loadRuntimeSkills).not.toHaveBeenCalled();
    expect(selectedCloudSkillIds("composer-session")).toEqual([item.skillId]);
  });
});

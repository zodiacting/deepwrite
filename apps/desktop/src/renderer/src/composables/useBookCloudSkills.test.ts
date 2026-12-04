// @vitest-environment deepwrite-renderer
import { createSSRApp, defineComponent, h } from "vue";
import { renderToString } from "vue/server-renderer";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderBindings } from "../components/bookBindings.test-support";
import { useBookCloudSkills } from "./useBookCloudSkills";

vi.mock("../ui-feedback", () => ({ uiMessage: { warning: vi.fn() } }));

async function harness() {
  let state!: ReturnType<typeof useBookCloudSkills>;
  await renderToString(
    createSSRApp(
      defineComponent({
        setup() {
          state = useBookCloudSkills();
          return () => h("div");
        }
      })
    )
  );
  return state;
}

function mountCloudSkills() {
  let api!: ReturnType<typeof useBookCloudSkills>;
  const view = renderBindings(
    defineComponent({
      setup() {
        api = useBookCloudSkills();
        return () => null;
      }
    }),
    {}
  );
  return {
    api,
    unmount: () => view.app.unmount()
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("book cloud skill discovery", () => {
  it("loads authorized cloud references without selecting or copying instructions and updates after revocation", async () => {
    const syncCatalog = vi.fn().mockResolvedValue({
      items: [
        {
          skillId: "story",
          name: "叙事方法",
          summary: "节奏",
          tags: [],
          status: "published"
        }
      ]
    });
    vi.stubGlobal("window", {
      maomaoxiezuo: { maomaoCloudSkills: { syncCatalog } }
    });
    const state = await harness();
    await state.refresh();
    expect(state.options.value).toEqual([
      { value: "cloud:story", label: "叙事方法", description: "节奏" }
    ]);
    syncCatalog.mockResolvedValue({ items: [] });
    await state.refresh();
    expect(state.options.value).toEqual([]);
  });

  it("coalesces pending requests and recovers from network failure by explicit refresh", async () => {
    let reject!: (error: Error) => void;
    const pending = new Promise((_, fail) => {
      reject = fail;
    });
    const syncCatalog = vi.fn().mockReturnValue(pending);
    vi.stubGlobal("window", {
      maomaoxiezuo: { maomaoCloudSkills: { syncCatalog } }
    });
    const state = await harness();
    const first = state.refresh();
    expect(state.refresh()).toBe(first);
    expect(state.loading.value).toBe(true);
    reject(new Error("offline"));
    await first;
    expect(state.loading.value).toBe(false);
    expect(state.items.value).toEqual([]);
    expect(state.error.value).toBeInstanceOf(Error);
    syncCatalog.mockResolvedValue({
      items: [{ skillId: "recovered", name: "已恢复", summary: "" }]
    });
    await state.refresh();
    expect(state.options.value[0]?.value).toBe("cloud:recovered");
    expect(state.error.value).toBeNull();
  });

  it("reuses cached cloud catalog across mounts and re-syncs only on explicit refresh", async () => {
    const syncCatalog = vi.fn(async () => ({
      items: [
        {
          skillId: "maomao-webnovel-long-prose",
          name: "长篇正文",
          summary: "正文",
          description: "正文写作"
        }
      ]
    }));
    vi.stubGlobal("window", {
      maomaoxiezuo: { maomaoCloudSkills: { syncCatalog } }
    });

    const first = mountCloudSkills();
    await vi.waitFor(() =>
      expect(first.api.initialSyncPending.value).toBe(false)
    );
    expect(syncCatalog).toHaveBeenCalledTimes(1);
    expect(first.api.items.value).toHaveLength(1);
    first.unmount();

    const second = mountCloudSkills();
    await vi.waitFor(() =>
      expect(second.api.initialSyncPending.value).toBe(false)
    );
    expect(syncCatalog).toHaveBeenCalledTimes(1);
    expect(second.api.loaded.value).toBe(true);
    expect(second.api.items.value).toHaveLength(1);

    await second.api.refresh();
    expect(syncCatalog).toHaveBeenCalledTimes(2);
    second.unmount();
  });
});

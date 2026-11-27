import { createSSRApp, defineComponent, h } from "vue";
import { renderToString } from "vue/server-renderer";
import { afterEach, describe, expect, it, vi } from "vitest";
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
});

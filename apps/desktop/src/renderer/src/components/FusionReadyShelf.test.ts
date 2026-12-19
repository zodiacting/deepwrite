// @vitest-environment deepwrite-renderer
import { afterEach, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { activate, renderBindings } from "./bookBindings.test-support";
import FusionReadyShelf from "./FusionReadyShelf.vue";
import ready from "../../../../../../resources/creative-library/ready.json";
const cleanup: Array<() => void> = [];
afterEach(() => cleanup.splice(0).forEach((f) => f()));
function mount(getOfficialCatalog = vi.fn(), local = false) {
  const onUse = vi.fn(),
    onProof = vi.fn();
  const view = renderBindings(FusionReadyShelf, {
    api: { fusionLibrary: { getOfficialCatalog } },
    ...(local ? { catalog: ready } : {}),
    onUse,
    onProof
  });
  cleanup.push(() => view.app.unmount());
  const button = (s: string) =>
    view.nodes().find((n) => n.tag === "button" && n.text === s);
  const click = async (s: string) => {
    expect(button(s)).toBeDefined();
    await activate(button(s)!);
    await nextTick();
  };
  const text = () =>
    view
      .nodes()
      .map((n) => n.text)
      .join(" ");
  return { getOfficialCatalog, onUse, onProof, button, click, text, view };
}
it("works offline, filters and rotates without exposing private diagnostics", async () => {
  const ui = mount(vi.fn().mockRejectedValue(new Error()));
  expect(ui.getOfficialCatalog).toHaveBeenCalledWith("ready");
  expect(ui.text()).toContain("15 组故事");
  await ui.click("更多写法");
  expect(ui.text()).toContain("89 张写法卡");
  expect(ui.button("核对本机线索")).toBeUndefined();
  await ui.click("年代文");
  await ui.click("用这个开篇创作");
  expect(ui.onUse).toHaveBeenCalledWith(
    expect.objectContaining({
      genre: "年代文",
      hook: expect.stringContaining("转正名额")
    })
  );
  await ui.click("换一组");
  await ui.click("用这个开篇创作");
  expect(ui.onUse.mock.calls[1]![0].hook).not.toBe(
    ui.onUse.mock.calls[0]![0].hook
  );
  await ui.click("再看 12 张");
});
it("does not query COS from the automatic workbench and resolves the displayed proof", async () => {
  const ui = mount(vi.fn(), true);
  expect(ui.getOfficialCatalog).not.toHaveBeenCalled();
  await ui.click("古风言情");
  await ui.click("换一组");
  await ui.click("核对本机线索");
  expect(ui.onProof).toHaveBeenCalledWith("story-5-0");
  await ui.click("更多写法");
  await ui.click("核对本机线索");
  expect(ui.onProof).toHaveBeenCalledWith(ready.pairs[0]!.ids[0]);
  await ui.click("试写这个开篇");
  expect(ui.onUse).toHaveBeenCalledOnce();
});
it("only switches to newer valid pairs; late responses cannot replace an active selection", async () => {
  for (const version of ["1.0.0", "1.3.0", "1.4.0", "1.5.0"]) {
    const remote = structuredClone(ready);
    remote.version = version;
    remote.pairs[0]!.zh = "已更新的全新故事";
    if (version === "1.4.0") remote.pairs[0]!.ids[1] = remote.pairs[0]!.ids[0]!;
    const ui = mount(vi.fn().mockResolvedValue(remote));
    if (version === "1.5.0")
      await activate(
        ui.view.nodes().find((n) => n.tag === "section")!,
        "onClickCapture"
      );
    await nextTick();
    await nextTick();
    await ui.click("更多写法");
    expect(ui.text().includes("已更新的全新故事")).toBe(version === "1.3.0");
  }
});

it("retains the bundled plans with a newer legacy feed, maps all three traces and uses all chapters", async () => {
  const ui = mount(
    vi
      .fn()
      .mockResolvedValue({ ...ready, version: "1.3.0", stories: undefined })
  );
  await nextTick();
  await nextTick();
  expect(ui.text()).toContain(ready.stories[0]!.title);
  expect(ui.button("核对本机线索")).toBeUndefined();
  expect(ready.stories.length).toBe(15);
  for (const genre of ["历史权谋", "年代文", "古风言情"]) {
    await ui.click(genre);
    const all = ready.stories.filter((row) => row.genre === genre);
    expect(all.length).toBe(5);
    for (const story of all) {
      await ui.click("用这个故事创作");
      const draft = ui.onUse.mock.calls.at(-1)![0];
      expect(draft).toMatchObject({
        title: story.title,
        opening: story.hook,
        synopsis: story.synopsis,
        conflict: story.emotion
      });
      for (const chapter of story.chapters)
        expect(draft.arc).toContain(chapter);
      for (const text of [
        ...story.route.volumes,
        story.route.plant,
        story.route.payoff,
        story.route.growth,
        story.route.ending
      ])
        expect(draft.arc).toContain(text);
      for (const text of story.route.moves)
        expect(draft.elements).toContain(text);
      for (const row of story.strands)
        expect(draft.elements).toContain(row.adapt);
      await ui.click("换一组");
    }
  }
});

it("mixes six stages from three books, rotates the starting book and hands off the outline", async () => {
  const ui = mount(vi.fn().mockRejectedValue(new Error()));
  await ui.click("年代文");
  await ui.click("换一组");
  await ui.click("重组长线");
  const plans = new Set<string>();
  for (const row of ready.rhythms) {
    expect(row).toHaveLength(6);
    await ui.click("用这条长线创作");
    const draft = ui.onUse.mock.calls.at(-1)![0];
    expect(draft.opening).toBe(ready.stories[4]!.hook);
    const lines = (draft.arc as string).split("\n");
    expect(lines).toHaveLength(6);
    expect(draft.arc).toContain("余波");
    expect(new Set(lines.map((v) => v.split(" · ")[1])).size).toBe(6);
    plans.add(draft.arc);
    await ui.click("重新组合");
  }
  expect(plans.size).toBe(45);
});

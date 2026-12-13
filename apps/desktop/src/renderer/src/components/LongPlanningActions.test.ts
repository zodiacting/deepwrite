// @vitest-environment deepwrite-renderer
import { afterEach, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import {
  activate,
  BindingNode,
  renderBindings
} from "./bookBindings.test-support";
import LongPlanningActions from "./LongPlanningActions.vue";
vi.mock("./PopupSelect.vue", () => ({
  default: {
    props: ["options"],
    template: `<button class="pick-last" @click="$emit('update:modelValue',options.at(-1).value)"/>`
  }
}));

const cleanup: Array<() => void> = [];
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
});
function textOf(n: BindingNode): string {
  return n.text + n.children.map(textOf).join("");
}
function mount(override = {}) {
  vi.stubGlobal("window", {});
  const emit = vi.fn();
  const cards = ["d", "b", "a", "c"].map((id) => ({
    id,
    title: `标题${id}`,
    volumeId: id < "c" ? "first" : "last",
    narrativeOrder: id === "a" || id === "c" ? 1 : 2
  }));
  const view = renderBindings(LongPlanningActions, {
    workspaceIndex: {
      plot: {
        volumes: [
          { id: "last", order: 2 },
          { id: "first", order: 1 }
        ],
        chapterCards: cards
      },
      chapters: cards.map(({ id }) => ({
        chapterCardId: id,
        bodyStatus: id < "c" ? "written" : "empty",
        commitId: id === "b" ? "logged" : undefined
      }))
    },
    role: "planning",
    disabled: false,
    onPrompt: emit,
    ...override
  });
  cleanup.push(() => view.app.unmount());
  const find = (key: string, value: string) =>
    view.nodes().find((n) => n.props[key] === value)!;
  return {
    emit,
    view,
    text: () => textOf(view.root),
    select: async (id: string) => {
      await activate(find("data-step", id));
      await nextTick();
    },
    start: () => activate(find("class", "guide-start")),
    confirm: async () => {
      const input = view.nodes().find((n) => n.tagName === "INPUT")!;
      Object.assign(input, { checked: true });
      input.dispatchEvent(new Event("change"));
      await nextTick();
    }
  };
}
it.each(["planning", "auto"] as const)(
  "recommends the first planning step in a new %s conversation",
  async (role) => {
    const m = mount({ role, workspaceIndex: null });
    expect(m.text()).toContain("没灵感也能开始");
  }
);

it("previews the existing book and never promotes visits to progress", async () => {
  const m = mount();
  expect(m.text()).toContain("已保存 2 章 · 已入账 1 章");
  expect(m.text()).toContain("没灵感也能开始");
  await m.select("book_plan");
  expect(m.text()).toContain("规划全书与当前卷");
  expect(m.text()).not.toContain("已完成");
  expect(m.emit).not.toHaveBeenCalled();
  await m.start();
  expect(m.emit).toHaveBeenCalledWith({
    role: "planning",
    value: expect.stringContaining("2–3")
  });
});
it.each([
  ["slow_draft", "drafting", "c"],
  ["state", "planning", "a"],
  ["ecg_review", "review", "b"]
])("routes %s in volume order and gates writes", async (id, role, chapter) => {
  const m = mount();
  await m.select(id);
  if (role !== "review") {
    await m.start();
    expect(m.emit).not.toHaveBeenCalled();
    await m.confirm();
  }
  await m.start();
  expect(m.emit).toHaveBeenCalledWith({
    role,
    value: expect.stringContaining(`标题${chapter}`)
  });
});
it("resets approval on chapter changes", async () => {
  const m = mount();
  await m.select("slow_draft");
  await m.confirm();
  await activate(m.view.nodes().find((n) => n.props.class === "pick-last")!);
  await nextTick();
  await m.start();
  expect(m.emit).not.toHaveBeenCalled();
  await m.confirm();
  await m.start();
  expect(m.emit).toHaveBeenCalledWith({
    role: "drafting",
    value: expect.stringContaining("标题d")
  });
});
it("blocks missing evidence, concurrent generation and dispatch after unmount", async () => {
  const empty = mount({ workspaceIndex: null });
  for (const step of ["slow_draft", "ecg_review", "state"]) {
    await empty.select(step);
    await empty.start();
  }
  expect(empty.emit).not.toHaveBeenCalled();
  const busy = mount({ disabled: true });
  await busy.start();
  expect(busy.emit).not.toHaveBeenCalled();
  const stale = mount();
  const task = stale.start();
  cleanup.pop()!();
  await task;
  expect(stale.emit).not.toHaveBeenCalled();
});

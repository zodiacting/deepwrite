// @vitest-environment deepwrite-renderer
import { afterEach, expect, it, vi } from "vitest";
import { effectScope, ref } from "vue";
import type { LongBookDecompositionJob } from "@maomaoxiezuo/contracts";
import { useRelatedScreenplays } from "../composables/relatedScreenplays";
import { deferred } from "../composables/useLongWorkspaceSessionCoordinator.test-support";
import {
  activate,
  bindingButton,
  bindingText,
  renderBindings
} from "./bookBindings.test-support";
import WorkspaceCreationActions from "./WorkspaceCreationActions.vue";

const cleanup: Array<() => void> = [];
afterEach(() => cleanup.splice(0).forEach((fn) => fn()));
function mount(kind: "short" | "long" | "script", linked = false) {
  const props = {
    book: { id: "book", title: "原作", kind, linked },
    guideOpen: false,
    fusionAvailable: true,
    scripts: kind === "script" ? [] : [{ id: "old", title: "已写到第三集" }],
    onGuide: vi.fn(),
    onLookup: vi.fn(),
    onAnalyze: vi.fn(),
    onResume: vi.fn(),
    onFusion: vi.fn()
  };
  const view = renderBindings(WorkspaceCreationActions, props);
  cleanup.push(() => view.app.unmount());
  const dialog = Object.assign(
    view.nodes().find((node) => node.tag === "dialog")!,
    { showModal: vi.fn(), close: vi.fn() }
  );
  return {
    ...props,
    dialog,
    press: (text: string) => activate(bindingButton(view.root, text)),
    text: bindingText(view.root)
  };
}
it.each(["short", "long"] as const)(
  "%s opens a picker without starting a run, and distinguishes resume from a new analysis",
  (kind) => {
    const ui = mount(kind);
    ui.press("改编为剧本");
    expect(ui.dialog.showModal).toHaveBeenCalledOnce();
    expect(ui.onLookup).toHaveBeenCalledOnce();
    expect(ui.onAnalyze).not.toHaveBeenCalled();
    ui.press("已写到第三集 →");
    expect(ui.onResume).toHaveBeenCalledWith("old");
    expect(ui.onAnalyze).not.toHaveBeenCalled();
    ui.press("改编为剧本");
    ui.press("先分析小说，再另建剧本");
    expect(ui.onAnalyze).toHaveBeenCalledOnce();
    expect(ui.dialog.close).toHaveBeenCalledTimes(2);
    ui.press("智能融梗");
    expect(ui.onFusion).toHaveBeenCalledOnce();
  }
);
it("offers separate creation and novel import without relinking an original screenplay", () => {
  const ui = mount("script");
  ui.press("剧本创作");
  ui.press("从小说改编");
  expect(ui.onGuide).toHaveBeenCalledOnce();
  expect(ui.onAnalyze).not.toHaveBeenCalled();
  ui.press("选择小说或导入原文");
  expect(ui.onAnalyze).toHaveBeenCalledOnce();
  const linked = mount("script", true);
  linked.press("改编方案");
  expect(linked.onGuide).toHaveBeenCalledOnce();
  expect(linked.text).not.toContain("剧本创作");
});
it("finds both source copies and story blocks by confirmed job identity, not by title or a late response", async () => {
  const book = ref({ id: "a", kind: "short" as const });
  const source = { title: "同名书" };
  const candidates = [
    { id: "one", title: "1", adaptationSource: { ...source, bookId: "copy" } },
    {
      id: "two",
      title: "2",
      adaptationSource: { ...source, storyBlockPackId: "pack" }
    },
    {
      id: "wrong",
      title: "3",
      adaptationSource: { ...source, bookId: "other" }
    }
  ];
  const job = {
    status: "completed",
    source: { origin: book.value },
    target: { kind: "long", bookId: "copy" },
    storyBlockPackId: "pack"
  } as unknown as LongBookDecompositionJob;
  const wait = deferred<LongBookDecompositionJob[]>();
  const list = vi
    .fn()
    .mockResolvedValueOnce([job])
    .mockReturnValueOnce(wait.promise)
    .mockRejectedValueOnce(new Error("offline"));
  const scope = effectScope();
  cleanup.push(() => scope.stop());
  const result = scope.run(() =>
    useRelatedScreenplays(book, () => candidates, list)
  )!;
  expect(list).not.toHaveBeenCalled();
  await result.lookup();
  expect(result.relatedScripts.value.map((x) => x.id)).toEqual(["one", "two"]);
  const pending = result.lookup();
  book.value = { id: "b", kind: "short" };
  wait.resolve([job]);
  await pending;
  expect(result.relatedScripts.value).toEqual([]);
  await result.lookup();
  expect(result.lookupFailed.value).toBe(true);
  expect(result.lookingUp.value).toBe(false);
});

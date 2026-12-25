// @vitest-environment deepwrite-renderer
import { STUDIO_SCENE_EXAMPLES } from "@maomaoxiezuo/contracts/renderer";
import { afterEach, expect, it, vi } from "vitest";
import { nextTick, reactive, ref } from "vue";
import { deferred as createDeferred } from "../../composables/useLongWorkspaceSessionCoordinator.test-support";
import { guideBook } from "../../../../../../../packages/contracts/src/script-adaptation-progress.test-support";
import {
  activate,
  renderBindings,
  type BindingNode
} from "../../components/bookBindings.test-support";
import { locale } from "../../i18n";
import ScriptAdaptationGuide from "./ScriptAdaptationGuide.vue";
import zh from "./zh-CN";

vi.mock("../../components/PopupSelect.vue", async () => {
  const { defineComponent, h } = await import("vue");
  return {
    default: defineComponent({
      props: ["options"],
      emits: ["change"],
      setup(props, { emit }) {
        return () =>
          h(
            "div",
            (props.options as Array<{ value: string; label: string }>).map(
              (choice) =>
                h(
                  "button",
                  { onClick: () => emit("change", choice.value) },
                  choice.label
                )
            )
          );
      }
    })
  };
});
const cleanup: Array<() => void> = [];
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  locale.value = "zh-CN";
  vi.unstubAllGlobals();
});
function text(node: BindingNode): string {
  return node.text + node.children.map(text).join("");
}
const outline = "第一单元：追查遗失物";
async function mount(saved = false, packBound = false, sourceAvailable = true) {
  const book = reactive(guideBook());
  if (packBound) book.adaptationSource!.storyBlockPackId = "pack_test";
  if (saved)
    for (const i of [0, 2]) book.draft.sections[i]!.body.contentBytes = 120;
  const readDocument = vi.fn(
    async ({ documentId }: { documentId: string }) => ({
      projectId: book.id,
      projectRevision: 4,
      target: "document",
      documentId,
      content:
        documentId === "outline"
          ? outline
          : documentId === "adaptation_progress"
            ? "已有进度"
            : `第一集\n1-1 门口 夜 外\n出场人物：何欣\n△何欣低头。\n阿姨：给你。\n（本集完）`
    })
  );
  const saveDocument = vi.fn(),
    onPrompt = vi.fn(),
    onDocument = vi.fn();
  const getWorkspaceIndex = vi.fn(async () => ({
    workspaceIndex: {
      bookId: "source_test",
      updatedAt: "v1",
      plot: { chapterCards: Array(8) }
    }
  }));
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      maomaoxiezuo: {
        catalog: { readDocument, saveDocument },
        long: { getWorkspaceIndex }
      }
    })
  );
  const controller = {
    isBusy: ref(false),
    hasPendingEditReview: ref(false),
    pendingUserInput: ref(null),
    configuredModels: ref([{ id: "model" }]),
    selectedModelId: ref("model"),
    conversationError: ref(null)
  };
  const view = renderBindings(ScriptAdaptationGuide, {
    book,
    controller,
    sourceAvailable,
    sourceChanged: false,
    dirty: false,
    refresh: vi.fn(),
    onPrompt,
    onDocument
  });
  cleanup.push(() => view.app.unmount());
  await nextTick();
  await nextTick();
  const press = (label: string) => {
    const button = view
      .nodes()
      .find((n) => n.tag === "button" && text(n).includes(label));
    expect(button, `${label}: ${text(view.root)}`).toBeDefined();
    expect(button!.props.disabled).not.toBe(true);
    return activate(button!);
  };
  return {
    book,
    nodes: view.nodes,
    readDocument,
    saveDocument,
    onPrompt,
    onDocument,
    getWorkspaceIndex,
    press,
    content: () => text(view.root)
  };
}
it("offers commercial whole-book planning without a coverage panel", async () => {
  const f = await mount();
  f.press("整书改漫剧");
  expect(f.onPrompt).toHaveBeenCalledWith(zh.wholeLongPrompt, "planning");
  expect(f.getWorkspaceIndex).not.toHaveBeenCalled();
  expect(f.content()).not.toMatch(/17号|配置团队/u);
  expect(f.content()).not.toMatch(/覆盖率|原著章序/u);
  expect(
    f
      .nodes()
      .some(
        (node) =>
          node.tag === "button" && text(node).includes("核对大纲与原著目录")
      )
  ).toBe(false);
});
it("uses the story-block planning prompt for a pack-bound screenplay", async () => {
  const f = await mount(false, true);
  f.press("整书改漫剧");
  expect(f.onPrompt).toHaveBeenCalledWith(zh.wholePrompt, "planning");
  expect(f.getWorkspaceIndex).not.toHaveBeenCalled();
});
it("reports the exact saved episode and line without sending a model request or editing text", async () => {
  const f = await mount(true);
  await f.press("检查已保存剧集");
  await nextTick();
  expect(f.content()).toContain("第 5 行");
  expect(f.content()).toContain("阿姨");
  expect(f.content()).toContain(zh.gap);
  expect(f.onPrompt).not.toHaveBeenCalled();
  expect(f.readDocument).toHaveBeenCalledTimes(3);
  f.press("第3集");
  expect(f.onDocument).toHaveBeenCalledWith("section_3_body");
  f.press(zh.auditAction);
  expect(f.onPrompt).toHaveBeenCalledWith(zh.auditPrompt, "review");
  expect(f.saveDocument).not.toHaveBeenCalled();
  f.book.projectRevision = 5;
  await nextTick();
  expect(f.content()).not.toContain("阿姨");
  await f.press("检查已保存剧集");
  await nextTick();
  expect(f.content()).toContain(zh.readFailed);
});
it.each(["stop", "switch"])("discards late checks after %s", async (action) => {
  const f = await mount(true);
  const deferred = createDeferred<Awaited<ReturnType<typeof f.readDocument>>>();
  f.readDocument.mockImplementationOnce(() => deferred.promise);
  const scan = f.press("检查已保存剧集");
  await nextTick();
  if (action === "stop") f.press("停止检查");
  else f.book.id = "other";
  await nextTick();
  deferred.resolve({
    projectId: "adaptation_test",
    projectRevision: 4,
    target: "document",
    documentId: "section_1_body",
    content: "旧书"
  });
  await scan;
  await nextTick();
  expect(f.content()).not.toContain("已检查");
  expect(f.content()).not.toContain(zh.readFailed);
  expect(
    f.readDocument.mock.calls.map(([input]) => input.documentId)
  ).not.toContain("section_3_body");
});

it("hides batch continuation until a missing adaptation source is restored", async () => {
  const f = await mount(false, false, false);
  expect(f.content()).toContain(zh.sourceMissing);
  expect(f.content()).toContain(zh.restoreSource);
  expect(f.content()).not.toContain(zh.batchCount);
  expect(f.content()).not.toContain(zh.batchStart);
});

it("previews studio layout and production choices without applying a draft selection", async () => {
  const f = await mount();
  expect(f.content()).toContain(zh.classicExample);
  for (const choice of [zh.auto, zh.narrated, zh.studio]) f.press(choice);
  await nextTick();
  expect(f.content()).toContain(zh.settingsHelp);
  for (const { key, body } of STUDIO_SCENE_EXAMPLES) {
    expect(f.content()).toContain(zh[key]);
    expect(f.content()).toContain(body);
  }
  expect(f.saveDocument).not.toHaveBeenCalled();
  expect(f.onPrompt).not.toHaveBeenCalled();
});

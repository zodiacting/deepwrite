// @vitest-environment deepwrite-renderer
import { afterEach, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { fusionApi } from "../extras/plot-fusion/plotFusionApi.test-support";
import { activate, renderBindings } from "./bookBindings.test-support";
import {
  outputEvent,
  runEvent
} from "../extras/agent-runtime/extrasAgent.test-support";
import { raw, turn } from "../extras/plot-fusion/plotFusion.test-support";
import { uiMessage } from "../ui-feedback";
import SmartFusion from "./SmartFusion.vue";
import type { StoryBlockPackLaunch } from "../extras/plot-fusion/usePlotFusionPicker";
import { draggingItem } from "../extras/plot-fusion/plotFusionDrag";

vi.mock("./StreamedContent.vue", () => ({
  default: {
    props: ["content", "format", "streaming"],
    template: '<div class="mock-streamed-content">{{ content }}</div>'
  }
}));
vi.mock("./ConversationModelConfigSelect.vue", () => ({
  default: {
    props: [
      "selectedModelId",
      "modelOptions",
      "thinkingLevel",
      "thinkingOptions",
      "temperature",
      "temperatureOptions",
      "showsTemperature",
      "hidesWebSearch"
    ],
    template:
      '<div class="conversation-model-config-test" :data-hides-web-search="hidesWebSearch"><button type="button">模型配置 · {{modelOptions[0]?.label}}</button><button v-for="item in temperatureOptions" type="button" @click="$emit(&quot;selectTemperature&quot;, item.value)">温度 {{item.value}}</button><button v-for="item in thinkingOptions" type="button" @click="$emit(&quot;selectThinking&quot;, item.value)">思考 · {{item.value}}</button></div>'
  }
}));
vi.mock("./PopupSelect.vue", () => ({
  default: {
    inheritAttrs: false,
    props: ["accessibleLabel", "options", "modelValue", "disabled"],
    template: `<button v-for="item in options" :aria-label="accessibleLabel" :aria-pressed="modelValue===item.value" :disabled="disabled" @click="$emit('update:modelValue',item.value)">{{item.label}}</button>`
  }
}));
const cleanup: Array<() => void> = [];
afterEach(() => {
  cleanup.splice(0).forEach((fn) => fn());
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
async function tick() {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await nextTick();
}
async function mount(
  existing = false,
  contextWindow = 128000,
  initialPackLaunch?: StoryBlockPackLaunch,
  beforeMount?: (api: ReturnType<typeof fusionApi>["plotFusion"]) => void
) {
  const {
    api,
    run,
    abort,
    unsubscribe,
    emit,
    db,
    plotFusion,
    longBookAnalysis
  } = fusionApi(existing);
  beforeMount?.(plotFusion);
  const onIncubate = vi.fn(),
    onClose = vi.fn();
  const confirm = vi.fn(() => true);
  const win = Object.assign(new EventTarget(), { confirm });
  vi.stubGlobal("window", win);
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("Document", class {});
  vi.stubGlobal("ShadowRoot", class {});
  const settings = {
    defaultModelId: "test",
    models: [
      {
        id: "test",
        label: "测试",
        contextWindow,
        temperatureOptions: [0, 0.7, 1],
        reasoning: true,
        thinkingLevelOptions: ["medium"],
        defaultThinkingLevel: "off"
      }
    ]
  };
  const view = renderBindings(SmartFusion, {
    books: [],
    api,
    settings,
    onIncubate,
    onClose,
    initialPackLaunch
  });
  cleanup.push(() => view.app.unmount());
  const nodes = view.nodes;
  function text() {
    return nodes()
      .map((n) => n.text)
      .join("\n");
  }
  function button(label: string, scope?: string) {
    const candidates = nodes().filter((node) => node.tag === "button");
    const textMatches = (node: (typeof candidates)[number]) =>
      label === "" ||
      node.text === label ||
      node.children.some((child) => child.text.trim() === label);
    return (
      candidates.find(
        (node) =>
          (!scope || node.props["aria-label"] === scope) && textMatches(node)
      ) ??
      candidates.find((node) => !scope && node.props["aria-label"] === label)
    );
  }
  async function click(label: string, scope?: string) {
    const b = button(label, scope);
    expect(b, label).toBeDefined();
    expect(b!.props.disabled, label).not.toBe(true);
    void activate(b!);
    await tick();
  }
  function field(name: string) {
    return nodes().find(
      (n) =>
        n.props["aria-label"] === name && ["textarea", "input"].includes(n.tag)
    )!;
  }
  async function input(name: string, value: string) {
    const n = field(name);
    n.value = value;
    n.dispatchEvent(new Event("input"));
    await nextTick();
  }
  const toggle = async () => {
    const n = nodes().find((n) => n.props.name === "includeRawText")!;
    activate(n, "onChange");
    await nextTick();
  };
  const request = () => run.mock.calls.at(-1)![0];
  const event = (type: string, payload: Record<string, unknown>) =>
    emit(runEvent(type, request(), payload));
  const workbench = () =>
    nodes().find(
      (n) =>
        n.props.role === "region" &&
        String(n.props.class).split(/\s+/).includes("smart-fusion")
    )!;
  await tick();
  return {
    nodes,
    text,
    button,
    click,
    input,
    field,
    toggle,
    request,
    workbench,
    run,
    event,
    emit,
    db,
    plotFusion,
    models: api.models,
    longBookAnalysis,
    onIncubate,
    onClose,
    confirm,
    abort,
    unsubscribe
  };
}
it("restores the latest committed conversation and flushes edits on switch, deletion and close", async () => {
  const ui = await mount(true);
  const { click, plotFusion: api } = ui;
  expect(api.getSession).toHaveBeenCalledWith({ sessionId: "recent" });
  expect(ui.text()).toContain(turn().assistantContent);
  expect(ui.text()).not.toContain(raw);
  await click("old", "融梗会话");
  expect(ui.text()).not.toContain(turn().assistantContent);
  await click("", "重命名");
  await ui.input("重命名", "风雪渡");
  await click("保存");
  await click("温度 1");
  await click("思考 · medium");
  await click("新建");
  expect(ui.db.get("old")).toMatchObject({
    title: "风雪渡",
    cacheRetention: "long",
    temperature: 1,
    thinkingLevel: "medium"
  });
  expect(api.createSession).toHaveBeenCalledTimes(1);
  ui.confirm.mockReturnValueOnce(false);
  await click("删除");
  expect(api.deleteSession).not.toHaveBeenCalled();
  await click("删除");
  expect(api.deleteSession).toHaveBeenCalledWith({ sessionId: "work2" });
  await click("风雪渡", "融梗会话");
  activate(ui.workbench(), "onKeydown", { key: "Escape" });
  await tick();
  expect(ui.onClose).toHaveBeenCalledTimes(1);
});
it("selects ranges across two novels, streams only this run and hands off the committed response", async () => {
  const ui = await mount();
  const { click, plotFusion: api } = ui;
  expect(ui.workbench().props["aria-modal"]).toBeUndefined();
  expect(ui.nodes().some((n) => n.props["aria-valuemin"] === 34)).toBe(false);
  expect(api.createSession).toHaveBeenCalledWith({
    includeRawText: false,
    cacheRetention: "long"
  });
  expect(ui.button("更多聊天设置")).toBeUndefined();
  expect(ui.text()).not.toContain("请求长缓存");
  expect(ui.text()).not.toContain("上下文预算");
  await click("甲书");
  await click("3. 章3", "结束章");
  await ui.input("梗概", "过河");
  await click("查看剧情与原文");
  expect(
    ui
      .nodes()
      .some((n) => n.props.role === "dialog" && n.props["aria-modal"] === true)
  ).toBe(true);
  expect(ui.text()).toContain(raw);
  await click("关闭");
  await click("加入剧情树");
  await click("乙书");
  await click("7. 章7", "起始章");
  await click("加入剧情树");
  const rawToggle = () =>
    ui.nodes().find((n) => n.props.name === "includeRawText")!;
  expect(rawToggle().props.checked).toBe(false);
  await ui.toggle();
  expect(rawToggle().props.checked).toBe(true);
  await click("仅梗概");
  await click("并行暗线");
  await click("☆ 文风基准");
  await ui.input("融梗指令", "融合指令");
  activate(ui.field("融梗指令"), "onKeydown", {
    key: "Enter",
    isComposing: true
  });
  expect(ui.run).not.toHaveBeenCalled();
  await click("发送");
  const req = ui.request();
  expect(req).toMatchObject({
    sessionId: "work0",
    modelId: "test",
    conversation: { message: "融合指令" },
    task: {
      agentId: "plot-fusion",
      profileId: "default",
      input: {
        sessionId: "work0",
        includeRawText: true,
        cacheRetention: "long",
        blocks: {
          a: {
            summary: "过河",
            sourceRef: { startChapterIndex: 0, endChapterIndex: 2 }
          },
          b: { sourceRef: { startChapterIndex: 6, endChapterIndex: 9 } }
        },
        tree: [
          {
            blockId: "a",
            styleAnchor: true,
            relation: "parallel_thread",
            rawTextOverride: "force_off"
          },
          { blockId: "b" }
        ]
      }
    }
  });
  expect(JSON.stringify(req)).not.toContain(raw);
  expect(req.conversation).toEqual({ message: "融合指令" });
  activate(ui.workbench(), "onKeydown", { key: "Escape" });
  expect(ui.onClose).not.toHaveBeenCalled();
  ui.event("agent.message_delta", { runId: "stale", delta: "旧请求" });
  ui.event("agent.thinking_delta", { delta: "思考片段" });
  ui.event("agent.message_delta", { delta: "初稿片段" });
  for (let i = 0; i < 2; i++)
    ui.event("agent.usage_observed", {
      observationId: "x",
      usage: turn().usage
    });
  await nextTick();
  expect(ui.text()).toContain("初稿片段");
  expect(ui.text()).toContain("思考片段");
  expect(ui.text()).not.toContain("旧请求");
  expect(ui.text()).not.toContain("正在查看相邻章节");
  expect(ui.text()).not.toContain("实际缓存读取");
  ui.db.get("work0")!.turns = [turn("work0")];
  ui.event("agent.message_completed", { content: "最终响应" });
  await tick();
  expect(api.getSession).toHaveBeenCalledWith({ sessionId: "work0" });
  expect(ui.text()).not.toContain(raw);
  expect(ui.text()).not.toContain("初稿片段");
  expect(ui.text()).not.toContain("实际缓存读取");
  await click("送入开书/孵化");
  expect(ui.onIncubate).toHaveBeenCalledWith(
    expect.objectContaining({
      synopsis: turn().assistantContent,
      elements: expect.stringContaining("并行暗线")
    })
  );
});
it("keeps the composer editable during a reply and preserves the next draft", async () => {
  const ui = await mount();
  await ui.input("融梗指令", "第一条指令");
  await ui.click("发送");
  expect(ui.request()!.conversation?.message).toBe("第一条指令");
  expect(ui.field("融梗指令").props.disabled).not.toBe(true);
  expect(ui.field("融梗指令").value).toBe("");

  await ui.input("融梗指令", "下一条指令");
  ui.db.get("work0")!.turns = [turn("work0")];
  ui.event("agent.message_completed", { content: "本轮完成" });
  await tick();

  expect(ui.field("融梗指令").value).toBe("下一条指令");
  expect(ui.button("发送")?.props.disabled).toBe(false);
});
it("keeps the composer locked until the run is accepted, then unlocks it", async () => {
  const ui = await mount();
  let accept!: (value: Awaited<ReturnType<typeof ui.run>>) => void;
  ui.run.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        accept = resolve;
      })
  );
  await ui.input("融梗指令", "第一条指令");
  await ui.click("发送");
  expect(ui.field("融梗指令").props.disabled).toBe(true);

  accept({
    sessionId: "work0",
    runId: "work0-run",
    acceptedAt: new Date().toISOString(),
    runtime: { provider: "test", model: "test", mode: "provider" }
  });
  await tick();
  expect(ui.field("融梗指令").props.disabled).not.toBe(true);
  expect(ui.button("停止")).toBeDefined();
});
it("restores the submitted text when run acceptance fails", async () => {
  const ui = await mount();
  await ui.input("融梗指令", "启动失败后恢复");
  ui.run.mockRejectedValueOnce(new Error("启动失败"));
  await ui.click("发送");
  await tick();
  expect(ui.field("融梗指令").value).toBe("启动失败后恢复");
  expect(ui.field("融梗指令").props.disabled).not.toBe(true);
});
it("restores the submitted text when generation is stopped", async () => {
  const ui = await mount();
  await ui.input("融梗指令", "停止后恢复");
  await ui.click("发送");
  await ui.click("停止");
  expect(ui.field("融梗指令").value).toBe("停止后恢复");
});
it("restores the sent draft when a reply fails unless a newer draft exists", async () => {
  const ui = await mount();
  await ui.input("融梗指令", "待重试指令");
  ui.run.mockRejectedValueOnce(new Error("网络中断"));
  await ui.click("发送");
  expect(ui.field("融梗指令").value).toBe("待重试指令");
  expect(ui.field("融梗指令").props.disabled).not.toBe(true);
});
it("uses cached slices only for the same range and saves completed slice output", async () => {
  const ui = await mount(),
    api = ui.plotFusion;
  const catalog = {
    sourceId: "a",
    revision: 1,
    startChapterIndex: 0,
    endChapterIndex: 9,
    items: [
      {
        title: "过河",
        chapterLabel: "1-10",
        startChapterIndex: 0,
        endChapterIndex: 9,
        summary: "渡口相逢",
        charCount: 100
      }
    ]
  };
  api.getSlices.mockResolvedValue(catalog);
  await ui.click("甲书");
  await ui.click("AI 自动划分剧情块");
  expect(ui.text()).toContain("渡口相逢");
  expect(ui.run).not.toHaveBeenCalled();
  await ui.click("重新切片");
  expect(ui.request().task).toMatchObject({
    agentId: "plot-fusion-slice",
    input: {
      sourceId: "a",
      revision: 1,
      startChapterIndex: 0,
      endChapterIndex: 9
    }
  });
  ui.emit(outputEvent(ui.request(), { kind: "plot-fusion-slice", catalog }));
  ui.event("agent.message_completed", { content: "切片完成" });
  await tick();
  expect(api.saveSlices).toHaveBeenCalledWith(catalog);
  await ui.click("3. 章3", "结束章");
  await ui.click("AI 自动划分剧情块");
  expect(ui.run).toHaveBeenCalledTimes(2);
  await ui.click("停止");
  expect(ui.abort).toHaveBeenCalledTimes(1);
  expect(api.saveSlices).toHaveBeenCalledTimes(1);
});
it("stages rebuild without deleting history, keeps failed instructions and prevents a blind retry after a read failure", async () => {
  const ui = await mount(true);
  await ui.click("设为重建摘要");
  await ui.click("重建干净缓存");
  await ui.click("因果与爽点体检");
  await ui.click("发送");
  expect(ui.request().task.input).toMatchObject({
    draftSummary: turn().assistantContent,
    rebuildContext: true
  });
  ui.event("agent.error", { message: "模型不可用" });
  await tick();
  expect(ui.text()).toContain(turn().assistantContent);
  await ui.click("发送");
  ui.plotFusion.getSession.mockRejectedValueOnce(new Error("暂时不可用"));
  ui.event("agent.message_completed", { content: "已完成" });
  await tick();
  expect(ui.button("发送")).toBeUndefined();
  ui.db.get("recent")!.turns = [turn("recent")];
  await ui.click("重新同步");
  expect(ui.button("发送")).toBeDefined();
  expect(ui.run).toHaveBeenCalledTimes(2);
});
it("deduplicates high usage toasts and blocks over-budget sends", async () => {
  const warning = vi.spyOn(uiMessage, "warning"),
    error = vi.spyOn(uiMessage, "error");
  const ui = await mount(false, 9000);
  await ui.click("甲书");
  await ui.click("加入剧情树");
  await ui.toggle();
  await ui.input("融梗指令", "开始");
  await ui.click("发送");
  expect(ui.run).not.toHaveBeenCalled();
  expect(warning).toHaveBeenCalledTimes(1);
  expect(error).toHaveBeenCalledWith(expect.stringContaining("超过模型窗口"));
});
it("imports TXT and folders and resolves the versioned block for every source type", async () => {
  const { click, plotFusion: api, input, longBookAnalysis, db } = await mount();
  await click("+ 导入 TXT");
  expect(longBookAnalysis.chooseTexts).toHaveBeenCalledWith(5);
  await click("+ 导入文件夹");
  expect(longBookAnalysis.chooseSource).toHaveBeenCalledWith("directory");
  expect(api.listSources).toHaveBeenCalledTimes(3);
  await click("长篇拆书成果");
  await click("拆书");
  expect(api.listDecompositionBlocks).toHaveBeenCalledWith({ jobId: "job" });
  await click("加入剧情树");
  await click("精选书架");
  await click("精选");
  await click("加入剧情树");
  expect(api.listChapters).toHaveBeenCalledWith({ kind: "shelf", workId: "w" });
  await click("创作空间长篇");
  await click("在写");
  await click("加入剧情树");
  expect(api.previewBlock).toHaveBeenCalledWith(
    expect.objectContaining({
      sourceRef: expect.objectContaining({
        kind: "long",
        bookId: "l",
        chapterCardIds: expect.arrayContaining(["c0", "c9"])
      })
    })
  );
  await click("手动粘贴");
  await input("剧情块标题", "江上来信");
  await input("章节标注", "序章");
  await input("粘贴正文", "启程。");
  await click("加入剧情树");
  await click("新建");
  expect(Object.keys(db.get("work0")!.blocks)).toEqual([
    "decomposition",
    "shelf",
    "long",
    "paste"
  ]);
  expect(db.get("work0")!.blocks.paste?.sourceRef).toMatchObject({
    chapterLabel: "序章",
    text: "启程。"
  });
});
it("shows official event cards and adds the selected chapter range with its full-text evidence", async () => {
  const ui = await mount();
  await ui.click("新建");
  await ui.click("官方参考书库");
  await ui.click("官方事件书");
  expect(ui.text()).toContain("官方事件目录");
  expect(ui.text()).toContain("渡口封锁");
  expect(ui.text()).toContain("事件正文随卡携带");
  expect(ui.text()).toContain("按章节范围兜底");
  expect(ui.button("1. 章1", "起始章")).toBeDefined();
  expect(ui.button("1. 章1", "结束章")).toBeDefined();
  await ui.click("3. 章3", "起始章");
  await ui.click("4. 章4", "结束章");
  const fallbackCard = ui
    .nodes()
    .find(
      (node) =>
        node.tag === "article" &&
        String(node.props.class).includes("pf-range-fallback")
    );
  expect(fallbackCard).toBeDefined();
  const setData = vi.fn();
  const transfer = { setData, effectAllowed: "" };
  activate(fallbackCard!, "onDragstart", { dataTransfer: transfer });
  expect(setData).toHaveBeenCalledWith(
    "application/x-plot-fusion-block",
    expect.stringContaining('"chapterId":"c2"')
  );
  expect(JSON.parse(setData.mock.calls[0]![1])).toMatchObject({
    sourceRef: {
      kind: "reference",
      chapterLabel: "第3–4章",
      ranges: [{ chapterId: "c2" }, { chapterId: "c3" }]
    }
  });
  activate(fallbackCard!, "onDragend");
  expect(draggingItem.value).toBeUndefined();
  await ui.click("加入剧情树", "按章节范围兜底");
  expect(ui.plotFusion.previewBlock).toHaveBeenCalledWith(
    expect.objectContaining({
      sourceRef: expect.objectContaining({
        kind: "reference",
        chapterLabel: "第3–4章",
        ranges: [
          {
            chapterId: "c2",
            startCodePoint: 0,
            endCodePoint: 10,
            sha256: expect.any(String)
          },
          {
            chapterId: "c3",
            startCodePoint: 0,
            endCodePoint: 10,
            sha256: expect.any(String)
          }
        ]
      })
    })
  );
  await ui.click("新建");
  const saved = [...ui.db.values()].find((session) =>
    Object.values(session.blocks).some(
      (item) => item.sourceRef.kind === "reference" && !item.sourceRef.cardId
    )
  )!;
  const rangeBlock = Object.values(saved.blocks).find(
    (item) => item.sourceRef.kind === "reference" && !item.sourceRef.cardId
  );
  expect(rangeBlock?.sourceRef).toMatchObject({
    kind: "reference",
    chapterLabel: "第3–4章",
    ranges: [{ chapterId: "c2" }, { chapterId: "c3" }]
  });
  expect(saved.tree).toHaveLength(1);
  expect(ui.plotFusion.previewBlock).toHaveBeenCalledTimes(1);
});
it("rejects an old run before acceptance and aborts only the accepted conversation", async () => {
  const ui = await mount();
  let accept!: () => void;
  ui.run.mockImplementationOnce(
    (req) =>
      new Promise((resolve) => {
        accept = () =>
          resolve({
            sessionId: req.sessionId,
            runId: "current",
            runtime: { mode: "provider", provider: "test", model: "test" },
            acceptedAt: new Date().toISOString()
          });
      })
  );
  await ui.click("局部重写与加码反转");
  await ui.click("发送");
  ui.event("agent.message_completed", { runId: "old", content: "旧消息" });
  ui.event("agent.message_delta", { runId: "current", delta: "当前回复" });
  accept();
  await tick();
  expect(ui.text()).toContain("当前回复");
  await ui.click("停止");
  expect(ui.abort).toHaveBeenCalledWith({
    sessionId: "work0",
    runId: "current"
  });
  expect(ui.plotFusion.getSession).not.toHaveBeenCalled();
  expect(ui.button("发送")?.props.disabled).toBe(false);
});
it("keeps unsaved edits after a failed flush and retries them before navigating", async () => {
  const ui = await mount();
  await ui.click("温度 1");
  ui.plotFusion.updateSession.mockRejectedValueOnce(new Error("磁盘忙"));
  await ui.click("新建");
  expect(ui.db.size).toBe(1);
  await ui.click("新建");
  expect(ui.db.size).toBe(2);
  expect(ui.db.get("work0")?.cacheRetention).toBe("long");
});
it("resolves missing capacity through the runtime catalog before sending", async () => {
  const ui = await mount(false, 0);
  expect(ui.models.resolveCapacity).toHaveBeenCalledTimes(1);
  await ui.click("深度融合剧情树");
  await ui.click("发送");
  expect(ui.run).toHaveBeenCalledTimes(1);
  await ui.click("停止");
});
it("retains a dirty manual edit across a delayed unrelated save and session round-trip", async () => {
  const ui = await mount(true);
  await ui.click("采纳为当前稿");
  await ui.click("当前稿");
  await ui.click("手动微调");
  await ui.input("当前稿正文", "手动微调，尚未保存。");
  const editor = ui.field("当前稿正文");
  await ui.click("温度 1");
  await vi.waitFor(() =>
    expect(ui.plotFusion.updateSession).toHaveBeenCalled()
  );
  await tick();
  expect(ui.field("当前稿正文")).toBe(editor);
  expect(editor.value).toBe("手动微调，尚未保存。");
  await ui.click("old", "融梗会话");
  expect(ui.field("当前稿正文")).toBeUndefined();
  await ui.click("recent", "融梗会话");
  expect(ui.field("当前稿正文").value).toBe("手动微调，尚未保存。");
  await ui.click("保存为新版本");
  expect(ui.db.get("recent")!.drafts.at(-1)?.content).toBe(
    "手动微调，尚未保存。"
  );
});
it("locks A while generating, uses the reply snapshot after clicking B, keeps preview on failed/locked save", async () => {
  const ui = await mount(true);
  const db = ui.db.get("recent")!;
  db.turns[0]!.assistantContent = "段落A\n段落B";
  await ui.click("old", "融梗会话");
  await ui.click("recent", "融梗会话");
  await ui.click("采纳为当前稿");
  await ui.click("当前稿");
  const paragraph = (name: string) =>
    ui.nodes().find((n) => n.tag === "p" && n.text === name)!;
  activate(paragraph("段落A"));
  await ui.input("融梗指令", "局部修改");
  await ui.click("发送");
  expect(ui.request().task.input).toMatchObject({
    draftTarget: { text: "段落A" }
  });
  activate(paragraph("段落B"));
  await nextTick();
  expect(ui.text()).toContain("本轮局部改写目标 · 段落A");
  const s = ui.db.get("recent")!;
  const reply = turn("recent");
  reply.assistantContent = "新段落";
  const hash = Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode("段落A"))
    ),
    (v) => v.toString(16).padStart(2, "0")
  ).join("");
  reply.draftTargetSnapshot = {
    turnId: reply.turnId,
    draftId: s.activeDraftId!,
    version: 1,
    start: 0,
    end: 3,
    targetHash: hash,
    sessionId: "recent"
  };
  s.turns = [reply];
  ui.event("agent.message_completed", { content: reply.assistantContent });
  await tick();
  activate(paragraph("段落B"));
  await ui.click("预览替换");
  await vi.waitFor(() => expect(ui.text()).toContain("局部替换预览"));
  ui.plotFusion.updateSession.mockRejectedValueOnce(new Error("保存失败"));
  await ui.click("确认替换并保存新版本");
  expect(ui.text()).toContain("局部替换预览");
  expect(s.drafts).toHaveLength(1);
  const button = ui.button("确认替换并保存新版本")!;
  const writes = ui.plotFusion.updateSession.mock.calls.length;
  const saving = activate(button);
  activate(button);
  await saving;
  await tick();
  expect(ui.plotFusion.updateSession).toHaveBeenCalledTimes(writes + 1);
  expect(ui.db.get("recent")!.drafts.at(-1)).toMatchObject({
    content: "新段落\n段落B",
    sourceTurnId: reply.turnId
  });
  expect(ui.text()).not.toContain("局部替换预览");
  const warn = vi.spyOn(uiMessage, "warning");
  await ui.click("预览替换");
  expect(warn).toHaveBeenCalledWith(expect.stringContaining("改写目标已变化"));
});
it.each([true, false])(
  "can explicitly rerun cached empty slice results (truncated=%s)",
  async (truncated) => {
    const ui = await mount();
    ui.plotFusion.getSlices.mockResolvedValue({
      sourceId: "a",
      revision: 1,
      startChapterIndex: 0,
      endChapterIndex: 9,
      items: [],
      rawText: "回答未完",
      truncated
    });
    await ui.click("甲书");
    await ui.click("AI 自动划分剧情块");
    expect(ui.text()).toContain("回答未完");
    expect(ui.run).not.toHaveBeenCalled();
    await ui.click("重新切片");
    expect(ui.run).toHaveBeenCalledOnce();
    expect(ui.plotFusion.getSlices).toHaveBeenCalledOnce();
  }
);

it("inserts a structured prompt without sending and toggles original text from composer", async () => {
  const ui = await mount();
  expect(
    ui
      .nodes()
      .some((node) => node.props.class === "conversation-model-config-test")
  ).toBe(true);
  expect(ui.button("更多聊天设置")).toBeUndefined();
  expect(ui.text()).not.toContain("请求长缓存");
  expect(ui.text()).not.toContain("实际缓存读取");
  // The test renderer exposes disclosure contents directly; activate the option without browser details toggling.
  await ui.click("深度融合剧情树");
  expect(ui.field("融梗指令").value).toContain("统一主角目标");
  expect(ui.run).not.toHaveBeenCalled();
  await ui.click("原文：关");
  await vi.waitFor(() => expect(ui.db.get("work0")?.includeRawText).toBe(true));
});

it("closes the prompt menu on Escape without closing the fusion workspace", async () => {
  const ui = await mount();
  const menu = ui.nodes().find((node) => node.tag === "details");
  expect(menu).toBeDefined();
  const details = menu as unknown as { open: boolean };
  details.open = true;
  activate(menu!, "onKeydown", { key: "Escape", currentTarget: details });
  await tick();
  expect(details.open).toBe(false);
  expect(ui.onClose).not.toHaveBeenCalled();
  expect(ui.workbench().props.role).toBe("region");
});

it("handles malformed block drop JSON without throwing and clears shared drag state", async () => {
  const ui = await mount();
  await ui.click("甲书");
  await ui.click("加入剧情树");
  const card = ui
    .nodes()
    .find((node) => node.tag === "article" && node.props.onDrop);
  expect(card).toBeDefined();
  draggingItem.value = { kind: "node", nodeId: "dragged", title: "拖动中" };
  expect(() =>
    activate(card!, "onDrop", {
      dataTransfer: { getData: () => "{invalid" }
    })
  ).not.toThrow();
  expect(draggingItem.value).toBeUndefined();
});

it("waits for the cold-start session before bringing selected blocks into fusion", async () => {
  const success = vi.spyOn(uiMessage, "success");
  let finishLoading!: () => void;
  const sessionGate = new Promise<void>((resolve) => {
    finishLoading = resolve;
  });
  const ui = await mount(
    false,
    128000,
    {
      packId: "private-pack",
      packRevision: 4,
      blockIds: ["original-block"],
      token: 1
    },
    (api) => {
      const listSessions = api.listSessions;
      vi.spyOn(api, "listSessions").mockImplementation(async () => {
        await sessionGate;
        return listSessions();
      });
    }
  );
  expect(ui.plotFusion.listSessions).toHaveBeenCalledOnce();
  expect(ui.plotFusion.listChapters).not.toHaveBeenCalled();
  expect(success).not.toHaveBeenCalled();
  finishLoading();
  await vi.waitFor(
    () => {
      expect(ui.plotFusion.listChapters).toHaveBeenCalledWith({
        kind: "story_block_pack",
        packId: "private-pack"
      });
      expect(ui.text()).toContain("我的剧情块集");
      expect(ui.text()).toContain("事件片段");
      expect(ui.text()).toContain("门锁被换");
      expect(ui.text()).toContain("门卫");
      const saved = ui.db.get("work0");
      expect(saved?.tree).toHaveLength(1);
      expect(saved?.tree[0]).toMatchObject({
        blockId: "pack-fusion-block",
        rawTextOverride: "force_on"
      });
    },
    { timeout: 1500 }
  );
  expect(ui.plotFusion.listChapters).toHaveBeenCalledOnce();
  expect(success).toHaveBeenCalledExactlyOnceWith("已加入 1 个剧情块。");
});

it("opens the linked pack for browsing without adding blocks", async () => {
  const success = vi.spyOn(uiMessage, "success");
  const ui = await mount(false, 128000, { packId: "private-pack", token: 1 });
  await vi.waitFor(() => {
    expect(ui.button("我的剧情块集")?.props["aria-pressed"]).toBe(true);
    expect(ui.text()).toContain("门锁被换");
  });
  expect(ui.plotFusion.listChapters).toHaveBeenCalledExactlyOnceWith({
    kind: "story_block_pack",
    packId: "private-pack"
  });
  expect(ui.db.get("work0")?.tree).toEqual([]);
  expect(ui.plotFusion.updateSession).not.toHaveBeenCalled();
  expect(success).not.toHaveBeenCalled();
});

it("opens the latest pack without adding stale selections to the tree", async () => {
  const warning = vi.spyOn(uiMessage, "warning");
  const ui = await mount(false, 128000, {
    packId: "private-pack",
    packRevision: 3,
    blockIds: ["original-block"],
    token: 1
  });
  await vi.waitFor(() => {
    expect(ui.text()).toContain("门锁被换");
    expect(warning).toHaveBeenCalledExactlyOnceWith(
      "剧情块集已更新，请确认最新内容后再加入。"
    );
  });
  expect(ui.db.get("work0")?.tree).toEqual([]);
  expect(ui.plotFusion.updateSession).not.toHaveBeenCalled();
});

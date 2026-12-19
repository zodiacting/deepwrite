import {
  computed,
  createRenderer,
  defineComponent,
  nextTick,
  reactive,
  ref
} from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  LongFileId,
  LongReadDocumentInput,
  LongReadDocumentResult
} from "@maomaoxiezuo/contracts";
import {
  useLongEditorDocumentSession,
  type LongDocumentState
} from "./useLongEditorDocumentSession";
import type { LongWorkspaceSelection } from "../types/longWorkspace";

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
const apps: Array<{ unmount: () => void }> = [];
afterEach(() => {
  apps.splice(0).forEach((app) => app.unmount());
  vi.unstubAllGlobals();
});

function selection(key: string, items = 45): LongWorkspaceSelection {
  const files = Array.from({ length: items + 1 }, (_, index) => ({
    role: index === 0 ? ("overview" as const) : ("content" as const),
    label: `${key}-${index}`,
    file: {
      id: `file_${key}_${index}` as LongFileId,
      path: `long/worldbuilding/${key}/${index}.md`,
      updatedAt: "2026-01-01T00:00:00.000Z"
    }
  }));
  return {
    key,
    root: "worldbuilding",
    worldbuildingFormat: "list",
    title: key,
    breadcrumbs: [key],
    files,
    preferredRole: "overview",
    worldbuildingItems: files.slice(1).map(({ file }, index) => ({
      id: `${key}_${index}`,
      title: `${key} ${index}`,
      order: index + 1,
      file
    }))
  };
}

async function flush() {
  for (let index = 0; index < 16; index += 1) {
    await nextTick();
    await Promise.resolve();
  }
}

function setupEditor(initial = selection("rules")) {
  const props = reactive({
    bookId: "longbook_test",
    selection: initial,
    autoSaveEnabled: false,
    locked: false
  });
  const activeFileId = ref(initial.files[0]!.file.id);
  const documentStates = ref<Record<string, LongDocumentState>>({});
  const pending: Array<{
    input: LongReadDocumentInput;
    resolve: (result: LongReadDocumentResult) => void;
    reject: (error: Error) => void;
  }> = [];
  const readDocument = vi.fn(
    (input: LongReadDocumentInput) =>
      new Promise<LongReadDocumentResult>((resolve, reject) =>
        pending.push({ input, resolve, reject })
      )
  );
  vi.stubGlobal("window", { maomaoxiezuo: { long: { readDocument } } });
  let session!: ReturnType<typeof useLongEditorDocumentSession>;
  const app = renderer.createApp(
    defineComponent({
      setup() {
        session = useLongEditorDocumentSession({
          props,
          emit: () => {},
          documentStates,
          volumeOutlineDrafts: ref({}),
          plotPointSummaryDrafts: ref({}),
          currentSelectionFile: computed(() =>
            props.selection.files.find(
              ({ file }) => file.id === activeFileId.value
            )
          ),
          currentReadOnly: computed(() => false),
          currentDirty: computed(() => false),
          currentIsStructuredText: computed(() => false),
          currentIsWorldbuildingList: computed(
            () => props.selection.worldbuildingFormat === "list"
          ),
          viewMode: ref("edit"),
          editorInput: ref(null),
          activeWorldbuildingItemId: ref(null),
          activeBookLineVolumeId: ref(null),
          activeBookLineContentTab: ref("outline"),
          activePlotPointTab: ref("summary"),
          activeStoryPlotId: ref(null),
          saveVolumeOutline: async () => true,
          savePlotPointContent: async () => true,
          readRecoveryRecord: () => null,
          clearRecoveryRecordForKey: () => {},
          persistRecoveryForKey: () => {}
        });
        return () => null;
      }
    })
  );
  app.mount({});
  apps.push(app);

  function finish(fileId: string) {
    const index = pending.findIndex((entry) => entry.input.fileId === fileId);
    const job = pending.splice(index, 1)[0]!;
    expect(job).toBeDefined();
    job.resolve({
      bookId: job.input.bookId,
      file: {
        id: job.input.fileId,
        path: `long/worldbuilding/${fileId}.md`,
        updatedAt: "2026-01-01T00:00:00.000Z"
      },
      content: fileId,
      offset: 0,
      totalCharacters: fileId.length,
      nextOffset: null
    });
  }
  return {
    app,
    props,
    activeFileId,
    documentStates,
    session,
    readDocument,
    pending,
    finish
  };
}

describe("long editor document loading", () => {
  it("loads visible content first and bounds speculative reads for a large list", async () => {
    const editor = setupEditor();
    await flush();
    expect(
      editor.readDocument.mock.calls.map(([input]) => input.fileId)
    ).toEqual(["file_rules_0"]);
    editor.finish("file_rules_0");
    await flush();
    expect(editor.pending.map(({ input }) => input.fileId)).toEqual([
      "file_rules_1",
      "file_rules_2"
    ]);
    expect(
      editor.documentStates.value[editor.session.stateKey("file_rules_0")]
        ?.loaded
    ).toBe(true);
  });

  it("prioritizes a clicked late item while two prefetches are in flight", async () => {
    const editor = setupEditor();
    await flush();
    editor.finish("file_rules_0");
    await flush();
    editor.activeFileId.value = "file_rules_40" as LongFileId;
    await flush();
    expect(editor.pending.map(({ input }) => input.fileId)).toEqual([
      "file_rules_1",
      "file_rules_2",
      "file_rules_40"
    ]);
    editor.finish("file_rules_1");
    await flush();
    expect(
      editor.readDocument.mock.calls.map(([input]) => input.fileId)
    ).not.toContain("file_rules_3");
    editor.finish("file_rules_40");
    await flush();
    expect(editor.session.currentState.value?.content).toBe("file_rules_40");
    expect(editor.session.isDocumentSwitchPending.value).toBe(false);
  });

  it("drops unissued reads across rapid category changes without multiplying concurrency", async () => {
    const editor = setupEditor();
    await flush();
    editor.finish("file_rules_0");
    await flush();
    editor.props.selection = selection("history");
    editor.activeFileId.value = "file_history_0" as LongFileId;
    await flush();
    editor.props.selection = selection("terms", 98);
    editor.activeFileId.value = "file_terms_0" as LongFileId;
    await flush();
    expect(editor.pending).toHaveLength(3);
    editor.finish("file_history_0");
    await flush();
    expect(editor.pending.map(({ input }) => input.fileId)).toEqual([
      "file_rules_1",
      "file_rules_2",
      "file_terms_0"
    ]);
    editor.finish("file_terms_0");
    editor.finish("file_rules_1");
    editor.finish("file_rules_2");
    await flush();
    const issued = editor.readDocument.mock.calls.map(
      ([input]) => input.fileId
    );
    expect(issued).not.toContain("file_rules_3");
    expect(issued).not.toContain("file_history_1");
    expect(editor.pending).toHaveLength(2);
    expect(editor.session.currentState.value?.content).toBe("file_terms_0");
  });

  it("puts the latest click ahead of older queued foreground reads", async () => {
    const editor = setupEditor();
    await flush();
    editor.finish("file_rules_0");
    await flush();
    for (const index of [40, 41, 42]) {
      editor.activeFileId.value = `file_rules_${index}` as LongFileId;
      await flush();
    }
    expect(editor.pending.map(({ input }) => input.fileId)).toEqual([
      "file_rules_1",
      "file_rules_2",
      "file_rules_40"
    ]);
    editor.finish("file_rules_40");
    await flush();
    expect(editor.pending.map(({ input }) => input.fileId)).toEqual([
      "file_rules_1",
      "file_rules_2",
      "file_rules_42"
    ]);
    expect(
      editor.readDocument.mock.calls.map(([input]) => input.fileId)
    ).not.toContain("file_rules_41");
  });

  it("shares an in-flight item read with foreground demand and disposes queued work", async () => {
    const editor = setupEditor();
    await flush();
    editor.finish("file_rules_0");
    await flush();
    editor.activeFileId.value = "file_rules_1" as LongFileId;
    await flush();
    expect(
      editor.readDocument.mock.calls.filter(
        ([input]) => input.fileId === "file_rules_1"
      )
    ).toHaveLength(1);
    editor.finish("file_rules_1");
    await flush();
    expect(editor.session.currentState.value?.content).toBe("file_rules_1");
    const count = editor.readDocument.mock.calls.length;
    editor.app.unmount();
    apps.pop();
    editor.pending.slice().forEach(({ input }) => editor.finish(input.fileId));
    await flush();
    expect(editor.readDocument).toHaveBeenCalledTimes(count);
  });
});

describe("long proposal readback", () => {
  async function check(
    editor: ReturnType<typeof setupEditor>,
    expected: string,
    actual: string,
    bookId = editor.props.bookId
  ) {
    const { verifyLongProposalDocuments } =
      await import("./proposal-coordinator/refresh-saved-long-proposal");
    const file = editor.props.selection.files[0]!.file;
    const updateEditProposal = vi.fn();
    const warning = vi.fn();
    const readDocument = vi.fn(async () => ({
      bookId,
      file,
      content: actual,
      totalCharacters: actual.length,
      offset: 0,
      nextOffset: null
    }));
    const verified = await verifyLongProposalDocuments(
      { readDocument },
      bookId,
      {
        documentWrites: [
          {
            fileId: file.id,
            mode: "replace",
            content: expected,
            updatedAt: file.updatedAt,
            proposalId: "proposal_one",
            reason: "test"
          }
        ]
      },
      { updateEditProposal },
      { runId: "run", proposalId: "proposal_one" },
      warning
    );
    return { verified, updateEditProposal, warning };
  }
  it.each(["card", "body"] as const)(
    "shows verified %s even if an older empty read finishes later",
    async (role) => {
      const target = selection("chapter", 0);
      target.files[0]!.role = role;
      const editor = setupEditor(target);
      await flush();
      const content = "已保存的内容";
      expect((await check(editor, content, content)).verified).toBe(true);
      const job = editor.pending[0]!;
      job.resolve({
        bookId: editor.props.bookId,
        file: target.files[0]!.file,
        content: "",
        totalCharacters: 0,
        offset: 0,
        nextOffset: null
      });
      await flush();
      expect(editor.session.displayDocumentState.value).toMatchObject({
        loaded: true,
        content,
        savedContent: content
      });
    }
  );
  it("does not report saved when Core returns an empty document", async () => {
    const editor = setupEditor(selection("chapter", 0));
    await flush();
    const result = await check(editor, "章卡", "");
    expect(result.verified).toBe(false);
    expect(result.updateEditProposal).toHaveBeenCalledWith(
      "run",
      "proposal_one",
      expect.objectContaining({ status: "conflict" })
    );
    expect(result.warning).toHaveBeenCalledOnce();
    expect(editor.session.currentState.value?.content).toBe("");
  });
  it("keeps other books and unsaved author text isolated", async () => {
    const editor = setupEditor(selection("chapter", 0));
    await flush();
    editor.finish(editor.activeFileId.value);
    await flush();
    await check(editor, "其他书", "其他书", "longbook_other");
    expect(editor.session.currentState.value?.content).toBe(
      editor.activeFileId.value
    );
    editor.session.currentState.value!.content = "作者手改";
    await check(editor, "已保存", "已保存");
    expect(editor.session.currentState.value?.content).toBe("作者手改");
  });
});

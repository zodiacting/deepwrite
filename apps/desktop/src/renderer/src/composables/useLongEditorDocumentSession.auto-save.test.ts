import {
  computed,
  createRenderer,
  defineComponent,
  nextTick,
  reactive,
  ref
} from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LongFileId } from "@maomaoxiezuo/contracts";
import {
  useLongEditorDocumentSession,
  type LongDocumentState
} from "./useLongEditorDocumentSession";
import type {
  LongWorkspaceSelection,
  LongWorkspaceSelectionFile
} from "../types/longWorkspace";
import shellSource from "../WorkspaceShell.vue?raw";
import moduleSource from "../components/LongWorkspaceModule.vue?raw";
import editorSource from "../components/LongWorkspaceEditor.vue?raw";
import { useEditorComposition } from "./useEditorComposition";
import { useLongEditorRecovery } from "./useLongEditorRecovery";
import { useLongEditorHistory } from "./useLongEditorHistory";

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

function setupEditor(
  editorInput: HTMLTextAreaElement | null = null,
  storage?: Storage
) {
  const file = {
    id: "file-1" as LongFileId,
    path: "draft/chapter.md",
    updatedAt: "2026-01-01T00:00:00.000Z"
  };
  const key = `book-1\u0000${file.id}`;
  const props = reactive({
    bookId: "book-1",
    selection: null as LongWorkspaceSelection | null,
    autoSaveEnabled: false,
    locked: false
  });
  const documentStates = ref<Record<string, LongDocumentState>>({
    [key]: {
      bookId: props.bookId,
      file,
      content: "初稿",
      savedContent: "初稿",
      loading: false,
      saving: false,
      loaded: true,
      loadError: null
    }
  });
  const writeDocument = vi.fn(async () => ({ file }));
  const selectedFile = ref<LongWorkspaceSelectionFile>();
  const readDocument = vi.fn(async () => ({
    file: selectedFile.value!.file,
    content: "初稿",
    offset: 0,
    totalCharacters: 2,
    nextOffset: null
  }));
  const composition = useEditorComposition();
  let recovery!: ReturnType<typeof useLongEditorRecovery>;
  let history!: ReturnType<typeof useLongEditorHistory>;
  vi.stubGlobal("window", {
    localStorage: storage,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    maomaoxiezuo: { long: { writeDocument, readDocument } }
  });
  const app = renderer.createApp(
    defineComponent({
      setup() {
        recovery = useLongEditorRecovery({
          documentStates,
          hasUnsavedChanges: computed(() => false)
        });
        useLongEditorDocumentSession({
          props,
          emit: () => {},
          documentStates,
          volumeOutlineDrafts: ref({}),
          plotPointSummaryDrafts: ref({}),
          currentSelectionFile: computed(() => selectedFile.value),
          currentReadOnly: computed(() => false),
          currentDirty: computed(() => false),
          currentIsStructuredText: computed(() => false),
          currentIsWorldbuildingList: computed(() => false),
          viewMode: ref("edit"),
          editorInput: ref(editorInput),
          isComposing: composition.isComposing,
          activeWorldbuildingItemId: ref(null),
          activeBookLineVolumeId: ref(null),
          activeBookLineContentTab: ref("outline"),
          activePlotPointTab: ref("summary"),
          activeStoryPlotId: ref(null),
          saveVolumeOutline: async () => true,
          savePlotPointContent: async () => true,
          ...recovery
        });
        history = useLongEditorHistory({
          documentStates,
          currentState: computed(() => documentStates.value[key]),
          currentSelectionFile: computed(() => ({
            file,
            role: "body" as const,
            label: "测试正文",
            readOnly: false
          })),
          currentVisibleContent: computed(
            () => documentStates.value[key]!.content
          ),
          currentReadOnly: computed(() => false),
          isDocumentContentBusy: computed(() => false),
          isDocumentSwitchPending: computed(() => false),
          canUseTextTools: computed(() => true),
          viewMode: ref("edit"),
          editorInput: ref(null),
          composition,
          characterCount: ref(2),
          stateKey: () => key,
          updateVisibleContent: (content) => {
            documentStates.value[key]!.content = content;
          },
          scrollEditorToRange: () => {},
          clearRecoveryRecordForKey: recovery.clearRecoveryRecordForKey,
          scheduleRecoveryWrite: recovery.scheduleRecoveryWrite
        });
        return () => null;
      }
    })
  );
  app.mount({});
  return {
    app,
    recovery,
    props,
    documentStates,
    file,
    key,
    writeDocument,
    readDocument,
    selectedFile,
    composition,
    history
  };
}

function fakeTextarea(caret: number) {
  const input = {
    scrollTop: 0,
    selectionStart: caret,
    selectionEnd: caret,
    selectionDirection: "none" as const,
    ownerDocument: { activeElement: null as unknown },
    focus: vi.fn(),
    setSelectionRange: vi.fn((start: number, end: number) => {
      input.selectionStart = start;
      input.selectionEnd = end;
    })
  };
  input.ownerDocument.activeElement = input;
  return input;
}

async function autoSaveWithCaret(
  editor: ReturnType<typeof setupEditor>,
  input: ReturnType<typeof fakeTextarea>,
  savedFile: typeof editor.file
): Promise<void> {
  editor.selectedFile.value = {
    file: editor.file,
    role: "body",
    label: "正文",
    readOnly: false
  };
  await nextTick();
  editor.writeDocument.mockResolvedValueOnce({ file: savedFile });
  editor.props.autoSaveEnabled = true;
  editor.documentStates.value[editor.key]!.content = "初稿续写";
  input.selectionStart = input.selectionEnd = 4;
  await nextTick();
  await vi.advanceTimersByTimeAsync(800);
  expect(editor.writeDocument).toHaveBeenCalledOnce();
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("long editor auto-save", () => {
  it.each(["quota", "oversized", "second window"])(
    "keeps the latest recoverable text on %s",
    async (scenario) => {
      vi.useFakeTimers();
      const data = new Map<string, string>();
      let full = false;
      const storage = {
        getItem: (k: string) => data.get(k) ?? null,
        removeItem: (k: string) => data.delete(k),
        setItem: (k: string, v: string) => {
          if (full) throw Error("quota");
          data.set(k, v);
        }
      } as unknown as Storage;
      const editor = setupEditor(null, storage);
      const { key, history, recovery, file } = editor;
      const slot = recovery.recoveryStorageKey("book-1", file.id);
      history.updateCurrentContent("第一份未存稿");
      recovery.persistRecoveryForKey(key);
      const original = data.get(slot)!;
      expect(JSON.parse(original).content).toBe("第一份未存稿");
      if (scenario === "second window") {
        data.set(
          slot,
          JSON.stringify({
            ...JSON.parse(original),
            content: "另一个窗口的未存稿"
          })
        );
        expect(recovery.readRecoveryRecord("book-1", file.id)?.content).toBe(
          "另一个窗口的未存稿"
        );
      }
      const expected = data.get(slot);
      full = scenario === "quota";
      history.updateCurrentContent(
        scenario === "oversized" ? "字".repeat(4 * 1024 * 1024) : "正在续写"
      );
      await vi.advanceTimersByTimeAsync(400);
      expect(data.get(slot)).toBe(expected);
      if (scenario === "second window") {
        history.updateCurrentContent("初稿");
        expect(data.get(slot)).toBe(expected);
      }
      editor.app.unmount();
      expect(data.get(slot)).toBe(expected);
    }
  );

  it.each(["相同底稿", "另存新版", "空间不足"])(
    "guards recovery on reload: %s",
    async (scenario) => {
      vi.useFakeTimers();
      const data = new Map<string, string>();
      const store = {
        getItem: (k: string) => data.get(k) ?? null,
        removeItem: (k: string) => data.delete(k),
        setItem: (k: string, v: string) => {
          if (scenario === "空间不足" && k.endsWith(":alternatives"))
            throw Error("quota");
          data.set(k, v);
        }
      } as unknown as Storage;
      const first = setupEditor(null, store);
      const slot = first.recovery.recoveryStorageKey(
        first.props.bookId,
        first.file.id
      );
      first.history.updateCurrentContent("未存稿 B");
      first.app.unmount();
      expect(data.get(slot)).toContain("未存稿 B");
      async function reopen(content: string) {
        const editor = setupEditor(null, store);
        editor.documentStates.value = {};
        editor.props.autoSaveEnabled = true;
        editor.readDocument.mockResolvedValueOnce({
          file: editor.file,
          content,
          offset: 0,
          totalCharacters: content.length,
          nextOffset: null
        });
        editor.selectedFile.value = {
          file: editor.file,
          role: "body",
          label: "第68章"
        };
        await nextTick();
        await vi.advanceTimersByTimeAsync(1200);
        return editor;
      }
      const same = scenario === "相同底稿";
      const second = await reopen(same ? "初稿" : "另存 C");
      expect(second.documentStates.value[second.key]?.content).toBe(
        same ? "未存稿 B" : "另存 C"
      );
      if (same) {
        expect(second.writeDocument).toHaveBeenCalledWith(
          expect.objectContaining({
            content: "未存稿 B",
            expectedUpdatedAt: second.file.updatedAt
          })
        );
        expect(data.size).toBe(0);
        second.app.unmount();
        return;
      }
      expect(second.writeDocument).not.toHaveBeenCalled();
      expect(second.recovery.alternatives.copies.get(slot)?.[0]?.content).toBe(
        "未存稿 B"
      );
      second.history.updateCurrentContent("手改 D");
      await nextTick();
      await vi.advanceTimersByTimeAsync(1200);
      expect(second.writeDocument).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ content: "手改 D" })
      );
      second.app.unmount();
      const third = await reopen("手改 D");
      expect(third.writeDocument).not.toHaveBeenCalled();
      expect(third.recovery.alternatives.copies.get(slot)?.[0]?.content).toBe(
        "未存稿 B"
      );
      third.app.unmount();
    }
  );
  it("defers same-file reloads that would make an active IME candidate read-only", async () => {
    const editor = setupEditor();
    editor.selectedFile.value = {
      file: editor.file,
      role: "body",
      label: "测试正文",
      readOnly: false
    };
    await nextTick();
    editor.composition.start();
    editor.selectedFile.value = {
      ...editor.selectedFile.value!,
      file: { ...editor.file, updatedAt: "2026-01-01T00:00:01.000Z" }
    };
    await nextTick();
    expect(editor.readDocument).not.toHaveBeenCalled();
    expect(editor.documentStates.value[editor.key]!.loading).toBe(false);
    expect(editor.documentStates.value[editor.key]!.loaded).toBe(true);

    editor.composition.finish(() => {});
    await vi.waitFor(() => expect(editor.readDocument).toHaveBeenCalledOnce());
    editor.app.unmount();
  });

  it("preserves committed text when a deferred reload encounters the new dirty draft", async () => {
    const editor = setupEditor();
    editor.selectedFile.value = {
      file: editor.file,
      role: "body",
      label: "测试正文",
      readOnly: false
    };
    await nextTick();
    editor.composition.start();
    editor.selectedFile.value = {
      ...editor.selectedFile.value!,
      file: { ...editor.file, updatedAt: "2026-01-01T00:00:01.000Z" }
    };
    await nextTick();
    editor.composition.finish(() => {
      editor.documentStates.value[editor.key]!.content = "初稿你好";
    });
    await nextTick();
    await nextTick();
    expect(editor.readDocument).not.toHaveBeenCalled();
    expect(editor.documentStates.value[editor.key]!.content).toBe("初稿你好");
    editor.app.unmount();
  });

  it("keeps composition candidates out of saves and commits one undoable change", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("InputEvent", class {});
    const editor = setupEditor();
    editor.props.autoSaveEnabled = true;
    const input = { value: "初稿", selectionStart: 2, selectionEnd: 2 };
    const event = {
      currentTarget: input,
      timeStamp: 0
    } as unknown as CompositionEvent;
    editor.history.handleEditorCompositionStart(event);
    input.value = "初稿ni";
    input.selectionStart = input.selectionEnd = 4;
    const composingInput = {
      currentTarget: input,
      inputType: "insertCompositionText",
      isComposing: true,
      timeStamp: 1
    };
    editor.history.handleEditorBeforeInput(
      composingInput as unknown as InputEvent
    );
    editor.history.handleEditorInput(composingInput as unknown as Event);
    await nextTick();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(editor.writeDocument).not.toHaveBeenCalled();
    expect(editor.documentStates.value[editor.key]!.content).toBe("初稿");

    input.value = "初稿你好";
    editor.history.handleEditorCompositionEnd(event);
    await nextTick();
    await vi.advanceTimersByTimeAsync(800);
    expect(editor.writeDocument).toHaveBeenCalledExactlyOnceWith({
      bookId: "book-1",
      fileId: "file-1",
      expectedUpdatedAt: editor.file.updatedAt,
      content: "初稿你好"
    });
    expect(editor.history.textHistory.undo("初稿你好")?.content).toBe("初稿");
    editor.app.unmount();
  });

  it("cancels an older timer as soon as composition starts", async () => {
    vi.useFakeTimers();
    const editor = setupEditor();
    editor.props.autoSaveEnabled = true;
    editor.documentStates.value[editor.key]!.content = "第一稿";
    await nextTick();
    await vi.advanceTimersByTimeAsync(700);
    editor.composition.start();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(editor.writeDocument).not.toHaveBeenCalled();
    editor.composition.finish(() => {
      editor.documentStates.value[editor.key]!.content = "第一稿你";
    });
    await nextTick();
    await vi.advanceTimersByTimeAsync(800);
    expect(editor.writeDocument).toHaveBeenCalledExactlyOnceWith({
      bookId: "book-1",
      fileId: "file-1",
      expectedUpdatedAt: editor.file.updatedAt,
      content: "第一稿你"
    });
    editor.app.unmount();
  });

  it("passes the general setting through to the editor and footer", () => {
    expect(shellSource).toContain(':auto-save-enabled="editorAutoSaveEnabled"');
    expect(moduleSource).toContain(':auto-save-enabled="autoSaveEnabled"');
    expect(editorSource).toContain(
      ':auto-save-enabled="autoSaveEnabled || currentIsForeshadowingView"'
    );
  });

  it("follows the setting and saves the latest draft after typing stops", async () => {
    vi.useFakeTimers();
    const editor = setupEditor();
    editor.documentStates.value[editor.key]!.content = "第一稿";
    await nextTick();
    await vi.advanceTimersByTimeAsync(900);
    expect(editor.writeDocument).not.toHaveBeenCalled();

    editor.props.autoSaveEnabled = true;
    await nextTick();
    await vi.advanceTimersByTimeAsync(500);
    editor.documentStates.value[editor.key]!.content = "第二稿";
    await nextTick();
    await vi.advanceTimersByTimeAsync(500);
    expect(editor.writeDocument).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(300);
    expect(editor.writeDocument).toHaveBeenCalledExactlyOnceWith({
      bookId: "book-1",
      fileId: "file-1",
      expectedUpdatedAt: editor.file.updatedAt,
      content: "第二稿"
    });
    expect(editor.documentStates.value[editor.key]!.savedContent).toBe(
      "第二稿"
    );

    editor.documentStates.value[editor.key]!.content = "第三稿";
    await nextTick();
    editor.props.autoSaveEnabled = false;
    await nextTick();
    await vi.advanceTimersByTimeAsync(900);
    expect(editor.writeDocument).toHaveBeenCalledTimes(1);
    editor.app.unmount();
  });

  it("keeps the caret where typing continued after an auto-save when the refresh skips the reload", async () => {
    vi.useFakeTimers();
    const input = fakeTextarea(2);
    const editor = setupEditor(input as unknown as HTMLTextAreaElement);
    const savedFile = { ...editor.file, updatedAt: "2026-01-01T00:00:05.000Z" };
    await autoSaveWithCaret(editor, input, savedFile);

    // The editor stays writable while the passive post-save refresh runs.
    editor.documentStates.value[editor.key]!.content = "初稿续写更多";
    input.selectionStart = input.selectionEnd = 6;
    editor.selectedFile.value = {
      ...editor.selectedFile.value!,
      file: savedFile
    };
    await vi.advanceTimersByTimeAsync(0);
    await nextTick();

    expect(editor.readDocument).not.toHaveBeenCalled();
    expect(input.setSelectionRange).not.toHaveBeenCalled();
    expect([input.selectionStart, input.selectionEnd]).toEqual([6, 6]);
    editor.app.unmount();
  });

  it("restores the save-time caret when the refresh does reload the document", async () => {
    vi.useFakeTimers();
    const input = fakeTextarea(2);
    const editor = setupEditor(input as unknown as HTMLTextAreaElement);
    const savedFile = { ...editor.file, updatedAt: "2026-01-01T00:00:05.000Z" };
    await autoSaveWithCaret(editor, input, savedFile);

    const externalFile = {
      ...editor.file,
      updatedAt: "2026-01-01T00:00:09.000Z"
    };
    editor.readDocument.mockImplementationOnce(async () => {
      input.selectionStart = input.selectionEnd = 0;
      return {
        file: externalFile,
        content: "初稿续写",
        offset: 0,
        totalCharacters: 4,
        nextOffset: null
      };
    });
    editor.selectedFile.value = {
      ...editor.selectedFile.value!,
      file: externalFile
    };
    await vi.advanceTimersByTimeAsync(0);
    await nextTick();

    expect(editor.readDocument).toHaveBeenCalledOnce();
    expect(input.setSelectionRange).toHaveBeenCalledWith(4, 4, "none");
    editor.app.unmount();
  });

  it("saves edits made while an earlier write is still in progress", async () => {
    vi.useFakeTimers();
    const editor = setupEditor();
    let finishFirstWrite:
      ((result: { file: typeof editor.file }) => void) | null = null;
    editor.writeDocument.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishFirstWrite = resolve;
        })
    );
    editor.props.autoSaveEnabled = true;
    editor.documentStates.value[editor.key]!.content = "第一稿";
    await nextTick();
    await vi.advanceTimersByTimeAsync(800);
    expect(editor.writeDocument).toHaveBeenCalledTimes(1);

    editor.documentStates.value[editor.key]!.content = "第二稿";
    await nextTick();
    await vi.advanceTimersByTimeAsync(800);
    expect(editor.writeDocument).toHaveBeenCalledTimes(1);
    expect(finishFirstWrite).not.toBeNull();
    finishFirstWrite!({ file: editor.file });
    await vi.advanceTimersByTimeAsync(0);
    expect(editor.writeDocument).toHaveBeenCalledTimes(2);
    expect(editor.writeDocument).toHaveBeenLastCalledWith({
      bookId: "book-1",
      fileId: "file-1",
      expectedUpdatedAt: editor.file.updatedAt,
      content: "第二稿"
    });
    expect(editor.documentStates.value[editor.key]!.savedContent).toBe(
      "第二稿"
    );
    editor.app.unmount();
  });
});

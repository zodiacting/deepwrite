import {
  selectCloudSkills,
  updateCloudSkillCatalog
} from "../stores/cloudSkillSelection";
import {
  DEFAULT_SHORT_WORKSPACE_AGENT_SETTINGS,
  CatalogSnapshotSchema,
  type CatalogIndexSnapshot,
  type LibraryAgentSettings,
  type WorkspaceAgentSettings
} from "@maomaoxiezuo/contracts";
import { computed, ref, shallowRef } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentConversationController } from "./useAgentConversation";
import {
  useShortConversationCoordinator,
  type ShortConversationCoordinatorOptions
} from "./useShortConversationCoordinator";
import type { ChatMessage } from "../types/conversation";
import type { WorkspaceDocument } from "../types/workspace";

const cloudCatalogDefaults = {
  slug: "",
  summary: "",
  tags: [],
  status: "published" as const,
  defaultChannel: "stable" as const,
  latestByChannel: {}
};

function deferred<Value>() {
  let resolve!: (value: Value) => void;
  const promise = new Promise<Value>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function workspaceDocument(
  patch: Partial<WorkspaceDocument> = {}
): WorkspaceDocument {
  return {
    id: "document-one",
    domain: "creation",
    title: "正文",
    eyebrow: "短篇",
    path: ["作品", "正文"],
    content: "正文内容",
    workspaceType: "short",
    workspaceId: "book-one",
    workspaceTitle: "作品",
    stageId: "draft",
    shortAgentId: "short",
    ...patch
  };
}

function controllerFixture() {
  const sessionId = ref("session-one");
  const draft = ref("请继续写");
  const isBusy = ref(false);
  const canRewriteHistory = ref(true);
  const messages = ref<ChatMessage[]>([
    {
      id: "user-history-one",
      role: "user",
      content: "历史问题",
      createdAt: "2026-08-25T08:00:00.000Z",
      status: "completed"
    }
  ]);
  const conversationError = ref<string | null>(null);
  const webSearchEnabled = ref(false);
  const sendMessage = vi.fn(async () => undefined);
  const resendMessage = vi.fn(async (request: { messageId: string }) => {
    const index = messages.value.findIndex(
      (message) => message.id === request.messageId
    );
    if (index < 0) return false;
    messages.value.splice(index);
    return true;
  });
  const newConversation = vi.fn(() => {
    sessionId.value = "session-new";
    draft.value = "";
  });
  const selectConversation = vi.fn((nextSessionId: string) => {
    if (isBusy.value) return false;
    sessionId.value = nextSessionId;
    return true;
  });
  const stopGeneration = vi.fn(async () => true);
  const controller = {
    conversationRole: ref("auto"),
    history: ref([]),
    sessionId,
    draft,
    messages,
    isBusy,
    canRewriteHistory,
    conversationError,
    webSearchEnabled,
    sendMessage,
    resendMessage,
    newConversation,
    selectConversation,
    stopGeneration,
    useSuggestion: vi.fn((value: string) => {
      draft.value = value;
    }),
    selectModel: vi.fn(),
    selectThinkingLevel: vi.fn(),
    selectWebSearchEnabled: vi.fn((enabled: boolean) => {
      webSearchEnabled.value = enabled;
    }),
    selectTemperature: vi.fn(),
    selectApprovalMode: vi.fn(),
    followUps: {
      dispatching: computed(() => false),
      setDispatcher: vi.fn()
    }
  } as unknown as AgentConversationController;
  return {
    controller,
    conversationError,
    canRewriteHistory,
    draft,
    isBusy,
    newConversation,
    messages,
    resendMessage,
    selectConversation,
    sendMessage,
    sessionId,
    stopGeneration
  };
}

function createHarness(
  overrides: Partial<ShortConversationCoordinatorOptions> = {}
) {
  const conversation = controllerFixture();
  const roleConversations = new Map<
    "planning" | "drafting" | "review",
    ReturnType<typeof controllerFixture>
  >();
  roleConversations.set("planning", conversation);
  conversation.controller.conversationRole.value = "planning";
  function conversationForScope(scope?: string) {
    const role = scope?.split(":").at(-1);
    if (role !== "planning" && role !== "drafting" && role !== "review")
      return conversation.controller;
    let roleConversation = roleConversations.get(role);
    if (!roleConversation) {
      roleConversation = controllerFixture();
      roleConversation.controller.conversationRole.value = role;
      roleConversation.sessionId.value = `session-${role}`;
      roleConversation.draft.value = "";
      roleConversation.messages.value = [];
      roleConversations.set(role, roleConversation);
    }
    return roleConversation.controller;
  }
  const selectedResourceId = ref("document-one");
  const activeCreationResourceId = ref("document-one");
  const activeDocument = shallowRef(workspaceDocument());
  const activeAgentDocument = computed(() => activeDocument.value);
  const activePromptDocument = computed(() => activeDocument.value);
  const liveWorkspaceDocuments = computed(() => [activeDocument.value]);
  const catalogDocuments = shallowRef([workspaceDocument()]);
  const ensureDocumentsLoaded = vi.fn(async () => true);
  const hydratedCatalogSnapshot = vi.fn(() => null);
  const notifications = {
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn()
  };
  const schedule = vi.fn();
  const showConversation = vi.fn();
  const clearEditorSelectionReferences = vi.fn();
  const options: ShortConversationCoordinatorOptions = {
    runtime: {
      conversationForKey: vi.fn((_key, scope) => conversationForScope(scope)),
      synchronizeSessionModelSelection: vi.fn(),
      synchronizeRunPreferences: vi.fn()
    },
    resource: {
      selectedResourceId,
      activeCreationResourceId,
      activeAgentDocument,
      activePromptDocument,
      liveWorkspaceDocuments,
      pendingEditorReferences: ref([]),
      leftCollapsed: ref(false),
      rightCollapsed: ref(false),
      clearEditorSelectionReferences,
      contextDocuments: vi.fn(() => catalogDocuments.value),
      ensureDocumentsLoaded,
      hydratedCatalogSnapshot
    },
    catalog: {
      snapshot: shallowRef<CatalogIndexSnapshot | null>(null),
      findBook: vi.fn(() => undefined)
    },
    profiles: {
      workspaceAgents: shallowRef([] as WorkspaceAgentSettings[]),
      libraryAgents: shallowRef({
        agents: []
      } as unknown as LibraryAgentSettings)
    },
    edits: {
      acceptingDocumentIds: ref(new Set<string>()),
      acceptingWorkspaceIds: ref(new Set<string>()),
      hasQueued: vi.fn(() => false),
      schedule,
      resumeRecovered: vi.fn()
    },
    settings: {
      permissionMode: () => "request-approval",
      updatePermissionMode: vi.fn()
    },
    runtimeAvailable: () => true,
    showConversation,
    notifications,
    ...overrides
  };
  const coordinator = useShortConversationCoordinator(options);
  return {
    activeCreationResourceId,
    activeDocument,
    clearEditorSelectionReferences,
    conversation,
    roleConversations,
    conversationForScope,
    coordinator,
    ensureDocumentsLoaded,
    hydratedCatalogSnapshot,
    notifications,
    options,
    schedule,
    selectedResourceId,
    showConversation
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  selectCloudSkills("session-one", []);
  updateCloudSkillCatalog([]);
});

describe("useShortConversationCoordinator", () => {
  it.each(["short", "script"] as const)(
    "uses a separate %s planning session and never sends a workflow draft",
    async (workspaceType) => {
      const h = createHarness();
      h.activeDocument.value = workspaceDocument({ workspaceType });
      const scope = vi.fn(() => true);
      const controller = h.coordinator.activeConversation.value;
      controller.draft.value = "";
      await h.coordinator.prepareWorkflowPrompt({
        prompt: "续写大纲",
        role: "planning",
        prepareScope: scope
      });
      expect(controller.conversationRole.value).toBe("planning");
      expect(controller.draft.value).toBe("续写大纲");
      expect(scope).toHaveBeenCalledOnce();
      await h.coordinator.prepareWorkflowPrompt({
        prompt: "另一个请求",
        role: "planning",
        prepareScope: scope
      });
      expect(scope).toHaveBeenCalledOnce();
      expect(controller.draft.value).toBe("续写大纲");
      expect(h.notifications.info).toHaveBeenCalled();
      expect(controller.sendMessage).not.toHaveBeenCalled();
      await h.coordinator.dispose();
    }
  );

  it("restores an existing role without overwriting its draft or taking a stale scope", async () => {
    const h = createHarness();
    const controller = h.conversationForScope("book:book-one:drafting");
    controller.sessionId.value = "known";
    controller.draft.value = "作者的正文";
    const scope = vi.fn(() => true);
    await h.coordinator.prepareWorkflowPrompt({
      prompt: "别合并我",
      role: "drafting",
      prepareScope: scope,
      appendToActiveDraft: true
    });
    expect(h.coordinator.activeConversation.value).toBe(controller);
    expect(controller.draft.value).toBe("作者的正文");
    expect(scope).not.toHaveBeenCalled();
    expect(controller.newConversation).not.toHaveBeenCalled();
    controller.draft.value = "";
    await h.coordinator.prepareWorkflowPrompt({
      prompt: "过时请求",
      role: "drafting",
      prepareScope: () => false
    });
    expect(controller.draft.value).toBe("");
    await h.coordinator.dispose();
  });

  it("switches independent roles while busy and keeps tabs unavailable outside writing books", async () => {
    const h = createHarness();
    const controller = h.coordinator.activeConversation.value;
    h.conversation.isBusy.value = true;
    expect(await h.coordinator.openRoleConversation("drafting")).toBe(true);
    expect(h.coordinator.activeConversation.value).not.toBe(controller);
    h.activeDocument.value = workspaceDocument({ domain: "material" });
    expect(await h.coordinator.openRoleConversation("planning")).toBe(false);
    await h.coordinator.dispose();
  });

  it("does not carry quoted manuscript text into another book or chat; restores on return", async () => {
    const h = createHarness();
    const refs = h.options.resource.pendingEditorReferences;
    refs.value = [
      {
        id: "q",
        resourceId: "one",
        documentId: "file",
        documentTitle: "A",
        documentPath: [],
        text: "甲的私稿",
        start: 0,
        end: 4,
        startLine: 1,
        endLine: 1,
        label: "A"
      }
    ];
    h.activeDocument.value = workspaceDocument({
      workspaceType: "script",
      workspaceId: "book-two"
    });
    expect(refs.value).toEqual([]);
    h.activeDocument.value = workspaceDocument();
    expect(refs.value[0]?.text).toBe("甲的私稿");
    h.conversation.sessionId.value = "session-two";
    expect(refs.value).toEqual([]);
    h.conversation.sessionId.value = "session-one";
    expect(refs.value[0]?.text).toBe("甲的私稿");
    await h.coordinator.dispose();
  });
  it.each(["short", "script", "material", "skill"] as const)(
    "lists the four selected cloud skills in %s and reacts to deselection and session changes",
    (kind) => {
      const test = createHarness();
      const document = workspaceDocument(
        kind === "short" || kind === "script"
          ? { workspaceType: kind }
          : { domain: kind }
      );
      if (kind === "material" || kind === "skill") {
        delete document.workspaceType;
        delete document.workspaceId;
        delete document.stageId;
        delete document.shortAgentId;
      }
      test.activeDocument.value = document;
      const items = Array.from({ length: 5 }, (_, index) => ({
        ...cloudCatalogDefaults,
        skillId: `method-${index}`,
        name: `云端方法 ${index}`,
        summary: "按需调用"
      }));
      updateCloudSkillCatalog(items);
      const references = () =>
        test.coordinator.conversationContext.value.availableSkills;
      expect(references()).toEqual([]);
      selectCloudSkills(
        "session-one",
        items.slice(0, 4).map((item) => item.skillId)
      );
      expect(references().map((item) => item.label)).toEqual(
        items.slice(0, 4).map((item) => item.name)
      );
      selectCloudSkills("session-one", ["method-1"]);
      expect(references().map((item) => item.id)).toEqual(["cloud:method-1"]);
      test.conversation.sessionId.value = "session-new";
      expect(references()).toEqual([]);
      test.conversation.sessionId.value = "session-one";
      expect(references()).toHaveLength(1);
      updateCloudSkillCatalog(
        items.filter((item) => item.skillId !== "method-1")
      );
      expect(references()).toEqual([]);
      test.coordinator.dispose();
    }
  );

  it.each(["send", "resend"] as const)(
    "attaches prepared cloud skills from book bindings on %s without a conversation selection",
    async (mode) => {
      const cloud = {
        id: "cloud:test-method",
        skillId: "test-method",
        title: "云端技能 · 测试方法",
        kind: "other",
        source: "attached-skill",
        content: ""
      };
      const loadRuntimeSkills = vi
        .fn()
        .mockResolvedValue({ skills: [cloud], notices: [] });
      vi.stubGlobal("window", {
        maomaoxiezuo: { maomaoCloudSkills: { loadRuntimeSkills } }
      });
      const test = createHarness();
      test.options.profiles.workspaceAgents.value.push(
        structuredClone(DEFAULT_SHORT_WORKSPACE_AGENT_SETTINGS)
      );
      vi.mocked(test.options.catalog.findBook).mockReturnValue(
        CatalogSnapshotSchema.parse({
          materialGroups: [],
          skillGroups: [],
          schemaVersion: 1,
          revision: 0,
          updatedAt: "2026-11-12T00:00:00.000Z",
          materials: [],
          skills: [],
          books: [
            {
              id: "book-one",
              title: "云端绑定",
              bookType: "short",
              genre: "其他",
              status: "editing",
              documents: [],
              createdAt: "2026-11-12T00:00:00.000Z",
              updatedAt: "2026-11-12T00:00:00.000Z",
              linkedMaterialIdsByKind: {
                character: [],
                gimmick: [],
                plot: [],
                draft: [],
                other: []
              },
              linkedSkillIdsByKind: {
                general: ["cloud:test-method"],
                plot: [],
                style: [],
                other: []
              }
            }
          ]
        }).books[0]
      );
      updateCloudSkillCatalog([
        {
          ...cloudCatalogDefaults,
          skillId: "test-method",
          name: "测试方法"
        }
      ]);
      expect(
        test.coordinator.conversationContext.value.availableSkills
      ).toEqual([{ id: "cloud:test-method", label: "测试方法", detail: "" }]);
      if (mode === "send") {
        await test.coordinator.sendMessage();
        expect(test.conversation.sendMessage).toHaveBeenCalledWith(
          test.activeDocument.value,
          [test.activeDocument.value],
          { attachedSkills: [cloud] },
          []
        );
      } else {
        const request = {
          messageId: "user-history-one",
          content: "使用云端方法"
        };
        expect(await test.coordinator.resendMessage(request)).toBe(true);
        expect(test.conversation.resendMessage).toHaveBeenCalledWith(
          request,
          test.activeDocument.value,
          [test.activeDocument.value],
          { attachedSkills: [cloud] }
        );
      }
      expect(loadRuntimeSkills).toHaveBeenCalledWith({
        skillIds: ["test-method"]
      });
    }
  );

  it("does not send a selected-skill writing request after cloud preparation fails", async () => {
    vi.stubGlobal("window", {
      maomaoxiezuo: {
        maomaoCloudSkills: {
          loadRuntimeSkills: vi.fn().mockRejectedValue(new Error("HTTP 403"))
        }
      }
    });
    const test = createHarness();
    selectCloudSkills("session-one", ["selected-method"]);
    await test.coordinator.sendMessage();
    expect(test.conversation.sendMessage).not.toHaveBeenCalled();
    expect(test.notifications.error).toHaveBeenCalledOnce();
    expect(test.notifications.error.mock.calls[0]![0]).toContain("本轮已停止");
    test.coordinator.dispose();
  });

  it("cancels a send if the resource changes while cloud skills are loading", async () => {
    const gate = deferred<{ skills: []; notices: [] }>();
    const loadRuntimeSkills = vi.fn(() => gate.promise);
    vi.stubGlobal("window", {
      maomaoxiezuo: { maomaoCloudSkills: { loadRuntimeSkills } }
    });
    const test = createHarness();
    selectCloudSkills(test.conversation.sessionId.value, ["test-method"]);
    const sending = test.coordinator.sendMessage();
    await vi.waitFor(() => expect(loadRuntimeSkills).toHaveBeenCalledOnce());
    test.selectedResourceId.value = "document-two";
    gate.resolve({ skills: [], notices: [] });
    await sending;
    expect(test.conversation.sendMessage).not.toHaveBeenCalled();
  });

  it("hydrates writing and skill documents without loading linked material bodies before a writing run", async () => {
    const test = createHarness();
    const material = workspaceDocument({
      id: "material-entry",
      domain: "material"
    });
    const skill = workspaceDocument({ id: "skill-entry", domain: "skill" });
    vi.mocked(test.options.resource.contextDocuments).mockReturnValue([
      test.activeDocument.value,
      material,
      skill
    ]);
    await test.coordinator.sendMessage();
    expect(test.ensureDocumentsLoaded).toHaveBeenCalledWith([skill]);
    expect(test.conversation.sendMessage).toHaveBeenCalledOnce();
  });
  it("keeps full Catalog context construction on the send cold path", async () => {
    const test = createHarness();

    expect(test.coordinator.conversationContext.value.contextTitle).toBe(
      "正文"
    );
    expect(test.hydratedCatalogSnapshot).not.toHaveBeenCalled();

    await test.coordinator.sendMessage();

    expect(test.hydratedCatalogSnapshot).toHaveBeenCalledOnce();
    expect(test.conversation.sendMessage).toHaveBeenCalledOnce();
  });

  it("rejects a second send while the first preflight is pending", async () => {
    const gate = deferred<boolean>();
    const test = createHarness();
    test.ensureDocumentsLoaded.mockImplementation(() => gate.promise);

    const first = test.coordinator.sendMessage();
    await test.coordinator.sendMessage();

    await vi.waitFor(() =>
      expect(test.ensureDocumentsLoaded).toHaveBeenCalledOnce()
    );
    expect(test.notifications.info).toHaveBeenCalledWith(
      "正在准备上一条消息，请稍候。"
    );
    gate.resolve(true);
    await first;
    expect(test.conversation.sendMessage).toHaveBeenCalledOnce();
  });

  it("reuses the current workspace preflight when resending an edited history question", async () => {
    const test = createHarness();
    test.conversation.draft.value = "保留主输入草稿";

    expect(test.coordinator.conversationContext.value.canRewriteHistory).toBe(
      true
    );
    const result = await test.coordinator.resendMessage({
      messageId: "user-history-one",
      content: "修改后的历史问题"
    });

    expect(result).toBe(true);
    expect(test.ensureDocumentsLoaded).toHaveBeenCalledOnce();
    expect(test.hydratedCatalogSnapshot).toHaveBeenCalledOnce();
    expect(test.conversation.resendMessage).toHaveBeenCalledWith(
      {
        messageId: "user-history-one",
        content: "修改后的历史问题"
      },
      test.activeDocument.value,
      [test.activeDocument.value],
      {}
    );
    expect(test.conversation.sendMessage).not.toHaveBeenCalled();
    expect(test.conversation.draft.value).toBe("保留主输入草稿");
    expect(test.schedule).toHaveBeenCalledOnce();
  });

  it("keeps the editor branch when rewrite preflight fails or saves are queued", async () => {
    const preflightFailure = createHarness();
    preflightFailure.ensureDocumentsLoaded.mockResolvedValue(false);

    await expect(
      preflightFailure.coordinator.resendMessage({
        messageId: "user-history-one",
        content: "预检失败"
      })
    ).resolves.toBe(false);
    expect(preflightFailure.conversation.resendMessage).not.toHaveBeenCalled();
    expect(
      preflightFailure.conversation.messages.value.map((message) => message.id)
    ).toContain("user-history-one");

    const queuedSave = createHarness();
    vi.mocked(queuedSave.options.edits.hasQueued).mockReturnValue(true);
    await expect(
      queuedSave.coordinator.resendMessage({
        messageId: "user-history-one",
        content: "保存队列结束后再发送"
      })
    ).resolves.toBe(false);
    expect(queuedSave.ensureDocumentsLoaded).not.toHaveBeenCalled();
    expect(queuedSave.notifications.info).toHaveBeenCalledWith(
      "请先等待当前回复、审批和修改保存全部完成。"
    );
  });

  it("cancels the captured target when the resource changes during preflight", async () => {
    const gate = deferred<boolean>();
    const test = createHarness();
    test.ensureDocumentsLoaded.mockImplementation(() => gate.promise);

    const sending = test.coordinator.sendMessage();
    test.selectedResourceId.value = "document-two";
    gate.resolve(true);
    await sending;

    expect(test.conversation.sendMessage).not.toHaveBeenCalled();
    expect(test.notifications.info).toHaveBeenCalledWith(
      "当前资源、会话或输入内容已切换，本次发送已取消。"
    );
  });

  it("cancels the captured target when the session or draft changes", async () => {
    const sessionGate = deferred<boolean>();
    const sessionTest = createHarness();
    sessionTest.ensureDocumentsLoaded.mockImplementation(
      () => sessionGate.promise
    );
    const sessionSend = sessionTest.coordinator.sendMessage();
    sessionTest.conversation.sessionId.value = "session-two";
    sessionGate.resolve(true);
    await sessionSend;
    expect(sessionTest.conversation.sendMessage).not.toHaveBeenCalled();

    const draftGate = deferred<boolean>();
    const draftTest = createHarness();
    draftTest.ensureDocumentsLoaded.mockImplementation(() => draftGate.promise);
    const draftSend = draftTest.coordinator.sendMessage();
    draftTest.conversation.draft.value = "新的输入";
    draftGate.resolve(true);
    await draftSend;
    expect(draftTest.conversation.sendMessage).not.toHaveBeenCalled();
  });

  it("invalidates a pending send before selecting another conversation", async () => {
    const gate = deferred<boolean>();
    const test = createHarness();
    test.ensureDocumentsLoaded.mockImplementation(() => gate.promise);
    const sending = test.coordinator.sendMessage();

    test.coordinator.selectConversation("session-two");
    gate.resolve(true);
    await sending;

    expect(test.conversation.selectConversation).toHaveBeenCalledWith(
      "session-two"
    );
    expect(test.conversation.sendMessage).not.toHaveBeenCalled();
  });

  it("blocks a new short conversation while the controller is busy", () => {
    const test = createHarness();
    test.conversation.isBusy.value = true;

    test.coordinator.newConversation();

    expect(test.conversation.newConversation).not.toHaveBeenCalled();
    expect(test.notifications.warning).toHaveBeenCalledWith(
      "请先停止当前回复，再新建对话。"
    );
    expect(test.showConversation).not.toHaveBeenCalled();
  });

  it("disposal invalidates and drains an active preflight without publishing", async () => {
    const gate = deferred<boolean>();
    const test = createHarness();
    test.ensureDocumentsLoaded.mockImplementation(() => gate.promise);
    const sending = test.coordinator.sendMessage();
    const disposing = test.coordinator.dispose();

    gate.resolve(true);
    await Promise.all([sending, disposing]);

    expect(test.conversation.sendMessage).not.toHaveBeenCalled();
    expect(test.notifications.info).not.toHaveBeenCalledWith(
      "当前资源、会话或输入内容已切换，本次发送已取消。"
    );
  });

  it("stops only the captured busy controller before draining disposal", async () => {
    const gate = deferred<void>();
    const test = createHarness();
    const otherConversation = controllerFixture();
    vi.mocked(test.options.runtime.conversationForKey).mockImplementation(
      (key) =>
        key.includes("document-two")
          ? otherConversation.controller
          : test.conversation.controller
    );
    test.conversation.sendMessage.mockImplementation(async () => {
      test.conversation.isBusy.value = true;
      await gate.promise;
      test.conversation.isBusy.value = false;
    });
    test.conversation.stopGeneration.mockImplementation(async () => {
      test.conversation.isBusy.value = false;
      gate.resolve();
      return true;
    });

    const sending = test.coordinator.sendMessage();
    await vi.waitFor(() =>
      expect(test.conversation.sendMessage).toHaveBeenCalledOnce()
    );
    test.activeDocument.value = workspaceDocument({ id: "document-two" });
    test.selectedResourceId.value = "document-two";
    test.activeCreationResourceId.value = "document-two";

    await test.coordinator.dispose();
    await sending;

    expect(test.conversation.stopGeneration).toHaveBeenCalledOnce();
    expect(otherConversation.stopGeneration).not.toHaveBeenCalled();
    expect(test.coordinator.sendPreflightPending.value).toBe(false);
  });

  it("persists a composer web-search toggle through the session model selection", () => {
    const test = createHarness();
    test.conversation.controller.webSearchEnabled.value = true;
    expect(
      test.options.runtime.synchronizeSessionModelSelection
    ).toHaveBeenCalledWith(test.conversation.controller);
  });
});

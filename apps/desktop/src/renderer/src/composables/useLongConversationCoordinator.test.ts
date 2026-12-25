import {
  selectCloudSkills,
  updateCloudSkillCatalog
} from "../stores/cloudSkillSelection";
import {
  getDefaultLongAgentProfile,
  type CatalogIndexSnapshot,
  type CatalogSnapshot,
  type LongBookSummary,
  type LongWorkspaceIndexSnapshot,
  type LongWorkspaceRuntimeContext
} from "@maomaoxiezuo/contracts";
import { computed, nextTick, ref, shallowRef } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  useAgentConversation,
  type AgentConversationController
} from "./useAgentConversation";
import {
  useLongConversationCoordinator,
  type LongConversationCoordinatorOptions
} from "./useLongConversationCoordinator";
import type {
  LongWorkspaceRendererApi,
  LongWorkspaceSelection
} from "../types/longWorkspace";
import type { ChatMessage } from "../types/conversation";
import type { LibraryAttachmentBuildResult } from "../utils/libraryAttachments";
import {
  clearBookPlotFusionFocusIntent,
  setBookPlotFusionFocusIntent
} from "../features/book-plot-fusion/focus";

const BOOK_ID = "long-book-one";
const NOW = "2026-08-14T00:00:00.000Z";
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
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<Value>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}

function bookSummary(): LongBookSummary {
  return {
    id: BOOK_ID,
    title: "长篇测试书",
    updatedAt: NOW,
    linkedMaterialIdsByKind: {
      character: [],
      gimmick: [],
      plot: [],
      draft: [],
      other: []
    },
    linkedSkillIdsByKind: {
      general: [],
      plot: [],
      style: [],
      other: []
    },
    navigation: {
      schemaVersion: 1,
      bookId: BOOK_ID,
      updatedAt: NOW,
      counts: {
        worldbuildingCategories: 0,
        characters: 0,
        volumes: 0,
        arcs: 0,
        chapterCards: 0,
        storyEvents: 0,
        storyPlots: 0,
        foreshadowingThreads: 0,
        committedChapters: 0
      },
      worldbuilding: [],
      characterTypes: [],
      characters: [],
      volumes: [],
      arcs: [],
      chapterCards: [],
      committedThroughChapterId: null
    }
  } as unknown as LongBookSummary;
}

function selection(key = "plot-design:book-line"): LongWorkspaceSelection {
  return {
    key,
    root: "plot_design",
    title: "全书故事线",
    breadcrumbs: ["长篇测试书", "剧情设计"],
    files: [],
    preferredRole: "body"
  };
}

function runtimeContext(summary: LongBookSummary): LongWorkspaceRuntimeContext {
  return {
    bookId: summary.id,
    title: summary.title,
    activeRoot: "plot_design",
    activeAgentId: "long",
    navigation: summary.navigation
  };
}

function attachmentResult(): LibraryAttachmentBuildResult {
  return {
    bookId: BOOK_ID,
    attachedSkills: [],
    attachedMaterials: [],
    diagnostics: [],
    omittedAttachments: [],
    complete: true
  };
}

function controllerFixture() {
  const sessionId = ref("session-one");
  const history = ref<AgentConversationController["history"]["value"]>([]);
  const draft = ref("继续设计剧情");
  const isBusy = ref(false);
  const canRewriteHistory = ref(true);
  const messages = ref<ChatMessage[]>([
    {
      id: "user-long-history",
      role: "user",
      content: "长篇历史问题",
      createdAt: "2026-08-25T08:00:00.000Z",
      status: "completed"
    }
  ]);
  const conversationError = ref<string | null>(null);
  const selectedModelId = ref("model-one");
  const thinkingLevel = ref<"off" | "low" | "medium" | "high">("medium");
  const webSearchEnabled = ref(false);
  const temperature = ref(0.7);
  const approvalMode = ref<"request-approval" | "auto-approve">(
    "request-approval"
  );
  const sendLongMessage = vi.fn(
    async (_context?: LongWorkspaceRuntimeContext) => {
      draft.value = "";
    }
  );
  const resendLongMessage = vi.fn(async (request: { messageId: string }) => {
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
  const selectModel = vi.fn((modelId: string) => {
    selectedModelId.value = modelId;
  });
  const selectThinkingLevel = vi.fn(
    (level: "off" | "low" | "medium" | "high") => {
      thinkingLevel.value = level;
    }
  );
  const selectWebSearchEnabled = vi.fn((enabled: boolean) => {
    webSearchEnabled.value = enabled;
  });
  const selectTemperature = vi.fn((value: number) => {
    temperature.value = value;
  });
  const selectApprovalMode = vi.fn(
    (mode: "request-approval" | "auto-approve") => {
      approvalMode.value = mode;
    }
  );
  const stopGeneration = vi.fn(async () => {
    isBusy.value = false;
    return true;
  });
  const controller = {
    sessionId,
    conversationRole:
      ref<import("@maomaoxiezuo/contracts").LongConversationRole>("auto"),
    draft,
    messages,
    history,
    openConversation: vi.fn(async (id: string) => {
      sessionId.value = id;
      return true;
    }),
    isBusy,
    hasPendingEditReview: ref(false),
    canRewriteHistory,
    conversationError,
    selectedModelId,
    thinkingLevel,
    webSearchEnabled,
    temperature,
    approvalMode,
    sendLongMessage,
    resendLongMessage,
    newConversation,
    selectConversation,
    useSuggestion: vi.fn((value: string) => {
      draft.value = value;
    }),
    selectModel,
    selectThinkingLevel,
    selectWebSearchEnabled,
    selectTemperature,
    selectApprovalMode,
    overrideNextApprovalMode: vi.fn(),
    stopGeneration,
    followUps: {
      dispatching: computed(() => false),
      setDispatcher: vi.fn()
    }
  } as unknown as AgentConversationController;
  return {
    controller,
    history,
    draft,
    canRewriteHistory,
    isBusy,
    newConversation,
    messages,
    resendLongMessage,
    selectApprovalMode,
    selectConversation,
    selectModel,
    selectTemperature,
    selectThinkingLevel,
    selectWebSearchEnabled,
    selectedModelId,
    sendLongMessage,
    sessionId,
    stopGeneration
  };
}

function createHarness(conversation = controllerFixture()) {
  const roleConversations = new Map<
    string,
    ReturnType<typeof controllerFixture>
  >([["planning", conversation]]);
  conversation.controller.conversationRole.value = "planning";
  const conversationForScope = (scope = "long:book-one:planning") => {
    const role = scope.split(":").at(-1) ?? "planning";
    let roleConversation = roleConversations.get(role);
    if (!roleConversation) {
      roleConversation = controllerFixture();
      roleConversation.controller.conversationRole.value = role as
        "planning" | "drafting" | "review";
      roleConversation.sessionId.value = `session-${role}`;
      roleConversation.draft.value = "";
      roleConversation.messages.value = [];
      roleConversations.set(role, roleConversation);
    }
    return roleConversation.controller;
  };
  const activeBookId = ref(BOOK_ID);
  const summary = shallowRef<LongBookSummary | null>(bookSummary());
  const activeSelection = shallowRef<LongWorkspaceSelection | null>(
    selection()
  );
  const profile = shallowRef(getDefaultLongAgentProfile("long"));
  const context = shallowRef<LongWorkspaceRuntimeContext | null>(
    runtimeContext(summary.value!)
  );
  const sendPreflightPending = ref(false);
  const ensureAgentSettingsLoaded = vi.fn(async () => true);
  const saveActiveEditorChanges = vi.fn(async () => true);
  const refreshActiveWorkspace = vi.fn(async () => true);
  const foreshadowingFocus = ref({
    threadId: null as string | null,
    beatId: null as string | null
  });
  const documentsForProfile = vi.fn(() => []);
  const ensureDocumentsLoaded = vi.fn(async () => true);
  const hydratedSnapshot = vi.fn(() => null as CatalogSnapshot | null);
  const buildAttachments = vi.fn(() => attachmentResult());
  const filterReadableAttachments = vi.fn(() => ({
    attachedSkills: [],
    attachedMaterials: []
  }));
  const notifications = {
    info: vi.fn(),
    warning: vi.fn(),
    error: vi.fn()
  };
  const showConversation = vi.fn();
  const stopGeneration = vi.fn(async () => undefined);
  const synchronizeSessionModelSelection = vi.fn();
  const synchronizeRunPreferences = vi.fn();
  const updatePermissionMode = vi.fn();
  const indexSnapshot = shallowRef<CatalogIndexSnapshot | null>(null);
  const fileContext = shallowRef<{ bookId: string; fileId: string } | null>(
    null
  );
  const workspaceIndex = shallowRef({
    plot: { foreshadowing: [] }
  } as unknown as LongWorkspaceIndexSnapshot);
  const options: LongConversationCoordinatorOptions = {
    state: {
      activeBookId,
      activeBookSummary: summary,
      workspaceIndex,
      selection: activeSelection,
      fileContext,
      activeRoot: computed(
        () => activeSelection.value?.root ?? "worldbuilding"
      ),
      activeAgentProfile: profile,
      activeRuntimeContext: context,
      sendPreflightPending,
      agentLoadError: ref(null)
    },
    runtime: {
      conversationKey: vi.fn((bookId, root, chapterCardId) =>
        [bookId, root, chapterCardId ?? "none"].join(":")
      ),
      conversationForKey: vi.fn((_key, scope) => conversationForScope(scope)),
      synchronizeSessionModelSelection,
      synchronizeRunPreferences
    },
    workspace: {
      ensureAgentSettingsLoaded,
      saveActiveEditorChanges,
      refreshActiveWorkspace,
      captureForeshadowingFocus: vi.fn(() => foreshadowingFocus.value),
      api: vi.fn(() => undefined)
    },
    catalog: {
      indexSnapshot,
      documentsForProfile,
      ensureDocumentsLoaded,
      hydratedSnapshot,
      buildAttachments,
      filterReadableAttachments
    },
    settings: {
      permissionMode: vi.fn(() => "request-approval" as const),
      updatePermissionMode
    },
    commands: { stopGeneration },
    showConversation,
    notifications
  };
  const coordinator = useLongConversationCoordinator(options);
  return {
    activeBookId,
    activeSelection,
    buildAttachments,
    context,
    conversation,
    roleConversations,
    conversationForScope,
    coordinator,
    documentsForProfile,
    ensureAgentSettingsLoaded,
    ensureDocumentsLoaded,
    filterReadableAttachments,
    fileContext,
    foreshadowingFocus,
    hydratedSnapshot,
    indexSnapshot,
    notifications,
    options,
    profile,
    refreshActiveWorkspace,
    saveActiveEditorChanges,
    sendPreflightPending,
    showConversation,
    stopGeneration,
    summary,
    synchronizeSessionModelSelection,
    synchronizeRunPreferences,
    updatePermissionMode,
    workspaceIndex
  };
}

async function waitForCall(mock: ReturnType<typeof vi.fn>): Promise<void> {
  await vi.waitFor(() => expect(mock).toHaveBeenCalled());
}

afterEach(() => {
  vi.unstubAllGlobals();
  selectCloudSkills("session-one", []);
  updateCloudSkillCatalog([]);
});

describe("useLongConversationCoordinator", () => {
  it("keeps planning and drafting sends alive concurrently across a role switch", async () => {
    const test = createHarness();
    const planning = test.coordinator.activeConversation.value!;
    const drafting = test.conversationForScope(`long:${BOOK_ID}:drafting`);
    const planningRun = deferred<void>();
    const draftingRun = deferred<void>();
    const planningActive = ref(false);
    const draftingActive = ref(false);
    planning.draft.value = "规划第五章";
    planning.sendLongMessage = vi.fn(async () => {
      planningActive.value = true;
      await planningRun.promise;
      planningActive.value = false;
    });
    const planningSend = test.coordinator.sendLongMessage();
    await vi.waitFor(() => expect(planning.sendLongMessage).toHaveBeenCalled());

    await test.coordinator.openRoleConversation("drafting");
    drafting.draft.value = "写第一章";
    drafting.sendLongMessage = vi.fn(async () => {
      draftingActive.value = true;
      await draftingRun.promise;
      draftingActive.value = false;
    });
    const draftingSend = test.coordinator.sendLongMessage();
    await vi.waitFor(() => expect(drafting.sendLongMessage).toHaveBeenCalled());

    expect(planningActive.value).toBe(true);
    expect(draftingActive.value).toBe(true);
    expect(test.coordinator.activeConversation.value).toBe(drafting);

    planningRun.resolve();
    draftingRun.resolve();
    await Promise.all([planningSend, draftingSend]);
    expect(planning.sendLongMessage).toHaveBeenCalledOnce();
    expect(drafting.sendLongMessage).toHaveBeenCalledOnce();
    await test.coordinator.dispose();
  });

  it("round-trips planning and drafting without mixing unsent drafts or messages", async () => {
    const fixture = controllerFixture();
    const controller = useAgentConversation({ api: () => undefined });
    fixture.controller = controller;
    const test = createHarness(fixture);
    const draftingController = useAgentConversation({ api: () => undefined });
    const draftingFixture = controllerFixture();
    draftingFixture.controller = draftingController;
    draftingController.conversationRole.value = "drafting";
    draftingFixture.sessionId = draftingController.sessionId;
    draftingFixture.draft = draftingController.draft;
    draftingFixture.messages = draftingController.messages;
    draftingFixture.isBusy = draftingController.isBusy;
    test.roleConversations.set("drafting", draftingFixture);
    try {
      controller.conversationRole.value = "planning";
      controller.draft.value = "规划中还没发出的修改";
      const planningId = controller.sessionId.value;
      await test.coordinator.openRoleConversation("drafting");
      const drafting = test.coordinator.activeConversation.value!;
      const draftingId = drafting.sessionId.value;
      expect(draftingId).not.toBe(planningId);
      expect(drafting.draft.value).toBe("");
      await test.coordinator.openRoleConversation("planning");
      expect(controller.sessionId.value).toBe(planningId);
      expect(controller.draft.value).toBe("规划中还没发出的修改");
      await test.coordinator.openRoleConversation("drafting");
      expect(drafting.sessionId.value).toBe(draftingId);
      drafting.messages.value.push({
        id: "drafting-message",
        role: "user",
        content: "第一章正文",
        createdAt: NOW
      });
      drafting.draft.value = "正文中还没发出的修改";
      await test.coordinator.openRoleConversation("planning");
      expect(controller.sessionId.value).toBe(planningId);
      expect(controller.draft.value).toBe("规划中还没发出的修改");
      expect(controller.messages.value).toEqual([]);
      await test.coordinator.openRoleConversation("drafting");
      expect(drafting.sessionId.value).toBe(draftingId);
      expect(drafting.draft.value).toBe("正文中还没发出的修改");
      expect(drafting.messages.value.map((item) => item.id)).toEqual([
        "drafting-message"
      ]);
      const snapshot = drafting.capturePersistenceSnapshot();
      const restored = useAgentConversation({
        api: () => undefined,
        initialPersistenceSnapshot: snapshot
      });
      try {
        expect(restored.sessionId.value).toBe(draftingId);
        expect(restored.draft.value).toBe("正文中还没发出的修改");
        expect(restored.conversationRole.value).toBe("drafting");
      } finally {
        restored.dispose();
      }
      expect(drafting.capturePersistenceChanges().conversations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            sessionId: draftingId,
            metadata: expect.objectContaining({
              draft: "正文中还没发出的修改",
              conversationRole: "drafting"
            })
          })
        ])
      );
      drafting.draft.value = "";
      const cleared = drafting.capturePersistenceChanges();
      expect(cleared.conversations).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            sessionId: draftingId,
            metadata: expect.objectContaining({ draft: "" })
          })
        ])
      );
    } finally {
      await test.coordinator.dispose();
      controller.dispose();
      draftingController.dispose();
    }
  });

  it("switches areas while one area is busy or preparing", async () => {
    const test = createHarness();
    const controller = test.conversation.controller;
    controller.conversationRole.value = "planning";
    await test.coordinator.openRoleConversation("planning");
    expect(test.conversation.newConversation).not.toHaveBeenCalled();
    test.conversation.isBusy.value = true;
    await test.coordinator.openRoleConversation("drafting");
    expect(test.coordinator.activeConversation.value).not.toBe(controller);
    expect(
      test.coordinator.activeConversation.value?.conversationRole.value
    ).toBe("drafting");
    test.sendPreflightPending.value = true;
    await test.coordinator.openRoleConversation("drafting");
    expect(test.notifications.warning).not.toHaveBeenCalled();
    expect(test.conversation.newConversation).not.toHaveBeenCalled();
    await test.coordinator.dispose();
  });

  it("saves the outgoing model preferences and restores the selected area's preferences", async () => {
    const test = createHarness();
    const c = test.conversation.controller;
    c.conversationRole.value = "planning";
    const saved = new Map<
      string,
      {
        model: string;
        thinking: import("@maomaoxiezuo/contracts").ThinkingLevel;
        temperature: number;
      }
    >([
      [
        "drafting",
        { model: "writer-model", thinking: "off" as const, temperature: 0.85 }
      ]
    ]);
    test.options.runtime.synchronizeRunPreferences = (_scope, current) => {
      saved.set(current.conversationRole.value, {
        model: current.selectedModelId.value,
        thinking: current.thinkingLevel.value,
        temperature: current.temperature.value
      });
    };
    test.options.runtime.restoreRunPreferences = (_scope, current) => {
      const settings = saved.get(current.conversationRole.value)!;
      current.selectedModelId.value = settings.model;
      current.thinkingLevel.value = settings.thinking;
      current.temperature.value = settings.temperature;
    };
    test.options.runtime.restoreRunPreferences = (scope, current) => {
      const settings = saved.get(scope.split(":").at(-1)!);
      if (!settings) return;
      current.selectedModelId.value = settings.model;
      current.thinkingLevel.value = settings.thinking;
      current.temperature.value = settings.temperature;
    };
    await test.coordinator.openRoleConversation("drafting");
    const drafting = test.coordinator.activeConversation.value!;
    expect(drafting.selectedModelId.value).toBe("writer-model");
    expect(drafting.thinkingLevel.value).toBe("off");
    expect(drafting.temperature.value).toBe(0.85);
    await test.coordinator.openRoleConversation("planning");
    expect(c.selectedModelId.value).toBe("model-one");
    expect(c.thinkingLevel.value).toBe("medium");
    expect(c.temperature.value).toBe(0.7);
    await test.coordinator.dispose();
  });

  it("creates explicit roles and saves preferences in their book role scope", async () => {
    const test = createHarness();
    test.coordinator.newConversation("drafting");
    const drafting = test.coordinator.activeConversation.value!;
    expect(drafting.conversationRole.value).toBe("drafting");
    test.coordinator.selectModel("writer-model");
    test.coordinator.selectThinking("off");
    test.coordinator.selectTemperature(0.85);
    expect(test.synchronizeSessionModelSelection).not.toHaveBeenCalled();
    expect(test.synchronizeRunPreferences).toHaveBeenLastCalledWith(
      `long:${BOOK_ID}:drafting`,
      drafting
    );
    await test.coordinator.dispose();
  });

  it("restores role preferences after asynchronous selection even within the same role", async () => {
    const test = createHarness();
    await test.coordinator.openRoleConversation("drafting");
    const c = test.coordinator.activeConversation.value!;
    test.options.runtime.restoreRunPreferences = (scope, controller) => {
      expect(scope).toBe(`long:${BOOK_ID}:drafting`);
      controller.temperature.value = 0.2;
    };
    c.openConversation = async () => {
      await Promise.resolve();
      c.temperature.value = 0.7;
      return true;
    };
    test.coordinator.selectConversation("remote-draft");
    await vi.waitFor(() => expect(c.temperature.value).toBe(0.2));
    await test.coordinator.dispose();
  });

  it("opens a fresh drafting conversation from a planning handoff", async () => {
    const test = createHarness();
    test.conversation.controller.conversationRole.value = "planning";
    test.coordinator.openDraftingConversation();
    expect(test.conversation.newConversation).not.toHaveBeenCalled();
    expect(
      test.coordinator.activeConversation.value?.conversationRole.value
    ).toBe("drafting");
    await test.coordinator.dispose();
  });

  it("can change the role while another role is preparing to send", async () => {
    const test = createHarness();
    test.sendPreflightPending.value = true;
    test.coordinator.newConversation("review");
    expect(
      test.coordinator.activeConversation.value?.conversationRole.value
    ).toBe("review");
    expect(test.conversation.newConversation).not.toHaveBeenCalled();
    await test.coordinator.dispose();
  });

  it("keeps cloud references in the same scope as sending, without selecting the catalog", () => {
    const test = createHarness();
    const items = ["bound", "extra", "hidden", "unselected"].map((skillId) => ({
      ...cloudCatalogDefaults,
      skillId,
      name: `方法 ${skillId}`,
      summary: "按需加载"
    }));
    updateCloudSkillCatalog(items);
    expect(test.coordinator.availableSkillReferences.value).toEqual([]);
    test.summary.value = {
      ...test.summary.value!,
      linkedSkillIdsByKind: {
        general: ["cloud:bound"],
        plot: [],
        style: ["cloud:hidden"],
        other: []
      }
    };
    test.profile.value = {
      ...test.profile.value!,
      readAccess: { ...test.profile.value!.readAccess, skillKinds: ["general"] }
    };
    selectCloudSkills("session-one", ["bound", "extra"]);
    expect(
      test.coordinator.availableSkillReferences.value.map((item) => item.id)
    ).toEqual(["cloud:bound", "cloud:extra"]);
    test.conversation.sessionId.value = "session-new";
    expect(
      test.coordinator.availableSkillReferences.value.map((item) => item.id)
    ).toEqual(["cloud:bound"]);
    selectCloudSkills("session-one", []);
    test.conversation.sessionId.value = "session-one";
    expect(test.coordinator.availableSkillReferences.value).toHaveLength(1);
    test.coordinator.dispose();
  });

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
      test.summary.value!.linkedSkillIdsByKind.general = ["cloud:test-method"];
      updateCloudSkillCatalog([
        {
          ...cloudCatalogDefaults,
          skillId: "test-method",
          name: "测试方法"
        }
      ]);
      expect(test.coordinator.availableSkillReferences.value).toEqual([
        { id: "cloud:test-method", label: "测试方法", detail: "" }
      ]);
      if (mode === "send") {
        await test.coordinator.sendLongMessage();
        expect(test.conversation.sendLongMessage).toHaveBeenCalledWith(
          expect.objectContaining({ bookId: BOOK_ID }),
          { attachedSkills: [cloud], attachedMaterials: [] },
          [],
          undefined
        );
      } else {
        const request = {
          messageId: "user-long-history",
          content: "使用云端方法"
        };
        expect(await test.coordinator.resendLongMessage(request)).toBe(true);
        expect(test.conversation.resendLongMessage).toHaveBeenCalledWith(
          request,
          expect.objectContaining({ bookId: BOOK_ID }),
          { attachedSkills: [cloud], attachedMaterials: [] },
          undefined
        );
      }
      expect(loadRuntimeSkills).toHaveBeenCalledWith({
        skillIds: ["test-method"]
      });
    }
  );

  it("forwards the open fusion drawer focus with a long-workspace send", async () => {
    const test = createHarness();
    const book = { projectType: "long" as const, projectId: BOOK_ID };
    setBookPlotFusionFocusIntent(book, {
      fullTree: false,
      focusedNodeIds: ["chapter-node"],
      enabledNodeIds: ["chapter-node", "neighbor-node"]
    });
    try {
      await test.coordinator.sendLongMessage();
      expect(test.conversation.sendLongMessage).toHaveBeenCalledWith(
        expect.objectContaining({ bookId: BOOK_ID }),
        { attachedSkills: [], attachedMaterials: [] },
        [],
        { view: "fusion", focusedNodeIds: ["chapter-node"] }
      );
    } finally {
      clearBookPlotFusionFocusIntent(book);
      await test.coordinator.dispose();
    }
  });

  it("cancels a send if the book changes while cloud skills are loading", async () => {
    const gate = deferred<{ skills: []; notices: [] }>();
    const loadRuntimeSkills = vi.fn(() => gate.promise);
    vi.stubGlobal("window", {
      maomaoxiezuo: { maomaoCloudSkills: { loadRuntimeSkills } }
    });
    const test = createHarness();
    selectCloudSkills(test.conversation.sessionId.value, ["test-method"]);
    const sending = test.coordinator.sendLongMessage();
    await waitForCall(loadRuntimeSkills);
    test.activeBookId.value = "another-book";
    gate.resolve({ skills: [], notices: [] });
    await sending;
    expect(test.conversation.sendLongMessage).not.toHaveBeenCalled();
  });

  it.each(["worldbuilding", "character_design"] as const)(
    "sends a %s focus even when document reads are unavailable",
    async (root) => {
      const test = createHarness();
      const file = {
        id: "file_focus",
        path: "long/test/focus.md",
        updatedAt: NOW
      };
      test.activeSelection.value =
        root === "worldbuilding"
          ? {
              key: "worldbuilding:world_rules",
              root,
              title: "世界规则",
              breadcrumbs: ["合成书", "世界观"],
              worldbuildingFormat: "text",
              files: [{ role: "content", label: "设定", file }],
              preferredRole: "content"
            }
          : {
              key: "character-group:protagonist",
              root,
              title: "林岚",
              breadcrumbs: ["合成书", "人物"],
              characterId: "character_lan",
              characterGroup: "protagonist",
              files: [{ role: "relationships", label: "人物关系", file }],
              preferredRole: "relationships"
            };
      test.context.value = {
        ...test.context.value!,
        activeRoot: root,
        activeFileId: file.id
      };
      test.fileContext.value = { bookId: BOOK_ID, fileId: file.id };
      const readDocument = vi.fn(async () => {
        throw new Error("Synthetic document read failure");
      });
      vi.mocked(test.options.workspace.api).mockReturnValue({
        readDocument,
        readAgentsMd: async () => ({
          bookId: BOOK_ID,
          content: "",
          truncated: false
        })
      } as unknown as LongWorkspaceRendererApi);
      await test.coordinator.sendLongMessage();
      expect(readDocument).not.toHaveBeenCalled();
      expect(test.conversation.sendLongMessage).toHaveBeenCalledOnce();
      const sent = test.conversation.sendLongMessage.mock.calls[0]![0]!;
      expect(
        root === "worldbuilding" ? sent.worldbuildingFocus : sent.characterFocus
      ).toEqual(
        root === "worldbuilding"
          ? {
              categoryId: "world_rules",
              categoryTitle: "世界规则",
              format: "text",
              currentStage: { kind: "text", title: "世界规则" }
            }
          : {
              characterId: "character_lan",
              characterName: "林岚",
              group: "protagonist",
              currentDocument: { kind: "relationships", title: "人物关系" }
            }
      );
      expect(test.notifications.warning).not.toHaveBeenCalled();
      expect(test.notifications.error).not.toHaveBeenCalled();
      await test.coordinator.dispose();
    }
  );

  it("builds UI references from metadata and full attachments only on send", async () => {
    const test = createHarness();
    test.summary.value = {
      ...test.summary.value!,
      linkedResourceStageScopes: {
        materials: { "material-library": ["draft"] },
        skills: { "skill-library": ["draft"] }
      },
      linkedMaterialIdsByKind: {
        ...test.summary.value!.linkedMaterialIdsByKind,
        character: ["material-library"]
      },
      linkedSkillIdsByKind: {
        ...test.summary.value!.linkedSkillIdsByKind,
        plot: ["skill-library"]
      }
    };
    test.context.value = runtimeContext(test.summary.value);
    test.indexSnapshot.value = {
      skills: [
        {
          id: "skill-library",
          title: "剧情方法",
          skillKind: "plot",
          entries: [
            {
              id: "skill-entry",
              title: "冲突升级",
              body: "",
              contentBytes: 18
            }
          ]
        }
      ],
      materials: [
        {
          id: "material-library",
          title: "人物素材",
          entries: [
            {
              id: "material-entry",
              title: "主角档案",
              stageId: "character",
              body: "",
              contentBytes: 24
            }
          ]
        }
      ]
    } as unknown as CatalogIndexSnapshot;

    expect(test.coordinator.availableSkillReferences.value).toEqual([]);
    expect(test.coordinator.availableMaterialReferences.value).toEqual([
      {
        id: "material:material-library:material-entry",
        label: "人物素材 · 主角档案",
        detail: "人设素材库 · 当前长篇已绑定"
      }
    ]);
    expect(test.hydratedSnapshot).not.toHaveBeenCalled();
    expect(test.buildAttachments).not.toHaveBeenCalled();

    test.hydratedSnapshot.mockReturnValue({} as CatalogSnapshot);
    await test.coordinator.sendLongMessage();

    expect(test.documentsForProfile).toHaveBeenCalledOnce();
    expect(test.ensureDocumentsLoaded).toHaveBeenCalledOnce();
    expect(test.hydratedSnapshot).toHaveBeenCalledOnce();
    expect(test.buildAttachments).toHaveBeenCalledOnce();
    expect(test.filterReadableAttachments).toHaveBeenCalledOnce();
    expect(test.conversation.sendLongMessage).toHaveBeenCalledOnce();
  });

  it("injects AGENTS.md into the long runtime context before sending", async () => {
    const test = createHarness();
    const readAgentsMd = vi.fn(async () => ({
      bookId: BOOK_ID,
      content: "# 长篇上下文\n\n## 正文阶段\n写当前章。",
      truncated: false
    }));
    test.options.workspace.api = vi.fn(
      () =>
        ({
          readAgentsMd
        }) as unknown as LongWorkspaceRendererApi
    );

    await test.coordinator.sendLongMessage();

    expect(readAgentsMd).toHaveBeenCalledWith({ bookId: BOOK_ID });
    expect(test.conversation.sendLongMessage).toHaveBeenCalledOnce();
    const [context] = test.conversation.sendLongMessage.mock.calls[0]!;
    expect(context).toMatchObject({
      bookId: BOOK_ID,
      agentsMd: "# 长篇上下文\n\n## 正文阶段\n写当前章。"
    });
  });

  it("still sends when AGENTS.md cannot be read and warns that it was not injected", async () => {
    const test = createHarness();
    const readAgentsMd = vi.fn(async () => {
      throw new Error("工作区未就绪");
    });
    test.options.workspace.api = vi.fn(
      () =>
        ({
          readAgentsMd
        }) as unknown as LongWorkspaceRendererApi
    );

    await test.coordinator.sendLongMessage();

    expect(readAgentsMd).toHaveBeenCalledWith({ bookId: BOOK_ID });
    expect(test.notifications.warning).toHaveBeenCalledWith(
      "长篇上下文未注入：工作区未就绪"
    );
    expect(test.conversation.sendLongMessage).toHaveBeenCalledOnce();
    const [context] = test.conversation.sendLongMessage.mock.calls[0]!;
    expect(context).toMatchObject({ bookId: BOOK_ID });
    expect(context).not.toHaveProperty("agentsMd");
  });

  it("injects the latest foreshadowing directory and focused beat", async () => {
    const test = createHarness();
    test.activeSelection.value = selection("plot-design:foreshadowing");
    test.foreshadowingFocus.value = {
      threadId: "foreshadow_watch",
      beatId: "beat_watch"
    };
    test.workspaceIndex.value = {
      plot: {
        foreshadowing: [
          {
            id: "foreshadow_watch",
            title: "失踪的航海日志",
            coreQuestion: "日志为何缺页？",
            hiddenTruth: "船长主动撕毁了日志。",
            plannedSpan: "cross_volume",
            truthEventId: null,
            expectedReaderEffect: "持续怀疑船长",
            status: "open",
            beats: [
              {
                id: "beat_watch",
                type: "plant",
                order: 1,
                eventId: null,
                placementId: null,
                chapterCardId: null,
                plannedScope: "第一卷中段",
                note: "只露出被撕过的页脚",
                status: "planned",
                commitId: null
              }
            ]
          }
        ]
      }
    } as unknown as LongWorkspaceIndexSnapshot;

    await test.coordinator.sendLongMessage();

    const sentContext = test.conversation.sendLongMessage.mock.calls[0]![0]!;
    expect(sentContext.plotFocus).toEqual({
      section: "foreshadowing",
      foreshadowingDirectory: {
        totalCount: 1,
        omittedCount: 0,
        entries: [
          {
            foreshadowingId: "foreshadow_watch",
            title: "失踪的航海日志",
            status: "open",
            plannedSpan: "cross_volume",
            beatCount: 1
          }
        ]
      },
      foreshadowingThreadId: "foreshadow_watch",
      foreshadowingBeatId: "beat_watch"
    });
    expect(JSON.stringify(sentContext.plotFocus)).not.toContain("船长主动");
    expect(JSON.stringify(sentContext.plotFocus)).not.toContain("被撕过");
  });

  it("rejects a second send while the first preflight is pending", async () => {
    const gate = deferred<boolean>();
    const test = createHarness();
    test.ensureAgentSettingsLoaded.mockImplementation(() => gate.promise);

    const first = test.coordinator.sendLongMessage();
    await test.coordinator.sendLongMessage();

    expect(test.notifications.info).toHaveBeenCalledWith(
      "正在准备上一条长篇消息，请稍候。"
    );
    await waitForCall(test.ensureAgentSettingsLoaded);
    expect(test.ensureAgentSettingsLoaded).toHaveBeenCalledOnce();
    gate.resolve(true);
    await first;
    expect(test.conversation.sendLongMessage).toHaveBeenCalledOnce();
  });

  it("saves and refreshes the long workspace before resending edited history", async () => {
    const test = createHarness();
    test.conversation.draft.value = "保留长篇主输入草稿";

    const result = await test.coordinator.resendLongMessage({
      messageId: "user-long-history",
      content: "修改后的长篇问题"
    });

    expect(result).toBe(true);
    expect(test.ensureAgentSettingsLoaded).toHaveBeenCalledOnce();
    expect(test.saveActiveEditorChanges).toHaveBeenCalledOnce();
    expect(test.refreshActiveWorkspace).toHaveBeenCalledWith(BOOK_ID);
    expect(test.ensureDocumentsLoaded).toHaveBeenCalledOnce();
    expect(test.conversation.resendLongMessage).toHaveBeenCalledWith(
      {
        messageId: "user-long-history",
        content: "修改后的长篇问题"
      },
      expect.objectContaining({
        bookId: BOOK_ID
      }),
      { attachedSkills: [], attachedMaterials: [] },
      undefined
    );
    expect(test.conversation.sendLongMessage).not.toHaveBeenCalled();
    expect(test.conversation.draft.value).toBe("保留长篇主输入草稿");
  });

  it("keeps long history when preflight fails", async () => {
    const saveFailure = createHarness();
    saveFailure.saveActiveEditorChanges.mockResolvedValue(false);
    await expect(
      saveFailure.coordinator.resendLongMessage({
        messageId: "user-long-history",
        content: "保存失败时不要截断"
      })
    ).resolves.toBe(false);
    expect(
      saveFailure.conversation.messages.value.map((message) => message.id)
    ).toContain("user-long-history");
    expect(saveFailure.conversation.resendLongMessage).not.toHaveBeenCalled();
  });

  it("protects conversation and model commands during preflight", async () => {
    const gate = deferred<boolean>();
    const test = createHarness();
    test.ensureAgentSettingsLoaded.mockImplementation(() => gate.promise);
    const sending = test.coordinator.sendLongMessage();

    test.coordinator.newConversation();
    test.coordinator.selectConversation("session-two");
    test.coordinator.selectModel("model-two");
    test.coordinator.selectThinking("high");
    test.coordinator.selectWebSearch(true);
    test.coordinator.selectTemperature(0.2);
    test.coordinator.selectApprovalMode("auto-approve");

    expect(test.conversation.newConversation).not.toHaveBeenCalled();
    expect(test.conversation.selectConversation).not.toHaveBeenCalled();
    expect(test.conversation.selectModel).not.toHaveBeenCalled();
    expect(test.conversation.selectThinkingLevel).not.toHaveBeenCalled();
    expect(test.conversation.selectWebSearchEnabled).not.toHaveBeenCalled();
    expect(test.conversation.selectTemperature).not.toHaveBeenCalled();
    expect(test.conversation.selectApprovalMode).not.toHaveBeenCalled();
    expect(test.updatePermissionMode).not.toHaveBeenCalled();
    expect(test.showConversation).not.toHaveBeenCalled();

    gate.resolve(true);
    await sending;
  });

  it("blocks a new conversation while the controller is busy", () => {
    const test = createHarness();
    test.conversation.isBusy.value = true;

    test.coordinator.newConversation();

    expect(test.conversation.newConversation).not.toHaveBeenCalled();
    expect(test.notifications.warning).toHaveBeenCalledWith(
      "请先停止当前长篇回复，再新建对话。"
    );
    expect(test.showConversation).not.toHaveBeenCalled();
  });

  it("cancels after an awaited save when the semantic selection changes", async () => {
    const gate = deferred<boolean>();
    const test = createHarness();
    test.saveActiveEditorChanges.mockImplementation(() => gate.promise);
    const sending = test.coordinator.sendLongMessage();
    await waitForCall(test.saveActiveEditorChanges);

    test.activeSelection.value = selection("plot-design:book-line:other");
    gate.resolve(true);
    await sending;

    expect(test.refreshActiveWorkspace).not.toHaveBeenCalled();
    expect(test.conversation.sendLongMessage).not.toHaveBeenCalled();
    expect(test.notifications.info).toHaveBeenCalledWith(
      "长篇上下文、会话、模型设置或输入内容已切换，本次发送已取消。"
    );
  });

  it("cancels after an awaited save when the foreshadowing focus changes", async () => {
    const gate = deferred<boolean>();
    const test = createHarness();
    test.activeSelection.value = selection("plot-design:foreshadowing");
    test.foreshadowingFocus.value = {
      threadId: "foreshadow_first",
      beatId: "beat_first"
    };
    test.saveActiveEditorChanges.mockImplementation(() => gate.promise);
    const sending = test.coordinator.sendLongMessage();
    await waitForCall(test.saveActiveEditorChanges);

    test.foreshadowingFocus.value = {
      threadId: "foreshadow_second",
      beatId: "beat_second"
    };
    gate.resolve(true);
    await sending;

    expect(test.refreshActiveWorkspace).not.toHaveBeenCalled();
    expect(test.conversation.sendLongMessage).not.toHaveBeenCalled();
    expect(test.notifications.info).toHaveBeenCalledWith(
      "长篇上下文、会话、模型设置或输入内容已切换，本次发送已取消。"
    );
  });

  it("cancels after Catalog loading when the captured model changes", async () => {
    const gate = deferred<boolean>();
    const test = createHarness();
    test.ensureDocumentsLoaded.mockImplementation(() => gate.promise);
    const sending = test.coordinator.sendLongMessage();
    await waitForCall(test.ensureDocumentsLoaded);

    test.conversation.selectedModelId.value = "model-two";
    gate.resolve(true);
    await sending;

    expect(test.hydratedSnapshot).not.toHaveBeenCalled();
    expect(test.conversation.sendLongMessage).not.toHaveBeenCalled();
  });

  it("disposal invalidates and drains an active preflight silently", async () => {
    const gate = deferred<boolean>();
    const test = createHarness();
    test.ensureAgentSettingsLoaded.mockImplementation(() => gate.promise);
    const sending = test.coordinator.sendLongMessage();
    await nextTick();
    const disposing = test.coordinator.dispose();

    gate.resolve(true);
    await Promise.all([sending, disposing]);

    expect(test.conversation.sendLongMessage).not.toHaveBeenCalled();
    expect(test.sendPreflightPending.value).toBe(false);
    expect(test.notifications.info).not.toHaveBeenCalledWith(
      "长篇上下文、会话、模型设置或输入内容已切换，本次发送已取消。"
    );
  });

  it("stops a busy active controller before draining disposal", async () => {
    const gate = deferred<void>();
    const test = createHarness();
    test.conversation.sendLongMessage.mockImplementation(async () => {
      test.conversation.isBusy.value = true;
      await gate.promise;
      test.conversation.isBusy.value = false;
    });
    test.conversation.stopGeneration.mockImplementation(async () => {
      test.conversation.isBusy.value = false;
      gate.resolve();
      return true;
    });

    const sending = test.coordinator.sendLongMessage();
    await waitForCall(test.conversation.sendLongMessage);
    await test.coordinator.dispose();
    await sending;

    expect(test.conversation.stopGeneration).toHaveBeenCalledOnce();
    expect(test.sendPreflightPending.value).toBe(false);
  });

  it("delegates stop generation through its command port", async () => {
    const test = createHarness();

    await test.coordinator.stopGeneration();

    expect(test.stopGeneration).toHaveBeenCalledOnce();
  });
});

it("routes an opening action to drafting while preserving the selected model and settings", async () => {
  const test = createHarness();
  const planning = test.conversation.controller;
  planning.selectedModelId.value = "selected-model";
  planning.thinkingLevel.value = "off";
  planning.temperature.value = 0.6;
  const drafting = test.conversationForScope(`long:${BOOK_ID}:drafting`);
  await test.coordinator.dispatchWorkflowPrompt({
    prompt: "按已确认章卡写正文",
    role: "drafting",
    sendImmediately: false
  });
  expect(drafting.conversationRole.value).toBe("drafting");
  expect(drafting.draft.value).toBe("按已确认章卡写正文");
  expect(drafting.selectedModelId.value).toBe("selected-model");
  expect(drafting.temperature.value).toBe(0.6);
  await test.coordinator.dispose();
});
it.each(["planning", "drafting"] as const)(
  "waits for a saved %s conversation before filling and sending its opening prompt",
  async (role) => {
    const test = createHarness();
    const c = test.conversationForScope(`long:${BOOK_ID}:${role}`);
    const gate = deferred<boolean>();
    test.ensureAgentSettingsLoaded.mockImplementation(() => gate.promise);
    c.draft.value = "";
    test.coordinator.activeConversation.value!.selectedModelId.value =
      "selected-model";
    test.coordinator.activeConversation.value!.temperature.value = 0.6;
    c.sendLongMessage = vi.fn(async () => {
      expect(c.draft.value).toBe("先定故事框架");
      c.draft.value = "";
    });
    const sending = test.coordinator.dispatchWorkflowPrompt({
      prompt: "先定故事框架",
      role,
      sendImmediately: true
    });
    await nextTick();
    expect(c.draft.value).toBe("先定故事框架");
    expect(c.sendLongMessage).not.toHaveBeenCalled();
    gate.resolve(true);
    await sending;
    expect(c.sendLongMessage).toHaveBeenCalledOnce();
    expect(vi.mocked(c.overrideNextApprovalMode).mock.calls).toEqual([
      ["request-approval"],
      [null]
    ]);
    expect(c.selectedModelId.value).toBe("selected-model");
    expect(c.temperature.value).toBe(0.6);
    await test.coordinator.dispose();
  }
);
it("holds a guide draft when the workspace changes during preflight", async () => {
  const test = createHarness();
  const c = test.conversation.controller;
  c.draft.value = "【长篇向导 · 状态更新】";
  test.refreshActiveWorkspace.mockImplementation(async () => {
    test.workspaceIndex.value = {
      ...test.workspaceIndex.value,
      updatedAt: "2026-12-11T00:00:00Z"
    };
    return true;
  });
  await test.coordinator.sendLongMessage();
  expect(c.draft.value).toContain("状态更新");
  expect(c.sendLongMessage).not.toHaveBeenCalled();
  expect(c.overrideNextApprovalMode).not.toHaveBeenCalled();
  expect(test.notifications.info).toHaveBeenCalledOnce();
  await test.coordinator.dispose();
});
it("clears manual approval after a delayed guide draft fails and leaves ordinary turns alone", async () => {
  const test = createHarness();
  const c = test.conversation.controller;
  c.draft.value = "【长篇向导 · 本章章卡】\n准备";
  test.conversation.sendLongMessage.mockRejectedValueOnce(new Error("offline"));
  await test.coordinator.sendLongMessage();
  c.draft.value = "普通对话";
  await test.coordinator.sendLongMessage();
  expect(test.conversation.sendLongMessage).toHaveBeenCalledTimes(2);
  expect(vi.mocked(c.overrideNextApprovalMode).mock.calls).toEqual([
    ["request-approval"],
    [null]
  ]);
  await test.coordinator.dispose();
});
it("preserves an unsent draft in a restored workflow conversation", async () => {
  const test = createHarness();
  const c = test.conversationForScope(`long:${BOOK_ID}:drafting`);
  c.sessionId.value = "saved-role";
  c.draft.value = "未发送的正文";
  await test.coordinator.dispatchWorkflowPrompt({
    prompt: "试写",
    role: "drafting",
    sendImmediately: true
  });
  expect(c.draft.value).toBe("未发送的正文");
  expect(c.sendLongMessage).not.toHaveBeenCalled();
  await test.coordinator.dispose();
});
it.each(["failure", "switch-book", "dispose"] as const)(
  "does not overwrite a restored draft or send a stale opening prompt after role routing: %s",
  async (outcome) => {
    const test = createHarness();
    const c = test.conversationForScope(`long:${BOOK_ID}:planning`);
    const gate = deferred<boolean>();
    c.draft.value = "恢复的规划草稿";
    const before = c.draft.value;
    const sending = test.coordinator.dispatchWorkflowPrompt({
      prompt: "不应写入",
      role: "planning",
      sendImmediately: true
    });
    if (outcome === "switch-book") test.activeBookId.value = "another-book";
    if (outcome === "dispose") await test.coordinator.dispose();
    gate.resolve(outcome !== "failure");
    await sending;
    expect(c.draft.value).toBe(before);
    expect(test.conversation.sendLongMessage).not.toHaveBeenCalled();
    await test.coordinator.dispose();
  }
);
it("does not change role or overwrite the draft during a pending send", async () => {
  const test = createHarness();
  test.sendPreflightPending.value = true;
  const c = test.conversation.controller;
  const before = c.draft.value;
  await test.coordinator.dispatchWorkflowPrompt({
    prompt: "规划本卷",
    role: "planning",
    sendImmediately: true
  });
  expect(c.draft.value).toBe(before);
  expect(test.conversation.newConversation).not.toHaveBeenCalled();
  await test.coordinator.dispose();
});

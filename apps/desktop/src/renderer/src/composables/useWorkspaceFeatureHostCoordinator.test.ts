import type {
  MarketplaceSession,
  WorkspaceDirectorySettings
} from "@maomaoxiezuo/contracts";
import { createPinia, setActivePinia } from "pinia";
import { ref, shallowRef } from "vue";
import { describe, expect, it, vi } from "vitest";
import { useLazyLongBookDecomposition } from "./useLazyLongBookDecomposition";
import { useSettingsStore } from "../stores/settingsStore";
import { loadSettingsFeature } from "../components/loadSettingsFeature";
import { buildSettingsFeatureModule } from "./settingsFeatureModule";
import type { WorkspaceMainView } from "../stores/layoutStore";
import type { LongBookAnalysisController } from "../extras/long-book-analysis/useLongBookAnalysis";
import type { SubagentAuthoringController } from "./useSubagentAuthoring";
import {
  useWorkspaceFeatureHostCoordinator,
  type WorkspaceFeatureHostApi,
  type WorkspaceFeatureHostCoordinatorOptions
} from "./useWorkspaceFeatureHostCoordinator";

vi.mock("../components/loadSettingsFeature", () => ({
  loadSettingsFeature: vi.fn(async () => buildSettingsFeatureModule)
}));

function deferred<Value>() {
  let resolve!: (value: Value | PromiseLike<Value>) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<Value>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, reject, resolve };
}

function signedOutSession(): MarketplaceSession {
  return {
    authenticated: false,
    persistent: false,
    insecureTransport: false
  };
}

function signedInSession(displayName: string): MarketplaceSession {
  return {
    authenticated: true,
    persistent: true,
    insecureTransport: false,
    user: {
      id: `user-${displayName}`,
      username: displayName.toLocaleLowerCase(),
      displayName,
      avatarUrl: "",
      bio: "",
      createdAt: "2026-08-14T00:00:00.000Z"
    }
  };
}

interface HarnessOverrides {
  runtimeAvailable?: boolean;
  saveBeforeLeaving?: () => Promise<boolean>;
  ensureShortAnalysisLoaded?: () => Promise<unknown>;
  ensureAuthoringLoaded?: () => Promise<unknown>;
  loadDirectory?: () => Promise<WorkspaceDirectorySettings>;
  chooseDirectory?: () => Promise<WorkspaceDirectorySettings | null>;
  loadMarketplaceSession?: () => Promise<MarketplaceSession>;
  loadCloudAuthStatus?: NonNullable<
    WorkspaceFeatureHostApi["maomaoAuth"]
  >["getStatus"];
  loaderOverrides?: Partial<WorkspaceFeatureHostCoordinatorOptions["loaders"]>;
}

function createHarness(overrides: HarnessOverrides = {}) {
  setActivePinia(createPinia());
  const currentView = ref<"workspace" | "settings">("workspace");
  const settingsInitialCategory = ref("general");
  const workspaceMainView = ref<WorkspaceMainView>("conversation");
  const activeLongBookId = ref<string | null>(null);
  const settingsStore = useSettingsStore();
  const catalogSnapshot = shallowRef(null);
  const longBookAnalysisController =
    shallowRef<LongBookAnalysisController | null>(null);
  const authoringController = shallowRef<SubagentAuthoringController | null>(
    null
  );
  const saveBeforeLeaving = vi.fn(
    overrides.saveBeforeLeaving ?? (async () => true)
  );
  const newShortConversation = vi.fn();
  const newLongConversation = vi.fn();
  const ensureShortAnalysisLoaded = vi.fn(
    overrides.ensureShortAnalysisLoaded ?? (async () => undefined)
  );
  const ensureAuthoringLoaded = vi.fn(
    overrides.ensureAuthoringLoaded ?? (async () => undefined)
  );
  const marketplaceSession = vi.fn(
    overrides.loadMarketplaceSession ?? (async () => signedOutSession())
  );
  const listDirectory = vi.fn(
    overrides.loadDirectory ?? (async () => ({ path: "/workspace-a" }))
  );
  const chooseDirectory = vi.fn(
    overrides.chooseDirectory ?? (async () => ({ path: "/workspace-b" }))
  );
  const api: WorkspaceFeatureHostApi = {
    ...(overrides.loadCloudAuthStatus
      ? { maomaoAuth: { getStatus: vi.fn(overrides.loadCloudAuthStatus) } }
      : {}),
    marketplace: { session: marketplaceSession },
    workspaceDirectory: {
      list: listDirectory,
      choose: chooseDirectory
    }
  };
  let runtimeAvailable = overrides.runtimeAvailable ?? true;
  const loaders = {
    loadModelSettings: vi.fn(async () => undefined),
    loadShortAndScriptAgentSettings: vi.fn(async () => undefined),
    ensureLongAgentSettingsLoaded: vi.fn(async () => undefined),
    loadWorkspaceAgentSettings: vi.fn(async () => undefined),
    loadAgentTeamSettings: vi.fn(async () => undefined),
    loadLibraryAgentSettings: vi.fn(async () => undefined),
    loadCatalogSnapshot: vi.fn(async () => undefined),
    ...overrides.loaderOverrides
  } satisfies WorkspaceFeatureHostCoordinatorOptions["loaders"];
  const errors: string[] = [];
  const successes: string[] = [];
  const longBookDecomposition = useLazyLongBookDecomposition(() => undefined);
  const coordinator = useWorkspaceFeatureHostCoordinator({
    api: () => (runtimeAvailable ? api : undefined),
    view: {
      current: currentView,
      settingsInitialCategory,
      workspaceMain: workspaceMainView,
      activeLongBookId
    },
    settingsStore,
    catalogSnapshot,
    features: {
      longBookDecomposition,
      revisionAnalysis: {
        controller: shallowRef(null),
        ensureLoaded: vi.fn(async () => {})
      },
      shortBookAnalysis: {
        controller: shallowRef(null),
        ensureLoaded: ensureShortAnalysisLoaded
      },
      longBookAnalysis: {
        controller: longBookAnalysisController,
        ensureLoaded: vi.fn(async () => undefined)
      },
      subagentAuthoring: {
        controller: authoringController,
        ensureLoaded: ensureAuthoringLoaded
      }
    },
    actions: {
      saveActiveLongEditorBeforeLeaving: saveBeforeLeaving,
      newShortConversation,
      newLongConversation
    },
    loaders,
    notifications: {
      error: (message) => errors.push(message),
      success: (message) => successes.push(message)
    }
  });

  return {
    activeLongBookId,
    api,
    authoringController,
    chooseDirectory,
    coordinator,
    currentView,
    ensureAuthoringLoaded,
    ensureShortAnalysisLoaded,
    errors,
    listDirectory,
    longBookDecomposition,
    loaders,
    marketplaceSession,
    newLongConversation,
    newShortConversation,
    saveBeforeLeaving,
    settingsInitialCategory,
    settingsStore,
    successes,
    workspaceMainView,
    setRuntimeAvailable(value: boolean) {
      runtimeAvailable = value;
    }
  };
}

describe("useWorkspaceFeatureHostCoordinator", () => {
  it("opens the adaptation picker only after navigation succeeds and keeps normal decomposition separate", async () => {
    const h = createHarness();
    const host = h.coordinator;
    const mode = "long-book-decomposition";
    h.saveBeforeLeaving.mockResolvedValueOnce(false);
    await host.openWorkspaceDialog(mode, "adaptation-import");
    expect(h.longBookDecomposition.controller.value).toBeNull();
    await host.openWorkspaceDialog(mode, "adaptation-import");
    const controller = h.longBookDecomposition.controller.value!;
    expect(host.workspaceFeatureModule.value?.kind).toBe(mode);
    expect(controller.adaptationImportOpen.value).toBe(true);
    await host.openWorkspaceDialog(mode);
    expect(controller.adaptationImportOpen.value).toBe(false);
    const stale = host.openWorkspaceDialog(mode, "adaptation-import");
    host.showConversation();
    await stale;
    expect(controller.adaptationImportOpen.value).toBe(false);
    expect(host.activeFeature.value).toBe("conversation");
    h.longBookDecomposition.dispose();
    host.dispose();
  });

  it("opens the story block library and preselects light extraction on the return route", async () => {
    const h = createHarness();
    const host = h.coordinator;
    try {
      await host.openWorkspaceDialog("story-block-library");
      expect(host.workspaceFeatureModule.value?.kind).toBe("story-block-library");
      expect(h.longBookDecomposition.controller.value).toBeNull();
      await host.openWorkspaceDialog("long-book-decomposition", "story-blocks");
      expect(host.workspaceFeatureModule.value?.kind).toBe("long-book-decomposition");
      expect(h.longBookDecomposition.controller.value?.entryStoryBlocks.value).toBe(true);
      expect(h.longBookDecomposition.controller.value?.adaptationImportOpen.value).toBe(false);
      expect(h.longBookDecomposition.controller.value?.job.value).toBeNull();
    } finally {
      h.longBookDecomposition.dispose();
      host.dispose();
    }
  });

  it("prioritizes settings, then an open long workspace, then the selected main view", () => {
    const harness = createHarness();

    expect(harness.coordinator.activeFeature.value).toBe("conversation");
    harness.activeLongBookId.value = "long-book";
    expect(harness.coordinator.isLongWorkspaceActive.value).toBe(true);
    expect(harness.coordinator.activeFeature.value).toBe("long-workspace");
    harness.currentView.value = "settings";
    expect(harness.coordinator.activeFeature.value).toBe("settings");
    harness.workspaceMainView.value = "directory";
    expect(harness.coordinator.activeFeature.value).toBe("settings");
    harness.currentView.value = "workspace";
    expect(harness.coordinator.activeFeature.value).toBe("directory");
  });

  it("projects every feature descriptor and leaves both writing surfaces unwrapped", async () => {
    const harness = createHarness();

    expect(harness.coordinator.workspaceFeatureModule.value).toBeNull();
    harness.activeLongBookId.value = "long-book";
    expect(harness.coordinator.workspaceFeatureModule.value).toBeNull();
    harness.activeLongBookId.value = null;

    const featureKinds = [
      "directory",
      "style-comparison",
      "long-book-transformation",
      "revision-analysis",
      "agent-team",
      "marketplace",
      "cloud-backup",
      "zhuque-detection",
      "fanqie-download"
    ] as const;
    for (const feature of featureKinds) {
      harness.workspaceMainView.value = feature;
      expect(harness.coordinator.workspaceFeatureModule.value?.kind).toBe(
        feature
      );
    }

    await harness.coordinator.openSettings("appearance");
    const settingsModule = harness.coordinator.workspaceFeatureModule.value;
    expect(settingsModule?.kind).toBe("settings");
    expect(
      settingsModule?.kind === "settings"
        ? settingsModule.initialCategory
        : undefined
    ).toBe("appearance");
  });

  it("opens style comparison through the save guard and loads available models", async () => {
    const harness = createHarness();
    await harness.coordinator.openWorkspaceDialog("style-comparison");
    expect(harness.saveBeforeLeaving).toHaveBeenCalledOnce();
    expect(harness.loaders.loadModelSettings).toHaveBeenCalledOnce();
    expect(harness.coordinator.workspaceFeatureModule.value).toEqual({
      kind: "style-comparison",
      models: [],
      preferredModelId: null
    });
    const blocked = createHarness({ saveBeforeLeaving: async () => false });
    await blocked.coordinator.openWorkspaceDialog("style-comparison");
    expect(blocked.workspaceMainView.value).toBe("conversation");
  });

  it("opens long-book transformation through the save guard and loads models", async () => {
    const harness = createHarness();
    await harness.coordinator.openWorkspaceDialog("long-book-transformation");
    expect(harness.saveBeforeLeaving).toHaveBeenCalledOnce();
    expect(harness.loaders.loadModelSettings).toHaveBeenCalledOnce();
    expect(harness.coordinator.workspaceFeatureModule.value?.kind).toBe(
      "long-book-transformation"
    );
  });

  it("routes new conversations using the current long-book identity", () => {
    const harness = createHarness();

    harness.coordinator.newConversation();
    harness.activeLongBookId.value = "long-book";
    harness.coordinator.newConversation();

    expect(harness.newShortConversation).toHaveBeenCalledOnce();
    expect(harness.newLongConversation).toHaveBeenCalledOnce();
  });

  it("blocks every feature navigation and all dependent loads when saving fails", async () => {
    const harness = createHarness({
      saveBeforeLeaving: async () => false
    });

    await harness.coordinator.openWorkspaceDialog("directory");
    await harness.coordinator.openSettings("custom-models");
    await harness.coordinator.openWorkspaceDialog("short-book-analysis");
    await harness.coordinator.openSettings();
    await harness.coordinator.openAgentTeams();
    await harness.coordinator.openMarketplace();
    await harness.coordinator.openCloudBackup();

    expect(harness.currentView.value).toBe("workspace");
    expect(harness.workspaceMainView.value).toBe("conversation");
    expect(harness.ensureShortAnalysisLoaded).not.toHaveBeenCalled();
    expect(harness.ensureAuthoringLoaded).not.toHaveBeenCalled();
    expect(harness.listDirectory).not.toHaveBeenCalled();
    expect(
      Object.values(harness.loaders).every(
        (loader) => vi.mocked(loader).mock.calls.length === 0
      )
    ).toBe(true);
  });

  it("opens cloud skills through the editor save guard", async () => {
    const harness = createHarness();
    await harness.coordinator.openMarketplace();
    expect(harness.coordinator.workspaceFeatureModule.value).toMatchObject({
      kind: "marketplace",
      catalogSnapshot: null
    });
    expect(harness.marketplaceSession).not.toHaveBeenCalled();
    harness.workspaceMainView.value = "directory";
    harness.saveBeforeLeaving.mockResolvedValue(false);
    await harness.coordinator.openMarketplace();
    expect(harness.workspaceMainView.value).toBe("directory");
  });

  it("does not let a late analysis or team load replace a newer page", async () => {
    const analysis = deferred<void>();
    const authoring = deferred<void>();
    const harness = createHarness({
      ensureShortAnalysisLoaded: () => analysis.promise,
      ensureAuthoringLoaded: () => authoring.promise
    });

    const analysisNavigation = harness.coordinator.openWorkspaceDialog(
      "short-book-analysis"
    );
    await Promise.resolve();
    await harness.coordinator.openCloudBackup();
    analysis.resolve();
    await analysisNavigation;
    expect(harness.workspaceMainView.value).toBe("cloud-backup");

    const teamNavigation = harness.coordinator.openAgentTeams();
    await Promise.resolve();
    await harness.coordinator.openMarketplace();
    authoring.resolve();
    await teamNavigation;
    expect(harness.workspaceMainView.value).toBe("marketplace");
    expect(harness.loaders.loadAgentTeamSettings).not.toHaveBeenCalled();
  });

  it("does not let a lazy feature replace an external conversation navigation", async () => {
    const analysis = deferred<void>();
    const harness = createHarness({
      ensureShortAnalysisLoaded: () => analysis.promise
    });

    harness.workspaceMainView.value = "directory";
    const analysisNavigation = harness.coordinator.openWorkspaceDialog(
      "short-book-analysis"
    );
    await Promise.resolve();
    harness.coordinator.showConversation();
    analysis.resolve();
    await analysisNavigation;

    expect(harness.workspaceMainView.value).toBe("conversation");
    expect(harness.loaders.loadModelSettings).not.toHaveBeenCalled();
  });

  it("reports an active lazy-feature failure but suppresses a stale failure", async () => {
    const activeHarness = createHarness({
      ensureShortAnalysisLoaded: async () => {
        throw new Error("短篇拆书模块不可用");
      }
    });
    await activeHarness.coordinator.openWorkspaceDialog("short-book-analysis");
    expect(activeHarness.errors).toEqual(["短篇拆书模块不可用"]);
    expect(activeHarness.workspaceMainView.value).toBe("conversation");

    const pending = deferred<void>();
    const staleHarness = createHarness({
      ensureAuthoringLoaded: () => pending.promise
    });
    const teamNavigation = staleHarness.coordinator.openAgentTeams();
    await Promise.resolve();
    await staleHarness.coordinator.openCloudBackup();
    pending.reject(new Error("旧团队加载失败"));
    await teamNavigation;
    expect(staleHarness.errors).toEqual([]);
  });

  it("loads only the dependencies owned by conversation and long writing", async () => {
    const harness = createHarness();

    await harness.coordinator.ensureActiveFeatureDependencies("conversation");
    expect(harness.loaders.loadModelSettings).toHaveBeenCalledTimes(1);
    expect(
      harness.loaders.loadShortAndScriptAgentSettings
    ).toHaveBeenCalledTimes(1);
    expect(harness.loaders.loadAgentTeamSettings).toHaveBeenCalledTimes(1);

    await harness.coordinator.ensureActiveFeatureDependencies("long-workspace");
    expect(harness.loaders.loadModelSettings).toHaveBeenCalledTimes(2);
    expect(harness.loaders.ensureLongAgentSettingsLoaded).toHaveBeenCalledTimes(
      1
    );
    expect(harness.loaders.loadAgentTeamSettings).toHaveBeenCalledTimes(2);

    await harness.coordinator.ensureActiveFeatureDependencies("directory");
    expect(harness.loaders.loadModelSettings).toHaveBeenCalledTimes(2);
  });

  it("loads shared settings data for every settings category", async () => {
    const harness = createHarness();

    await harness.coordinator.openSettings("general");
    expect(harness.currentView.value).toBe("settings");
    expect(harness.loaders.loadModelSettings).toHaveBeenCalledOnce();
    expect(harness.loaders.loadWorkspaceAgentSettings).toHaveBeenCalledOnce();
    expect(harness.loaders.loadLibraryAgentSettings).toHaveBeenCalledOnce();

    harness.coordinator.closeSettings();
    await harness.coordinator.openSettings("official-models");
    expect(harness.loaders.loadModelSettings).toHaveBeenCalledTimes(2);
  });

  it("keeps the current page usable when a settings chunk cannot load", async () => {
    const harness = createHarness();
    harness.workspaceMainView.value = "directory";
    vi.mocked(loadSettingsFeature).mockRejectedValueOnce(
      new TypeError("Failed to fetch dynamically imported module")
    );

    await harness.coordinator.openSettings();

    expect(harness.currentView.value).toBe("workspace");
    expect(harness.workspaceMainView.value).toBe("directory");
    expect(harness.errors).toEqual([
      "设置页面加载失败，请稍后重试或重新启动应用。"
    ]);
    expect(harness.loaders.loadWorkspaceAgentSettings).not.toHaveBeenCalled();

    await harness.coordinator.openSettings();
    expect(harness.currentView.value).toBe("settings");
  });

  it("waits for settings assets and ignores completion after newer navigation", async () => {
    const pending = deferred<typeof buildSettingsFeatureModule>();
    const loading = vi.fn(() => pending.promise);
    vi.mocked(loadSettingsFeature).mockImplementationOnce(loading);
    const harness = createHarness();
    const opening = harness.coordinator.openSettings("official-models");
    await vi.waitFor(() => expect(loading).toHaveBeenCalledOnce());
    expect(harness.currentView.value).toBe("workspace");

    await harness.coordinator.openCloudBackup();
    pending.resolve(buildSettingsFeatureModule);
    await opening;

    expect(harness.currentView.value).toBe("workspace");
    expect(harness.workspaceMainView.value).toBe("cloud-backup");
  });

  it("contains rejecting background loaders without changing the selected page", async () => {
    const harness = createHarness({
      loaderOverrides: {
        loadCatalogSnapshot: async () => {
          throw new Error("Catalog unavailable");
        }
      }
    });

    await expect(
      harness.coordinator.openMarketplace()
    ).resolves.toBeUndefined();
    await Promise.resolve();
    expect(harness.workspaceMainView.value).toBe("marketplace");
    expect(harness.errors).toEqual([]);
  });

  it("loads and chooses a workspace directory with cancellation, errors, and single-flight guards", async () => {
    const harness = createHarness();

    await harness.coordinator.loadWorkspaceDirectory();
    expect(harness.settingsStore.workspaceDirectoryPath).toBe("/workspace-a");

    await harness.coordinator.chooseWorkspaceDirectory();
    expect(harness.settingsStore.workspaceDirectoryPath).toBe("/workspace-b");
    expect(harness.successes).toEqual([
      "工作目录已切换；现有项目保持原位置不变"
    ]);

    const cancelled = createHarness({
      chooseDirectory: async () => null
    });
    await cancelled.coordinator.chooseWorkspaceDirectory();
    expect(cancelled.settingsStore.workspaceDirectoryPath).toBeNull();
    expect(cancelled.successes).toEqual([]);

    const failed = createHarness({
      loadDirectory: async () => {
        throw new Error("目录读取失败");
      },
      chooseDirectory: async () => {
        throw new Error("目录切换失败");
      }
    });
    await failed.coordinator.loadWorkspaceDirectory();
    await failed.coordinator.chooseWorkspaceDirectory();
    expect(failed.errors).toEqual(["目录读取失败", "目录切换失败"]);

    const pendingChoice = deferred<WorkspaceDirectorySettings | null>();
    const guarded = createHarness({
      chooseDirectory: () => pendingChoice.promise
    });
    const firstChoice = guarded.coordinator.chooseWorkspaceDirectory();
    await guarded.coordinator.chooseWorkspaceDirectory();
    expect(guarded.chooseDirectory).toHaveBeenCalledOnce();
    pendingChoice.resolve({ path: "/workspace-c" });
    await firstChoice;
  });

  it("loads the Maomao account name without contacting the upstream marketplace", async () => {
    const harness = createHarness({
      loadCloudAuthStatus: async () => ({
        success: true,
        data: {
          authenticated: true,
          user: {
            id: "cloud-user",
            username: "writer",
            displayName: "Cloud Writer"
          },
          baseUrl: "https://example.test"
        }
      })
    });
    await harness.coordinator.openMarketplace();
    await harness.coordinator.loadMarketplaceSession();
    expect(harness.coordinator.marketplaceDisplayName.value).toBe(
      "Cloud Writer"
    );
    expect(harness.coordinator.workspaceFeatureModule.value?.kind).toBe(
      "marketplace"
    );
    expect(harness.marketplaceSession).not.toHaveBeenCalled();
  });

  it("does not fall back to upstream discovery when cloud auth is absent or fails", async () => {
    const absent = createHarness();
    await absent.coordinator.loadMarketplaceSession();
    expect(absent.marketplaceSession).not.toHaveBeenCalled();
    const failed = createHarness({
      loadCloudAuthStatus: async () => {
        throw new Error("Cloud unavailable");
      }
    });
    await expect(
      failed.coordinator.loadMarketplaceSession()
    ).resolves.toBeUndefined();
    expect(failed.marketplaceSession).not.toHaveBeenCalled();
    expect(failed.errors).toEqual([]);
  });

  it("ignores late cloud account results after dispose", async () => {
    const pending =
      deferred<
        Awaited<
          ReturnType<
            NonNullable<WorkspaceFeatureHostApi["maomaoAuth"]>["getStatus"]
          >
        >
      >();
    const harness = createHarness({
      loadCloudAuthStatus: () => pending.promise
    });
    const loading = harness.coordinator.loadMarketplaceSession();
    harness.coordinator.dispose();
    pending.resolve({
      success: true,
      data: {
        authenticated: true,
        user: { id: "cloud-user", username: "late" }
      }
    });
    await loading;
    await harness.coordinator.openCloudBackup();
    harness.coordinator.applyMarketplaceSession(signedInSession("Late User"));
    expect(harness.workspaceMainView.value).toBe("conversation");
    expect(harness.coordinator.marketplaceDisplayName.value).toBeUndefined();
    expect(harness.marketplaceSession).not.toHaveBeenCalled();
  });
});

import { nextTick } from "vue";
import { getActivePinia } from "pinia";
import type {
  AgentTeamMemberModelInput,
  AgentTeamProfileView,
  MaomaoxiezuoApi,
  ModelConfig
} from "@maomaoxiezuo/contracts/renderer";
import type { CreateCreativeBookPayload } from "../components/WorkspaceDialogLayer.types";
import { getActiveLocale } from "../i18n";
import { uiMessage } from "../ui-feedback";
import {
  defaultSlotForDualModel,
  detectDualModelPreset,
  isLightweightDraftingModel,
  isReviewerTeamMember,
  resolveFastReviewPreset
} from "../utils/dualModelPresets";
import {
  agentTeamMemberParentId,
  classifyAgentTeamMemberRole
} from "@maomaoxiezuo/contracts/renderer";
import {
  type DualModelStageCategory,
  type DualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";
import {
  genreStyleAnchorForBook,
  webnovelGenreSuiteAnchorBody,
  webnovelNarrativeModeBody,
  webnovelTrackPresetBody
} from "../utils/webnovelOnboardingPrompts";
import {
  DEFAULT_WEBNOVEL_NARRATIVE_MODE,
  upsertGenreSuiteInAgentsMd,
  upsertNarrativeModeInAgentsMd,
  upsertStyleAnchorInAgentsMd,
  upsertTrackPresetInAgentsMd
} from "@maomaoxiezuo/contracts/renderer";
import type { WebnovelNarrativeMode } from "@maomaoxiezuo/contracts/renderer";
import { mergeBookAgentsMd } from "../utils/bookAgentsMd";
import { useSettingsStore } from "../stores/settingsStore";
import { updateDualModelWorkflowPreferences } from "../utils/dualModelWorkflowPreferences";

export interface CreateBookWebnovelStagePatch {
  modelId?: string;
  thinkingLevel?: NonNullable<
    DualModelWorkflowPreferences["planning"]["thinkingLevel"]
  >;
  temperature?: number;
  teamMode?: "team" | "normal";
}

export interface CreateBookWebnovelSetupContext {
  api?(): MaomaoxiezuoApi | undefined;
  models?: readonly ModelConfig[];
  preferences: DualModelWorkflowPreferences;
  currentCategory(): DualModelStageCategory | null;
  isBookActive?(bookId: string, workspaceType: "short" | "long"): boolean;
  savePreferences?(value: DualModelWorkflowPreferences): boolean;
  applyStage(patch: CreateBookWebnovelStagePatch): void;
  openWorkflowHub(): void;
  drainConversationRegistry?(): Promise<void>;
  dispatchPrompt?(payload: {
    prompt: string;
    sendImmediately: boolean;
  }): Promise<void>;
}

function pickedSkillIds(input: CreateCreativeBookPayload): string[] {
  return Object.values(input.linkedSkillIdsByKind ?? {})
    .flatMap((values) => values ?? [])
    .filter((id) => id.startsWith("cloud:"));
}

function recommendedPreferences(
  current: DualModelWorkflowPreferences,
  models: readonly ModelConfig[]
): DualModelWorkflowPreferences {
  if (models.length === 0) return current;
  if (current.planning.modelId || current.drafting.modelId) return current;
  const planning =
    models.find((model) => !isLightweightDraftingModel(model)) ?? models[0]!;
  const drafting =
    models.find((model) => !isLightweightDraftingModel(model)) ?? planning;
  return {
    ...current,
    enabled: true,
    onboardingDismissed: true,
    planning: {
      modelId: planning.id,
      ...defaultSlotForDualModel("planning", planning)
    },
    drafting: {
      modelId: drafting.id,
      ...defaultSlotForDualModel("drafting", drafting)
    }
  };
}

async function bindRecommendedTeam(
  api: MaomaoxiezuoApi,
  input: CreateCreativeBookPayload,
  bookId: string,
  settingsStore: ReturnType<typeof useSettingsStore> | undefined
): Promise<AgentTeamProfileView | null> {
  const type = input.workspaceType;
  const selectedId = input.linkedAgentTeamIds?.[0];
  if (type === "long" && !selectedId) return null;
  const catalog = await api.agentTeams.list();
  if (type === "long") {
    const boundTeamId = catalog.bookBindings?.[bookId]?.[0];
    return catalog.teams.find((team) => team.id === boundTeamId) ?? null;
  }
  const team =
    catalog.teams.find((candidate) => candidate.id === selectedId) ??
    catalog.teams.find(
      (candidate) =>
        candidate.workspaceType === type &&
        candidate.id.includes("webnovel-short")
    ) ??
    catalog.teams.find((candidate) => candidate.workspaceType === type);
  if (!team) return null;
  const snapshot = selectedId
    ? catalog
    : await api.agentTeams.setBookBinding({
        bookId,
        workspaceType: type,
        teamIds: [team.id]
      });
  settingsStore?.markLoaded("agentTeams", snapshot);
  return team;
}

async function syncTeamModels(
  api: MaomaoxiezuoApi,
  team: AgentTeamProfileView,
  input: CreateCreativeBookPayload,
  preferences: DualModelWorkflowPreferences,
  models: readonly ModelConfig[],
  settingsStore: ReturnType<typeof useSettingsStore> | undefined
): Promise<boolean> {
  const parent = input.workspaceType === "long" ? "long" : input.workspaceType;
  const parentAgentId = agentTeamMemberParentId(team, parent);
  const members =
    team.settings.teams.find((group) => group.parentAgentId === parentAgentId)
      ?.subagents ?? [];
  const enabledMembers = members.filter((member) => member.enabled);
  const bindings: AgentTeamMemberModelInput[] = enabledMembers.flatMap(
    (member) => {
      const kind = classifyAgentTeamMemberRole(member);
      const slot = preferences[kind];
      if (!slot.modelId) return [];
      const model = models.find((candidate) => candidate.id === slot.modelId);
      const thinkingLevel =
        kind === "planning" &&
        model &&
        slot.thinkingLevel &&
        detectDualModelPreset(
          "planning",
          {
            thinkingLevel: slot.thinkingLevel,
            ...(slot.temperature !== undefined
              ? { temperature: slot.temperature }
              : {})
          },
          model
        ) !== "custom" &&
        isReviewerTeamMember({ id: member.id, name: member.name })
          ? resolveFastReviewPreset(model).thinkingLevel
          : slot.thinkingLevel;
      return [
        {
          teamId: team.id,
          parentAgentId,
          memberId: member.id,
          modelId: slot.modelId,
          ...(thinkingLevel ? { thinkingLevel } : {}),
          ...(thinkingLevel === "off" && slot.temperature !== undefined
            ? { temperature: slot.temperature }
            : {})
        }
      ];
    }
  );
  if (bindings.length) {
    const snapshot = await api.agentTeams.setMemberModels({ bindings });
    settingsStore?.markLoaded("agentTeams", snapshot);
  }
  return enabledMembers.length > 0 && bindings.length === enabledMembers.length;
}

async function bindRecommendedSkills(
  api: MaomaoxiezuoApi,
  input: CreateCreativeBookPayload,
  bookId: string,
  presetId: NonNullable<
    CreateCreativeBookPayload["webnovelSetup"]
  >["trackPresetId"]
): Promise<void> {
  if (input.workspaceType === "long" || pickedSkillIds(input).length) return;
  const cloudSkills = api.maomaoCloudSkills;
  if (!cloudSkills) return;
  const catalog = await cloudSkills.syncCatalog();
  const preferred = [
    "maomao-webnovel-exemplars",
    "maomao-webnovel-short-structure",
    "maomao-webnovel-short-prose",
    ...(presetId !== "short_twist" && presetId !== "none"
      ? ["maomao-webnovel-long-pacing"]
      : [])
  ];
  const cloudRefs = preferred
    .filter((id) => catalog.items.some((item) => item.skillId === id))
    .map((id) => `cloud:${id}`);
  if (!cloudRefs.length) return;
  const snapshot = await api.catalog.index();
  const book = snapshot.books.find((item) => item.id === bookId);
  if (!book || book.projectRevision === undefined)
    throw new Error("Created book cannot be safely updated.");
  await api.catalog.updateBook({
    bookId,
    baseProjectRevision: book.projectRevision,
    linkedMaterialIdsByKind: book.linkedMaterialIdsByKind,
    linkedSkillIdsByKind: { general: [], plot: cloudRefs, style: [], other: [] }
  });
}

export async function applyCreateBookWebnovelSetup(
  bookId: string,
  input: CreateCreativeBookPayload,
  context: CreateBookWebnovelSetupContext
): Promise<void> {
  const setup = input.webnovelSetup;
  if (!setup) return;
  await nextTick();
  const api = context.api?.() ?? window.maomaoxiezuo;
  const settingsStore = getActivePinia() ? useSettingsStore() : undefined;
  const models = context.models ?? settingsStore?.modelSettings?.models ?? [];
  const savePreferences =
    context.savePreferences ?? updateDualModelWorkflowPreferences;
  if (input.workspaceType === "script") return;
  const workspaceType = input.workspaceType;
  const isStillActive = () =>
    context.isBookActive?.(bookId, workspaceType) ?? true;
  const afterCreateAction =
    setup.afterCreateAction ??
    (setup.openWorkflowHubAfterCreate ? "open-hub" : "workspace");
  const finish = async () => {
    if (!isStillActive()) return;
    if (afterCreateAction === "open-hub") context.openWorkflowHub();
    else if (
      afterCreateAction === "start-chat" &&
      setup.initialPrompt?.trim() &&
      context.dispatchPrompt
    ) {
      await context.drainConversationRegistry?.();
      if (!isStillActive()) return;
      await context.dispatchPrompt({
        prompt: setup.initialPrompt.trim(),
        sendImmediately: true
      });
    }
  };
  if (!api) {
    uiMessage.warning("作品已创建，但网文预设服务暂不可用。");
    await finish();
    return;
  }
  const book = {
    id: bookId,
    title: input.title,
    workspaceType: input.workspaceType
  };
  const narrativeMode: WebnovelNarrativeMode =
    setup.narrativeMode ?? DEFAULT_WEBNOVEL_NARRATIVE_MODE;

  if (!setup.applyWebnovelPreset) {
    try {
      const saved = await mergeBookAgentsMd(api, book, (content) =>
        upsertNarrativeModeInAgentsMd(
          content,
          webnovelNarrativeModeBody(getActiveLocale(), narrativeMode)
        )
      );
      if (!saved.ok)
        uiMessage.warning("作品已创建，但创作轨道未能写入 AGENTS.md。");
    } catch {
      uiMessage.warning("作品已创建，但创作轨道未能写入 AGENTS.md。");
    }
    await finish();
    return;
  }

  try {
    const body = webnovelTrackPresetBody(
      getActiveLocale(),
      setup.trackPresetId
    );
    const anchor = genreStyleAnchorForBook(
      input.workspaceType,
      input.genre,
      input.title,
      setup.trackPresetId,
      narrativeMode,
      setup.genreSuiteId
    );
    const suiteBody = webnovelGenreSuiteAnchorBody(
      workspaceType,
      input.genre,
      setup.genreSuiteId
    );
    const merged = await mergeBookAgentsMd(api, book, (content) => {
      let nextContent = content;
      if (setup.trackPresetId !== "none") {
        const tracked = upsertTrackPresetInAgentsMd(content, body);
        if (!tracked.ok) return tracked;
        nextContent = tracked.content;
      }
      const mode = upsertNarrativeModeInAgentsMd(
        nextContent,
        webnovelNarrativeModeBody(getActiveLocale(), narrativeMode)
      );
      if (!mode.ok) return mode;
      const suite = upsertGenreSuiteInAgentsMd(mode.content, suiteBody);
      if (!suite.ok || !anchor) return suite;
      return upsertStyleAnchorInAgentsMd(suite.content, anchor);
    });
    if (!merged.ok)
      uiMessage.warning(
        merged.reason || "作品已创建，但赛道或文风锚点未能写入。"
      );
  } catch {
    uiMessage.warning("作品已创建，但赛道或文风锚点未能写入。");
  }

  const preferences =
    setup.dualModelPreferences ??
    recommendedPreferences(context.preferences, models);
  let preferencesSaved = true;
  if (setup.dualModelPreferences || preferences !== context.preferences) {
    if (!savePreferences(preferences)) {
      preferencesSaved = false;
      uiMessage.warning("作品已创建，但双模型预设未能保存。");
    }
  } else if (!context.preferences.onboardingDismissed) {
    preferencesSaved = savePreferences({
      ...context.preferences,
      enabled: true,
      onboardingDismissed: true
    });
  }
  if (preferencesSaved && isStillActive()) {
    const category = context.currentCategory() ?? "planning";
    const slot = preferences[category];
    const model = slot?.modelId
      ? models.find((item) => item.id === slot.modelId)
      : undefined;
    if (model && slot) {
      const defaults = defaultSlotForDualModel(category, model);
      const thinkingLevel = slot.thinkingLevel ?? defaults.thinkingLevel;
      const temperature = slot.temperature ?? defaults.temperature;
      context.applyStage({
        modelId: model.id,
        thinkingLevel,
        ...(thinkingLevel === "off" && temperature !== undefined
          ? { temperature }
          : {})
      });
    }
  }

  try {
    const team = await bindRecommendedTeam(api, input, bookId, settingsStore);
    if (team) {
      const allMembersBound = await syncTeamModels(
        api,
        team,
        input,
        preferences,
        models,
        settingsStore
      );
      if (isStillActive()) {
        const planningSlot = preferences.planning;
        const planningModel =
          preferences.enabled && allMembersBound
            ? models.find((item) => item.id === planningSlot.modelId)
            : undefined;
        if (planningModel) {
          const defaults = defaultSlotForDualModel("planning", planningModel);
          const thinkingLevel =
            planningSlot.thinkingLevel ?? defaults.thinkingLevel;
          const temperature = planningSlot.temperature ?? defaults.temperature;
          context.applyStage({
            teamMode: "team",
            modelId: planningModel.id,
            thinkingLevel,
            ...(thinkingLevel === "off" && temperature !== undefined
              ? { temperature }
              : {})
          });
        } else {
          context.applyStage({ teamMode: "team" });
        }
      }
    }
  } catch {
    uiMessage.warning("作品已创建，但推荐云端团队未能绑定。");
  }
  try {
    await bindRecommendedSkills(api, input, bookId, setup.trackPresetId);
  } catch {
    uiMessage.warning("作品已创建，但推荐云端技能未能绑定。");
  }
  await finish();
}

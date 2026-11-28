import { nextTick } from "vue";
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
  isLightweightDraftingModel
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
  webnovelTrackPresetBody
} from "../utils/webnovelOnboardingPrompts";
import {
  upsertStyleAnchorInAgentsMd,
  upsertTrackPresetInAgentsMd
} from "@maomaoxiezuo/contracts/renderer";
import { mergeBookAgentsMd } from "../utils/bookAgentsMd";

export interface CreateBookWebnovelStagePatch {
  modelId?: string;
  thinkingLevel?: NonNullable<
    DualModelWorkflowPreferences["planning"]["thinkingLevel"]
  >;
  temperature?: number;
  teamMode?: "team" | "normal";
}

export interface CreateBookWebnovelSetupContext {
  api(): MaomaoxiezuoApi | undefined;
  models: readonly ModelConfig[];
  preferences: DualModelWorkflowPreferences;
  currentCategory(): DualModelStageCategory | null;
  isBookActive?(bookId: string, workspaceType: "short" | "long"): boolean;
  savePreferences(value: DualModelWorkflowPreferences): boolean;
  applyStage(patch: CreateBookWebnovelStagePatch): void;
  openWorkflowHub(): void;
}

function pickedSkillIds(input: CreateCreativeBookPayload): string[] {
  return Object.values(input.linkedSkillIdsByKind ?? {})
    .flatMap((values) => values ?? [])
    .filter((id) => id.startsWith("cloud:"));
}

function selectedTeamIds(input: CreateCreativeBookPayload): string[] {
  return input.linkedAgentTeamIds ?? [];
}

function recommendedPreferences(
  current: DualModelWorkflowPreferences,
  models: readonly ModelConfig[]
): DualModelWorkflowPreferences {
  if (
    current.planning.modelId ||
    current.drafting.modelId ||
    models.length === 0
  )
    return current;
  const planning = models[0]!;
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
  bookId: string
): Promise<AgentTeamProfileView | null> {
  const catalog = await api.agentTeams.list();
  const type = input.workspaceType;
  const selectedId = selectedTeamIds(input)[0];
  const team =
    catalog.teams.find((candidate) => candidate.id === selectedId) ??
    catalog.teams.find(
      (candidate) =>
        candidate.workspaceType === type &&
        candidate.id.includes(
          type === "long" ? "webnovel-long" : "webnovel-short"
        )
    ) ??
    catalog.teams.find((candidate) => candidate.workspaceType === type);
  if (!team) return null;
  if (!selectedId)
    await api.agentTeams.setBookBinding({
      bookId,
      workspaceType: type,
      teamIds: [team.id]
    });
  return team;
}

async function syncTeamModels(
  api: MaomaoxiezuoApi,
  team: AgentTeamProfileView,
  input: CreateCreativeBookPayload,
  preferences: DualModelWorkflowPreferences
): Promise<void> {
  const parent = input.workspaceType === "long" ? "long" : input.workspaceType;
  const parentAgentId = agentTeamMemberParentId(team, parent);
  const members =
    team.settings.teams.find((group) => group.parentAgentId === parentAgentId)
      ?.subagents ?? [];
  const bindings: AgentTeamMemberModelInput[] = members
    .filter((member) => member.enabled)
    .flatMap((member) => {
      const kind = classifyAgentTeamMemberRole(member);
      const slot = preferences[kind];
      if (!slot.modelId) return [];
      return [
        {
          teamId: team.id,
          parentAgentId,
          memberId: member.id,
          modelId: slot.modelId,
          ...(slot.thinkingLevel ? { thinkingLevel: slot.thinkingLevel } : {}),
          ...(slot.thinkingLevel === "off" && slot.temperature !== undefined
            ? { temperature: slot.temperature }
            : {})
        }
      ];
    });
  if (bindings.length) await api.agentTeams.setMemberModels({ bindings });
}

async function bindRecommendedSkills(
  api: MaomaoxiezuoApi,
  input: CreateCreativeBookPayload,
  bookId: string,
  presetId: NonNullable<
    CreateCreativeBookPayload["webnovelSetup"]
  >["trackPresetId"]
): Promise<void> {
  if (pickedSkillIds(input).length) return;
  const cloudSkills = api.maomaoCloudSkills;
  if (!cloudSkills) return;
  const catalog = await cloudSkills.syncCatalog();
  const preferred = [
    "maomao-webnovel-exemplars",
    input.workspaceType === "long"
      ? "maomao-webnovel-long-prose"
      : "maomao-webnovel-short-prose",
    ...(presetId === "short_twist"
      ? ["maomao-webnovel-short-structure"]
      : ["maomao-webnovel-long-pacing"])
  ];
  const cloudRefs = preferred
    .filter((id) => catalog.items.some((item) => item.skillId === id))
    .map((id) => `cloud:${id}`);
  if (!cloudRefs.length) return;
  const links = { general: [], plot: cloudRefs, style: [], other: [] };
  if (input.workspaceType === "long") {
    const summary = (await api.long.list()).books.find(
      (book) => book.id === bookId
    );
    if (!summary) throw new Error("Created long book was not found.");
    await api.long.updateBindings({
      bookId,
      linkedMaterialIdsByKind: summary.linkedMaterialIdsByKind,
      linkedSkillIdsByKind: links,
      ...(summary.linkedResourceStageScopes
        ? { linkedResourceStageScopes: summary.linkedResourceStageScopes }
        : {})
    });
  } else {
    const snapshot = await api.catalog.index();
    const book = snapshot.books.find((item) => item.id === bookId);
    if (!book || book.projectRevision === undefined)
      throw new Error("Created book cannot be safely updated.");
    await api.catalog.updateBook({
      bookId,
      baseProjectRevision: book.projectRevision,
      linkedMaterialIdsByKind: book.linkedMaterialIdsByKind,
      linkedSkillIdsByKind: links
    });
  }
}

export async function applyCreateBookWebnovelSetup(
  bookId: string,
  input: CreateCreativeBookPayload,
  context: CreateBookWebnovelSetupContext
): Promise<void> {
  const setup = input.webnovelSetup;
  if (!setup?.applyWebnovelPreset) return;
  await nextTick();
  const api = context.api();
  if (input.workspaceType === "script") return;
  const bookActive =
    context.isBookActive?.(bookId, input.workspaceType) ?? true;
  if (!api) {
    uiMessage.warning("作品已创建，但网文预设服务暂不可用。");
    if (setup.openWorkflowHubAfterCreate && bookActive)
      context.openWorkflowHub();
    return;
  }
  const book = {
    id: bookId,
    title: input.title,
    workspaceType: input.workspaceType
  };

  try {
    const body = webnovelTrackPresetBody(
      getActiveLocale(),
      setup.trackPresetId
    );
    const anchor = genreStyleAnchorForBook(
      input.workspaceType,
      input.genre,
      input.title,
      setup.trackPresetId
    );
    const merged = await mergeBookAgentsMd(api, book, (content) => {
      const tracked = upsertTrackPresetInAgentsMd(content, body);
      if (!tracked.ok || !anchor) return tracked;
      return upsertStyleAnchorInAgentsMd(tracked.content, anchor);
    });
    if (!merged.ok)
      uiMessage.warning(
        merged.reason || "作品已创建，但赛道或文风锚点未能写入。"
      );
  } catch {
    uiMessage.warning("作品已创建，但赛道或文风锚点未能写入。");
  }

  const preferences = recommendedPreferences(
    context.preferences,
    context.models
  );
  let preferencesSaved = true;
  if (preferences !== context.preferences) {
    if (!context.savePreferences(preferences)) {
      preferencesSaved = false;
      uiMessage.warning("作品已创建，但双模型预设未能保存。");
    }
  } else if (!context.preferences.onboardingDismissed) {
    preferencesSaved = context.savePreferences({
      ...context.preferences,
      enabled: true,
      onboardingDismissed: true
    });
  }
  if (preferencesSaved && bookActive) {
    const category = context.currentCategory() ?? "planning";
    const slot = preferences[category];
    const model = context.models.find((item) => item.id === slot.modelId);
    if (model) {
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
    const team = await bindRecommendedTeam(api, input, bookId);
    if (team) {
      if (bookActive) context.applyStage({ teamMode: "team" });
      await syncTeamModels(api, team, input, preferences);
    }
  } catch {
    uiMessage.warning("作品已创建，但推荐云端团队未能绑定。");
  }
  try {
    await bindRecommendedSkills(api, input, bookId, setup.trackPresetId);
  } catch {
    uiMessage.warning("作品已创建，但推荐云端技能未能绑定。");
  }
  if (setup.openWorkflowHubAfterCreate && bookActive) context.openWorkflowHub();
}

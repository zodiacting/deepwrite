<script setup lang="ts">
import { computed, defineAsyncComponent, ref, watch } from "vue";
import type {
  AgentTeamCatalogView,
  AgentTeamProfileView,
  AgentTeamMemberModelInput,
  LinkedSkillIdsByKind,
  ModelConfig,
  SkillKind,
  ThinkingLevel
} from "@maomaoxiezuo/contracts/renderer";
import {
  agentTeamMemberParentId,
  agentTeamSupportsBook,
  classifyAgentTeamMemberRole
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { locale } from "../i18n";
import { buildModelSelectOptions } from "../utils/modelSelectOptions";
import type { WebnovelTrackPresetId } from "../utils/webnovelOnboardingPrompts";
import {
  defaultSlotForDualModel,
  detectDualModelPreset,
  dualModelPresetApplicationHint,
  dualModelPresetText,
  isLightweightDraftingModel,
  resolveDualModelPreset,
  type DualModelKind,
  type DualModelPresetId
} from "../utils/dualModelPresets";
import type {
  DualModelSlotPreference,
  DualModelStageCategory,
  DualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";
import type { CloudSkillCatalogItem } from "@maomaoxiezuo/contracts/renderer";
import { useBookCloudSkills } from "../composables/useBookCloudSkills";
import { updateDualModelWorkflowPreferences } from "../utils/dualModelWorkflowPreferences";
import { formatWebnovelHubText } from "../utils/webnovelWorkflowHubText";
import PopupSelect from "./PopupSelect.vue";
import AppIcon from "./AppIcon.vue";
const WebnovelWorkflowHub = defineAsyncComponent(
  () => import("./WebnovelWorkflowHub.vue")
);

export interface OnboardingWritableBook {
  id: string;
  title: string;
  workspaceType: "short" | "script" | "long";
  linkedSkillIdsByKind: LinkedSkillIdsByKind;
}
export interface OnboardingTeamMemberTarget {
  teamId: string;
  parentAgentId: string;
  memberId: string;
  role: "planning" | "drafting";
}
export type OnboardingBookPlan =
  | {
      mode: "existing";
      bookId: string;
      workspaceType: "short" | "script" | "long";
      trackPresetId: WebnovelTrackPresetId;
    }
  | { mode: "none" };

const t = createScopedTranslator("components.webnovelOnboardingDialog");
const labels = createScopedTranslator(
  "components.conversationModelConfigSelect"
);
const emit = defineEmits<{
  close: [];
  createBook: [];
  openTool: [
    tool: "long-book-analysis" | "short-book-analysis" | "style-comparison"
  ];
  dispatchPrompt: [payload: { prompt: string; sendImmediately: boolean }];
  save: [
    payload: {
      preferences: DualModelWorkflowPreferences;
      teamBindings: AgentTeamMemberModelInput[];
      bookPlan: OnboardingBookPlan;
      linkedSkillIdsByKind: LinkedSkillIdsByKind;
      skillsLoaded: boolean;
      selectedTeamId: string | null;
      selectedTeam: AgentTeamProfileView | null;
      syncTeam: boolean;
      initialPrompt: string;
      sendImmediately: boolean;
      locale: "zh-CN" | "en-US";
      afterSave?: "close" | "hub" | "create-book";
      onComplete?: (ok: boolean) => void;
    }
  ];
}>();

const viewMode = ref<"hub" | "config">("hub");
const autoSwitch = ref(true);
const syncTeam = ref(true);
const selectedBookId = ref("");
const trackPresetId = ref<WebnovelTrackPresetId>("none");
const selectedTeamId = ref<string | null>(null);
const linkedSkillIdsByKind = ref<LinkedSkillIdsByKind>({
  general: [],
  plot: [],
  style: [],
  other: []
});
const skillKind = ref<SkillKind>("general");
const {
  items: cloudSkills,
  loaded: skillsLoaded,
  loading: skillsLoading,
  refresh: refreshCloudSkills
} = useBookCloudSkills();
const planning = ref<DualModelSlotPreference>({ modelId: null });
const drafting = ref<DualModelSlotPreference>({ modelId: null });
const presetIds = ref<Record<DualModelKind, DualModelPresetId>>({
  planning: "custom",
  drafting: "custom"
});
const presetText = computed(() => dualModelPresetText(locale.value));
const modelOptions = computed(() => buildModelSelectOptions(props.models));
const hasModels = computed(() => modelOptions.value.length > 0);
const trackPresetOptions = computed(() => [
  { value: "fanqie_fast", label: t("presetFanqie") },
  { value: "qidian_serial", label: t("presetQidian") },
  { value: "female_emotion", label: t("presetFemale") },
  { value: "short_twist", label: t("presetShort") },
  { value: "none", label: t("presetNone") }
]);

const props = defineProps<{
  open: boolean;
  models: readonly ModelConfig[];
  preferences: DualModelWorkflowPreferences;
  currentCategory: DualModelStageCategory | null;
  books: readonly OnboardingWritableBook[];
  activeBookId: string | null;
  activeWorkspaceType: "short" | "script" | "long" | null;
  agentTeamCatalog: AgentTeamCatalogView | null;
  teamTargets?: readonly OnboardingTeamMemberTarget[];
  executing?: boolean;
}>();

function modelFor(id: string | null): ModelConfig | undefined {
  return props.models.find((model) => model.id === id);
}

function initialSlot(
  kind: "planning" | "drafting",
  stored: DualModelSlotPreference
): DualModelSlotPreference {
  const suggested =
    kind === "planning"
      ? props.models[0]
      : (props.models[1] ?? props.models[0]);
  const model = modelFor(stored.modelId) ?? suggested;
  if (!model) return { modelId: null };
  const hasStoredSettings =
    stored.modelId === model.id && stored.thinkingLevel !== undefined;
  const storedLevelIsValid =
    stored.thinkingLevel === "off" ||
    (stored.thinkingLevel !== undefined &&
      model.thinkingLevelOptions.includes(stored.thinkingLevel));
  const defaults = defaultSlotForDualModel(kind, model);
  const thinkingLevel =
    hasStoredSettings && storedLevelIsValid
      ? stored.thinkingLevel!
      : defaults.thinkingLevel;
  const temperature =
    hasStoredSettings && storedLevelIsValid && stored.thinkingLevel === "off"
      ? (stored.temperature ?? defaults.temperature)
      : defaults.temperature;
  return {
    modelId: model.id,
    thinkingLevel,
    ...(thinkingLevel === "off" && temperature !== undefined
      ? { temperature }
      : {})
  };
}

function copySkills(value?: LinkedSkillIdsByKind): LinkedSkillIdsByKind {
  return {
    general: [...(value?.general ?? [])],
    plot: [...(value?.plot ?? [])],
    style: [...(value?.style ?? [])],
    other: [...(value?.other ?? [])]
  };
}

const activeBook = computed(() =>
  props.books.find(
    (book) =>
      book.id === props.activeBookId &&
      book.workspaceType === props.activeWorkspaceType
  )
);
const selectedBook = computed(() =>
  props.books.find((book) => book.id === selectedBookId.value)
);
const targetWorkspaceType = computed(
  () =>
    selectedBook.value?.workspaceType ??
    activeBook.value?.workspaceType ??
    "short"
);
const availableTeams = computed(() =>
  (props.agentTeamCatalog?.teams ?? []).filter((team) =>
    agentTeamSupportsBook(team, targetWorkspaceType.value)
  )
);
const selectedTeam = computed(
  () =>
    availableTeams.value.find((team) => team.id === selectedTeamId.value) ??
    null
);
const teamMemberTargets = computed(() => {
  const team = selectedTeam.value;
  if (!team) return [];
  const baseParentId =
    targetWorkspaceType.value === "long"
      ? "long"
      : targetWorkspaceType.value === "script"
        ? "script"
        : "short";
  const parentAgentId = agentTeamMemberParentId(team, baseParentId);
  const members =
    team.settings.teams.find((group) => group.parentAgentId === parentAgentId)
      ?.subagents ?? [];
  return members
    .filter((member) => member.enabled)
    .map((member) => ({
      teamId: team.id,
      parentAgentId,
      memberId: member.id,
      role: classifyAgentTeamMemberRole(member),
      name: member.name
    }));
});
const teamBindings = computed<AgentTeamMemberModelInput[]>(() =>
  teamMemberTargets.value.flatMap((target) => {
    const slot = settingsFor(target.role);
    return slot.modelId
      ? [
          {
            teamId: target.teamId,
            parentAgentId: target.parentAgentId,
            memberId: target.memberId,
            modelId: slot.modelId,
            ...(slot.thinkingLevel
              ? { thinkingLevel: slot.thinkingLevel }
              : {}),
            ...(slot.thinkingLevel === "off" && slot.temperature !== undefined
              ? { temperature: slot.temperature }
              : {})
          }
        ]
      : [];
  })
);
function resetDraft(): void {
  viewMode.value = "hub";
  selectedBookId.value = activeBook.value?.id ?? "";
  trackPresetId.value = "none";
  autoSwitch.value = props.preferences.onboardingDismissed
    ? props.preferences.enabled
    : true;
  planning.value = initialSlot("planning", props.preferences.planning);
  drafting.value = initialSlot("drafting", props.preferences.drafting);
  presetIds.value = {
    planning: detectPreset("planning", planning.value),
    drafting: detectPreset("drafting", drafting.value)
  };
  syncTeam.value = true;
  selectedTeamId.value = selectedBook.value
    ? (props.agentTeamCatalog?.bookBindings?.[selectedBook.value.id]?.[0] ??
      null)
    : null;
  linkedSkillIdsByKind.value = copySkills(
    selectedBook.value?.linkedSkillIdsByKind
  );
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      resetDraft();
      void refreshCloudSkills();
    }
  },
  { immediate: true }
);
watch(
  () => props.models,
  () => {
    if (!props.open) return;
    if (!planning.value.modelId)
      planning.value = initialSlot("planning", props.preferences.planning);
    if (!drafting.value.modelId)
      drafting.value = initialSlot("drafting", props.preferences.drafting);
  }
);
watch(selectedBookId, () => {
  linkedSkillIdsByKind.value = copySkills(
    selectedBook.value?.linkedSkillIdsByKind
  );
  const bound = selectedBook.value
    ? props.agentTeamCatalog?.bookBindings?.[selectedBook.value.id]?.[0]
    : undefined;
  selectedTeamId.value = bound ?? null;
});
watch([targetWorkspaceType, availableTeams], () => {
  if (
    selectedTeamId.value &&
    !availableTeams.value.some((team) => team.id === selectedTeamId.value)
  )
    selectedTeamId.value = null;
});
function settingsFor(kind: "planning" | "drafting"): DualModelSlotPreference {
  return kind === "planning" ? planning.value : drafting.value;
}

function detectPreset(
  kind: DualModelKind,
  slot: DualModelSlotPreference
): DualModelPresetId {
  const model = modelFor(slot.modelId);
  return model && slot.thinkingLevel
    ? detectDualModelPreset(
        kind,
        slot as { thinkingLevel: ThinkingLevel },
        model
      )
    : "custom";
}

function presetOptions(kind: DualModelKind) {
  return presetText.value[kind].map((option) => ({
    value: option.id,
    label: option.label,
    description: option.hint
  }));
}

function presetHint(kind: DualModelKind): string {
  return dualModelPresetApplicationHint(
    locale.value,
    kind,
    settingsFor(kind) as { thinkingLevel: ThinkingLevel; temperature?: number }
  );
}

function selectPreset(kind: DualModelKind, presetId: string): void {
  const slot = settingsFor(kind);
  const model = modelFor(slot.modelId);
  presetIds.value[kind] = presetId as DualModelPresetId;
  if (!model || presetId === "custom") return;
  const resolved = resolveDualModelPreset(kind, presetId, model);
  const next: DualModelSlotPreference = {
    modelId: model.id,
    thinkingLevel: resolved.thinkingLevel,
    ...(resolved.temperature === undefined
      ? {}
      : { temperature: resolved.temperature })
  };
  if (kind === "planning") planning.value = next;
  else drafting.value = next;
}

function thinkingOptions(slot: DualModelSlotPreference) {
  const model = modelFor(slot.modelId);
  return [
    { value: "off", label: labels("off") },
    ...(model?.thinkingLevelOptions ?? []).map((value) => ({
      value,
      label: value
    }))
  ];
}

function temperatures(slot: DualModelSlotPreference) {
  return (modelFor(slot.modelId)?.temperatureOptions ?? []).map((value) => ({
    value,
    label: String(value)
  }));
}

function selectModel(
  kind: "planning" | "drafting",
  value: string | number
): void {
  const model = modelFor(String(value));
  const next = model
    ? {
        modelId: model.id,
        ...defaultSlotForDualModel(kind, model)
      }
    : { modelId: null };
  if (kind === "planning") planning.value = next;
  else drafting.value = next;
  presetIds.value[kind] = model
    ? kind === "planning"
      ? "deep"
      : "vivid"
    : "custom";
}

function updateThinkingLevel(
  kind: DualModelKind,
  value: string | number
): void {
  settingsFor(kind).thinkingLevel = String(value) as ThinkingLevel;
  presetIds.value[kind] = "custom";
}

function updateTemperature(kind: DualModelKind, value: string | number): void {
  settingsFor(kind).temperature = Number(value);
  presetIds.value[kind] = "custom";
}

function storedSlot(slot: DualModelSlotPreference): DualModelSlotPreference {
  return {
    modelId: slot.modelId,
    ...(slot.thinkingLevel !== undefined
      ? { thinkingLevel: slot.thinkingLevel }
      : {}),
    ...(slot.thinkingLevel === "off" && slot.temperature !== undefined
      ? { temperature: slot.temperature }
      : {})
  };
}

function saveAndApply(afterSave: "hub" | "create-book" = "hub"): void {
  const bookPlan: OnboardingBookPlan = selectedBook.value
    ? {
        mode: "existing",
        bookId: selectedBook.value.id,
        workspaceType: selectedBook.value.workspaceType,
        trackPresetId: trackPresetId.value
      }
    : { mode: "none" };
  const preferences: DualModelWorkflowPreferences = {
    ...props.preferences,
    enabled: autoSwitch.value,
    planning: storedSlot(planning.value),
    drafting: storedSlot(drafting.value)
  };
  emit("save", {
    preferences,
    teamBindings: syncTeam.value ? teamBindings.value : [],
    bookPlan,
    linkedSkillIdsByKind: copySkills(linkedSkillIdsByKind.value),
    skillsLoaded: skillsLoaded.value,
    selectedTeamId: selectedTeamId.value,
    selectedTeam: selectedTeam.value,
    syncTeam: syncTeam.value,
    initialPrompt: "",
    sendImmediately: false,
    locale: locale.value === "en-US" ? "en-US" : "zh-CN",
    afterSave,
    onComplete: (ok) => {
      if (ok && afterSave === "hub") viewMode.value = "hub";
    }
  });
}

function createBook(): void {
  if (hasModels.value && (planning.value.modelId || drafting.value.modelId))
    updateDualModelWorkflowPreferences({
      ...props.preferences,
      enabled: autoSwitch.value,
      planning: storedSlot(planning.value),
      drafting: storedSlot(drafting.value)
    });
  emit("createBook");
}

const globalOnlyBookOption = computed(() => ({
  value: "",
  label: formatWebnovelHubText(
    locale.value === "en-US" ? "en-US" : "zh-CN",
    "globalOnlyBook"
  )
}));

function toggleSkill(skill: CloudSkillCatalogItem, checked: boolean): void {
  const value = `cloud:${skill.skillId}`;
  const next = copySkills(linkedSkillIdsByKind.value);
  if (!checked) {
    for (const kind of ["general", "plot", "style", "other"] as const)
      next[kind] = next[kind].filter((id) => id !== value);
  } else if (!next[skillKind.value].includes(value)) {
    next[skillKind.value].push(value);
  }
  linkedSkillIdsByKind.value = next;
}

function skillSelected(skillId: string): boolean {
  const value = `cloud:${skillId}`;
  return ["general", "plot", "style", "other"].some((kind) =>
    linkedSkillIdsByKind.value[kind as SkillKind].includes(value)
  );
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="onboarding-backdrop" @click.self="emit('close')">
      <section
        class="onboarding-dialog"
        :class="{
          'is-hub': viewMode === 'hub',
          'is-config': viewMode === 'config'
        }"
        role="dialog"
        aria-modal="true"
        :aria-label="t('title')"
      >
        <header class="dialog-header">
          <div>
            <h2>{{ t("title") }}</h2>
            <p>{{ t("subtitle") }}</p>
          </div>
          <button
            class="icon-button"
            type="button"
            :aria-label="t('close')"
            :title="t('close')"
            @click="emit('close')"
          >
            <AppIcon name="close" :size="16" />
          </button>
        </header>
        <nav class="mode-tabs" :aria-label="t('title')">
          <button
            type="button"
            :class="{ active: viewMode === 'hub' }"
            @click="viewMode = 'hub'"
          >
            {{ t("modeHub") }}
          </button>
          <button
            type="button"
            :class="{ active: viewMode === 'config' }"
            @click="viewMode = 'config'"
          >
            {{ t("modeConfig") }}
          </button>
        </nav>
        <WebnovelWorkflowHub
          v-if="viewMode === 'hub'"
          :active-book="activeBook ?? null"
          :models="props.models"
          :preferences="props.preferences"
          :agent-team-catalog="props.agentTeamCatalog"
          :cloud-skill-names="
            cloudSkills.map((skill) => ({
              id: skill.skillId,
              name: skill.name
            }))
          "
          :disabled="executing"
          @open-setup="viewMode = 'config'"
          @create-book="createBook"
          @open-tool="emit('openTool', $event)"
          @dispatch-prompt="emit('dispatchPrompt', $event)"
        />
        <template v-else>
          <div class="step-content onboarding-form config-form">
            <section class="config-section">
              <h3>{{ t("targetBookTitle") }}</h3>
              <template v-if="books.length">
                <label class="field-label"
                  >{{ t("existingBook") }}
                  <PopupSelect
                    :model-value="selectedBookId"
                    :options="[
                      globalOnlyBookOption,
                      ...books.map((book) => ({
                        value: book.id,
                        label: book.title
                      }))
                    ]"
                    :accessible-label="t('existingBook')"
                    :placeholder="t('chooseExistingBook')"
                    :menu-z-index="2100"
                    @update:model-value="selectedBookId = String($event)"
                  />
                </label>
                <label v-if="selectedBook" class="field-label"
                  >{{ t("trackPreset") }}
                  <PopupSelect
                    :model-value="trackPresetId"
                    :options="trackPresetOptions"
                    :accessible-label="t('trackPreset')"
                    :menu-z-index="2100"
                    @update:model-value="
                      trackPresetId = String($event) as WebnovelTrackPresetId
                    "
                  />
                </label>
                <button
                  class="subtle-button create-book-shortcut"
                  type="button"
                  @click="createBook"
                >
                  {{ t("createBookShortcut") }}
                </button>
              </template>
              <div v-else class="empty-books">
                <p>{{ t("noBooksForConfig") }}</p>
                <button
                  class="primary-button"
                  type="button"
                  @click="createBook"
                >
                  {{ t("goCreateBook") }}
                </button>
              </div>
            </section>
            <section class="config-section">
              <h3>{{ t("modelsAndBindingsTitle") }}</h3>
              <p v-if="!hasModels" class="model-note">{{ t("noModels") }}</p>
              <div v-else class="onboarding-model-cards">
                <section
                  v-for="kind in ['planning', 'drafting'] as const"
                  :key="kind"
                  class="onboarding-model-card"
                >
                  <h3>
                    {{
                      t(kind === "planning" ? "planningModel" : "draftingModel")
                    }}
                  </h3>
                  <PopupSelect
                    :model-value="settingsFor(kind).modelId ?? ''"
                    :options="modelOptions"
                    :accessible-label="
                      t(kind === 'planning' ? 'planningModel' : 'draftingModel')
                    "
                    :placeholder="t('chooseModel')"
                    :menu-z-index="2100"
                    @update:model-value="selectModel(kind, $event)"
                  />
                  <template v-if="settingsFor(kind).modelId">
                    <PopupSelect
                      :model-value="presetIds[kind]"
                      :options="presetOptions(kind)"
                      :accessible-label="presetText.presetLabel"
                      variant="compact"
                      :menu-z-index="2100"
                      @update:model-value="selectPreset(kind, String($event))"
                    />
                    <p class="preset-application-hint">
                      {{ presetHint(kind) }}
                    </p>
                    <p
                      v-if="
                        kind === 'drafting' &&
                        isLightweightDraftingModel(modelFor(drafting.modelId))
                      "
                      class="binding-note model-caution"
                    >
                      {{ presetText.lightweightDraftingWarning }}
                    </p>
                    <template v-if="presetIds[kind] === 'custom'">
                      <PopupSelect
                        :model-value="settingsFor(kind).thinkingLevel ?? 'off'"
                        :options="thinkingOptions(settingsFor(kind))"
                        :accessible-label="t('thinkingDepth')"
                        variant="compact"
                        :menu-z-index="2100"
                        @update:model-value="updateThinkingLevel(kind, $event)"
                      />
                      <PopupSelect
                        v-if="
                          settingsFor(kind).thinkingLevel === 'off' &&
                          temperatures(settingsFor(kind)).length
                        "
                        :model-value="settingsFor(kind).temperature ?? 0.7"
                        :options="temperatures(settingsFor(kind))"
                        :accessible-label="t('temperature')"
                        variant="compact"
                        :menu-z-index="2100"
                        @update:model-value="updateTemperature(kind, $event)"
                      />
                    </template>
                  </template>
                </section>
              </div>
              <label class="toggle-row"
                ><input v-model="autoSwitch" type="checkbox" /><span
                  ><strong>{{ t("autoSwitch") }}</strong
                  ><small>{{ t("autoSwitchHint") }}</small></span
                ></label
              >
            </section>
            <section class="binding-card">
              <h3>{{ t("teamTitle") }}</h3>
              <template v-if="selectedBook">
                <PopupSelect
                  :model-value="selectedTeamId ?? ''"
                  :options="[
                    { value: '', label: t('singleAgentMode') },
                    ...availableTeams.map((team) => ({
                      value: team.id,
                      label: team.name
                    }))
                  ]"
                  :accessible-label="t('teamTitle')"
                  :menu-z-index="2100"
                  @update:model-value="selectedTeamId = String($event) || null"
                />
                <p v-if="selectedTeam" class="binding-note">
                  {{
                    t("teamPreview", {
                      planning:
                        teamMemberTargets
                          .filter((member) => member.role === "planning")
                          .map((member) => member.name)
                          .join("、") || t("none"),
                      drafting:
                        teamMemberTargets
                          .filter((member) => member.role === "drafting")
                          .map((member) => member.name)
                          .join("、") || t("none")
                    })
                  }}
                </p>
                <label v-if="selectedTeam" class="toggle-row"
                  ><input v-model="syncTeam" type="checkbox" /><span
                    ><strong>{{ t("syncTeam") }}</strong
                    ><small>{{ t("syncTeamHint") }}</small></span
                  ></label
                >
              </template>
              <p v-else class="binding-note">
                {{ t("selectBookForBindings") }}
              </p>
            </section>
            <section class="binding-card">
              <h3>{{ t("cloudSkillsTitle") }}</h3>
              <template v-if="selectedBook">
                <p v-if="skillsLoading" class="binding-note">
                  {{ t("skillsLoading") }}
                </p>
                <p
                  v-else-if="!skillsLoaded || cloudSkills.length === 0"
                  class="binding-note"
                >
                  {{ t("noCloudSkills") }}
                </p>
                <template v-else>
                  <label class="field-label"
                    >{{ t("skillBucket") }}
                    <PopupSelect
                      :model-value="skillKind"
                      :options="[
                        { value: 'general', label: t('skillGeneral') },
                        { value: 'plot', label: t('skillPlot') },
                        { value: 'style', label: t('skillStyle') },
                        { value: 'other', label: t('skillOther') }
                      ]"
                      :accessible-label="t('skillBucket')"
                      :menu-z-index="2100"
                      @update:model-value="
                        skillKind = String($event) as SkillKind
                      "
                    />
                  </label>
                  <label
                    v-for="skill in cloudSkills"
                    :key="skill.skillId"
                    class="skill-choice"
                  >
                    <input
                      type="checkbox"
                      :checked="skillSelected(skill.skillId)"
                      @change="
                        toggleSkill(
                          skill,
                          ($event.target as HTMLInputElement).checked
                        )
                      "
                    />
                    <span
                      ><strong>{{ skill.name }}</strong
                      ><small>{{
                        skill.summary || skill.description
                      }}</small></span
                    >
                  </label>
                </template>
              </template>
              <p v-else class="binding-note">
                {{ t("selectBookForBindings") }}
              </p>
            </section>
          </div>

          <footer class="dialog-actions">
            <button
              class="subtle-button"
              type="button"
              :disabled="executing"
              @click="viewMode = 'hub'"
            >
              {{ t("backHub") }}
            </button>
            <button
              class="subtle-button"
              type="button"
              :disabled="executing"
              @click="emit('close')"
            >
              {{ t("cancel") }}
            </button>
            <button
              class="subtle-button workflow-save-action"
              type="button"
              :disabled="executing || (!hasModels && !selectedBook)"
              @click="saveAndApply(selectedBook ? 'create-book' : 'hub')"
            >
              {{
                executing
                  ? t("applying")
                  : formatWebnovelHubText(
                      locale === "en-US" ? "en-US" : "zh-CN",
                      selectedBook ? "saveAndCreateBookShort" : "saveDefaults"
                    )
              }}
            </button>
            <button
              class="primary-button"
              type="button"
              :disabled="executing || (!hasModels && !selectedBook)"
              @click="saveAndApply(selectedBook ? 'hub' : 'create-book')"
            >
              {{
                executing
                  ? t("applying")
                  : formatWebnovelHubText(
                      locale === "en-US" ? "en-US" : "zh-CN",
                      selectedBook ? "saveAndApply" : "saveAndCreateBook"
                    )
              }}
            </button>
          </footer>
        </template>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.onboarding-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgb(0 0 0 / 42%);
}
.onboarding-dialog {
  display: grid;
  grid-template-rows: auto auto minmax(0, 1fr);
  width: min(100%, 760px);
  max-height: min(90dvh, 820px);
  overflow: hidden;
  border: 1px solid var(--theme-line);
  border-radius: 8px;
  background: var(--surface-main);
  color: var(--text-primary);
  box-shadow: 0 18px 60px rgb(0 0 0 / 24%);
}
.onboarding-dialog.is-hub {
  grid-template-rows: auto auto minmax(0, 1fr);
}
.onboarding-dialog.is-config {
  grid-template-rows: auto auto minmax(0, 1fr) auto;
}
.mode-tabs {
  display: flex;
  gap: 6px;
  padding: 0 22px 10px;
}
.mode-tabs button {
  min-height: 32px;
  padding: 6px 11px;
  border: 1px solid var(--theme-line);
  border-radius: 5px;
  background: var(--surface-raised);
  color: var(--text-secondary);
  font: inherit;
  cursor: pointer;
}
.mode-tabs button.active {
  background: var(--surface-selected);
  color: var(--text-primary);
  border-color: var(--accent);
}
.mode-tabs button:disabled {
  opacity: 0.5;
  cursor: default;
}
.dialog-header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 22px 14px;
}
.dialog-header h2,
.dialog-header p,
.step-content h3,
.onboarding-model-card h3,
.workflow-cards h4 {
  margin: 0;
}
.dialog-header h2 {
  font-size: 1.25rem;
}
.dialog-header p,
.step-content > p {
  margin-top: 5px;
  color: var(--text-secondary);
  font-size: 0.9rem;
  line-height: 1.55;
}
.icon-button {
  flex: none;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--text-secondary);
  cursor: pointer;
}
.icon-button:hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}
.step-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 6px;
  padding: 0 22px 14px;
  border-bottom: 1px solid var(--theme-line);
}
.step-tabs button {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 8px 10px;
  border: 1px solid var(--theme-line);
  border-radius: 6px;
  background: var(--surface-raised);
  color: var(--text-secondary);
  font: inherit;
  font-size: 0.85rem;
  text-align: left;
  cursor: pointer;
}
.step-tabs button span {
  display: grid;
  flex: none;
  width: 20px;
  height: 20px;
  place-items: center;
  border-radius: 50%;
  background: var(--surface-muted);
  font-size: 0.75rem;
}
.step-tabs button.active {
  border-color: var(--accent);
  background: var(--surface-selected);
  color: var(--text-primary);
}
.step-content {
  min-height: 0;
  overflow: auto;
  padding: 16px 22px;
}
.config-form {
  min-height: 0;
  overflow-y: auto;
}
.onboarding-form {
  display: grid;
  align-content: start;
  gap: 13px;
}
.onboarding-form > h3,
.binding-card h3,
.starter-prompts h3 {
  margin: 0;
  font-size: 0.98rem;
}
.mode-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.mode-row button {
  padding: 10px 12px;
  border: 1px solid var(--theme-line);
  border-radius: 6px;
  background: var(--surface-raised);
  color: var(--text-secondary);
  font: inherit;
  cursor: pointer;
}
.mode-row button.selected {
  border-color: var(--accent);
  background: var(--surface-selected);
  color: var(--text-primary);
}
.field-label {
  display: grid;
  gap: 6px;
  color: var(--text-secondary);
  font-size: 0.85rem;
}
.field-label input,
.starter-prompts textarea {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--theme-line);
  border-radius: 6px;
  padding: 9px 10px;
  background: var(--surface-raised);
  color: var(--text-primary);
  font: inherit;
}
.binding-card,
.summary-card {
  display: grid;
  gap: 9px;
  padding: 12px;
  border: 1px solid var(--theme-line);
  border-radius: 7px;
  background: var(--surface-raised);
}
.binding-note {
  margin: 0;
  color: var(--text-secondary);
  font-size: 0.84rem;
  line-height: 1.5;
}
.preset-application-hint {
  margin: -4px 0 0;
  color: var(--text-tertiary);
  font-size: 0.78rem;
  line-height: 1.4;
}
.model-caution {
  padding: 8px 9px;
  border-left: 2px solid var(--theme-line);
  border-radius: 3px;
  background: var(--surface-muted);
}
.skill-choice {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 8px 0;
  border-top: 1px solid var(--theme-line-soft);
  cursor: pointer;
}
.skill-choice input {
  flex: none;
  margin: 3px 0 0;
  accent-color: var(--accent);
}
.skill-choice span {
  display: grid;
  gap: 3px;
  min-width: 0;
}
.skill-choice small {
  color: var(--text-tertiary);
  line-height: 1.4;
}
.summary-card p {
  display: grid;
  grid-template-columns: minmax(105px, auto) 1fr;
  gap: 8px;
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.45;
}
.summary-card strong {
  color: var(--text-primary);
}
.intro {
  margin: 0 0 12px;
  color: var(--text-secondary);
  line-height: 1.6;
}
.model-note {
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--surface-muted);
}
.onboarding-model-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.onboarding-model-card {
  display: grid;
  align-content: start;
  gap: 9px;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--theme-line);
  border-radius: 7px;
  background: var(--surface-raised);
}
.onboarding-model-card h3 {
  grid-column: 1 / -1;
  font-size: 0.95rem;
}
.toggle-row {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin-top: 13px;
  color: var(--text-primary);
  cursor: pointer;
}
.toggle-row input {
  flex: none;
  margin: 3px 0 0;
  accent-color: var(--accent);
}
.toggle-row span {
  display: grid;
  gap: 3px;
}
.toggle-row small {
  color: var(--text-secondary);
  font-size: 0.82rem;
  line-height: 1.45;
}
.workflow-cards {
  display: grid;
  align-content: start;
  gap: 10px;
}
.workflow-cards h3,
.starter-prompts h3 {
  font-size: 1rem;
}
.workflow-cards article {
  padding: 11px 12px;
  border: 1px solid var(--theme-line);
  border-radius: 6px;
  background: var(--surface-raised);
}
.workflow-cards h4 {
  font-size: 0.9rem;
}
.workflow-cards p,
.starter-prompts > p {
  margin: 5px 0 0;
  color: var(--text-secondary);
  font-size: 0.87rem;
  line-height: 1.55;
}
.starter-prompts {
  display: grid;
  align-content: start;
  gap: 9px;
}
.starter-prompts button {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 13px;
  border: 1px solid var(--theme-line);
  border-radius: 6px;
  background: var(--surface-raised);
  color: var(--text-primary);
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.starter-prompts textarea {
  min-height: 110px;
  resize: vertical;
}
.starter-prompts button:hover {
  background: var(--surface-hover);
}
.dialog-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 22px 18px;
  border-top: 1px solid var(--theme-line);
}
.step-count {
  margin-left: auto;
  color: var(--text-tertiary);
  font-size: 0.82rem;
}
.primary-button,
.subtle-button {
  min-height: 36px;
  padding: 7px 13px;
  border-radius: 6px;
  font: inherit;
  font-size: 0.88rem;
  cursor: pointer;
}
.primary-button {
  border: 1px solid var(--text-primary);
  background: var(--text-primary);
  color: var(--surface-main);
}
.primary-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.subtle-button {
  border: 1px solid var(--theme-line);
  background: var(--surface-raised);
  color: var(--text-secondary);
}
@media (max-width: 600px) {
  .onboarding-model-cards {
    grid-template-columns: minmax(0, 1fr);
  }
  .step-tabs {
    padding-right: 12px;
    padding-left: 12px;
  }
  .step-tabs button {
    gap: 5px;
    padding: 7px 5px;
    font-size: 0.76rem;
  }
  .dialog-header,
  .step-content,
  .dialog-actions {
    padding-right: 14px;
    padding-left: 14px;
  }
}
</style>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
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
  classifyAgentTeamMemberRole,
  LONG_BOOK_GENRES,
  SHORT_BOOK_GENRES
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { locale } from "../i18n";
import { buildModelSelectOptions } from "../utils/modelSelectOptions";
import {
  webnovelOnboardingPrompt,
  type WebnovelOnboardingPromptKey
} from "../utils/webnovelOnboardingPrompts";
import type {
  DualModelSlotPreference,
  DualModelStageCategory,
  DualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";
import type { CloudSkillCatalogItem } from "@maomaoxiezuo/contracts/renderer";
import { useBookCloudSkills } from "../composables/useBookCloudSkills";
import { genreLabel } from "./catalogLabels";
import PopupSelect from "./PopupSelect.vue";
import AppIcon from "./AppIcon.vue";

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
      mode: "create";
      workspaceType: "long" | "short";
      title: string;
      genre: string;
      trackPresetId:
        | "fanqie_fast"
        | "qidian_serial"
        | "female_emotion"
        | "short_twist"
        | "none";
    }
  | {
      mode: "existing";
      bookId: string;
      workspaceType: "short" | "script" | "long";
      trackPresetId:
        | "fanqie_fast"
        | "qidian_serial"
        | "female_emotion"
        | "short_twist"
        | "none";
    };

const t = createScopedTranslator("components.webnovelOnboardingDialog");
const labels = createScopedTranslator(
  "components.conversationModelConfigSelect"
);
const emit = defineEmits<{
  close: [];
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
    }
  ];
}>();

const step = ref(1);
const autoSwitch = ref(true);
const syncTeam = ref(true);
const bookMode = ref<"create" | "existing">("create");
const createWorkspaceType = ref<"long" | "short">("short");
const existingWorkspaceType = ref<"short" | "script" | "long">("short");
const selectedBookId = ref("");
const title = ref("");
const genre = ref<string>(SHORT_BOOK_GENRES[0]);
const createTrackPresetId =
  ref<OnboardingBookPlan["trackPresetId"]>("fanqie_fast");
const existingTrackPresetId = ref<OnboardingBookPlan["trackPresetId"]>("none");
const selectedTeamId = ref<string | null>(null);
const linkedSkillIdsByKind = ref<LinkedSkillIdsByKind>({
  general: [],
  plot: [],
  style: [],
  other: []
});
const skillKind = ref<SkillKind>("general");
const initialPrompt = ref("");
const {
  items: cloudSkills,
  loaded: skillsLoaded,
  loading: skillsLoading,
  refresh: refreshCloudSkills
} = useBookCloudSkills();
const planning = ref<DualModelSlotPreference>({ modelId: null });
const drafting = ref<DualModelSlotPreference>({ modelId: null });
const modelOptions = computed(() => buildModelSelectOptions(props.models));
const hasModels = computed(() => modelOptions.value.length > 0);
const trackPresetOptions = computed(() => [
  { value: "fanqie_fast", label: t("presetFanqie") },
  { value: "qidian_serial", label: t("presetQidian") },
  { value: "female_emotion", label: t("presetFemale") },
  { value: "short_twist", label: t("presetShort") },
  { value: "none", label: t("presetNone") }
]);
const stageNames = computed(() => [
  t("stepBook"),
  t("stepModelSetup"),
  t("stepConfirm")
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
  const thinkingLevel =
    stored.thinkingLevel === "off" ||
    (stored.thinkingLevel &&
      model.thinkingLevelOptions.includes(stored.thinkingLevel))
      ? stored.thinkingLevel
      : model.defaultThinkingLevel;
  const temperature =
    stored.temperature !== undefined &&
    model.temperatureOptions.includes(stored.temperature)
      ? stored.temperature
      : model.temperatureOptions[1];
  return {
    modelId: model.id,
    thinkingLevel,
    ...(thinkingLevel === "off" ? { temperature } : {})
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
  props.books.find(
    (book) =>
      book.id === selectedBookId.value &&
      book.workspaceType === existingWorkspaceType.value
  )
);
const targetWorkspaceType = computed(() =>
  bookMode.value === "create"
    ? createWorkspaceType.value
    : existingWorkspaceType.value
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
const genreOptions = computed(() =>
  (createWorkspaceType.value === "long"
    ? LONG_BOOK_GENRES
    : SHORT_BOOK_GENRES
  ).map((value) => ({
    value,
    label: genreLabel(value)
  }))
);

function resetDraft(): void {
  step.value = 1;
  bookMode.value = activeBook.value ? "existing" : "create";
  createWorkspaceType.value = "short";
  existingWorkspaceType.value = activeBook.value?.workspaceType ?? "short";
  selectedBookId.value = activeBook.value?.id ?? "";
  title.value = "";
  genre.value = SHORT_BOOK_GENRES[0];
  createTrackPresetId.value = "fanqie_fast";
  existingTrackPresetId.value = "none";
  autoSwitch.value = props.preferences.onboardingDismissed
    ? props.preferences.enabled
    : true;
  planning.value = initialSlot("planning", props.preferences.planning);
  drafting.value = initialSlot("drafting", props.preferences.drafting);
  syncTeam.value = !props.preferences.onboardingDismissed;
  selectedTeamId.value = selectedBook.value
    ? (props.agentTeamCatalog?.bookBindings?.[selectedBook.value.id]?.[0] ??
      null)
    : null;
  linkedSkillIdsByKind.value = copySkills(
    selectedBook.value?.linkedSkillIdsByKind
  );
  initialPrompt.value = "";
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
watch([selectedBookId, existingWorkspaceType], () => {
  if (bookMode.value === "existing") {
    linkedSkillIdsByKind.value = copySkills(
      selectedBook.value?.linkedSkillIdsByKind
    );
    const bound = selectedBook.value
      ? props.agentTeamCatalog?.bookBindings?.[selectedBook.value.id]?.[0]
      : undefined;
    selectedTeamId.value = bound ?? null;
  }
});
watch([targetWorkspaceType, availableTeams], () => {
  if (
    selectedTeamId.value &&
    !availableTeams.value.some((team) => team.id === selectedTeamId.value)
  )
    selectedTeamId.value = null;
});
watch(createWorkspaceType, (workspaceType) => {
  const options =
    workspaceType === "long" ? LONG_BOOK_GENRES : SHORT_BOOK_GENRES;
  if (!(options as readonly string[]).includes(genre.value))
    genre.value = options[0];
});

function settingsFor(kind: "planning" | "drafting"): DualModelSlotPreference {
  return kind === "planning" ? planning.value : drafting.value;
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
        thinkingLevel: model.defaultThinkingLevel,
        ...(model.defaultThinkingLevel === "off"
          ? { temperature: model.temperatureOptions[1] }
          : {})
      }
    : { modelId: null };
  if (kind === "planning") planning.value = next;
  else drafting.value = next;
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

function saveAndApply(sendImmediately: boolean): void {
  const selectedBookValue = selectedBook.value;
  const bookPlan: OnboardingBookPlan =
    bookMode.value === "create"
      ? {
          mode: "create",
          workspaceType: createWorkspaceType.value,
          title: title.value.trim(),
          genre: genre.value,
          trackPresetId: createTrackPresetId.value
        }
      : {
          mode: "existing",
          bookId: selectedBookId.value,
          workspaceType: existingWorkspaceType.value,
          trackPresetId: existingTrackPresetId.value
        };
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
    initialPrompt: initialPrompt.value,
    sendImmediately,
    locale: locale.value === "en-US" ? "en-US" : "zh-CN"
  });
}

function choosePrompt(key: WebnovelOnboardingPromptKey): void {
  initialPrompt.value = webnovelOnboardingPrompt(
    locale.value === "en-US" ? "en-US" : "zh-CN",
    key
  );
}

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
        <nav class="step-tabs" :aria-label="t('title')">
          <button
            v-for="index in 3"
            :key="index"
            type="button"
            :class="{ active: step === index }"
            @click="step = index"
          >
            <span>{{ index }}</span
            >{{ stageNames[index - 1] }}
          </button>
        </nav>

        <div v-if="step === 1" class="step-content onboarding-form">
          <h3>{{ t("bookStepTitle") }}</h3>
          <div class="mode-row">
            <button
              type="button"
              :class="{ selected: bookMode === 'create' }"
              @click="bookMode = 'create'"
            >
              {{ t("createBookMode") }}
            </button>
            <button
              type="button"
              :class="{ selected: bookMode === 'existing' }"
              @click="bookMode = 'existing'"
            >
              {{ t("existingBookMode") }}
            </button>
          </div>
          <template v-if="bookMode === 'create'">
            <label class="field-label"
              >{{ t("workspaceType") }}
              <PopupSelect
                :model-value="createWorkspaceType"
                :options="[
                  { value: 'long', label: t('longBook') },
                  { value: 'short', label: t('shortBook') }
                ]"
                :accessible-label="t('workspaceType')"
                :menu-z-index="2100"
                @update:model-value="
                  createWorkspaceType = String($event) as 'long' | 'short'
                "
              />
            </label>
            <label class="field-label"
              >{{ t("bookTitle")
              }}<input
                v-model="title"
                type="text"
                maxlength="256"
                :placeholder="t('bookTitlePlaceholder')"
            /></label>
            <label class="field-label"
              >{{ t("genre") }}
              <PopupSelect
                :model-value="genre"
                :options="genreOptions"
                :accessible-label="t('genre')"
                :menu-z-index="2100"
                @update:model-value="genre = String($event)"
              />
            </label>
            <label class="field-label"
              >{{ t("trackPreset") }}
              <PopupSelect
                :model-value="createTrackPresetId"
                :options="trackPresetOptions"
                :accessible-label="t('trackPreset')"
                :menu-z-index="2100"
                @update:model-value="
                  createTrackPresetId = String(
                    $event
                  ) as OnboardingBookPlan['trackPresetId']
                "
              />
            </label>
          </template>
          <template v-else>
            <label class="field-label"
              >{{ t("existingBook") }}
              <PopupSelect
                :model-value="selectedBookId"
                :options="
                  books
                    .filter(
                      (book) => book.workspaceType === existingWorkspaceType
                    )
                    .map((book) => ({ value: book.id, label: book.title }))
                "
                :accessible-label="t('existingBook')"
                :placeholder="t('chooseExistingBook')"
                :menu-z-index="2100"
                @update:model-value="selectedBookId = String($event)"
              />
            </label>
            <label class="field-label"
              >{{ t("workspaceType") }}
              <PopupSelect
                :model-value="existingWorkspaceType"
                :options="[
                  { value: 'long', label: t('longBook') },
                  { value: 'short', label: t('shortBook') },
                  { value: 'script', label: t('scriptBook') }
                ]"
                :accessible-label="t('workspaceType')"
                :menu-z-index="2100"
                @update:model-value="
                  existingWorkspaceType = String($event) as
                    'short' | 'script' | 'long';
                  selectedBookId = '';
                "
              />
            </label>
            <label class="field-label"
              >{{ t("trackPreset") }}
              <PopupSelect
                :model-value="existingTrackPresetId"
                :options="trackPresetOptions"
                :accessible-label="t('trackPreset')"
                :menu-z-index="2100"
                @update:model-value="
                  existingTrackPresetId = String(
                    $event
                  ) as OnboardingBookPlan['trackPresetId']
                "
              />
            </label>
          </template>
        </div>

        <div v-else-if="step === 2" class="step-content onboarding-form">
          <h3>{{ t("modelsAndBindingsTitle") }}</h3>
          <p v-if="!hasModels" class="model-note">{{ t("noModels") }}</p>
          <div v-else class="model-cards">
            <section
              v-for="kind in ['planning', 'drafting'] as const"
              :key="kind"
              class="model-card"
            >
              <h3>
                {{ t(kind === "planning" ? "planningModel" : "draftingModel") }}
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
                  :model-value="settingsFor(kind).thinkingLevel ?? 'off'"
                  :options="thinkingOptions(settingsFor(kind))"
                  :accessible-label="t('thinkingDepth')"
                  variant="compact"
                  :menu-z-index="2100"
                  @update:model-value="
                    settingsFor(kind).thinkingLevel = String(
                      $event
                    ) as ThinkingLevel
                  "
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
                  @update:model-value="
                    settingsFor(kind).temperature = Number($event)
                  "
                />
              </template>
            </section>
          </div>
          <label class="toggle-row"
            ><input v-model="autoSwitch" type="checkbox" /><span
              ><strong>{{ t("autoSwitch") }}</strong
              ><small>{{ t("autoSwitchHint") }}</small></span
            ></label
          >
          <section class="binding-card">
            <h3>{{ t("teamTitle") }}</h3>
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
          </section>
          <section class="binding-card">
            <h3>{{ t("cloudSkillsTitle") }}</h3>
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
                >{{ t("skillBucket")
                }}<PopupSelect
                  :model-value="skillKind"
                  :options="[
                    { value: 'general', label: t('skillGeneral') },
                    { value: 'plot', label: t('skillPlot') },
                    { value: 'style', label: t('skillStyle') },
                    { value: 'other', label: t('skillOther') }
                  ]"
                  :accessible-label="t('skillBucket')"
                  :menu-z-index="2100"
                  @update:model-value="skillKind = String($event) as SkillKind"
              /></label>
              <label
                v-for="skill in cloudSkills"
                :key="skill.skillId"
                class="skill-choice"
                ><input
                  type="checkbox"
                  :checked="skillSelected(skill.skillId)"
                  @change="
                    toggleSkill(
                      skill,
                      ($event.target as HTMLInputElement).checked
                    )
                  "
                /><span
                  ><strong>{{ skill.name }}</strong
                  ><small>{{ skill.summary || skill.description }}</small></span
                ></label
              >
            </template>
          </section>
        </div>

        <div v-else class="step-content onboarding-form">
          <h3>{{ t("confirmationTitle") }}</h3>
          <section class="summary-card">
            <p>
              <strong>{{ t("summaryBook") }}</strong
              >{{
                bookMode === "create"
                  ? `${title || t("untitledBook")} · ${t(createWorkspaceType === "long" ? "longBook" : "shortBook")} · ${genreLabel(genre)}`
                  : `${selectedBook?.title ?? t("chooseExistingBook")} · ${t(`${existingWorkspaceType}Book`)}`
              }}
            </p>
            <p>
              <strong>{{ t("trackPreset") }}</strong
              >{{
                trackPresetOptions.find(
                  (option) =>
                    option.value ===
                    (bookMode === "create"
                      ? createTrackPresetId
                      : existingTrackPresetId)
                )?.label
              }}
            </p>
            <p>
              <strong>{{ t("summaryModels") }}</strong
              >{{ modelFor(planning.modelId)?.label ?? t("none") }} /
              {{ modelFor(drafting.modelId)?.label ?? t("none") }} ·
              {{ autoSwitch ? t("autoSwitch") : t("manualSwitch") }}
            </p>
            <p>
              <strong>{{ t("summaryTeam") }}</strong
              >{{ selectedTeam?.name ?? t("singleAgentMode") }} ·
              {{
                selectedTeam
                  ? t("teamMemberCount", { count: teamBindings.length })
                  : t("normalMode")
              }}
            </p>
            <p>
              <strong>{{ t("summarySkills") }}</strong
              >{{
                Object.values(linkedSkillIdsByKind)
                  .flat()
                  .filter((id) => id.startsWith("cloud:")).length
              }}
              {{ t("selectedSkills") }}
            </p>
          </section>
          <section class="starter-prompts">
            <h3>{{ t("starterTitle") }}</h3>
            <button type="button" @click="choosePrompt('starterOne')">
              <strong>{{ t("starterOneTitle") }}</strong
              ><AppIcon name="chevron" :size="14" />
            </button>
            <button type="button" @click="choosePrompt('starterTwo')">
              <strong>{{ t("starterTwoTitle") }}</strong
              ><AppIcon name="chevron" :size="14" />
            </button>
            <button type="button" @click="choosePrompt('starterThree')">
              <strong>{{ t("starterThreeTitle") }}</strong
              ><AppIcon name="chevron" :size="14" />
            </button>
            <textarea
              v-model="initialPrompt"
              rows="5"
              :placeholder="t('initialPromptPlaceholder')"
            />
          </section>
        </div>

        <footer class="dialog-actions">
          <button
            v-if="step > 1"
            class="subtle-button"
            type="button"
            :disabled="executing"
            @click="step -= 1"
          >
            {{ t("previous") }}
          </button>
          <span class="step-count">{{ step }} / 3</span>
          <button
            v-if="step < 3"
            class="primary-button"
            type="button"
            :disabled="
              step === 1 &&
              (bookMode === 'create' ? !title.trim() : !selectedBookId)
            "
            @click="step += 1"
          >
            {{ t("next") }}
          </button>
          <template v-else>
            <button
              class="primary-button"
              type="button"
              :disabled="executing || !initialPrompt.trim() || !hasModels"
              @click="saveAndApply(true)"
            >
              {{ executing ? t("applying") : t("sendAndStart") }}
            </button>
            <button
              class="subtle-button"
              type="button"
              :disabled="
                executing ||
                (bookMode === 'create' && !title.trim()) ||
                (bookMode === 'existing' && !selectedBookId)
              "
              @click="saveAndApply(false)"
            >
              {{ executing ? t("applying") : t("enterBook") }}
            </button>
          </template>
        </footer>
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
  grid-template-rows: auto auto minmax(0, 1fr) auto;
  width: min(100%, 760px);
  max-height: min(90dvh, 820px);
  overflow: hidden;
  border: 1px solid var(--theme-line);
  border-radius: 8px;
  background: var(--surface-main);
  color: var(--text-primary);
  box-shadow: 0 18px 60px rgb(0 0 0 / 24%);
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
.model-card h3,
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
.model-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.model-card {
  display: grid;
  align-content: start;
  gap: 9px;
  min-width: 0;
  padding: 12px;
  border: 1px solid var(--theme-line);
  border-radius: 7px;
  background: var(--surface-raised);
}
.model-card h3 {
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
  .model-cards {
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

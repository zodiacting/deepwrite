<script setup lang="ts">
import { genreLabel } from "./catalogLabels";
import { createScopedTranslator } from "../i18n";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch
} from "vue";
import {
  LONG_BOOK_GENRES,
  SCRIPT_BOOK_GENRES,
  SHORT_BOOK_GENRES,
  LongBookGenreSchema,
  ScriptBookGenreSchema,
  ShortBookGenreSchema
} from "@maomaoxiezuo/contracts";
import type {
  LinkedMaterialIdsByKind,
  LinkedSkillIdsByKind,
  MaterialLibrary,
  MaterialLibraryGroup,
  SkillLibrary,
  SkillLibraryGroup
} from "@maomaoxiezuo/contracts";
import { uiMessage } from "../ui-feedback";
import { getActivePinia } from "pinia";
import { useSettingsStore } from "../stores/settingsStore";
import { useDualModelWorkflowPreferences } from "../utils/dualModelWorkflowPreferences";
import type {
  DualModelSlotPreference,
  DualModelWorkflowPreferences
} from "../utils/dualModelWorkflowPreferences";
import { buildModelSelectOptions } from "../utils/modelSelectOptions";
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
  ModelConfig,
  ThinkingLevel
} from "@maomaoxiezuo/contracts/renderer";
import { DEFAULT_WEBNOVEL_NARRATIVE_MODE } from "@maomaoxiezuo/contracts/renderer";
import type { WebnovelNarrativeMode } from "@maomaoxiezuo/contracts/renderer";
import { locale } from "../i18n";
import BookAgentTeamBindings from "./BookAgentTeamBindings.vue";
import BookLibraryBindings from "./BookLibraryBindings.vue";
import type { CreateCreativeBookPayload } from "./WorkspaceDialogLayer.types";
import type { CreateBookWebnovelPresetText } from "../utils/createBookWebnovelPresetText";
import type { WebnovelTrackPresetId } from "../utils/webnovelOnboardingPrompts";
import PopupSelect from "./PopupSelect.vue";

const t = createScopedTranslator("components.createBookDialog");
const longBookDefaultTeamId = "maomao-webnovel-long-room-v1";
const longBookDefaultSkills: LinkedSkillIdsByKind = {
  general: [
    "cloud:maomao-webnovel-long-team",
    "cloud:maomao-webnovel-long-market",
    "cloud:maomao-webnovel-long-pacing",
    "cloud:maomao-webnovel-long-prose",
    "cloud:maomao-webnovel-exemplars"
  ],
  plot: ["cloud:maomao-webnovel-long-pacing"],
  style: [
    "cloud:maomao-webnovel-long-prose",
    "cloud:maomao-webnovel-exemplars"
  ],
  other: []
};

const props = withDefaults(
  defineProps<{
    open: boolean;
    materials?: readonly MaterialLibrary[];
    materialGroups?: readonly MaterialLibraryGroup[];
    skills?: readonly SkillLibrary[];
    skillGroups?: readonly SkillLibraryGroup[];
    loading?: boolean;
    submitting?: boolean;
  }>(),
  {
    materials: () => [],
    materialGroups: () => [],
    skills: () => [],
    skillGroups: () => [],
    loading: false,
    submitting: false
  }
);

const emit = defineEmits<{
  close: [];
  submit: [payload: CreateCreativeBookPayload];
}>();

const title = ref("");
const workspaceType = ref<"short" | "script" | "long">("short");
const genre = ref<string>("世情");
const workspaceTypeOptions = [
  {
    value: "short",
    get label() {
      return t("shortStory");
    },
    get description() {
      return t("charactersPlotIntroductionOutlineAndManuscript");
    }
  },
  {
    value: "script",
    get label() {
      return t("screenplay");
    },
    get description() {
      return t("charactersPlotOutlineAndEpisodeManuscripts");
    }
  },
  {
    value: "long",
    get label() {
      return t("novel");
    },
    get description() {
      return t("worldbuildingCharactersPlotManuscriptAndContinuity");
    }
  }
] as const;
const genreOptions = computed<readonly string[]>(() =>
  workspaceType.value === "long"
    ? LONG_BOOK_GENRES
    : workspaceType.value === "script"
      ? SCRIPT_BOOK_GENRES
      : SHORT_BOOK_GENRES
);
const titleInput = ref<HTMLInputElement | null>(null);
const bindings = ref<{
  linkedMaterialIdsByKind: LinkedMaterialIdsByKind;
  linkedSkillIdsByKind: LinkedSkillIdsByKind;
}>();
const agentTeamIds = ref<string[] | undefined>([]);
const longBookDefaultsPending = computed(
  () =>
    workspaceType.value === "long" &&
    (bindings.value === undefined || agentTeamIds.value === undefined)
);
const webnovelText = ref<CreateBookWebnovelPresetText | null>(null);
const applyWebnovelPreset = ref(true);
const genreSuiteId = ref("short_family_slap");
const trackPresetId = ref<WebnovelTrackPresetId>("short_twist");
const narrativeMode = ref<WebnovelNarrativeMode>(
  DEFAULT_WEBNOVEL_NARRATIVE_MODE
);
const activeSuiteOptions = computed(() =>
  workspaceType.value === "script" || !webnovelText.value
    ? []
    : webnovelText.value.suiteOptions(workspaceType.value, genre.value)
);
const activeSuite = computed(() =>
  workspaceType.value === "script" || !webnovelText.value
    ? null
    : webnovelText.value.defaultSuiteFor(
        workspaceType.value,
        genre.value,
        genreSuiteId.value
      )
);
function syncSuiteDefaults(suiteId?: string | null): void {
  if (workspaceType.value === "script") return;
  if (!webnovelText.value) {
    genreSuiteId.value =
      workspaceType.value === "short"
        ? "short_family_slap"
        : "xuanhuan_scholar";
    trackPresetId.value =
      workspaceType.value === "short" ? "short_twist" : "qidian_serial";
    narrativeMode.value = DEFAULT_WEBNOVEL_NARRATIVE_MODE;
    return;
  }
  const suite = webnovelText.value.defaultSuiteFor(
    workspaceType.value,
    genre.value,
    suiteId
  );
  genreSuiteId.value = suite.id;
  trackPresetId.value = suite.trackPresetId;
  narrativeMode.value = suite.narrativeMode;
}
const showDualModelEditor = ref(false);
const { preferences: dualModelPreferences } = useDualModelWorkflowPreferences();
const loadedModels = ref<readonly ModelConfig[]>([]);
const planning = ref<DualModelSlotPreference>({ modelId: null });
const drafting = ref<DualModelSlotPreference>({ modelId: null });
const presetIds = ref<Record<DualModelKind, DualModelPresetId>>({
  planning: "custom",
  drafting: "custom"
});
const autoSwitch = ref(true);
const models = computed(() => {
  const configured = getActivePinia()
    ? useSettingsStore().modelSettings?.models
    : undefined;
  return configured?.length ? configured : loadedModels.value;
});
const modelOptions = computed(() => buildModelSelectOptions(models.value));
const presetText = computed(() => dualModelPresetText(locale.value));
const dualModelSummary = computed(() => {
  const labelFor = (id: string | null) =>
    models.value.find((model) => model.id === id)?.label ?? id;
  return webnovelText.value?.dualModelSummary(
    labelFor(planning.value.modelId),
    labelFor(drafting.value.modelId)
  );
});
function modelFor(id: string | null): ModelConfig | undefined {
  return models.value.find((model) => model.id === id);
}
function slotFor(kind: DualModelKind): DualModelSlotPreference {
  return kind === "planning" ? planning.value : drafting.value;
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
function initializeModels(): void {
  const available = models.value;
  const saved = dualModelPreferences.value;
  const first = available[0];
  const strong =
    available.find((model) => !isLightweightDraftingModel(model)) ?? first;
  const initialize = (
    kind: DualModelKind,
    stored: DualModelSlotPreference | undefined,
    fallback?: ModelConfig
  ) => {
    const model = modelFor(stored?.modelId ?? null) ?? fallback;
    if (!model) return { ...(stored ?? { modelId: null }) };
    const settings =
      stored?.modelId === model.id && stored.thinkingLevel !== undefined
        ? {
            thinkingLevel: stored.thinkingLevel,
            ...(stored.temperature !== undefined
              ? { temperature: stored.temperature }
              : {})
          }
        : defaultSlotForDualModel(kind, model);
    return { modelId: model.id, ...settings };
  };
  planning.value = initialize("planning", saved.planning, strong);
  drafting.value = initialize("drafting", saved.drafting, strong);
  for (const kind of ["planning", "drafting"] as const) {
    const slot = slotFor(kind);
    const model = modelFor(slot.modelId);
    presetIds.value[kind] =
      model && slot.thinkingLevel
        ? detectDualModelPreset(
            kind,
            slot as { thinkingLevel: ThinkingLevel },
            model
          )
        : kind === "planning"
          ? "deep"
          : "vivid";
  }
  autoSwitch.value = saved.onboardingDismissed ? saved.enabled : true;
}
function selectModel(kind: DualModelKind, id: string | number): void {
  const model = modelFor(String(id));
  const slot = model
    ? { modelId: model.id, ...defaultSlotForDualModel(kind, model) }
    : { modelId: null };
  if (kind === "planning") planning.value = slot;
  else drafting.value = slot;
  presetIds.value[kind] = model
    ? kind === "planning"
      ? "deep"
      : "vivid"
    : "custom";
}
function presetOptions(kind: DualModelKind) {
  return presetText.value[kind].map((option) => ({
    value: option.id,
    label: option.label,
    description: option.hint
  }));
}
function choosePreset(kind: DualModelKind, id: string | number): void {
  const model = modelFor(slotFor(kind).modelId);
  presetIds.value[kind] = String(id) as DualModelPresetId;
  if (!model || id === "custom") return;
  const resolved = resolveDualModelPreset(kind, String(id), model);
  const slot = { modelId: model.id, ...resolved };
  if (kind === "planning") planning.value = slot;
  else drafting.value = slot;
}
function slotOptions(kind: DualModelKind) {
  const slot = slotFor(kind);
  const model = modelFor(slot.modelId);
  return {
    thinking: [
      { value: "off", label: webnovelText.value?.thinkingOff ?? "off" },
      ...(model?.thinkingLevelOptions ?? []).map((value) => ({
        value,
        label: value
      }))
    ],
    temperatures: (model?.temperatureOptions ?? []).map((value) => ({
      value,
      label: String(value)
    }))
  };
}
function updateSlot(
  kind: DualModelKind,
  field: "thinkingLevel" | "temperature",
  value: string | number
): void {
  const slot = slotFor(kind);
  if (field === "thinkingLevel")
    slot.thinkingLevel = String(value) as ThinkingLevel;
  else slot.temperature = Number(value);
  presetIds.value[kind] = "custom";
}
async function loadModelsOnce(): Promise<void> {
  if (models.value.length || !window.maomaoxiezuo?.models?.list) return;
  try {
    const settings = await window.maomaoxiezuo.models.list();
    loadedModels.value = settings.models;
    if (getActivePinia()) useSettingsStore().markLoaded("models", settings);
    initializeModels();
  } catch {
    // The dialog remains usable when model settings are unavailable.
  }
}
function workspaceTypeLabel(): string {
  return (
    workspaceTypeOptions.find((option) => option.value === workspaceType.value)
      ?.label ?? t("shortStory")
  );
}

function resetDraft(): void {
  title.value = "";
  workspaceType.value = "short";
  genre.value = "世情";
  bindings.value = undefined;
  agentTeamIds.value = [];
  applyWebnovelPreset.value = true;
  showDualModelEditor.value = false;
  syncSuiteDefaults();
  initializeModels();
}

function requestClose(): void {
  if (!props.submitting) emit("close");
}

function submit(): void {
  if (longBookDefaultsPending.value) return;
  const normalizedTitle = title.value.trim();
  if (!normalizedTitle) {
    uiMessage.warning(t("enterABookTitle"));
    titleInput.value?.focus();
    return;
  }
  const linkedMaterialIdsByKind = bindings.value?.linkedMaterialIdsByKind;
  const linkedSkillIdsByKind = bindings.value?.linkedSkillIdsByKind;
  const teamChoice = agentTeamIds.value?.length
    ? { linkedAgentTeamIds: agentTeamIds.value }
    : {};
  const setup = () => ({
    applyWebnovelPreset: applyWebnovelPreset.value,
    trackPresetId: trackPresetId.value,
    genreSuiteId: genreSuiteId.value,
    narrativeMode: narrativeMode.value,
    ...(models.value.length &&
    (planning.value.modelId || drafting.value.modelId)
      ? {
          dualModelPreferences: {
            ...dualModelPreferences.value,
            enabled: autoSwitch.value,
            onboardingDismissed: true,
            planning: storedSlot(planning.value),
            drafting: storedSlot(drafting.value)
          } satisfies DualModelWorkflowPreferences
        }
      : {}),
    afterCreateAction: "workspace" as const
  });
  if (workspaceType.value === "long") {
    if (Array.from(normalizedTitle).length > 256) {
      uiMessage.warning(t("novelTitlesCannotExceed256Characters"));
      titleInput.value?.focus();
      return;
    }
    emit("submit", {
      workspaceType: "long",
      title: normalizedTitle,
      genre: LongBookGenreSchema.parse(genre.value),
      linkedMaterialIdsByKind,
      linkedSkillIdsByKind,
      webnovelSetup: { ...setup() },
      ...teamChoice
    });
    return;
  }
  if (workspaceType.value === "script") {
    emit("submit", {
      workspaceType: "script",
      title: normalizedTitle,
      genre: ScriptBookGenreSchema.parse(genre.value),
      linkedMaterialIdsByKind,
      linkedSkillIdsByKind,
      ...teamChoice
    });
    return;
  }
  emit("submit", {
    workspaceType: "short",
    title: normalizedTitle,
    genre: ShortBookGenreSchema.parse(genre.value),
    linkedMaterialIdsByKind,
    linkedSkillIdsByKind,
    webnovelSetup: { ...setup() },
    ...teamChoice
  });
}

function handleKeydown(event: KeyboardEvent): void {
  if (props.open && event.key === "Escape") requestClose();
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      resetDraft();
      void loadWebnovelText();
      initializeModels();
      void loadModelsOnce();
      void nextTick(() => titleInput.value?.focus());
    }
  },
  { immediate: true }
);

async function loadWebnovelText(): Promise<void> {
  if (workspaceType.value === "script" || webnovelText.value) return;
  const module = await import("../utils/createBookWebnovelPresetText");
  webnovelText.value = module.getCreateBookWebnovelPresetText();
  syncSuiteDefaults();
}

watch(workspaceType, () => {
  genre.value = genreOptions.value[0] ?? "世情";
  bindings.value = undefined;
  agentTeamIds.value = workspaceType.value === "long" ? undefined : [];
  syncSuiteDefaults();
  if (workspaceType.value !== "script" && !webnovelText.value)
    void loadWebnovelText();
  if (workspaceType.value !== "script") void loadModelsOnce();
});

watch(genre, () => {
  if (workspaceType.value !== "script") syncSuiteDefaults();
});

onMounted(() => document.addEventListener("keydown", handleKeydown));
onBeforeUnmount(() => document.removeEventListener("keydown", handleKeydown));
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="dialog-backdrop" @mousedown.self="requestClose">
      <section
        class="workspace-dialog create-short-book-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-book-title"
      >
        <header>
          <div>
            <span class="dialog-eyebrow">{{
              t("workspaceMessage", {
                arg0: workspaceTypeLabel() ?? ""
              })
            }}</span>
            <h2 id="create-book-title">
              {{
                t("newMessage", {
                  arg0:
                    (workspaceType === "long"
                      ? t("novelLabel")
                      : workspaceType === "script"
                        ? t("screenplay")
                        : t("shortStoryLabel")) ?? ""
                })
              }}
            </h2>
          </div>
          <button
            class="dialog-close"
            type="button"
            :aria-label="t('close')"
            :disabled="submitting"
            @click="requestClose"
          >
            ×
          </button>
        </header>

        <form
          class="dialog-content create-short-book-form"
          @submit.prevent="submit"
        >
          <section
            class="create-short-book-basics"
            aria-labelledby="create-workspace-type-heading"
          >
            <h3 id="create-workspace-type-heading">
              {{ t("writingType") }}
            </h3>
            <div
              class="create-short-binding-modes create-workspace-type-options"
              role="tablist"
              :aria-label="t('writingType')"
            >
              <button
                v-for="option in workspaceTypeOptions"
                :key="option.value"
                class="create-workspace-type-tab"
                :class="{ 'is-selected': workspaceType === option.value }"
                type="button"
                role="tab"
                :aria-selected="workspaceType === option.value"
                :tabindex="workspaceType === option.value ? 0 : -1"
                :disabled="submitting"
                @click="workspaceType = option.value"
              >
                <span
                  ><strong>{{ option.label }}</strong
                  ><small>{{ option.description }}</small></span
                >
              </button>
            </div>
          </section>

          <section
            class="create-short-book-basics"
            aria-labelledby="create-short-basics-heading"
          >
            <h3 id="create-short-basics-heading">
              {{ t("bookInformation") }}
            </h3>
            <label class="create-short-book-field">
              <span>{{ t("bookTitle") }}</span>
              <input
                ref="titleInput"
                v-model="title"
                type="text"
                :maxlength="workspaceType === 'long' ? 256 : 80"
                autocomplete="off"
                :placeholder="
                  workspaceType === 'long'
                    ? t('enterANovelTitle')
                    : t('enterABookTitle')
                "
                :disabled="submitting"
              />
            </label>

            <fieldset class="create-short-genre-field">
              <legend>
                {{
                  workspaceType === "long"
                    ? t("novelGenre")
                    : t("valueCategory", {
                        arg0:
                          workspaceType === "script"
                            ? t("screenplay")
                            : t("shortStory")
                      })
                }}
              </legend>
              <div class="create-short-genre-options">
                <label
                  v-for="option in genreOptions"
                  :key="option"
                  class="create-short-genre-option"
                  :class="{ 'is-selected': genre === option }"
                >
                  <input
                    v-model="genre"
                    type="radio"
                    name="shortBookGenre"
                    :value="option"
                    :disabled="submitting"
                  />
                  <span>{{ genreLabel(option) }}</span>
                </label>
              </div>
            </fieldset>
          </section>

          <template v-if="workspaceType === 'script'">
            <BookLibraryBindings
              :key="`${open}-${workspaceType}`"
              :materials="materials"
              :skills="skills"
              :material-groups="materialGroups"
              :skill-groups="skillGroups"
              :workspace-type="workspaceType"
              :loading="loading"
              :submitting="submitting"
              @change="bindings = $event"
            />
            <BookAgentTeamBindings
              v-model="agentTeamIds"
              :workspace-type="workspaceType"
              :disabled="submitting"
            />
          </template>

          <section
            v-if="workspaceType !== 'script' && webnovelText"
            class="webnovel-preset"
          >
            <div class="webnovel-summary-bar">
              <p>
                {{
                  webnovelText.autoSummary(
                    genreLabel(genre),
                    applyWebnovelPreset,
                    activeSuite?.label[locale === "en-US" ? "en-US" : "zh-CN"]
                  )
                }}
              </p>
            </div>
            <div v-if="applyWebnovelPreset" class="webnovel-suite-grid">
              <label class="create-short-book-field">
                <span>{{ webnovelText.genreSuiteLabel }}</span>
                <PopupSelect
                  :model-value="genreSuiteId"
                  :options="activeSuiteOptions"
                  :accessible-label="webnovelText.genreSuiteLabel"
                  :disabled="submitting"
                  :menu-z-index="2100"
                  @update:model-value="syncSuiteDefaults(String($event))"
                />
                <small v-if="activeSuite">{{
                  activeSuite.hint[locale === "en-US" ? "en-US" : "zh-CN"]
                }}</small>
              </label>
              <label class="create-short-book-field">
                <span>{{ webnovelText.track }}</span>
                <PopupSelect
                  :model-value="trackPresetId"
                  :options="webnovelText.options"
                  :accessible-label="webnovelText.track"
                  :disabled="submitting"
                  :menu-z-index="2100"
                  @update:model-value="
                    trackPresetId = String($event) as WebnovelTrackPresetId
                  "
                />
              </label>
            </div>
            <label class="create-short-book-field narrative-mode-field">
              <span>{{ webnovelText.narrativeModeLabel }}</span>
              <PopupSelect
                :model-value="narrativeMode"
                :options="webnovelText.narrativeModeOptions"
                :accessible-label="webnovelText.narrativeModeLabel"
                :disabled="submitting"
                :menu-z-index="2100"
                @update:model-value="
                  narrativeMode = String($event) as WebnovelNarrativeMode
                "
              />
              <small>{{ webnovelText.narrativeModeHint(narrativeMode) }}</small>
            </label>
            <div class="webnovel-model-summary">
              <span>{{ dualModelSummary }}</span>
              <button
                class="subtle-button"
                type="button"
                :aria-expanded="showDualModelEditor"
                :disabled="submitting"
                @click="showDualModelEditor = !showDualModelEditor"
              >
                {{ webnovelText.adjustModels }}
              </button>
            </div>
            <section v-if="showDualModelEditor" class="create-book-models">
              <p v-if="!modelOptions.length" class="create-book-model-note">
                {{ webnovelText.noModels }}
              </p>
              <div v-else class="create-book-model-grid">
                <section
                  v-for="kind in ['planning', 'drafting'] as const"
                  :key="kind"
                  class="create-book-model-card"
                >
                  <h5>
                    {{
                      kind === "planning"
                        ? webnovelText.planningModel
                        : webnovelText.draftingModel
                    }}
                  </h5>
                  <PopupSelect
                    :model-value="slotFor(kind).modelId ?? ''"
                    :options="modelOptions"
                    :accessible-label="
                      kind === 'planning'
                        ? webnovelText.planningModel
                        : webnovelText.draftingModel
                    "
                    :disabled="submitting"
                    :menu-z-index="2100"
                    @update:model-value="selectModel(kind, $event)"
                  />
                  <template v-if="slotFor(kind).modelId">
                    <PopupSelect
                      :model-value="presetIds[kind]"
                      :options="presetOptions(kind)"
                      :accessible-label="presetText.presetLabel"
                      :disabled="submitting"
                      variant="compact"
                      :menu-z-index="2100"
                      @update:model-value="choosePreset(kind, $event)"
                    />
                    <p class="create-book-model-hint">
                      {{
                        dualModelPresetApplicationHint(
                          locale,
                          kind,
                          slotFor(kind) as never
                        )
                      }}
                    </p>
                    <p
                      v-if="
                        kind === 'drafting' &&
                        isLightweightDraftingModel(modelFor(drafting.modelId))
                      "
                      class="create-book-model-caution"
                    >
                      {{ presetText.lightweightDraftingWarning }}
                    </p>
                    <template v-if="presetIds[kind] === 'custom'">
                      <PopupSelect
                        :model-value="slotFor(kind).thinkingLevel ?? 'off'"
                        :options="slotOptions(kind).thinking"
                        :accessible-label="webnovelText.thinkingDepth"
                        :disabled="submitting"
                        variant="compact"
                        :menu-z-index="2100"
                        @update:model-value="
                          updateSlot(kind, 'thinkingLevel', $event)
                        "
                      />
                      <PopupSelect
                        v-if="
                          slotFor(kind).thinkingLevel === 'off' &&
                          slotOptions(kind).temperatures.length
                        "
                        :model-value="slotFor(kind).temperature ?? 0.7"
                        :options="slotOptions(kind).temperatures"
                        :accessible-label="webnovelText.temperature"
                        :disabled="submitting"
                        variant="compact"
                        :menu-z-index="2100"
                        @update:model-value="
                          updateSlot(kind, 'temperature', $event)
                        "
                      />
                    </template>
                  </template>
                </section>
              </div>
              <label v-if="modelOptions.length" class="create-book-auto-switch">
                <input
                  v-model="autoSwitch"
                  type="checkbox"
                  :disabled="submitting"
                />
                <span>{{ webnovelText.autoSwitch }}</span>
              </label>
            </section>
            <section
              class="create-book-advanced"
              aria-labelledby="create-book-advanced-heading"
            >
              <h3 id="create-book-advanced-heading">
                {{ webnovelText.advanced }}
              </h3>
              <label class="webnovel-preset-heading">
                <input
                  v-model="applyWebnovelPreset"
                  type="checkbox"
                  :disabled="submitting"
                />
                <strong>{{
                  workspaceType === "long"
                    ? t("applyCommercialPreset")
                    : webnovelText.title
                }}</strong>
              </label>
              <BookLibraryBindings
                :key="`${open}-${workspaceType}`"
                :materials="materials"
                :skills="skills"
                :material-groups="materialGroups"
                :skill-groups="skillGroups"
                :workspace-type="workspaceType"
                :default-cloud-skills="
                  workspaceType === 'long' ? longBookDefaultSkills : undefined
                "
                :loading="loading"
                :submitting="submitting"
                @change="bindings = $event"
              />
              <BookAgentTeamBindings
                :key="workspaceType"
                v-model="agentTeamIds"
                :workspace-type="workspaceType"
                :default-team-id="
                  workspaceType === 'long' ? longBookDefaultTeamId : undefined
                "
                :disabled="submitting"
              />
            </section>
          </section>

          <div class="dialog-actions create-short-book-actions">
            <span
              v-if="loading || longBookDefaultsPending"
              class="dialog-action-status"
              aria-live="polite"
            >
              {{
                longBookDefaultsPending
                  ? t("loadingDefaultSkillsAndTeam")
                  : t("loadingMaterialAndSkillLibraries")
              }}
            </span>
            <button
              class="dialog-secondary-button"
              type="button"
              :disabled="submitting"
              @click="requestClose"
            >
              {{ t("cancel") }}
            </button>
            <button
              class="dialog-primary-button"
              type="submit"
              :disabled="loading || submitting || longBookDefaultsPending"
            >
              {{
                submitting
                  ? t("creating")
                  : workspaceType === "script"
                    ? t("createScreenplay")
                    : webnovelText?.submitStart
              }}
            </button>
          </div>
        </form>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.create-short-book-dialog {
  width: min(900px, calc(100vw - 32px));
  max-height: min(900px, calc(100vh - 32px));
}

.create-short-book-form {
  min-height: 0;
  overflow: auto;
}

.create-short-book-actions {
  position: sticky;
  bottom: -16px;
  z-index: 2;
  margin: 0 -16px -16px;
  padding: 12px 16px;
  background: var(--surface-main);
  border-top: 1px solid var(--theme-line);
}

.create-book-models {
  display: grid;
  gap: 10px;
  padding-top: 12px;
  border-top: 1px solid var(--theme-line);
}

.create-book-model-card h5 {
  margin: 0;
  color: var(--text-primary);
  font-size: 0.9rem;
}

.create-book-model-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.create-book-model-card {
  display: grid;
  align-content: start;
  gap: 8px;
  min-width: 0;
  padding: 10px;
  border: 1px solid var(--theme-line);
  border-radius: 8px;
  background: var(--surface-raised);
}

.create-book-model-note,
.create-book-model-hint,
.create-book-model-caution {
  margin: 0;
  color: var(--text-secondary);
  font-size: 0.8rem;
}

.create-book-model-caution {
  color: var(--accent);
}

.create-book-auto-switch,
.webnovel-preset-heading {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  color: var(--text-primary);
  font-size: 0.85rem;
}

.webnovel-preset {
  display: grid;
  gap: 8px;
  padding: 10px 0;
}

.webnovel-suite-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.webnovel-suite-grid small {
  color: var(--text-tertiary);
}

.webnovel-summary-bar,
.webnovel-model-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
}

.webnovel-summary-bar {
  padding: 9px 11px;
  border: 1px solid var(--theme-line);
  border-radius: 6px;
  background: var(--surface-raised);
  color: var(--text-secondary);
}

.webnovel-summary-bar p,
.webnovel-model-summary span {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
}

.webnovel-model-summary {
  flex-wrap: wrap;
  color: var(--text-secondary);
  font-size: 0.85rem;
}

.create-book-advanced {
  display: grid;
  gap: 10px;
  padding-top: 8px;
  border-top: 1px solid var(--theme-line);
}

.create-book-advanced h3 {
  margin: 0;
  color: var(--text-secondary);
  font-size: inherit;
  font-weight: inherit;
}

@media (max-width: 640px) {
  .create-book-model-grid,
  .webnovel-suite-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

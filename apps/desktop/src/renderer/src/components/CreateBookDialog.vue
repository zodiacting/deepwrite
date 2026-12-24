<script setup lang="ts">
import { genreLabel } from "./catalogLabels";
import { createScopedTranslator } from "../i18n";
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  toRaw,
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
import type { BookPlotFusionBookRef } from "@maomaoxiezuo/contracts/renderer";
import { uiMessage } from "../ui-feedback";
import { DEFAULT_WEBNOVEL_NARRATIVE_MODE } from "@maomaoxiezuo/contracts/renderer";
import type { WebnovelNarrativeMode } from "@maomaoxiezuo/contracts/renderer";
import { locale } from "../i18n";
import BookLibraryBindings from "./BookLibraryBindings.vue";
import type {
  CreateCreativeBookPayload,
  CreateBookMode
} from "./WorkspaceDialogLayer.types";
import type { CreateBookWebnovelPresetText } from "../utils/createBookWebnovelPresetText";
import type { WebnovelTrackPresetId } from "../utils/webnovelOnboardingPrompts";
import PopupSelect from "./PopupSelect.vue";
import StoryDriveFields from "./StoryDriveFields.vue";
import { blankChoice, type StoryChoice } from "../utils/storyDrives";
import LegacyPlotFusionSessions from "../features/book-plot-fusion/LegacyPlotFusionSessions.vue";

const t = createScopedTranslator("components.createBookDialog");
const longBookDefaultSkills: LinkedSkillIdsByKind = {
  general: [
    "cloud:maomao-webnovel-long-market",
    "cloud:maomao-webnovel-long-pacing",
    "cloud:maomao-webnovel-long-prose"
  ],
  plot: ["cloud:maomao-webnovel-long-pacing"],
  style: ["cloud:maomao-webnovel-long-prose"],
  other: []
};

const props = withDefaults(
  defineProps<{
    open: boolean;
    initialCreationMode?: CreateBookMode | undefined;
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
  migratedPlotFusion: [book: BookPlotFusionBookRef];
}>();

const title = ref("");
const workspaceType = ref<"short" | "script" | "long">("short");
const creationMode = ref<CreateBookMode>("standard");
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
  () => workspaceType.value === "long" && bindings.value === undefined
);
const webnovelText = ref<CreateBookWebnovelPresetText | null>(null);
const applyWebnovelPreset = ref(true);
const storyChoice = ref<StoryChoice>(blankChoice());
const genreSuiteId = ref("free");
const trackPresetId = ref<WebnovelTrackPresetId>("short_twist");
const narrativeMode = ref<WebnovelNarrativeMode>(
  DEFAULT_WEBNOVEL_NARRATIVE_MODE
);
const activeSuiteOptions = computed(() =>
  workspaceType.value === "script" || !webnovelText.value
    ? []
    : [
        {
          value: "free",
          label: locale.value === "en-US" ? "Free writing" : "自由创作",
          description:
            locale.value === "en-US"
              ? "No prescribed plot"
              : "不预设开篇、冲突或解法"
        },
        ...webnovelText.value.suiteOptions(workspaceType.value, genre.value)
      ]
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
    genreSuiteId.value = "free";
    trackPresetId.value = "none";
    narrativeMode.value = DEFAULT_WEBNOVEL_NARRATIVE_MODE;
    return;
  }
  const suite = webnovelText.value.defaultSuiteFor(
    workspaceType.value,
    genre.value,
    suiteId ?? "free"
  );
  genreSuiteId.value = suite.id;
  trackPresetId.value = suite.trackPresetId;
  narrativeMode.value = suite.narrativeMode;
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
  creationMode.value = props.initialCreationMode ?? "standard";
  genre.value = "世情";
  bindings.value = undefined;
  agentTeamIds.value = [];
  applyWebnovelPreset.value = true;
  syncSuiteDefaults();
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
    trackPresetId: "none" as const,
    genreSuiteId: genreSuiteId.value,
    storyChoice: structuredClone(toRaw(storyChoice.value)),
    narrativeMode: narrativeMode.value,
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
      creationMode: creationMode.value,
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
      creationMode: creationMode.value,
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
    creationMode: creationMode.value,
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
  agentTeamIds.value = [];
  syncSuiteDefaults();
  if (workspaceType.value !== "script" && !webnovelText.value)
    void loadWebnovelText();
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
            aria-labelledby="create-book-mode-heading"
          >
            <h3 id="create-book-mode-heading">{{ t("creationMode") }}</h3>
            <div
              class="create-short-binding-modes create-workspace-type-options"
              role="tablist"
              :aria-label="t('creationMode')"
            >
              <button
                class="create-workspace-type-tab"
                :class="{ 'is-selected': creationMode === 'standard' }"
                type="button"
                role="tab"
                :aria-selected="creationMode === 'standard'"
                :disabled="submitting"
                @click="creationMode = 'standard'"
              >
                <strong>{{ t("standardCreation") }}</strong>
              </button>
              <button
                class="create-workspace-type-tab"
                :class="{ 'is-selected': creationMode === 'plot-fusion' }"
                type="button"
                role="tab"
                :aria-selected="creationMode === 'plot-fusion'"
                :disabled="submitting"
                @click="creationMode = 'plot-fusion'"
              >
                <strong>{{ t("fusionCreation") }}</strong>
                <small>{{ t("fusionCreationHint") }}</small>
              </button>
            </div>
          </section>

          <LegacyPlotFusionSessions
            :open="open"
            :project-type="workspaceType"
            :genre="genre"
            @migrated="
              emit('migratedPlotFusion', $event);
              emit('close');
            "
          />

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
            </div>
            <StoryDriveFields v-model="storyChoice" />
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
                  ? t("loadingMaterialAndSkillLibraries")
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

.webnovel-summary-bar {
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

.webnovel-summary-bar p {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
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
  .webnovel-suite-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

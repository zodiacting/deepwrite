<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type {
  LinkedSkillIdsByKind,
  SkillKind,
  CloudSkillCatalogItem
} from "@maomaoxiezuo/contracts/renderer";
import type { WebnovelOnboardingExecutionInput } from "../composables/useWebnovelOnboardingExecution";
import {
  DEFAULT_WEBNOVEL_NARRATIVE_MODE,
  type WebnovelNarrativeMode
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { locale } from "../i18n";
import type { WebnovelTrackPresetId } from "../utils/webnovelOnboardingPrompts";
import { useBookCloudSkills } from "../composables/useBookCloudSkills";
import { formatWebnovelHubText } from "../utils/webnovelWorkflowHubText";
import { readBookAgentsMd } from "../utils/bookAgentsMd";
import PopupSelect from "./PopupSelect.vue";
import AppIcon from "./AppIcon.vue";

export interface OnboardingWritableBook {
  id: string;
  title: string;
  workspaceType: "short" | "script" | "long";
  linkedSkillIdsByKind: LinkedSkillIdsByKind;
}
export type OnboardingBookPlan =
  | {
      mode: "existing";
      bookId: string;
      workspaceType: "short" | "script" | "long";
      trackPresetId: WebnovelTrackPresetId;
      narrativeMode?: WebnovelNarrativeMode;
    }
  | { mode: "none" };

const t = createScopedTranslator("components.webnovelOnboardingDialog");
const emit = defineEmits<{
  close: [];
  createBook: [];
  save: [payload: WebnovelOnboardingExecutionInput];
}>();

const selectedBookId = ref("");
const trackPresetId = ref<WebnovelTrackPresetId>("none");
const narrativeMode = ref<WebnovelNarrativeMode>(
  DEFAULT_WEBNOVEL_NARRATIVE_MODE
);
const narrativeModeLoading = ref(false);
const narrativeModeDirty = ref(false);
let narrativeModeRequestId = 0;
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
const trackPresetOptions = computed(() => [
  { value: "craft_farming", label: t("presetCraft") },
  { value: "brainhole_light", label: t("presetBrainhole") },
  { value: "qidian_serial", label: t("presetQidian") },
  { value: "fanqie_fast", label: t("presetFanqie") },
  { value: "female_emotion", label: t("presetFemale") },
  { value: "short_twist", label: t("presetShort") },
  { value: "none", label: t("presetNone") }
]);
const narrativeModeOptions = computed(() => [
  {
    value: "shortdrama_adapted",
    label: formatWebnovelHubText(
      locale.value === "en-US" ? "en-US" : "zh-CN",
      "hubNarrativeModeShort"
    )
  },
  {
    value: "standard_webnovel",
    label: formatWebnovelHubText(
      locale.value === "en-US" ? "en-US" : "zh-CN",
      "hubNarrativeModeStandard"
    )
  }
]);

const props = defineProps<{
  open: boolean;
  books: readonly OnboardingWritableBook[];
  activeBookId: string | null;
  activeWorkspaceType: "short" | "script" | "long" | null;
  executing?: boolean;
}>();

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
function resetDraft(): void {
  selectedBookId.value = activeBook.value?.id ?? "";
  trackPresetId.value = "none";
  narrativeMode.value = DEFAULT_WEBNOVEL_NARRATIVE_MODE;
  narrativeModeDirty.value = false;
  linkedSkillIdsByKind.value = copySkills(
    selectedBook.value?.linkedSkillIdsByKind
  );
  void refreshNarrativeMode();
}

async function refreshNarrativeMode(): Promise<void> {
  const requestId = ++narrativeModeRequestId;
  narrativeModeLoading.value = true;
  narrativeModeDirty.value = false;
  narrativeMode.value = DEFAULT_WEBNOVEL_NARRATIVE_MODE;
  const book = selectedBook.value;
  const api = window.maomaoxiezuo;
  if (!book || !api) {
    narrativeModeLoading.value = false;
    return;
  }
  try {
    const inspection = await readBookAgentsMd(api, book);
    if (requestId === narrativeModeRequestId && !narrativeModeDirty.value)
      narrativeMode.value =
        inspection.narrativeMode ?? DEFAULT_WEBNOVEL_NARRATIVE_MODE;
  } catch {
    if (requestId === narrativeModeRequestId && !narrativeModeDirty.value)
      narrativeMode.value = DEFAULT_WEBNOVEL_NARRATIVE_MODE;
  } finally {
    if (requestId === narrativeModeRequestId)
      narrativeModeLoading.value = false;
  }
}

function selectNarrativeMode(value: string): void {
  narrativeMode.value = value as WebnovelNarrativeMode;
  narrativeModeDirty.value = true;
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
watch(selectedBookId, () => {
  linkedSkillIdsByKind.value = copySkills(
    selectedBook.value?.linkedSkillIdsByKind
  );
  void refreshNarrativeMode();
});
function saveAndApply(): void {
  if (!selectedBook.value || props.executing) return;
  const bookPlan: OnboardingBookPlan = selectedBook.value
    ? {
        mode: "existing",
        bookId: selectedBook.value.id,
        workspaceType: selectedBook.value.workspaceType,
        trackPresetId: trackPresetId.value,
        ...(narrativeModeLoading.value && !narrativeModeDirty.value
          ? {}
          : { narrativeMode: narrativeMode.value })
      }
    : { mode: "none" };
  emit("save", {
    bookPlan,
    linkedSkillIdsByKind: copySkills(linkedSkillIdsByKind.value),
    skillsLoaded: skillsLoaded.value,
    initialPrompt: "",
    sendImmediately: false,
    locale: locale.value === "en-US" ? "en-US" : "zh-CN",
    afterSave: "close"
  });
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
              <label v-if="selectedBook" class="field-label">
                {{
                  formatWebnovelHubText(
                    locale === "en-US" ? "en-US" : "zh-CN",
                    "hubNarrativeModeLabel"
                  )
                }}
                <PopupSelect
                  :model-value="narrativeMode"
                  :options="narrativeModeOptions"
                  :accessible-label="
                    formatWebnovelHubText(
                      locale === 'en-US' ? 'en-US' : 'zh-CN',
                      'hubNarrativeModeLabel'
                    )
                  "
                  :menu-z-index="2100"
                  @update:model-value="selectNarrativeMode(String($event))"
                />
                <small>
                  {{
                    formatWebnovelHubText(
                      locale === "en-US" ? "en-US" : "zh-CN",
                      narrativeMode === "shortdrama_adapted"
                        ? "hubNarrativeModeShortHint"
                        : "hubNarrativeModeStandardHint"
                    )
                  }}
                </small>
              </label>
            </template>
            <div v-else class="empty-books">
              <p>{{ t("noBooksForConfig") }}</p>
            </div>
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
            @click="emit('close')"
          >
            {{ t("cancel") }}
          </button>
          <button
            v-if="!selectedBook"
            class="primary-button"
            type="button"
            :disabled="executing"
            @click="emit('createBook')"
          >
            {{ t("createBook") }}
          </button>
          <button
            v-else
            class="primary-button"
            type="button"
            :disabled="executing"
            @click="saveAndApply()"
          >
            {{ executing ? t("applying") : t("saveConfig") }}
          </button>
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
  grid-template-rows: auto minmax(0, 1fr) auto;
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
.step-content {
  min-height: 0;
  overflow-y: auto;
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
.binding-card h3 {
  margin: 0;
  font-size: 0.98rem;
}
.field-label {
  display: grid;
  gap: 6px;
  color: var(--text-secondary);
  font-size: 0.85rem;
}
.field-label input {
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
@media (max-width: 720px) {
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

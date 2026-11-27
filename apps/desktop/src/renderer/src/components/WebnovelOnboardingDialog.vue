<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type {
  AgentTeamMemberModelInput,
  ModelConfig,
  ThinkingLevel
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
import PopupSelect from "./PopupSelect.vue";
import AppIcon from "./AppIcon.vue";

export interface OnboardingTeamMemberTarget {
  teamId: string;
  parentAgentId: string;
  memberId: string;
  role: "planning" | "drafting";
}

const t = createScopedTranslator("components.webnovelOnboardingDialog");
const labels = createScopedTranslator(
  "components.conversationModelConfigSelect"
);
const props = defineProps<{
  open: boolean;
  models: readonly ModelConfig[];
  preferences: DualModelWorkflowPreferences;
  currentCategory: DualModelStageCategory | null;
  teamTargets: readonly OnboardingTeamMemberTarget[];
}>();
const emit = defineEmits<{
  close: [];
  save: [
    payload: {
      preferences: DualModelWorkflowPreferences;
      teamBindings: AgentTeamMemberModelInput[];
    }
  ];
  starterPrompt: [value: string];
}>();

const step = ref(1);
const autoSwitch = ref(false);
const syncTeam = ref(false);
const planning = ref<DualModelSlotPreference>({ modelId: null });
const drafting = ref<DualModelSlotPreference>({ modelId: null });
const modelOptions = computed(() => buildModelSelectOptions(props.models));
const hasModels = computed(() => modelOptions.value.length > 0);
const stageNames = computed(() => [
  t("stepModelSetup"),
  t("stepWorkflow"),
  t("stepPrompts")
]);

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

function resetDraft(): void {
  step.value = 1;
  autoSwitch.value = props.preferences.enabled;
  planning.value = initialSlot("planning", props.preferences.planning);
  drafting.value = initialSlot("drafting", props.preferences.drafting);
  syncTeam.value = false;
}

watch(
  () => props.open,
  (open) => {
    if (open) resetDraft();
  }
);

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

function saveAndApply(): void {
  const preferences: DualModelWorkflowPreferences = {
    ...props.preferences,
    enabled: autoSwitch.value,
    planning: storedSlot(planning.value),
    drafting: storedSlot(drafting.value)
  };
  const teamBindings = syncTeam.value
    ? props.teamTargets.flatMap((target) => {
        const slot = settingsFor(target.role);
        return slot.modelId
          ? [
              {
                teamId: target.teamId,
                parentAgentId: target.parentAgentId,
                memberId: target.memberId,
                modelId: slot.modelId,
                ...(slot.thinkingLevel !== undefined
                  ? { thinkingLevel: slot.thinkingLevel }
                  : {}),
                ...(slot.thinkingLevel === "off" &&
                slot.temperature !== undefined
                  ? { temperature: slot.temperature }
                  : {})
              }
            ]
          : [];
      })
    : [];
  emit("save", { preferences, teamBindings });
}

function choosePrompt(key: WebnovelOnboardingPromptKey): void {
  emit(
    "starterPrompt",
    webnovelOnboardingPrompt(locale.value === "en-US" ? "en-US" : "zh-CN", key)
  );
  emit("close");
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

        <div v-if="step === 1" class="step-content">
          <p class="intro">{{ t("planningIntro") }}</p>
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
          <label v-if="teamTargets.length" class="toggle-row"
            ><input v-model="syncTeam" type="checkbox" /><span
              ><strong>{{ t("syncTeam") }}</strong
              ><small>{{ t("syncTeamHint") }}</small></span
            ></label
          >
        </div>

        <div v-else-if="step === 2" class="step-content workflow-cards">
          <h3>{{ t("workflowTitle") }}</h3>
          <article>
            <h4>{{ t("workflowOneTitle") }}</h4>
            <p>{{ t("workflowOne") }}</p>
          </article>
          <article>
            <h4>{{ t("workflowTwoTitle") }}</h4>
            <p>{{ t("workflowTwo") }}</p>
          </article>
          <article>
            <h4>{{ t("workflowThreeTitle") }}</h4>
            <p>{{ t("workflowThree") }}</p>
          </article>
        </div>

        <div v-else class="step-content starter-prompts">
          <h3>{{ t("starterTitle") }}</h3>
          <p>{{ t("quickStartTitle") }}</p>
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
        </div>

        <footer class="dialog-actions">
          <button
            v-if="step > 1"
            class="subtle-button"
            type="button"
            @click="step -= 1"
          >
            {{ t("previous") }}
          </button>
          <span class="step-count">{{ step }} / 3</span>
          <button
            v-if="step < 3"
            class="primary-button"
            type="button"
            @click="step += 1"
          >
            {{ t("next") }}
          </button>
          <button
            v-else
            class="primary-button"
            type="button"
            :disabled="!hasModels"
            @click="saveAndApply"
          >
            {{ t("saveApply") }}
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

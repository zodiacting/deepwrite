<script setup lang="ts">
import { computed, ref } from "vue";
import type {
  AgentTeamMemberModelInput,
  ModelConfig,
  ThinkingLevel
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { buildModelSelectOptions } from "../utils/modelSelectOptions";
import PopupSelect from "./PopupSelect.vue";

type Role = "planning" | "drafting";
interface MemberTarget {
  id: string;
  parentAgentId: string;
  role: Role;
}

const t = createScopedTranslator("components.agentTeamCatalogFeature");
const labels = createScopedTranslator(
  "components.conversationModelConfigSelect"
);
const props = defineProps<{
  teamId: string;
  members: readonly MemberTarget[];
  models: readonly ModelConfig[];
  boundCount: number;
  runtimeAvailable: boolean;
}>();
const emit = defineEmits<{
  applyBatch: [inputs: AgentTeamMemberModelInput[]];
  openGuide: [];
}>();
interface SlotSettings {
  modelId: string;
  thinkingLevel: ThinkingLevel;
  temperature: number;
}
const planning = ref<SlotSettings>({
  modelId: "",
  thinkingLevel: "off",
  temperature: 0.7
});
const drafting = ref<SlotSettings>({
  modelId: "",
  thinkingLevel: "off",
  temperature: 0.7
});
const modelOptions = computed(() => buildModelSelectOptions(props.models));
const planningCount = computed(
  () => props.members.filter((member) => member.role === "planning").length
);
const draftingCount = computed(
  () => props.members.filter((member) => member.role === "drafting").length
);
const canApply = computed(
  () =>
    props.runtimeAvailable && (planning.value.modelId || drafting.value.modelId)
);
const canReset = computed(() => props.runtimeAvailable && props.boundCount > 0);

function modelFor(id: string): ModelConfig | undefined {
  return props.models.find((model) => model.id === id);
}

function thinkingOptions(slot: SlotSettings) {
  const model = modelFor(slot.modelId);
  const levels = model?.thinkingLevelOptions ?? [];
  return [
    { value: "off", label: labels("off") },
    ...levels.map((value) => ({ value, label: value }))
  ];
}

function temperatureOptions(slot: SlotSettings) {
  return (modelFor(slot.modelId)?.temperatureOptions ?? []).map((value) => ({
    value,
    label: String(value)
  }));
}

function selectModel(slot: SlotSettings, value: string | number): void {
  const modelId = String(value);
  const model = modelFor(modelId);
  slot.modelId = modelId;
  slot.thinkingLevel = model?.defaultThinkingLevel ?? "off";
  slot.temperature = model?.temperatureOptions?.[1] ?? 0.7;
}

function makeInputs(): AgentTeamMemberModelInput[] {
  return props.members.flatMap((member) => {
    const slot = member.role === "planning" ? planning.value : drafting.value;
    if (!slot.modelId) return [];
    return [
      {
        teamId: props.teamId,
        parentAgentId: member.parentAgentId,
        memberId: member.id,
        modelId: slot.modelId,
        thinkingLevel: slot.thinkingLevel,
        ...(slot.thinkingLevel === "off"
          ? { temperature: slot.temperature }
          : {})
      }
    ];
  });
}
</script>

<template>
  <section class="dual-model-bar" :aria-label="t('dualModelTitle')">
    <div class="dual-model-heading">
      <div>
        <h3>{{ t("dualModelTitle") }}</h3>
        <p>{{ t("dualModelExplanation") }}</p>
      </div>
    </div>
    <div class="dual-model-slots">
      <div class="dual-model-slot">
        <div class="slot-heading">
          <strong>{{ t("planningModel") }}</strong>
          <span>{{ t("planningMemberCount", { count: planningCount }) }}</span>
        </div>
        <PopupSelect
          :model-value="planning.modelId"
          :options="modelOptions"
          :accessible-label="t('planningModel')"
          :disabled="!runtimeAvailable"
          variant="compact"
          @update:model-value="selectModel(planning, $event)"
        />
        <div v-if="planning.modelId" class="slot-parameters">
          <PopupSelect
            :model-value="planning.thinkingLevel"
            :options="thinkingOptions(planning)"
            :accessible-label="t('thinkingDepth')"
            :disabled="!runtimeAvailable"
            variant="compact"
            @update:model-value="
              planning.thinkingLevel = String($event) as ThinkingLevel
            "
          />
          <PopupSelect
            v-if="
              planning.thinkingLevel === 'off' &&
              temperatureOptions(planning).length
            "
            :model-value="planning.temperature"
            :options="temperatureOptions(planning)"
            :accessible-label="labels('temperature')"
            :disabled="!runtimeAvailable"
            variant="compact"
            @update:model-value="planning.temperature = Number($event)"
          />
        </div>
      </div>
      <div class="dual-model-slot">
        <div class="slot-heading">
          <strong>{{ t("draftingModel") }}</strong>
          <span>{{ t("draftingMemberCount", { count: draftingCount }) }}</span>
        </div>
        <PopupSelect
          :model-value="drafting.modelId"
          :options="modelOptions"
          :accessible-label="t('draftingModel')"
          :disabled="!runtimeAvailable"
          variant="compact"
          @update:model-value="selectModel(drafting, $event)"
        />
        <div v-if="drafting.modelId" class="slot-parameters">
          <PopupSelect
            :model-value="drafting.thinkingLevel"
            :options="thinkingOptions(drafting)"
            :accessible-label="t('thinkingDepth')"
            :disabled="!runtimeAvailable"
            variant="compact"
            @update:model-value="
              drafting.thinkingLevel = String($event) as ThinkingLevel
            "
          />
          <PopupSelect
            v-if="
              drafting.thinkingLevel === 'off' &&
              temperatureOptions(drafting).length
            "
            :model-value="drafting.temperature"
            :options="temperatureOptions(drafting)"
            :accessible-label="labels('temperature')"
            :disabled="!runtimeAvailable"
            variant="compact"
            @update:model-value="drafting.temperature = Number($event)"
          />
        </div>
      </div>
    </div>
    <div class="dual-model-actions">
      <button
        class="apply-button"
        type="button"
        :disabled="!canApply"
        @click="emit('applyBatch', makeInputs())"
      >
        {{ t("applyRoleSplit") }}
      </button>
      <button
        class="reset-button"
        type="button"
        :disabled="!canReset"
        @click="
          emit(
            'applyBatch',
            members.map((member) => ({
              teamId,
              parentAgentId: member.parentAgentId,
              memberId: member.id,
              modelId: null
            }))
          )
        "
      >
        {{ t("resetMemberModels") }}
      </button>
      <button class="guide-button" type="button" @click="emit('openGuide')">
        {{ t("openBeginnerGuide") }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.dual-model-bar {
  padding: 14px 16px;
  border: 1px solid var(--theme-line);
  border-radius: 8px;
  background: var(--surface-raised);
}
.dual-model-heading h3 {
  margin: 0;
  font-size: 1rem;
}
.dual-model-heading p {
  margin: 4px 0 12px;
  color: var(--text-secondary);
  font-size: 0.857143rem;
  line-height: 1.5;
}
.dual-model-slots {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.dual-model-slot {
  display: grid;
  align-content: start;
  gap: 8px;
  min-width: 0;
}
.slot-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 8px;
  font-size: 0.857143rem;
}
.slot-heading span {
  color: var(--text-tertiary);
  font-size: 0.785714rem;
}
.slot-parameters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.dual-model-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}
.apply-button,
.reset-button {
  min-height: 34px;
  padding: 6px 11px;
  border-radius: 6px;
  font: inherit;
  font-size: 0.857143rem;
  cursor: pointer;
}
.apply-button {
  border: 1px solid var(--text-primary);
  background: var(--text-primary);
  color: var(--surface-main);
}
.reset-button {
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
}
.apply-button:disabled,
.reset-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.reset-button:not(:disabled):hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}
.guide-button {
  margin-left: auto;
  padding: 6px 4px;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 0.82rem;
  cursor: pointer;
}
.guide-button:hover {
  color: var(--accent);
}
@media (max-width: 600px) {
  .dual-model-slots {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

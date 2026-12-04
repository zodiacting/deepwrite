<script setup lang="ts">
import { computed } from "vue";
import type {
  ModelConfig,
  ThinkingLevel
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import {
  defaultSlotForDualModel,
  isReviewerTeamMember,
  resolveDualModelPreset
} from "../utils/dualModelPresets";
import { buildModelSelectOptions } from "../utils/modelSelectOptions";
import PopupSelect from "./PopupSelect.vue";

const t = createScopedTranslator("components.agentTeamCatalogFeature");
const props = defineProps<{
  memberName: string;
  role?: "planning" | "drafting" | undefined;
  modelId: string | null;
  thinkingLevel?: ThinkingLevel | undefined;
  temperature?: number | undefined;
  models: readonly ModelConfig[];
  disabled: boolean;
}>();
const emit = defineEmits<{
  select: [
    value: {
      modelId: string | null;
      thinkingLevel?: ThinkingLevel;
      temperature?: number;
    }
  ];
}>();
const labels = createScopedTranslator(
  "components.conversationModelConfigSelect"
);
const selectedModel = computed(() =>
  props.models.find((model) => model.id === props.modelId)
);
const thinkingLevel = computed(
  () =>
    props.thinkingLevel ?? selectedModel.value?.defaultThinkingLevel ?? "off"
);
const temperature = computed(
  () => props.temperature ?? selectedModel.value?.temperatureOptions?.[1] ?? 0.7
);
const options = computed(() => {
  const models = buildModelSelectOptions(props.models);
  return [
    { value: "", label: t("inheritCurrentModel") },
    ...models,
    ...(props.modelId &&
    !models.some((option) => option.value === props.modelId)
      ? [{ value: props.modelId, label: t("unavailableModel"), disabled: true }]
      : [])
  ];
});
const thinkingOptions = computed(() => [
  { value: "off", label: labels("off") },
  ...(selectedModel.value?.thinkingLevelOptions ?? []).map((value) => ({
    value,
    label: value
  }))
]);
const temperatureOptions = computed(() =>
  (selectedModel.value?.temperatureOptions ?? []).map((value) => ({
    value,
    label: String(value)
  }))
);

function updateModel(value: string | number): void {
  const modelId = value ? String(value) : null;
  const model = props.models.find((candidate) => candidate.id === modelId);
  if (!modelId || !model) {
    emit("select", { modelId: null });
    return;
  }
  if (props.role) {
    const defaults =
      props.role === "planning" &&
      isReviewerTeamMember({ id: "", name: props.memberName })
        ? resolveDualModelPreset("planning", "balanced", model)
        : defaultSlotForDualModel(props.role, model);
    emit("select", {
      modelId,
      thinkingLevel: defaults.thinkingLevel,
      ...(defaults.thinkingLevel === "off" && defaults.temperature !== undefined
        ? { temperature: defaults.temperature }
        : {})
    });
    return;
  }
  const nextThinking = model.defaultThinkingLevel ?? "off";
  emit("select", {
    modelId,
    thinkingLevel: nextThinking,
    ...(nextThinking === "off" && model.temperatureOptions?.[1] !== undefined
      ? { temperature: model.temperatureOptions[1] }
      : {})
  });
}
</script>

<template>
  <div class="member-model-field">
    <span>{{ t("memberModel") }}</span>
    <PopupSelect
      :model-value="modelId ?? ''"
      :options="options"
      :accessible-label="t('memberModelLabel', { name: memberName })"
      :disabled="disabled"
      @update:model-value="updateModel($event)"
    />
    <div v-if="selectedModel" class="member-model-parameters">
      <PopupSelect
        :model-value="thinkingLevel"
        :options="thinkingOptions"
        :accessible-label="t('thinkingDepth')"
        :disabled="disabled"
        variant="compact"
        @update:model-value="
          emit('select', {
            modelId,
            thinkingLevel: String($event) as ThinkingLevel,
            ...(String($event) === 'off' ? { temperature } : {})
          })
        "
      />
      <PopupSelect
        v-if="thinkingLevel === 'off' && temperatureOptions.length"
        :model-value="temperature"
        :options="temperatureOptions"
        :accessible-label="labels('temperature')"
        :disabled="disabled"
        variant="compact"
        @update:model-value="
          emit('select', {
            modelId,
            thinkingLevel: 'off',
            temperature: Number($event)
          })
        "
      />
    </div>
  </div>
</template>

<style scoped>
.member-model-field {
  display: grid;
  gap: 6px;
  max-width: 380px;
  margin-top: 12px;
  color: var(--text-secondary);
  font-size: 0.857143rem;
}
.member-model-field :deep(.popup-select) {
  min-width: 0;
}
.member-model-parameters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
</style>

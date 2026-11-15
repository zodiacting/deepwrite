<script setup lang="ts">
import { computed } from "vue";
import type { ModelConfig } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { buildModelSelectOptions } from "../utils/modelSelectOptions";
import PopupSelect from "./PopupSelect.vue";

const t = createScopedTranslator("components.agentTeamCatalogFeature");
const props = defineProps<{
  memberName: string;
  modelId: string | null;
  models: readonly ModelConfig[];
  disabled: boolean;
}>();
const emit = defineEmits<{ select: [modelId: string | null] }>();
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
</script>

<template>
  <div class="member-model-field">
    <span>{{ t("memberModel") }}</span>
    <PopupSelect
      :model-value="modelId ?? ''"
      :options="options"
      :accessible-label="t('memberModelLabel', { name: memberName })"
      :disabled="disabled"
      @update:model-value="emit('select', $event ? String($event) : null)"
    />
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
</style>

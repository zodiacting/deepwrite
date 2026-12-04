<script setup lang="ts">
import type {
  LinkedSkillIdsByKind,
  SkillKind
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { SKILL_KINDS } from "../composables/bookLibraryKinds";
import type { PopupSelectOption } from "./PopupSelect.vue";
import AppIcon from "./AppIcon.vue";
import PopupSelect from "./PopupSelect.vue";

const props = defineProps<{
  modelValue: LinkedSkillIdsByKind;
  options: readonly PopupSelectOption[];
  loading: boolean;
  disabled?: boolean;
}>();
const emit = defineEmits<{
  "update:modelValue": [value: LinkedSkillIdsByKind];
  refresh: [];
}>();
const t = createScopedTranslator("workspace.cloudSkills");
function choices(kind: SkillKind) {
  const available = new Set(props.options.map((option) => option.value));
  return [
    ...props.options,
    ...props.modelValue[kind]
      .filter((id) => !available.has(id))
      .map((id) => ({
        value: id,
        label: t("unavailableBinding", { id })
      }))
  ];
}
function change(kind: SkillKind, values: (string | number)[]) {
  emit("update:modelValue", {
    ...props.modelValue,
    [kind]: values.map(String)
  });
}
</script>

<template>
  <section class="create-short-binding-panel" :aria-label="t('bindToBook')">
    <div class="create-short-binding-heading cloud-binding-heading">
      <span class="create-short-binding-icon"
        ><AppIcon name="library" :size="17"
      /></span>
      <div>
        <h3>{{ t("bindToBook") }}</h3>
        <p>{{ t("bookBindingHint") }}</p>
      </div>
      <button
        class="cloud-binding-refresh"
        type="button"
        :disabled="loading || disabled"
        @click="emit('refresh')"
      >
        <AppIcon name="refresh" :size="14" />{{
          loading ? t("syncing") : t("sync")
        }}
      </button>
    </div>
    <div class="create-short-kind-grid">
      <label
        v-for="kind in SKILL_KINDS"
        :key="kind.id"
        class="create-short-kind-field"
      >
        <span
          ><strong>{{ kind.label }}</strong
          ><small>{{ kind.description }}</small></span
        >
        <PopupSelect
          model-value=""
          :options="choices(kind.id)"
          :accessible-label="kind.label"
          :placeholder="t('notBound')"
          :selected-values="modelValue[kind.id]"
          :selected-summary="
            modelValue[kind.id].length
              ? t('selected', { count: modelValue[kind.id].length })
              : t('notBound')
          "
          multiple
          size="large"
          :disabled="disabled"
          :menu-min-width="300"
          :menu-z-index="230"
          @update:selected-values="change(kind.id, $event)"
        />
      </label>
    </div>
  </section>
</template>

<style scoped>
.cloud-binding-heading {
  grid-template-columns: 34px minmax(0, 1fr) auto;
}
.cloud-binding-refresh {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  flex-shrink: 0;
  border: 1px solid var(--theme-line);
  border-radius: 6px;
  padding: 6px 8px;
  background: var(--surface-main);
  color: var(--text-secondary);
  cursor: pointer;
  white-space: nowrap;
}
@media (max-width: 640px) {
  .cloud-binding-heading {
    grid-template-columns: 34px minmax(0, 1fr);
  }
  .cloud-binding-refresh {
    grid-column: 2;
    justify-self: start;
    margin-left: 0;
  }
}
</style>

<script setup lang="ts">
import { computed } from "vue";
import type {
  TeamOutputDetail,
  TeamOutputSettings
} from "@maomaoxiezuo/contracts";
import { createScopedTranslator } from "../i18n";
import PopupSelect from "./PopupSelect.vue";
const t = createScopedTranslator("components.configurationSettingsPanel");
const props = defineProps<{ settings: TeamOutputSettings }>();
const emit = defineEmits<{ update: [settings: TeamOutputSettings] }>();
const options = computed(() =>
  (["standard", "detailed", "complete"] as const).map((value) => ({
    value,
    label: t(value)
  }))
);
function update(
  kind: "writing" | "review",
  value: string | number | boolean | null
) {
  if (value !== "standard" && value !== "detailed" && value !== "complete")
    return;
  emit("update", { ...props.settings, [kind]: value as TeamOutputDetail });
}
</script>
<template>
  <section class="settings-group">
    <h2 class="settings-group-title">{{ t("teamOutput") }}</h2>
    <div class="settings-card">
      <div
        v-for="kind in ['writing', 'review'] as const"
        :key="kind"
        class="settings-item team-output-setting"
      >
        <span class="settings-item-text"
          ><strong>{{ t(kind) }}</strong
          ><small>{{
            t(kind === "writing" ? "writingDescription" : "reviewDescription")
          }}</small></span
        >
        <PopupSelect
          :model-value="settings[kind]"
          :options="options"
          :accessible-label="t(kind)"
          align="end"
          @update:model-value="update(kind, $event)"
        />
      </div>
    </div>
    <p class="settings-field-hint">{{ t("teamOutputDescription") }}</p>
  </section>
</template>
<style scoped src="./settings-page.css"></style>
<style scoped>
.team-output-setting {
  flex-wrap: wrap;
  gap: 12px;
}
.settings-field-hint {
  color: var(--text-tertiary);
  font-size: 0.85rem;
  line-height: 1.6;
  margin: 10px 0 0;
}
</style>

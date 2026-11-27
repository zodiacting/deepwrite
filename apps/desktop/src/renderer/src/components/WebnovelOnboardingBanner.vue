<script setup lang="ts">
import { createScopedTranslator } from "../i18n";
import { useDualModelWorkflowPreferences } from "../utils/dualModelWorkflowPreferences";
import AppIcon from "./AppIcon.vue";

const t = createScopedTranslator("components.webnovelOnboardingDialog");
const { preferences, updatePreferences } = useDualModelWorkflowPreferences();
const emit = defineEmits<{ open: [] }>();

function dismiss(): void {
  updatePreferences({ ...preferences.value, onboardingDismissed: true });
}
</script>

<template>
  <aside v-if="!preferences.onboardingDismissed" class="onboarding-banner">
    <span>{{ t("bannerText") }}</span>
    <button type="button" @click="emit('open')">{{ t("openGuide") }}</button>
    <button
      class="dismiss-button"
      type="button"
      :aria-label="t('dismissBanner')"
      :title="t('dismissBanner')"
      @click="dismiss"
    >
      <AppIcon name="close" :size="13" />
    </button>
  </aside>
</template>

<style scoped>
.onboarding-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  padding: 5px 8px;
  border: 1px solid var(--theme-line-soft);
  border-radius: 6px;
  background: var(--surface-muted);
  color: var(--text-secondary);
  font-size: 0.785714rem;
}
.onboarding-banner span {
  flex: 1;
  min-width: 0;
  line-height: 1.35;
}
.onboarding-banner button {
  flex: none;
  border: 0;
  background: transparent;
  color: var(--accent);
  font: inherit;
  cursor: pointer;
}
.onboarding-banner .dismiss-button {
  display: grid;
  width: 22px;
  height: 22px;
  place-items: center;
  color: var(--text-tertiary);
}
.dismiss-button:hover {
  background: var(--surface-hover);
  color: var(--text-primary);
  border-radius: 4px;
}
</style>

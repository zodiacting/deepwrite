<script setup lang="ts">
import { createScopedTranslator } from "../i18n";
import { onBeforeUnmount, onMounted, ref } from "vue";
import { uiMessage } from "../ui-feedback";

const t = createScopedTranslator("components.windowHelpDialog");
const emit = defineEmits<{ close: [] }>();
const close = ref<HTMLButtonElement | null>(null);
const exportingDiagnostics = ref(false);
const diagnosticsAvailable = Boolean(
  window.maomaoxiezuo?.system.exportDiagnostics
);
let previous: HTMLElement | null = null;

async function exportDiagnostics(): Promise<void> {
  if (!diagnosticsAvailable || exportingDiagnostics.value) return;
  exportingDiagnostics.value = true;
  try {
    const result = await window.maomaoxiezuo?.system.exportDiagnostics?.();
    if (!result || result.canceled) return;
    uiMessage.success(t("diagnosticExported", { name: result.fileName }));
  } catch {
    uiMessage.error(t("diagnosticExportFailed"));
  } finally {
    exportingDiagnostics.value = false;
  }
}

onMounted(() => {
  previous = document.activeElement as HTMLElement | null;
  close.value?.focus();
});
onBeforeUnmount(() => {
  previous?.focus();
});
</script>
<template>
  <Teleport to="body">
    <div class="dialog-backdrop" @mousedown.self="emit('close')">
      <section
        class="dialog-card window-help"
        role="dialog"
        aria-modal="true"
        aria-labelledby="window-help-title"
        @keydown.esc.stop="emit('close')"
        @keydown.tab.prevent="close?.focus()"
      >
        <div class="dialog-header">
          <h2 id="window-help-title">
            {{ t("aboutMaomaoxiezuoDesktop") }}
          </h2>
        </div>
        <div class="dialog-content">
          <p>
            {{ t("deepWriteIsAWritingWorkspaceForLocalWorksAnd") }}
          </p>
          <p>
            {{ t("createOrOpenAWorkFromFileThenChoose") }}
          </p>
          <p>
            {{ t("changePaneLayoutFromViewOrOpenAppearanceSettings") }}
          </p>
          <p>
            {{ t("pressF10ToFocusTheMenuUseArrowKeys") }}
          </p>
          <p>
            {{ t("closingTheWindowFollowsGeneralSettingsWhenTheTray") }}
          </p>
          <div class="window-help-diagnostics">
            <p>{{ t("diagnosticsDescription") }}</p>
            <button
              class="secondary-button"
              type="button"
              :disabled="!diagnosticsAvailable || exportingDiagnostics"
              @click="exportDiagnostics"
            >
              {{
                exportingDiagnostics
                  ? t("exportingDiagnostics")
                  : t("exportDiagnostics")
              }}
            </button>
          </div>
        </div>
        <div class="dialog-footer">
          <button
            ref="close"
            class="primary-button"
            type="button"
            @click="emit('close')"
          >
            {{ t("close") }}
          </button>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.window-help-diagnostics {
  display: grid;
  justify-items: start;
  gap: 8px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--theme-line-soft);
}

.window-help-diagnostics p {
  margin: 0;
}

.window-help-diagnostics button {
  min-height: 34px;
  padding: 6px 12px;
  border: 1px solid var(--theme-line);
  border-radius: 9px;
  background: var(--surface-raised);
  color: var(--text-primary);
  cursor: pointer;
}

.window-help-diagnostics button:hover:not(:disabled) {
  border-color: var(--accent);
}

.window-help-diagnostics button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}
</style>

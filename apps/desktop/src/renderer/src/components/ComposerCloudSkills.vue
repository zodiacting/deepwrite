<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { CloudSkillCatalogItem } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { formatError } from "../i18n/errors";
import { uiMessage } from "../ui-feedback";
import {
  selectedCloudSkillIds,
  selectCloudSkills,
  updateCloudSkillCatalog
} from "../stores/cloudSkillSelection";
import AppIcon from "./AppIcon.vue";
import PopupSelect from "./PopupSelect.vue";

const props = defineProps<{ sessionId: string; disabled: boolean }>();
const t = createScopedTranslator("workspace.cloudSkills");
const items = ref<CloudSkillCatalogItem[]>([]);
const loading = ref(false);
const picker = ref<InstanceType<typeof PopupSelect>>();
const selected = computed(() => selectedCloudSkillIds(props.sessionId));
const options = computed(() =>
  items.value.map((item) => ({
    value: item.skillId,
    label: item.name,
    description: item.summary || item.description || ""
  }))
);

async function refresh(): Promise<void> {
  const api = window.maomaoxiezuo?.maomaoCloudSkills;
  if (!api || props.disabled || loading.value) return;
  const wasEmpty = items.value.length === 0;
  loading.value = true;
  try {
    items.value = (await api.syncCatalog()).items;
    updateCloudSkillCatalog(items.value);
    if (wasEmpty) await picker.value?.openMenu();
  } catch (error) {
    uiMessage.warning(formatError(error, t("syncFailed")));
  } finally {
    loading.value = false;
  }
}

function refreshFromKeyboard(event: KeyboardEvent): void {
  if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) {
    void refresh();
  }
}
onMounted(async () => {
  try {
    items.value =
      (await window.maomaoxiezuo?.maomaoCloudSkills?.listCatalog())?.items ??
      [];
    updateCloudSkillCatalog(items.value);
  } catch {
    // Refresh on opening the picker can recover an unavailable local catalog.
  }
});
</script>

<template>
  <div
    class="composer-cloud-skills"
    @click.capture="refresh"
    @keydown.capture="refreshFromKeyboard"
  >
    <PopupSelect
      ref="picker"
      model-value=""
      :options="options"
      :accessible-label="t('choose')"
      :placeholder="t('button')"
      :disabled="disabled"
      multiple
      :selected-values="selected"
      :selected-summary="
        selected.length
          ? t('selected', { count: selected.length })
          : t('button')
      "
      variant="compact"
      :menu-min-width="280"
      @update:selected-values="selectCloudSkills(sessionId, $event.map(String))"
    >
      <template #prefix><AppIcon name="sparkles" :size="15" /></template>
      <template #footer>
        <span class="cloud-skill-hint">{{
          loading ? t("syncing") : t("selectionHint")
        }}</span>
      </template>
    </PopupSelect>
  </div>
</template>

<style scoped>
.composer-cloud-skills {
  display: flex;
  min-width: 0;
  padding: 0 8px 4px;
}
.cloud-skill-hint {
  display: block;
  padding: 8px 12px;
  color: var(--text-secondary);
  font-size: var(--ui-font-size-small, 12px);
}
</style>

<script setup lang="ts">
import PopupSelect from "../../components/PopupSelect.vue";
import { computed } from "vue";
import type { BookPlotFusionState } from "@maomaoxiezuo/contracts/renderer";
import type { LongConversationRole } from "@maomaoxiezuo/contracts";
import { createScopedTranslator } from "../../i18n";

export interface PlotFusionWorkflowAction {
  prompt: string;
  role: Exclude<LongConversationRole, "auto">;
  fullTree: boolean;
}

const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{ state: BookPlotFusionState | null }>();
const emit = defineEmits<{ prompt: [action: PlotFusionWorkflowAction] }>();
const actions = computed<
  Array<PlotFusionWorkflowAction & { label: string; key: string }>
>(() => [
  {
    label: t("quickOutline"),
    key: "quickOutline",
    prompt: t("promptOutline"),
    role: "planning",
    fullTree: true
  },
  {
    label: t("quickCharacters"),
    key: "quickCharacters",
    prompt: t("promptCharacters"),
    role: "planning",
    fullTree: false
  },
  {
    label: t("quickChapter"),
    key: "quickChapter",
    prompt: t("promptChapter"),
    role: "planning",
    fullTree: false
  },
  {
    label: t("quickDraft"),
    key: "quickDraft",
    prompt: t("promptDraft"),
    role: "drafting",
    fullTree: false
  },
  {
    label: t("quickOpeningCheck"),
    key: "quickOpeningCheck",
    prompt: t("promptOpeningCheck"),
    role: "review",
    fullTree: true
  },
  {
    label: t("quickAudit"),
    key: "quickAudit",
    prompt: t("promptAudit"),
    role: "review",
    fullTree: true
  }
]);
const more = computed(() =>
  actions.value.slice(1).map(({ label, prompt }) => ({ label, value: prompt }))
);
const hasTree = computed(() => Boolean(props.state?.tree.length));
function activate(prompt: string) {
  if (!hasTree.value) return;
  const action = actions.value.find((candidate) => candidate.prompt === prompt);
  if (action) emit("prompt", action);
}
</script>

<template>
  <div class="fusion-quick-action-group" :aria-label="t('quickActions')">
    <div class="fusion-quick-actions">
      <button
        v-for="action in actions"
        :key="action.key"
        type="button"
        :disabled="!hasTree"
        @click="activate(action.prompt)"
      >
        {{ action.label }}
      </button>
      <PopupSelect
        variant="compact"
        size="small"
        model-value=""
        :disabled="!hasTree"
        :placeholder="t('moreActions')"
        :accessible-label="t('moreActions')"
        :options="more"
        @update:model-value="activate(String($event))"
      />
    </div>
    <p v-if="!hasTree" class="fusion-quick-action-guidance">
      {{ t("quickActionsEmptyGuide") }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { outlineRows } from "./plotFusionTree";
import PopupSelect from "../../components/PopupSelect.vue";
import { computed } from "vue";
import type { BookPlotFusionState } from "@maomaoxiezuo/contracts/renderer";
import type { LongConversationRole } from "@maomaoxiezuo/contracts";
import { createScopedTranslator } from "../../i18n";

export interface PlotFusionWorkflowAction {
  prompt: string;
  role: Exclude<LongConversationRole, "auto">;
  fullTree: boolean;
  focusedNodeIds?: string[];
}

const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{ state: BookPlotFusionState | null }>();
const emit = defineEmits<{ prompt: [action: PlotFusionWorkflowAction] }>();
// A planning link is a navigation hint, not proof the scene has been written.
// Never infer a chapter number or a timeline from the last linked node.
const continuation = computed(() => {
  const state = props.state;
  if (!state) return;
  const active = outlineRows(state.tree).filter(
    ({ node }) => node.enabled && node.relation !== "reference"
  );
  const unlinked = active.filter(
    ({ node }) =>
      !node.targetLinks.some(
        (link) =>
          link.relation !== "style" &&
          link.relation !== "contrast" &&
          (link.kind === "long_outline" ||
            link.kind === "long_arc" ||
            link.kind === "long_chapter_card" ||
            link.kind === "catalog_plot_card" ||
            (link.kind === "catalog_stage_doc" &&
              ["outline", "plot_design", "plot_refine"].includes(
                link.targetId
              )))
      )
  );
  if (!unlinked.length || unlinked.length === active.length) return;
  const names = unlinked
    .slice(0, 6)
    .map(
      ({ node, number }) =>
        `${number} ${state.blocks[node.blockId]?.title.slice(0, 50) ?? ""}`
    )
    .join(" · ");
  return {
    ids: unlinked.map(({ node }) => node.nodeId),
    names: names + (unlinked.length > 6 ? " …" : "")
  };
});
const actions = computed<
  Array<PlotFusionWorkflowAction & { label: string; key: string }>
>(() => [
  {
    label: continuation.value
      ? t("quickContinue", { count: continuation.value.ids.length })
      : t("quickOutline"),
    key: "quickOutline",
    prompt: continuation.value
      ? t("promptContinue", {
          count: continuation.value.ids.length,
          events: continuation.value.names
        })
      : t("promptOutline"),
    role: "planning",
    fullTree: !continuation.value,
    ...(continuation.value ? { focusedNodeIds: continuation.value.ids } : {})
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
const hasTree = computed(() =>
  Boolean(props.state?.tree.some((node) => node.enabled))
);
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

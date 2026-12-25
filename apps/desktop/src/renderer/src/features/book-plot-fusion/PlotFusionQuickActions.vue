<script setup lang="ts">
import { outlineRows } from "./plotFusionTree";
import PopupSelect from "../../components/PopupSelect.vue";
import { computed } from "vue";
import type {
  BookPlotFusionBookRef,
  BookPlotFusionState,
  LongConversationRole
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";

export interface PlotFusionWorkflowAction {
  prompt: string;
  role: Exclude<LongConversationRole, "auto">;
  fullTree: boolean;
  focusedNodeIds?: string[];
}

const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{
  projectType: BookPlotFusionBookRef["projectType"];
  state: BookPlotFusionState | null;
}>();
const emit = defineEmits<{ prompt: [action: PlotFusionWorkflowAction] }>();
const isNovel = computed(() => props.projectType === "long");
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
interface QuickAction extends PlotFusionWorkflowAction {
  label: string;
  key: string;
  primary?: boolean;
  hint?: string;
}
const actions = computed<QuickAction[]>(() => [
  ...(isNovel.value
    ? [
        {
          key: "quickBookPlan",
          label: t("quickBookPlan"),
          hint: t("bookPlanHint"),
          prompt: t("promptBookPlan"),
          role: "planning" as const,
          fullTree: true,
          primary: true
        }
      ]
    : []),
  {
    label: continuation.value
      ? t("quickContinue", { count: continuation.value.ids.length })
      : t(isNovel.value ? "quickNovelOutline" : "quickOutline"),
    key: "quickOutline",
    primary: true,
    prompt: continuation.value
      ? t("promptContinue", {
          count: continuation.value.ids.length,
          events: continuation.value.names
        })
      : t(isNovel.value ? "promptNovelOutline" : "promptOutline"),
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
  actions.value
    .filter((action) => !action.primary)
    .map(({ label, key }) => ({ label, value: key }))
);
const hasTree = computed(() =>
  Boolean(props.state?.tree.some((node) => node.enabled))
);
function activate(key: string) {
  if (!hasTree.value) return;
  const action = actions.value.find((candidate) => candidate.key === key);
  if (action) emit("prompt", action);
}
</script>

<template>
  <div class="fusion-quick-action-group" :aria-label="t('quickActions')">
    <div class="fusion-quick-actions">
      <button
        v-for="action in actions"
        :key="action.key"
        :class="{ 'is-primary-action': action.primary }"
        :title="action.hint"
        type="button"
        :disabled="!hasTree"
        @click="activate(action.key)"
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
      {{ t(isNovel ? "bookPlanEmptyGuide" : "quickActionsEmptyGuide") }}
    </p>
  </div>
</template>

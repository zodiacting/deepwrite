<script setup lang="ts">
import { outlineRows } from "./plotFusionTree";
import PopupSelect from "../../components/PopupSelect.vue";
import { computed, inject } from "vue";
import { fusionBookGuideKey } from "./types";
import type {
  BookPlotFusionBookRef,
  BookPlotFusionState,
  LongConversationRole
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../../i18n";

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
    key: "quickOutline",
    label: t(isNovel.value ? "quickNovelOutline" : "quickOutline"),
    prompt: t(isNovel.value ? "promptNovelOutline" : "promptOutline"),
    role: "planning",
    fullTree: true,
    primary: !continuation.value
  },
  ...(continuation.value
    ? [
        {
          key: "quickContinue",
          label: t("quickContinue", { count: continuation.value.ids.length }),
          hint: t("guidePending", { count: continuation.value.ids.length }),
          prompt: t("promptContinue", {
            count: continuation.value.ids.length,
            events: continuation.value.names
          }),
          role: "planning" as const,
          fullTree: false,
          focusedNodeIds: continuation.value.ids,
          primary: true
        }
      ]
    : isNovel.value
      ? [
          {
            // A handwritten plan may have no links. Don't guess the boundary.
            key: "quickContinue",
            label: t("continueManual"),
            prompt: t("promptManualContinue"),
            role: "planning" as const,
            fullTree: true
          }
        ]
      : []),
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
const guide = inject(fusionBookGuideKey, null);
const suggested = computed(() =>
  continuation.value
    ? "quickContinue"
    : isNovel.value
      ? "quickBookPlan"
      : "quickOutline"
);
const primary = computed(() =>
  actions.value.filter((action) => action.primary)
);
const hasTree = computed(() =>
  Boolean(props.state?.tree.some((node) => node.enabled))
);
// Keep the same commands available after the first turn, even if the guide is folded.
const menu = computed(() => {
  const open = guide?.guideOpen.value;
  return [
    ...(open
      ? [{ value: "guide", label: t(open.value ? "hideGuide" : "openGuide") }]
      : []),
    ...actions.value.map(({ label, key }) => ({
      label,
      value: key,
      disabled: !hasTree.value
    }))
  ];
});
const hint = computed(() =>
  hasTree.value
    ? undefined
    : t(isNovel.value ? "bookPlanEmptyGuide" : "quickActionsEmptyGuide")
);
function activate(key: string) {
  if (key === "guide" && guide?.guideOpen.value) {
    const open = guide.guideOpen.value;
    open.value = !open.value;
    return;
  }
  if (!hasTree.value) return;
  const action = actions.value.find((candidate) => candidate.key === key);
  if (action) emit("prompt", action);
}
defineExpose({
  pending: computed(() => continuation.value?.ids.length ?? 0),
  prepareGuide: (intent: "plan" | "continue") =>
    activate(intent === "plan" ? "quickBookPlan" : "quickContinue")
});
</script>

<template>
  <div
    class="fusion-quick-actions"
    :class="{ 'is-english': locale === 'en-US' }"
    role="group"
    :aria-label="t('quickActions')"
    :title="hint"
    :aria-description="hint"
  >
    <PopupSelect
      variant="compact"
      size="small"
      model-value=""
      :disabled="!hasTree && !guide?.guideOpen.value"
      :placeholder="t('createMenu')"
      :accessible-label="t('createMenu')"
      :options="menu"
      :menu-max-height="420"
      :menu-min-width="locale === 'en-US' ? 260 : 190"
      @update:model-value="activate(String($event))"
    />
    <button
      v-for="action in primary"
      :key="action.key"
      class="is-primary-action"
      :class="{ 'is-suggested': action.key === suggested }"
      :title="hint ?? action.hint"
      type="button"
      :disabled="!hasTree"
      @click="activate(action.key)"
    >
      {{ action.label }}
    </button>
  </div>
</template>

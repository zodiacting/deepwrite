<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type {
  BookPlotFusionNode,
  PlotFusionBlock
} from "@maomaoxiezuo/contracts/renderer";
import type { PopupSelectOption } from "../../types/popupSelect";
import PlotFusionSourcePreview from "./PlotFusionSourcePreview.vue";
import PopupSelect from "../../components/PopupSelect.vue";
import { createScopedTranslator } from "../../i18n";
import { uiMessage } from "../../ui-feedback";
import { targetKindLabel } from "./targets";
import type { FusionTargetOption } from "./types";

const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{
  node: BookPlotFusionNode | null;
  block: PlotFusionBlock | null;
  previous: boolean;
  next: boolean;
  targets: readonly FusionTargetOption[];
}>();
const sourceText = ref("");
const expanded = ref(false);
const sourceLoading = ref(false);
const emit = defineEmits<{
  patch: [patch: Partial<Omit<BookPlotFusionNode, "nodeId" | "blockId">>];
  remove: [];
  back: [];
  step: [offset: number];
  toggleTarget: [target: FusionTargetOption];
}>();
watch(
  () => props.node?.blockId,
  async (blockId, _, onCleanup) => {
    let active = true;
    onCleanup(() => (active = false));
    expanded.value = false;
    sourceText.value = "";
    const api = window.maomaoxiezuo?.bookPlotFusion;
    if (!blockId || !props.block || !api?.previewBlock) return;
    sourceLoading.value = true;
    try {
      const result = await api.previewBlock({
        sourceRef: props.block.sourceRef,
        title: props.block.title,
        summary: props.block.summary
      });
      if (active) sourceText.value = result.text;
    } catch {
      if (active) uiMessage.error(t("sourceFailed"));
    } finally {
      if (active) sourceLoading.value = false;
    }
  },
  { immediate: true }
);
const relationOptions = computed<PopupSelectOption[]>(() => [
  { value: "sequence", label: t("relationSequence") },
  { value: "sub_arc", label: t("relationSubArc") },
  { value: "parallel_thread", label: t("relationParallel") },
  { value: "fusion_group", label: t("relationFusion") },
  { value: "alt_branch", label: t("relationBranch") },
  { value: "reference", label: t("relationReference") }
]);
const relationHelp = computed(() => {
  switch (props.node?.relation) {
    case "sequence":
      return t("relationHelpSequence");
    case "sub_arc":
      return t("relationHelpSubArc");
    case "parallel_thread":
      return t("relationHelpParallel");
    case "fusion_group":
      return t("relationHelpFusion");
    case "alt_branch":
      return t("relationHelpBranch");
    case "reference":
      return t("relationHelpReference");
    default:
      return "";
  }
});
const rawTextOptions = computed<PopupSelectOption[]>(() => [
  { value: "inherit", label: t("inherit") },
  { value: "force_on", label: t("forceOn") },
  { value: "force_off", label: t("forceOff") }
]);
const shortcuts = [
  "rewriteRole",
  "rewriteHint",
  "rewritePace",
  "rewritePower"
] as const;
const draft = ref("");
watch(
  () => props.node?.instruction,
  (value, previous) => {
    if (previous === undefined || draft.value === previous)
      draft.value = value ?? "";
  },
  { immediate: true }
);
function submitNote() {
  if (draft.value !== props.node?.instruction)
    emit("patch", { instruction: draft.value });
}
function addNote(text: string) {
  draft.value = [draft.value, text].filter(Boolean).join("；");
  submitNote();
}
</script>

<template>
  <section v-if="node && block" class="fusion-inspector-scroll">
    <header class="fusion-inspector-heading">
      <button type="button" @click="emit('back')">
        ← {{ t("backToTree") }}
      </button>
      <button
        type="button"
        :aria-label="t('previousNode')"
        :disabled="!previous"
        @click="emit('step', -1)"
      >
        ↑
      </button>
      <button
        type="button"
        :aria-label="t('nextNode')"
        :disabled="!next"
        @click="emit('step', 1)"
      >
        ↓
      </button>
      <button class="fusion-danger-quiet" type="button" @click="emit('remove')">
        {{ t("removeNode") }}
      </button>
    </header>
    <h2>{{ block.title }}</h2>
    <label class="fusion-field">
      <span>{{ t("relation") }}</span>
      <PopupSelect
        :model-value="node.relation"
        :options="relationOptions"
        :accessible-label="t('relation')"
        @update:model-value="
          emit('patch', {
            relation: String($event) as BookPlotFusionNode['relation']
          })
        "
      />
    </label>
    <p class="fusion-relation-help">{{ relationHelp }}</p>
    <label class="fusion-field">
      <span>{{ t("rawText") }}</span>
      <PopupSelect
        :model-value="node.rawTextOverride"
        :options="rawTextOptions"
        :accessible-label="t('rawText')"
        @update:model-value="
          emit('patch', {
            rawTextOverride: String(
              $event
            ) as BookPlotFusionNode['rawTextOverride']
          })
        "
      />
    </label>
    <label class="fusion-toggle"
      ><input
        type="checkbox"
        :checked="node.enabled"
        @change="
          emit('patch', {
            enabled: ($event.target as HTMLInputElement).checked
          })
        "
      /><span>{{ node.enabled ? t("enabled") : t("disabled") }}</span></label
    >
    <label class="fusion-toggle"
      ><input
        type="checkbox"
        :checked="node.styleAnchor"
        @change="
          emit('patch', {
            styleAnchor: ($event.target as HTMLInputElement).checked
          })
        "
      /><span>{{ t("styleAnchor") }}</span></label
    >
    <label class="fusion-field"
      ><span>{{ t("instruction") }}</span
      ><textarea
        v-model="draft"
        maxlength="8000"
        :placeholder="t('instructionHint')"
        rows="3"
        @change="submitNote"
      />
    </label>
    <div class="fusion-linked-chips">
      <button
        v-for="key in shortcuts"
        :key="key"
        type="button"
        :disabled="draft.length + t(key).length + 1 > 8000"
        @mousedown.prevent
        @click="addNote(t(key))"
      >
        {{ t(key) }}
      </button>
    </div>
    <section class="fusion-target-picker">
      <h3>{{ t("bindCards") }}</h3>
      <button
        v-for="target in targets"
        :key="`${target.kind}:${target.targetId}`"
        type="button"
        class="fusion-target-option"
        :aria-pressed="
          node.targetLinks.some(
            (link) =>
              link.kind === target.kind && link.targetId === target.targetId
          )
        "
        @click="emit('toggleTarget', target)"
      >
        <span>{{ target.title }}</span
        ><small>{{ targetKindLabel(target.kind) }}</small>
      </button>
    </section>
    <section class="fusion-reading-block">
      <h3>{{ t("fullSummary") }}</h3>
      <p>{{ block.summary || t("emptySummary") }}</p>
    </section>
    <section class="fusion-reading-block">
      <h3 class="fusion-reading-heading">
        {{ t("sourceText") }}
        <button type="button" v-if="sourceText" @click="expanded = true">
          {{ t("expandReader") }}
        </button>
      </h3>
      <pre>{{
        sourceLoading ? t("loadingSources") : sourceText || t("noText")
      }}</pre>
    </section>
    <PlotFusionSourcePreview
      v-if="expanded"
      :block="block"
      :text="sourceText"
      @close="expanded = false"
    />
  </section>
</template>

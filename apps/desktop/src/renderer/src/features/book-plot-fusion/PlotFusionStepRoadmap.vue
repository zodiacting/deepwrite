<script setup lang="ts">
import { computed, ref } from "vue";
import type { BookPlotFusionBookRef } from "@maomaoxiezuo/contracts/renderer";
import type { FusionTargetOption } from "./types";
import { createScopedTranslator } from "../../i18n";

const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{
  book: BookPlotFusionBookRef;
  nodeCount: number;
  target: FusionTargetOption | null;
}>();
const collapsed = ref(false);
const steps = computed(() =>
  props.book.projectType === "long"
    ? [
        t("roadmapChooseSources"),
        t("roadmapOutlineCheck"),
        t("roadmapCharactersCards"),
        t("roadmapDraftScan")
      ]
    : [
        t("roadmapChooseSources"),
        t("roadmapProduction"),
        t("roadmapSeasonOutline"),
        t("roadmapEpisodeCheck")
      ]
);
const activeStep = computed(() => {
  const target = props.target;
  if (!props.nodeCount) return 1;
  if (!target) return 2;
  if (props.book.projectType === "long") {
    if (target.kind === "long_character" || target.kind === "long_chapter_card")
      return 3;
    if (
      target.kind === "long_outline" ||
      target.kind === "long_volume" ||
      target.kind === "long_arc"
    )
      return 2;
    return 4;
  }
  if (target.kind === "catalog_draft_section") return 4;
  if (
    target.kind === "catalog_plot_card" ||
    target.kind === "catalog_character"
  )
    return 3;
  if (target.kind === "script_season") return 3;
  if (target.kind === "catalog_stage_doc") return 2;
  return 1;
});
</script>

<template>
  <nav class="fusion-roadmap" :aria-label="t('roadmapLabel')">
    <button
      class="fusion-roadmap-toggle"
      type="button"
      :aria-expanded="!collapsed"
      @click="collapsed = !collapsed"
    >
      {{ collapsed ? t("showRoadmap") : t("hideRoadmap") }}
    </button>
    <ol v-if="!collapsed">
      <li
        v-for="(step, index) in steps"
        :key="step"
        :class="{
          'is-active': index + 1 === activeStep,
          'is-complete': index + 1 < activeStep
        }"
        :aria-current="index + 1 === activeStep ? 'step' : undefined"
      >
        <span>{{ index + 1 }}</span
        >{{ step }}
      </li>
    </ol>
  </nav>
</template>

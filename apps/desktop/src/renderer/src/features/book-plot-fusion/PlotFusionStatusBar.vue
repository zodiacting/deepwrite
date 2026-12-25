<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { createScopedTranslator } from "../../i18n";
import PopupSelect from "../../components/PopupSelect.vue";
import type {
  BookPlotFusionNode,
  BookPlotFusionState,
  PlotFusionMainSourceScope
} from "@maomaoxiezuo/contracts/renderer";
import {
  plotFusionSourceId,
  plotFusionSourceTitle,
  resolvePlotFusionMainSourceId
} from "@maomaoxiezuo/contracts/renderer";
import type { FusionTargetOption } from "./types";
const t = createScopedTranslator("components.bookPlotFusion");
const props = withDefaults(
  defineProps<{
    nodes: readonly BookPlotFusionNode[];
    state: BookPlotFusionState | null;
    targets?: readonly FusionTargetOption[];
    stateLoading: boolean;
    collapsed: boolean;
    treeOnly?: boolean;
    editorOpen?: boolean;
    warning?: string | undefined;
  }>(),
  { targets: () => [] }
);
const emit = defineEmits<{
  toggle: [];
  "update:styleNode": [value: string | null];
  "update:includeRawText": [value: boolean];
  "update:blockedNames": [value: string[]];
  "update:mainSource": [
    value: { scope: PlotFusionMainSourceScope | null; sourceId: string | null }
  ];
}>();
const selectedScopeKey = ref("default");
const blockedNamesDraft = ref("");
watch(
  () => props.state?.blockedNames,
  (names) => (blockedNamesDraft.value = names?.join("、") ?? ""),
  { immediate: true }
);
const scopes = computed(() =>
  props.targets.filter(
    (target) => target.kind === "long_volume" || target.kind === "script_season"
  )
);
const scopeOptions = computed(() => [
  { value: "default", label: t("mainSourceDefaultScope") },
  ...scopes.value.map((target) => ({
    value: `${target.kind}::${target.targetId}`,
    label: `${target.kind === "long_volume" ? t("volumeScope") : t("seasonScope")}: ${target.title}`
  }))
]);
const selectedScope = computed<PlotFusionMainSourceScope | null>(() => {
  const target = scopes.value.find(
    (option) => `${option.kind}::${option.targetId}` === selectedScopeKey.value
  );
  return target
    ? {
        kind: target.kind as PlotFusionMainSourceScope["kind"],
        id: target.targetId
      }
    : null;
});
const sourceOptions = computed(() => {
  const sources = new Map<string, string>();
  for (const block of Object.values(props.state?.blocks ?? {})) {
    const id = plotFusionSourceId(block.sourceRef);
    if (!sources.has(id))
      sources.set(id, plotFusionSourceTitle(block.sourceRef));
  }
  return [
    { value: "", label: t("originalSkeleton") },
    ...[...sources].map(([value, label]) => ({ value, label }))
  ];
});
const mainSource = computed(
  () =>
    resolvePlotFusionMainSourceId(
      props.state ?? { mainSourceId: undefined, mainSourceOverrides: [] },
      selectedScope.value ?? undefined
    ) ?? ""
);
const styleOptions = computed(() => [
  { value: "", label: t("styleAnchorNone") },
  ...props.nodes.map((node, index) => ({
    value: node.nodeId,
    label: `#${index + 1} · ${props.state?.blocks[node.blockId]?.title ?? t("sourceBlock")}`
  }))
]);
const active = computed(
  () => props.nodes.filter((node) => node.enabled).length
);
function setMainSource(value: unknown) {
  emit("update:mainSource", {
    scope: selectedScope.value,
    sourceId: String(value) || null
  });
}
function commitBlockedNames() {
  const names = [
    ...new Set(
      blockedNamesDraft.value
        .split(/[,，、;；\n]+/u)
        .map((name) => name.trim())
        .filter(Boolean)
    )
  ].slice(0, 500);
  emit("update:blockedNames", names);
}
</script>
<template>
  <header class="fusion-status-bar">
    <strong>{{ treeOnly ? t("outline") : t("title") }}</strong>
    <span class="fusion-status-cache" :title="t('cacheDetails')"
      ><span class="fusion-cache-dot" /><span>{{
        stateLoading ? t("stateLoading") : t("cacheReady", { count: active })
      }}</span></span
    >
    <span v-if="warning" class="fusion-prefix-warning" :title="warning"
      >ⓘ {{ warning }}</span
    >
    <label class="fusion-anchor-select">
      <span>{{ t("mainSource") }}</span>
      <PopupSelect
        v-model="selectedScopeKey"
        :options="scopeOptions"
        :accessible-label="t('mainSourceScope')"
        variant="compact"
      />
      <PopupSelect
        :model-value="mainSource"
        :options="sourceOptions"
        :accessible-label="t('mainSource')"
        variant="compact"
        :disabled="!state"
        @update:model-value="setMainSource"
      />
    </label>
    <label class="fusion-status-raw-text">
      <input
        type="checkbox"
        :checked="state?.includeRawText ?? true"
        :disabled="!state"
        @change="
          emit(
            'update:includeRawText',
            ($event.target as HTMLInputElement).checked
          )
        "
      />
      <span>{{ t("includeRawText") }}</span>
    </label>
    <details class="fusion-blocked-names">
      <summary>{{ t("blockedNames") }}</summary>
      <input
        v-model="blockedNamesDraft"
        type="text"
        :aria-label="t('blockedNames')"
        :placeholder="t('blockedNamesHint')"
        @keydown.enter.prevent="commitBlockedNames"
        @blur="commitBlockedNames"
      />
    </details>
    <label class="fusion-anchor-select">
      <span>{{ t("styleAnchor") }}</span>
      <PopupSelect
        :model-value="nodes.find((node) => node.styleAnchor)?.nodeId ?? ''"
        :options="styleOptions"
        :accessible-label="t('styleAnchor')"
        variant="compact"
        @update:model-value="
          emit('update:styleNode', $event ? String($event) : null)
        "
      />
    </label>
    <button
      type="button"
      class="fusion-shelf-toggle"
      :aria-expanded="!collapsed"
      aria-controls="fusion-shelf"
      @click="emit('toggle')"
    >
      <span aria-hidden="true">{{ collapsed ? "‹" : "›" }}</span
      >{{
        editorOpen ? t("backToTree") : treeOnly
          ? t("openFusion")
          : collapsed
            ? t("expandShelf")
            : t("collapseShelf")
      }}
    </button>
  </header>
</template>

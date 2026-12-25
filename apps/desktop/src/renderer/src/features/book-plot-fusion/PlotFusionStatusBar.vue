<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import { createScopedTranslator } from "../../i18n";
import AppIcon from "../../components/AppIcon.vue";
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
import type { FusionBook, FusionTargetOption } from "./types";
const t = createScopedTranslator("components.bookPlotFusion");
const props = withDefaults(
  defineProps<{
    book: FusionBook;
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
  if (names.join("、") !== (props.state?.blockedNames ?? []).join("、"))
    emit("update:blockedNames", names);
}
const settingsOpen = ref(false);
const settingsId = useId();
const settings = ref<HTMLElement>();
const trigger = ref<HTMLButtonElement>();
const shelfLabel = computed(() =>
  t(
    props.editorOpen
      ? "backToTree"
      : props.treeOnly
        ? "openFusion"
        : props.collapsed
          ? "expandShelf"
          : "collapseShelf"
  )
);
const status = computed(() =>
  props.stateLoading
    ? t("stateLoading")
    : t("cacheReady", { count: active.value })
);
watch(
  () => props.book.projectId,
  () => {
    settingsOpen.value = false;
    selectedScopeKey.value = "default";
  }
);
function onEscape(event: KeyboardEvent) {
  if (!settingsOpen.value || event.defaultPrevented || event.isComposing)
    return;
  event.stopPropagation();
  dismiss();
}
function dismiss() {
  settingsOpen.value = false;
  trigger.value?.focus();
}
watch(settingsOpen, (open, _, cleanup) => {
  if (!open) return;
  function outside(event: Event) {
    const target = event.target;
    if (!(target instanceof Element) || settings.value?.contains(target))
      return;
    // PopupSelect renders its listbox in body, outside the disclosure.
    const list = target.closest(".popup-select-menu");
    if (
      list &&
      Array.from(
        settings.value?.querySelectorAll("[aria-controls]") ?? []
      ).some((el) => el.getAttribute("aria-controls") === list.id)
    )
      return;
    settingsOpen.value = false;
  }
  document.addEventListener("pointerdown", outside, true);
  document.addEventListener("focusin", outside, true);
  cleanup(() => {
    document.removeEventListener("pointerdown", outside, true);
    document.removeEventListener("focusin", outside, true);
  });
});
</script>
<template>
  <div class="fusion-status-bar">
    <div ref="settings" class="fusion-settings" @keydown.esc="onEscape">
      <button
        ref="trigger"
        type="button"
        class="fusion-settings-trigger"
        :aria-expanded="settingsOpen"
        :aria-controls="settingsId"
        :aria-label="`${t('settingsLabel')} · ${book.title} · ${status}`"
        :title="
          [t('settingsLabel'), book.title, status, warning]
            .filter(Boolean)
            .join(' · ')
        "
        @click="settingsOpen = !settingsOpen"
      >
        <AppIcon name="settings" :size="15" />
        <strong>{{ treeOnly ? t("outline") : t("title") }}</strong>
        <span v-if="!stateLoading" class="fusion-enabled-count">{{
          t("enabledCount", { count: active })
        }}</span>
        <span v-if="warning" class="fusion-warning-dot" :title="warning"
          >!</span
        >
        <AppIcon name="chevron" :size="12" />
      </button>
      <section
        :id="settingsId"
        class="fusion-settings-panel"
        :hidden="!settingsOpen"
        :aria-label="t('settingsLabel')"
      >
        <div class="fusion-settings-heading">
          <strong>{{ t("settingsLabel") }}</strong>
          <button
            type="button"
            :aria-label="t('closeSettings')"
            @click="dismiss"
          >
            <AppIcon name="close" :size="15" />
          </button>
        </div>
        <p :title="t('cacheDetails')">{{ book.title }} · {{ status }}</p>
        <p v-if="warning" class="fusion-prefix-warning">{{ warning }}</p>
        <p v-if="!stateLoading && !active">
          {{
            t(
              book.projectType === "long"
                ? "bookPlanEmptyGuide"
                : "quickActionsEmptyGuide"
            )
          }}
        </p>
        <div class="fusion-anchor-select">
          <span>{{ t("mainSource") }}</span>
          <PopupSelect
            v-model="selectedScopeKey"
            :options="scopeOptions"
            :accessible-label="t('mainSourceScope')"
            size="small"
          />
          <PopupSelect
            :model-value="mainSource"
            :options="sourceOptions"
            :accessible-label="t('mainSource')"
            size="small"
            :disabled="!state"
            @update:model-value="setMainSource"
          />
        </div>
        <div class="fusion-anchor-select">
          <span>{{ t("styleAnchor") }}</span>
          <PopupSelect
            :model-value="nodes.find((node) => node.styleAnchor)?.nodeId ?? ''"
            :options="styleOptions"
            :accessible-label="t('styleAnchor')"
            size="small"
            :disabled="!state"
            @update:model-value="
              emit('update:styleNode', $event ? String($event) : null)
            "
          />
        </div>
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
        <label class="fusion-blocked-names">
          <span>{{ t("blockedNames") }}</span>
          <input
            v-model="blockedNamesDraft"
            type="text"
            :disabled="!state"
            :aria-label="t('blockedNames')"
            :placeholder="t('blockedNamesHint')"
            @keydown.enter.prevent="commitBlockedNames"
            @blur="commitBlockedNames"
          />
        </label>
        <slot name="settings" />
      </section>
    </div>
    <strong class="fusion-book-title" :title="book.title">{{
      book.title
    }}</strong>
    <slot />
    <button
      type="button"
      class="fusion-shelf-toggle"
      :aria-expanded="!collapsed"
      aria-controls="fusion-shelf"
      :title="shelfLabel"
      :aria-label="shelfLabel"
      @click="emit('toggle')"
    >
      <AppIcon name="panel-right" :size="16" /><span>{{ shelfLabel }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onBeforeUnmount,
  ref,
  shallowRef,
  watch
} from "vue";
import {
  resolveEffectivePlotNodeIds,
  type LongBookSummary,
  type MaomaoxiezuoApi,
  type ModelSettings,
  type PlotFusionRequest,
  type PlotFusionResponse
} from "@maomaoxiezuo/contracts/renderer";
import type {
  IncubatorSeed,
  FusionLaunch
} from "../../composables/fusionIncubatorContext";
import AppIcon from "../../components/AppIcon.vue";
import { usePlotFusionSession } from "./usePlotFusionSession";
import { report } from "./usePlotFusionRun";
import { incubatorSeed, isExcerptBlock, sourceLabel } from "./plotFusionTree";
import { clearPlotFusionDrag } from "./plotFusionDrag";
import PlotFusionChatPane from "./PlotFusionChatPane.vue";
import PlotFusionTreePane from "./PlotFusionTreePane.vue";
import PlotFusionPickerPane from "./PlotFusionPickerPane.vue";
import PlotFusionDraftPane from "./PlotFusionDraftPane.vue";
import { t } from "./messages";
import type { StoryBlockPackLaunch } from "./usePlotFusionPicker";
import "./plot-fusion.css";
import "./plot-fusion-layout.css";
import "./plot-fusion-chat.css";

const props = defineProps<{
  api: MaomaoxiezuoApi;
  books: readonly LongBookSummary[];
  settings: ModelSettings | null;
  initialPackLaunch?: StoryBlockPackLaunch | undefined;
}>();
const emit = defineEmits<{
  close: [];
  incubate: [seed: IncubatorSeed, launchVersion?: FusionLaunch];
}>();
const state = usePlotFusionSession(props);
const { session, busy, locked, guard } = state;
const root = ref<HTMLElement>();
const draftsTab = ref(false);
const right = ref(false);
const handledPackLaunch = ref<number>();
const pendingPackLaunch = computed(() =>
  props.initialPackLaunch?.token === handledPackLaunch.value
    ? undefined
    : props.initialPackLaunch
);
watch(
  pendingPackLaunch,
  (launch) => {
    if (launch) {
      draftsTab.value = false;
      right.value = true;
    }
  },
  { immediate: true }
);
const preview = shallowRef<PlotFusionResponse<"previewBlock">>();
const drawer = ref<HTMLElement>();
let origin: HTMLElement | null = null;
let sequence = 0;
const count = computed(() =>
  session.value ? resolveEffectivePlotNodeIds(session.value.tree).size : 0
);
watch(
  () => session.value?.sessionId,
  () => {
    sequence++;
    preview.value = undefined;
  }
);
onMounted(() => root.value?.focus());
onBeforeUnmount(() => {
  clearPlotFusionDrag();
  sequence++;
});
function close() {
  if (
    busy.value ||
    (state.editBuffers.size && !window.confirm(t("discardDraftEdits")))
  )
    return;
  void guard(() => emit("close"));
}
async function inspect(input: PlotFusionRequest<"previewBlock">, add = false) {
  if (add) {
    if (!locked.value) void state.add(input);
    return;
  }
  const token = ++sequence;
  const trigger = document.activeElement as HTMLElement | null;
  try {
    const result = await props.api.plotFusion!.previewBlock(input);
    if (token !== sequence) return;
    preview.value = result;
    origin = trigger;
    await nextTick();
    drawer.value?.focus();
  } catch (error) {
    if (token === sequence) report(error);
  }
}
function hidePreview() {
  preview.value = undefined;
  void nextTick(() => origin?.focus());
}
function incubate(reply: string) {
  if (
    !locked.value &&
    (!state.editBuffers.size || window.confirm(t("discardDraftEdits")))
  )
    void guard(() => emit("incubate", incubatorSeed(session.value!, reply)));
}
function keys(e: KeyboardEvent) {
  if (e.isComposing || e.defaultPrevented) return;
  if (e.key === "Escape") {
    e.stopPropagation();
    if (busy.value || state.run.running.value) return;
    if (preview.value) hidePreview();
    else if (right.value) right.value = false;
    else close();
  }
  const active = drawer.value;
  if (e.key !== "Tab" || !preview.value || !active) return;
  const items = [
    ...active.querySelectorAll<HTMLElement>(
      "button:enabled, input:enabled, textarea:enabled, summary, [tabindex='0']"
    )
  ].filter((el) => el.getClientRects().length);
  if (e.shiftKey && (e.target === items[0] || e.target === active)) {
    e.preventDefault();
    items.at(-1)?.focus();
  } else if (!e.shiftKey && e.target === items.at(-1)) {
    e.preventDefault();
    items[0]?.focus();
  }
}
</script>
<template>
  <section
    ref="root"
    class="pf smart-fusion pf-workspace"
    tabindex="-1"
    role="region"
    :aria-label="t('title')"
    @keydown="keys"
  >
    <header class="pf-row pf-bar pf-workspace-header" :inert="!!preview">
      <div class="pf-workspace-title">
        <span class="pf-workspace-title-icon"><AppIcon name="book" /></span>
        <div>
          <h2>{{ t("title") }}</h2>
          <small>{{ t(right ? "materials" : "chat") }}</small>
        </div>
      </div>
      <button class="pf-switch pf-header-switch" @click="right = !right">
        {{ t(right ? "chat" : "materials") }}
      </button>
      <span class="pf-grow" />
      <small class="pf-workspace-status" aria-live="polite">{{
        session && state.unsaved.value ? t("unsaved") : ""
      }}</small>
      <button :aria-label="t('close')" :disabled="busy" @click="close">
        <AppIcon name="close" />
      </button>
    </header>
    <div
      v-if="session"
      class="pf-split"
      :class="{ 'pf-right': right }"
      :inert="!!preview"
    >
      <PlotFusionChatPane
        :state="state"
        show-close
        @incubate="incubate"
        @toggle-right="right = !right"
        @close="close"
      />
      <aside class="pf-col pf-materials-pane">
        <nav class="pf-row pf-bar pf-materials-header">
          <div class="pf-materials-heading-copy">
            <strong>{{ t(draftsTab ? "drafts" : "materials") }}</strong>
            <small v-if="!draftsTab">{{ t("tree") }} · {{ count }}</small>
          </div>
          <div class="pf-materials-header-actions">
            <button :aria-pressed="draftsTab" @click="draftsTab = !draftsTab">
              {{ t(draftsTab ? "materials" : "drafts") }}
            </button>
            <button v-if="state.run.slicing.value" @click="state.run.stop">
              {{ t("stop") }}
            </button>
          </div>
        </nav>
        <div v-if="!draftsTab" class="pf-materials-pair">
          <PlotFusionPickerPane
            :key="session.sessionId"
            :api="api"
            :state="state"
            :initial-pack-launch="pendingPackLaunch"
            @pack-launch-handled="handledPackLaunch = $event"
            @inspect="inspect"
          />
          <PlotFusionTreePane :state="state" @inspect="inspect" />
        </div>
        <PlotFusionDraftPane v-else :state="state" @incubate="incubate" />
      </aside>
    </div>
    <div v-else class="pf-empty">
      <p>
        {{ t(!api.plotFusion ? "desktop" : busy ? "loading" : "failed") }}
      </p>
      <button v-if="api.plotFusion && !busy" @click="state.load()">
        {{ t("retry") }}
      </button>
    </div>
    <aside
      v-if="preview"
      ref="drawer"
      role="dialog"
      :aria-modal="true"
      tabindex="-1"
      class="pf-preview pf-col"
      :aria-label="t('preview')"
    >
      <header class="pf-bar pf-row">
        <div class="pf-grow pf-preview-heading">
          <strong>{{ preview.block.title }}</strong>
          <small>{{ sourceLabel(preview.block) }}</small>
        </div>
        <small>{{
          t("chars", { n: preview.block.charCount.toLocaleString() })
        }}</small>
        <button @click="hidePreview">{{ t("close") }}</button>
      </header>
      <div class="pf-scroll transient-scrollbar pf-preview-content">
        <section v-if="preview.block.summary" class="pf-preview-event">
          <small>{{ t("previewPlot") }}</small>
          <p>{{ preview.block.summary }}</p>
        </section>
        <section class="pf-preview-source">
          <div class="pf-preview-source-heading">
            <strong>{{
              t(
                isExcerptBlock(preview.block)
                  ? "previewExcerpt"
                  : "previewSource"
              )
            }}</strong>
            <small v-if="isExcerptBlock(preview.block)">
              {{ t("previewExcerptNote") }}
            </small>
          </div>
          <div class="pf-prose">{{ preview.text }}</div>
        </section>
      </div>
    </aside>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import PopupSelect from "../../components/PopupSelect.vue";
import {
  writingContinuationPending,
  type WritingContinuationRequest
} from "../../composables/decompositionWritingContinuation";
import {
  sourceKey,
  useLongBookTransformationStore
} from "./useLongBookTransformation";
import { transformationT as t } from "./labels";

const emit = defineEmits<{
  continueWriting: [request: WritingContinuationRequest];
  decompose: [];
}>();
const store = useLongBookTransformationStore();
const selected = ref("");
const purpose = ref<"screenplay_adaptation" | "condensation">(
  "screenplay_adaptation"
);
const options = computed(() =>
  store.sources.map((item) => ({
    value: sourceKey(item.source),
    label: item.title,
    description: t(
      item.source.kind === "decomposition"
        ? "sourceDecomposition"
        : item.source.kind === "long"
          ? "sourceLong"
          : "sourceImported"
    )
  }))
);
watch(
  () => store.job?.id,
  () => {
    if (store.job) {
      selected.value = sourceKey(store.job.source);
      purpose.value = store.job.kind;
    }
  },
  { immediate: true }
);
watch(
  () => store.sources,
  () => {
    if (options.value.some(({ value }) => value === selected.value)) return;
    selected.value = store.job
      ? sourceKey(store.job.source)
      : store.sourceId || options.value[0]?.value || "";
  },
  { immediate: true }
);
const source = computed(
  () =>
    store.sources.find((item) => sourceKey(item.source) === selected.value)
      ?.source
);
const blocked = computed(
  () =>
    store.busy ||
    store.loading ||
    store.job?.status === "running" ||
    writingContinuationPending.value
);
async function enter() {
  if (!source.value || blocked.value) return;
  const job = store.job;
  if (
    job &&
    sourceKey(job.source) === selected.value &&
    job.kind === purpose.value
  ) {
    if (store.planDirty) await store.savePlan();
    emit("continueWriting", { jobId: job.id });
  } else emit("continueWriting", { source: source.value, kind: purpose.value });
}
</script>
<template>
  <section class="analysis-card transformation-card">
    <h2>{{ t("conversationTitle") }}</h2>
    <p>{{ t("conversationHelp") }}</p>
    <PopupSelect
      v-if="options.length"
      v-model="selected"
      :options="options"
      :accessible-label="t('chooseSource')"
      :disabled="blocked"
    />
    <p v-else class="transformation-muted">{{ t("noSources") }}</p>
    <label v-if="source" class="transformation-field">
      <span>{{ t("conversationPurpose") }}</span>
      <PopupSelect
        v-model="purpose"
        :accessible-label="t('conversationPurpose')"
        :disabled="blocked"
        :options="[
          { value: 'screenplay_adaptation', label: t('purposeAdaptation') },
          { value: 'condensation', label: t('purposeNovel') }
        ]"
      />
    </label>
    <p v-if="source" class="transformation-note">
      {{
        t(
          source.kind === "imported"
            ? "destinationDecomposition"
            : purpose === "screenplay_adaptation"
              ? "destinationScript"
              : "destinationNovel"
        )
      }}
    </p>
    <p v-if="writingContinuationPending" role="status">
      {{ t("preparingConversation") }}
    </p>
    <p v-if="store.job?.status === 'running' || store.running" role="status">
      {{ t("stopBeforeConversation") }}
    </p>
    <div class="analysis-run-actions">
      <button
        type="button"
        class="analysis-primary-button"
        :disabled="!source || blocked"
        @click="store.protect(enter)"
      >
        {{ t("continueWriting") }}
      </button>
      <button
        v-if="store.job?.status === 'running' || store.running"
        type="button"
        :disabled="store.stopping"
        @click="store.protect(() => store.stop())"
      >
        {{ t("stop") }}
      </button>
      <button
        v-if="!options.length"
        type="button"
        :disabled="blocked"
        @click="emit('decompose')"
      >
        {{ t("decomposeFirst") }}
      </button>
    </div>
    <p v-if="store.job" class="transformation-muted">
      {{ t("savedTaskHelp", { title: store.job.options.targetTitle }) }}
    </p>
  </section>
</template>

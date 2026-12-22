<script setup lang="ts">
import { computed, onMounted, onBeforeUnmount, ref, shallowRef } from "vue";
import type {
  MaomaoxiezuoApi,
  StoryBlockCreatePackFromSourceInput
} from "@maomaoxiezuo/contracts/renderer";
import PopupSelect from "../../components/PopupSelect.vue";
import { uiMessage } from "../../ui-feedback";
import StoryBlockModal from "./StoryBlockModal.vue";
import { t } from "./storyBlockPresentation";

type Source = StoryBlockCreatePackFromSourceInput["source"];
const props = defineProps<{ api: MaomaoxiezuoApi; busy: boolean }>();
const emit = defineEmits<{
  close: [];
  import: [input: StoryBlockCreatePackFromSourceInput];
}>();
const kind = ref<Source["kind"]>("long_book");
const id = ref("");
const loading = ref(true);
const rows = shallowRef<{ key: string; label: string; source: Source }[]>([]);
const options = computed(() =>
  rows.value.filter(({ source }) => source.kind === kind.value)
);
let active = true;
onBeforeUnmount(() => {
  active = false;
});
onMounted(async () => {
  const [books, saved, jobs] = await Promise.allSettled([
    props.api.long.list(),
    props.api.longBookAnalysis.sources.list(),
    props.api.longBookDecomposition.listJobs()
  ]);
  if (!active) return;
  loading.value = false;
  if ([books, saved, jobs].some(({ status }) => status === "rejected"))
    uiMessage.error(t("sourcesFailed"));
  rows.value = [
    ...(books.status === "fulfilled"
      ? books.value.books.map((book) => ({
          key: book.id,
          label: book.title,
          source: { kind: "long_book" as const, bookId: book.id }
        }))
      : []),
    ...(saved.status === "fulfilled"
      ? saved.value.sources.map((source) => ({
          key: source.id,
          label: source.name,
          source: {
            kind: "analysis_source" as const,
            sourceId: source.id
          }
        }))
      : []),
    ...(jobs.status === "fulfilled"
      ? jobs.value
          .filter((job) => job.status === "completed")
          .map((job) => ({
            key: job.id,
            label: t("jobOption", {
              title: job.source.title,
              date: job.createdAt.slice(0, 10),
              start: job.source.range.start,
              end: job.source.range.end
            }),
            source: { kind: "decomposition" as const, jobId: job.id }
          }))
      : [])
  ];
});
function submit() {
  const selected = options.value.find(({ key }) => key === id.value);
  if (selected) emit("import", { source: selected.source });
}
const kinds = ["long_book", "analysis_source", "decomposition"] as const;
function changeKind(value: string) {
  const next = kinds.find((entry) => entry === value);
  if (next) kind.value = next;
  id.value = "";
}
</script>

<template>
  <StoryBlockModal :title="t('import')" :busy="busy" @close="emit('close')">
    <form class="sb-form" @submit.prevent="submit">
      <PopupSelect
        :model-value="kind"
        :options="kinds.map((value) => ({ value, label: t(value) }))"
        :accessible-label="t('sourceType')"
        :menu-z-index="3100"
        @update:model-value="changeKind(String($event))"
      />
      <PopupSelect
        :model-value="id"
        :options="options.map(({ key, label }) => ({ value: key, label }))"
        :accessible-label="t('source')"
        :placeholder="t('source')"
        :menu-z-index="3100"
        :disabled="loading || !options.length"
        @update:model-value="id = String($event)"
      />
      <p v-if="loading || !options.length" class="sb-muted">
        {{ t(loading ? "loading" : "noSources") }}
      </p>
      <p v-if="kind !== 'decomposition'" class="sb-muted">
        {{ t("manualImportNote") }}
      </p>
      <div class="sb-actions">
        <button type="button" :disabled="busy" @click="emit('close')">
          {{ t("cancel") }}
        </button>
        <button type="submit" class="sb-primary" :disabled="busy || !id">
          {{ t("confirmImport") }}
        </button>
      </div>
    </form>
  </StoryBlockModal>
</template>

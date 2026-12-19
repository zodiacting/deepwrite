<script setup lang="ts">
import { onScopeDispose, ref, shallowRef, watch } from "vue";
import type { AdaptationGuideBook } from "@maomaoxiezuo/contracts/renderer";
import { adaptationCoverage } from "./adaptationCoverage";
import { adaptationGuideT as t } from "./labels";

const props = defineProps<{
  book: AdaptationGuideBook;
  blocked: boolean;
  sourceChanged: boolean;
  readSaved: (book: AdaptationGuideBook, id: string) => Promise<string>;
}>();
const emit = defineEmits<{ document: [id: string]; prompt: [value: string] }>();
const result = shallowRef<ReturnType<typeof adaptationCoverage>>();
const loading = ref(false),
  failed = ref(false);
let generation = 0;
function clear() {
  generation++;
  loading.value = false;
  failed.value = false;
  result.value = undefined;
}
watch(
  () => [
    props.book.id,
    props.book.projectRevision,
    props.blocked,
    props.sourceChanged
  ],
  clear,
  { flush: "sync" }
);
onScopeDispose(clear);
async function check() {
  if (loading.value || props.blocked) return;
  clear();
  const token = generation;
  const book = props.book;
  loading.value = true;
  try {
    const source = book.adaptationSource!;
    const [outline, snapshot] = await Promise.all([
      props.readSaved(book, "outline"),
      window.maomaoxiezuo?.long.getWorkspaceIndex({ bookId: source.bookId })
    ]);
    if (token !== generation) return;
    const index = snapshot?.workspaceIndex;
    if (!index || index.bookId !== source.bookId) {
      failed.value = true;
      return;
    }
    result.value = adaptationCoverage(
      outline,
      index.plot.chapterCards.length,
      index.updatedAt
    );
  } catch {
    if (token === generation) failed.value = true;
  } finally {
    if (token === generation) loading.value = false;
  }
}
</script>
<template>
  <details class="adaptation-check">
    <summary>{{ t("coverage") }}</summary>
    <button type="button" :disabled="blocked || loading" @click="check">
      {{ loading ? t("loading") : t("checkMap") }}
    </button>
    <button type="button" @click="emit('document', 'outline')">
      {{ t("outline") }}
    </button>
    <p v-if="failed" role="alert">{{ t("readFailed") }}</p>
    <template v-if="result">
      <template v-if="result.status === 'current'">
        <p role="status">
          {{
            t("mapCount", {
              total: result.total,
              mapped: result.mapped,
              overlaps: result.overlaps,
              invalid: result.invalid
            })
          }}
        </p>
        <p v-if="result.gaps.length">
          {{
            t("mapGaps", {
              ranges: result.gaps.slice(0, 20).join(", "),
              count: result.gaps.length
            })
          }}
        </p>
      </template>
      <p v-else>{{ t(result.status) }}</p>
      <button
        v-if="
          result.status !== 'current' || result.invalid || result.gaps.length
        "
        type="button"
        :disabled="blocked"
        @click="emit('prompt', t('mapPrompt'))"
      >
        {{ t("mapRepair") }}
      </button>
    </template>
  </details>
</template>

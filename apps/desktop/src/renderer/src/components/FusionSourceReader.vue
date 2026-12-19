<script setup lang="ts">
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch
} from "vue";
import type {
  LongBookSummary,
  MaomaoxiezuoApi,
  LongBookAnalysisSource
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { createLongAnalysisSources } from "../extras/long-book-analysis/long-analysis-sources";
import { sourceT } from "../i18n/fusionSources";
import { uiMessage } from "../ui-feedback";
import { fusionBodyLimit, fusionBookLimit } from "../utils/longFusionTrial";
import {
  clipFromSelection,
  openReference,
  readReference,
  savedReference,
  type Chapter,
  type Clip,
  type ReadingPage,
  type Reference
} from "../utils/fusionEvidence";
import { sampleChapterRange } from "../extras/long-book-decomposition/range-input";
import PopupSelect from "./PopupSelect.vue";

const props = defineProps<{
  api: MaomaoxiezuoApi;
  books: readonly LongBookSummary[];
  locked: boolean;
  caseCount: number;
}>();
const emit = defineEmits<{ remove: [key: string] }>();
const clip = defineModel<Clip | null>({ required: true });
const t = createScopedTranslator("components.longWorkspaceModule");
const references = shallowRef<Reference[]>([]);
const chapters = shallowRef<Chapter[]>([]);
const page = shallowRef<ReadingPage>();
const reading = ref(false);
const paste = ref(false);
const title = ref(""),
  heading = ref(""),
  text = ref("");
const search = ref("");
const full = computed(
  () => references.value.length + props.caseCount >= fusionBookLimit
);
const disabled = computed(() => props.locked || reading.value);
let disposed = false;
onBeforeUnmount(() => {
  disposed = true;
});
const library = createLongAnalysisSources({
  api: () => props.api,
  isBusy: () => props.locked,
  isDisposed: () => disposed,
  onChange: () => {}
});
const catalogue = computed(() =>
  [
    ...library.savedSources.value.map((s) => ({
      value: `saved:${s.id}`,
      label: s.name,
      description: t("sfImported", { count: s.chapterCount })
    })),
    ...props.books
      .filter((b) => b.navigation.bookId === b.id)
      .map((b) => ({
        value: `long:${b.id}`,
        label: b.title,
        description: t("sfWorkspace")
      }))
  ].filter((b) => !references.value.some((r) => r.key === b.value))
);
const chapterOptions = computed(() =>
  chapters.value
    .map((c, i) => ({ value: c.id, label: `${i + 1} · ${c.title}` }))
    .filter((c) => c.label.includes(search.value.trim()))
    .slice(0, 80)
);
onMounted(() =>
  library.loadSavedSources().catch(() => uiMessage.warning(t("sfListError")))
);
async function read(action: () => Promise<void>) {
  if (disabled.value) return;
  reading.value = true;
  try {
    await action();
  } catch {
    if (!disposed) uiMessage.warning(t("sfReadError"));
  } finally {
    reading.value = false;
  }
}
function display(next: ReadingPage) {
  page.value = next;
  clip.value = clipFromSelection(next);
  search.value = "";
}
async function open(book: Reference, imported?: LongBookAnalysisSource) {
  const added = !references.value.some((r) => r.key === book.key);
  if (added && full.value) return;
  if (
    added &&
    references.value.some(
      (r) =>
        (r.kind === "saved" &&
          book.kind === "saved" &&
          r.fingerprint === book.fingerprint) ||
        (r.kind === "paste" &&
          book.kind === "paste" &&
          (r.text === book.text || r.title === book.title))
    )
  )
    return void uiMessage.warning(t("sfRepeated"));
  if (book.kind === "saved" && !imported)
    imported = await props.api.longBookAnalysis.sources.load(book.id);
  const list = await openReference(props.api, book, imported);
  if (!list.length) return void uiMessage.warning(t("sfNoBody"));
  const firstIndex = imported?.diagnostics
    ? sampleChapterRange(imported).start - 1
    : 0;
  const first = await readReference(props.api, book, list[firstIndex]!, 0);
  if (disposed) return;
  if (added) references.value = [...references.value, book];
  chapters.value = list;
  display(first);
  if (book.kind === "paste" && added) {
    title.value = heading.value = text.value = "";
    paste.value = false;
  }
}
function choose(key: string) {
  return read(async () => {
    const known = references.value.find((r) => r.key === key);
    if (known && page.value?.book.key === key) return;
    if (known) return open(known);
    if (full.value) return;
    const book = props.books.find(
      (b) => `long:${b.id}` === key && b.navigation.bookId === b.id
    );
    if (book)
      return open({
        kind: "long",
        key,
        id: book.id,
        title: book.title,
        version: book.updatedAt
      });
    const saved = library.savedSources.value.find(
      (s) => `saved:${s.id}` === key
    );
    if (saved && (await library.loadSavedSource(saved.id)))
      await fromLibrary(saved.id);
  });
}
async function fromLibrary(id?: string) {
  const source = library.source.value;
  library.source.value = null;
  if (!source || (id && source.id !== id)) throw new Error("Source changed");
  await open(savedReference(source), source);
}
const remaining = computed(
  () => fusionBookLimit - references.value.length - props.caseCount
);
function uploadBatch() {
  return read(async () => {
    if (full.value) return;
    try {
      const ids = await props.api.longBookAnalysis.chooseTexts?.(
        remaining.value
      );
      for (const id of ids ?? []) {
        if (disposed || full.value) return;
        if (await library.loadSavedSource(id)) await fromLibrary(id);
      }
    } catch {
      if (!disposed)
        uiMessage.warning(t("fpImportFailed", { count: remaining.value }));
    } finally {
      if (!disposed) await library.loadSavedSources();
    }
  });
}
function upload(kind: "txt" | "directory") {
  return read(async () => {
    if (!full.value && (await library.chooseSource(kind))) await fromLibrary();
  });
}
const pasteLength = computed(() => [...text.value.trim()].length);
const canPaste = computed(
  () => !!title.value.trim() && !!heading.value.trim() && pasteLength.value >= 8
);
let pasted = 0;
function addPaste() {
  if (!canPaste.value) return;
  return read(() =>
    open({
      kind: "paste",
      key: `paste:${++pasted}`,
      title: title.value.trim(),
      chapter: heading.value.trim(),
      text: text.value.trim(),
      version: t("sfPasted")
    })
  );
}
function remove() {
  const key = page.value?.book.key;
  if (!key || disabled.value || !window.confirm(t("sfConfirmRemove"))) return;
  references.value = references.value.filter((b) => b.key !== key);
  page.value = undefined;
  chapters.value = [];
  clip.value = null;
  emit("remove", key);
}
function turn(id: string, offset = 0) {
  return read(async () => {
    const selected = chapters.value.find((c) => c.id === id);
    if (selected && page.value)
      display(
        await readReference(props.api, page.value.book, selected, offset)
      );
  });
}
const original = ref<HTMLTextAreaElement>();
function select() {
  const el = original.value;
  if (!el || !page.value || disabled.value) return;
  const { selectionStart: start, selectionEnd: end } = el;
  if (start !== end) clip.value = clipFromSelection(page.value, start, end);
}
watch(
  page,
  () => {
    if (original.value) original.value.scrollTop = 0;
  },
  { flush: "post" }
);
defineExpose({
  reading,
  savedBooks: computed(() =>
    references.value.filter(
      (b): b is Extract<Reference, { kind: "saved" }> => b.kind === "saved"
    )
  ),
  count: computed(() => references.value.length),
  dirty: computed(() => !!(text.value || title.value || heading.value))
});
</script>
<template>
  <div class="sf-entry">
    <h3>
      {{ t("sfSources") }}
      <small>{{ references.length + caseCount }} / {{ fusionBookLimit }}</small>
    </h3>
    <div class="choices">
      <button
        class="primary"
        :disabled="full || disabled"
        @click="upload('txt')"
      >
        {{ t("sfTxt") }}
      </button>
      <button
        v-if="api.longBookAnalysis.chooseTexts"
        class="new"
        :disabled="full || disabled"
        @click="uploadBatch"
      >
        {{ t("fpImport", { count: remaining }) }}
      </button>
      <button
        class="new"
        :disabled="full || disabled"
        @click="upload('directory')"
      >
        {{ t("sfFolder") }}
      </button>
      <button
        class="new"
        :disabled="full || disabled"
        :aria-pressed="paste"
        @click="paste = !paste"
      >
        {{ t("sfPaste") }}
      </button>
      <PopupSelect
        v-if="catalogue.length"
        model-value=""
        :options="catalogue"
        :accessible-label="t('sfLibrary')"
        :placeholder="t('sfLibrary')"
        :disabled="full || disabled"
        @update:model-value="choose(String($event))"
      />
    </div>
    <small>{{ t("sfImportHint") }}</small>
    <div v-if="paste" class="sf-stack">
      <div class="choices">
        <label class="sf-entry-field"
          ><span
            >{{ t("sfBook") }}
            <small>{{ sourceT("requiredField") }}</small></span
          >
          <input
            required
            v-model="title"
            name="source-title"
            :disabled="disabled"
            maxlength="120"
            :placeholder="sourceT('pasteTitle')"
          />
        </label>
        <label class="sf-entry-field"
          ><span
            >{{ t("sfChapter") }}
            <small>{{ sourceT("requiredField") }}</small></span
          >
          <input
            required
            v-model="heading"
            name="source-heading"
            :disabled="disabled"
            maxlength="120"
            :placeholder="sourceT('pasteChapter')"
          />
        </label>
      </div>
      <label
        ><span
          >{{ sourceT("pasteBody") }}
          <small
            >{{ sourceT("requiredField") }} ·
            {{ sourceT("pasteLength", { n: pasteLength }) }}</small
          ></span
        >
        <textarea
          required
          v-model="text"
          name="source-text"
          :disabled="disabled"
          rows="5"
          maxlength="12000"
          :aria-invalid="!!text && pasteLength < 8"
          :placeholder="t('sfPasteHint')"
        />
      </label>
      <div>
        <button
          class="primary"
          :disabled="full || disabled || !canPaste"
          @click="addPaste"
        >
          {{ t("sfAdd") }}
        </button>
      </div>
    </div>
    <div v-if="references.length" class="choices">
      <button
        v-for="b of references"
        :key="b.key"
        :disabled="disabled"
        :aria-pressed="page?.book.key === b.key"
        @click="choose(b.key)"
      >
        {{ b.title }}
      </button>
    </div>
  </div>
  <p v-if="reading" role="status">{{ t("incLoading") }}</p>
  <div v-if="page" class="sf-stack">
    <div class="choices">
      <strong>{{ page.book.title }} · {{ page.book.version }}</strong
      ><button :disabled="disabled" @click="remove">
        {{ t("sfRemoveBook") }}
      </button>
    </div>
    <div class="choices">
      <input
        v-if="chapters.length > 80"
        v-model="search"
        :disabled="disabled"
        :placeholder="t('sfFind')"
        :aria-label="t('sfFind')"
      />
      <PopupSelect
        v-if="chapters.length > 1"
        :model-value="page.chapterId"
        :options="chapterOptions"
        :accessible-label="t('sfChapter')"
        :placeholder="page.chapter"
        :disabled="disabled"
        @update:model-value="turn(String($event))"
      />
      <span v-else>{{ page.chapter }}</span>
      <small>{{
        t("sfRange", {
          start: page.offset + 1,
          end: page.offset + [...page.content].length
        })
      }}</small>
      <button
        :disabled="disabled || !page.offset"
        @click="
          turn(page.chapterId, Math.max(0, page.offset - fusionBodyLimit))
        "
      >
        {{ t("sfPrev") }}
      </button>
      <button
        :disabled="disabled || page.nextOffset === null"
        @click="turn(page.chapterId, page.nextOffset ?? 0)"
      >
        {{ t("sfNext") }}
      </button>
    </div>
    <textarea
      :key="`${page.book.key}:${page.chapterId}:${page.offset}`"
      ref="original"
      readonly
      :value="page.content"
      rows="6"
      name="source-original"
      :aria-label="t('sfOriginal')"
      @select="select"
    />
    <div class="choices">
      <small>{{ t("sfSelect") }}</small
      ><button :disabled="disabled" @click="clip = clipFromSelection(page)">
        {{ t("sfWholePage") }}
      </button>
    </div>
  </div>
</template>

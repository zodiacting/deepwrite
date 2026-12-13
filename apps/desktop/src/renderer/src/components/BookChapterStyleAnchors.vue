<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { createScopedTranslator } from "../i18n";
import { uiMessage } from "../ui-feedback";
import {
  inspectBookAgentsMd,
  writableBookKey,
  type WritableBook
} from "../utils/bookAgentsMd";
import {
  listBookStyleAnchorChapters,
  saveSelectedBookStyleAnchor
} from "../utils/derivedBookStyleAnchor";
import {
  bookStyleAnchorSelections,
  booksWithStyleAnchor,
  booksWithLegacyAutoAnchor
} from "../composables/bookStyleAnchorState";
import { bookInitialStyleAnchors } from "../composables/bookStyleAnchorState";
import {
  initialStyleAnchorFromAgentsMd,
  type BookStyleAnchorChapter
} from "@maomaoxiezuo/contracts/renderer";

const props = defineProps<{
  book: WritableBook;
  currentDocumentId?: string | undefined;
  disabled?: boolean;
  currentDocumentUnsaved?: boolean;
}>();
const t = createScopedTranslator("extras.webnovelPolish");
const open = ref(false);
const loading = ref(true);
const saving = ref(false);
const ready = ref(false);
const legacyAutoAnchor = computed(() =>
  booksWithLegacyAutoAnchor.has(writableBookKey(props.book))
);
const hasAnchor = computed(() =>
  booksWithStyleAnchor.has(writableBookKey(props.book))
);
const initialAnchor = computed(() =>
  bookInitialStyleAnchors.get(writableBookKey(props.book))
);
const chapters = ref<BookStyleAnchorChapter[]>([]);
const draft = ref<string[]>([]);
const selected = computed(
  () => bookStyleAnchorSelections.get(writableBookKey(props.book)) ?? []
);
const current = computed(() =>
  chapters.value.find(
    (chapter) => chapter.documentId === props.currentDocumentId
  )
);
const currentSelected = computed(() =>
  selected.value.some(
    (chapter) => chapter.documentId === props.currentDocumentId
  )
);
const blocked = computed(
  () => props.disabled || loading.value || saving.value || !ready.value
);
const includesUnsavedCurrent = (ids: string[]) =>
  Boolean(
    props.currentDocumentUnsaved &&
    current.value &&
    ids.includes(current.value.id)
  );
let generation = 0;
onBeforeUnmount(() => {
  generation++;
});

function updateLegacyState(book: WritableBook, content: string) {
  const key = writableBookKey(book);
  const initial = initialStyleAnchorFromAgentsMd(content);
  if (initial) bookInitialStyleAnchors.set(key, initial);
  else bookInitialStyleAnchors.delete(key);
  if (inspectBookAgentsMd(content).styleAnchorKind === "legacy_auto_chapter")
    booksWithLegacyAutoAnchor.add(key);
  else booksWithLegacyAutoAnchor.delete(key);
}

async function reload() {
  const version = ++generation;
  const book = { ...props.book };
  loading.value = true;
  saving.value = false;
  ready.value = false;
  open.value = false;
  chapters.value = [];
  const api = window.maomaoxiezuo;
  try {
    if (!api) throw new Error("unavailable");
    const [items, context] = await Promise.all([
      listBookStyleAnchorChapters(api, book),
      book.workspaceType === "long"
        ? api.long.readAgentsMd({ bookId: book.id })
        : api.catalog.readWritingContext({ bookId: book.id })
    ]);
    if (version !== generation) return;
    if (context.truncated || context.bookId !== book.id)
      throw new Error("incomplete_context");
    chapters.value = items;
    updateLegacyState(book, context.content);
    if (inspectBookAgentsMd(context.content).styleAnchorKind === "none")
      booksWithStyleAnchor.delete(writableBookKey(book));
    else booksWithStyleAnchor.add(writableBookKey(book));
    bookStyleAnchorSelections.set(
      writableBookKey(book),
      inspectBookAgentsMd(context.content).chapters
    );
    draft.value = selected.value.map((chapter) => chapter.id);
    ready.value = true;
  } catch {
    if (version === generation) uiMessage.error(t("chapterAnchorLoadFailed"));
  } finally {
    if (version === generation) loading.value = false;
  }
}
watch(
  [() => writableBookKey(props.book), () => props.currentDocumentId],
  ([key], previous) => {
    // The current chapter can change while a save still belongs to this book.
    // Keep the save authoritative instead of racing a second read against it.
    if (previous?.[0] === key && saving.value) return;
    void reload();
  },
  { immediate: true }
);

function adjust() {
  if (blocked.value) return;
  draft.value = selected.value.map((chapter) => chapter.id);
  open.value = !open.value;
}
async function save(ids: string[]) {
  if (blocked.value || includesUnsavedCurrent(ids)) return;
  const version = generation;
  const api = window.maomaoxiezuo;
  if (!api) return;
  const book = { ...props.book };
  saving.value = true;
  try {
    const result = await saveSelectedBookStyleAnchor(api, book, ids);
    if (version !== generation) return;
    if (!result.ok) {
      uiMessage.error(t("chapterAnchorSaveFailed"));
      return;
    }
    if (writableBookKey(book) !== writableBookKey(props.book)) return;
    if (inspectBookAgentsMd(result.content).styleAnchorKind === "none")
      booksWithStyleAnchor.delete(writableBookKey(book));
    else booksWithStyleAnchor.add(writableBookKey(book));
    bookStyleAnchorSelections.set(
      writableBookKey(book),
      inspectBookAgentsMd(result.content).chapters
    );
    updateLegacyState(book, result.content);
    open.value = false;
    uiMessage.success(t("chapterAnchorSaved"));
  } catch {
    if (version === generation) uiMessage.error(t("chapterAnchorSaveFailed"));
  } finally {
    if (version === generation) saving.value = false;
  }
}
function toggleCurrent() {
  if (!current.value) return;
  const ids = selected.value.map((chapter) => chapter.id);
  void save(
    currentSelected.value
      ? ids.filter((id) => id !== current.value!.id)
      : [...ids, current.value.id]
  );
}
</script>

<template>
  <section
    class="chapter-style-anchors"
    :aria-label="t('chapterAnchorTitle')"
    :aria-busy="loading || saving"
  >
    <div class="chapter-style-anchor-actions">
      <strong>{{ t("chapterAnchorTitle") }}</strong>
      <span v-if="currentSelected" class="chapter-style-anchor-badge">{{
        t("chapterAnchorBadge")
      }}</span>
      <button
        v-if="current"
        class="primary-button"
        type="button"
        :disabled="blocked || (!currentSelected && currentDocumentUnsaved)"
        :title="
          !currentSelected && currentDocumentUnsaved
            ? t('chapterAnchorUnsaved')
            : undefined
        "
        :aria-pressed="currentSelected"
        @click="toggleCurrent"
      >
        {{ currentSelected ? t("chapterAnchorRemove") : t("chapterAnchorSet") }}
      </button>
      <button
        type="button"
        :disabled="blocked"
        :aria-expanded="open"
        @click="adjust"
      >
        {{ t("chapterAnchorAdjust") }}
      </button>
      <button type="button" :disabled="blocked || !hasAnchor" @click="save([])">
        {{ t("chapterAnchorClear") }}
      </button>
      <button v-if="!loading && !ready" type="button" @click="reload">
        {{ t("chapterAnchorRetry") }}
      </button>
    </div>
    <div class="chapter-style-anchor-summary">
      <span v-if="initialAnchor">{{
        t("initialAnchorSource", {
          title: initialAnchor.title,
          author: initialAnchor.author,
          chapter: initialAnchor.chapter
        })
      }}</span>
      <strong v-if="legacyAutoAnchor" class="chapter-style-anchor-badge">{{
        t("chapterAnchorLegacyAuto")
      }}</strong>
      <span v-if="!selected.length && !initialAnchor">{{
        hasAnchor ? t("chapterAnchorOther") : t("chapterAnchorEmpty")
      }}</span>
      <span
        v-for="chapter in selected"
        :key="chapter.id"
        class="chapter-style-anchor-badge"
        >{{ chapter.title }}</span
      >
    </div>
    <details v-if="initialAnchor" class="initial-style-anchor-preview">
      <summary>{{ t("initialAnchorPreview") }}</summary>
      <p>{{ t("initialAnchorHelp") }}</p>
      <blockquote>{{ initialAnchor.excerpt }}</blockquote>
    </details>
    <div
      v-if="open"
      class="chapter-style-anchor-picker"
      @keydown.esc="open = false"
    >
      <p>{{ t("chapterAnchorHelp") }}</p>
      <p v-if="!chapters.length">{{ t("chapterAnchorNoChapters") }}</p>
      <p v-if="currentDocumentUnsaved">{{ t("chapterAnchorUnsaved") }}</p>
      <label v-for="chapter in chapters" :key="chapter.id">
        <input
          v-model="draft"
          type="checkbox"
          :value="chapter.id"
          :disabled="blocked"
        />
        <span>{{ chapter.title }}</span>
        <span
          v-if="selected.some((item) => item.id === chapter.id)"
          class="chapter-style-anchor-badge"
          >{{ t("chapterAnchorBadge") }}</span
        >
      </label>
      <button
        type="button"
        class="primary-button"
        :disabled="blocked || includesUnsavedCurrent(draft)"
        @click="save(draft)"
      >
        {{ t("chapterAnchorApply") }}
      </button>
      <button type="button" :disabled="saving" @click="open = false">
        {{ t("chapterAnchorCancel") }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.initial-style-anchor-preview {
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-secondary);
}
.initial-style-anchor-preview summary {
  cursor: pointer;
}
.initial-style-anchor-preview blockquote {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: min(280px, 35vh);
  overflow: auto;
  margin: 8px 0;
  padding: 10px;
  border-left: 2px solid var(--accent);
  background: var(--surface-main);
  color: var(--text-primary);
  line-height: 1.8;
}
.chapter-style-anchors {
  padding: 10px 14px;
  border-bottom: 1px solid var(--theme-line);
  background: var(--accent-soft);
  flex-shrink: 0;
  min-width: 0;
}
.chapter-style-anchor-actions,
.chapter-style-anchor-summary {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.chapter-style-anchor-summary {
  max-height: 3.6em;
  overflow: auto;
  overflow-wrap: anywhere;
  margin-top: 6px;
  color: var(--text-secondary);
  font-size: 12px;
}
.chapter-style-anchor-picker {
  max-height: min(260px, 35vh);
  overflow: auto;
}
.chapter-style-anchor-picker label {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 5px 0;
  overflow-wrap: anywhere;
}
.chapter-style-anchors button {
  border: 1px solid var(--theme-line);
  border-radius: 6px;
  padding: 5px 9px;
  background: var(--surface-main);
  color: var(--text-primary);
  cursor: pointer;
}
.chapter-style-anchors button.primary-button {
  background: var(--text-primary);
  color: var(--surface-main);
}
.chapter-style-anchors button:disabled {
  opacity: 0.5;
  cursor: default;
}
.chapter-style-anchor-badge {
  border: 1px solid var(--accent);
  border-radius: 999px;
  padding: 2px 7px;
  background: var(--surface-main);
  color: var(--text-primary);
  font-size: 11px;
  font-weight: 650;
}
</style>

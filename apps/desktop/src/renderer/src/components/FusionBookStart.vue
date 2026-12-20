<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { editions, entriesFor } from "../utils/fusionLineup";
import { lineT } from "../i18n/fusionLineup";
import { playbooks } from "../utils/fusionPlaybooks";
import { openingRoutes } from "../utils/fusionOpeningRoutes";
import { sourceT as t } from "../i18n/fusionSources";
import AppIcon from "./AppIcon.vue";
import PopupSelect from "./PopupSelect.vue";

const props = defineProps<{
  locked: boolean;
  existingBooks: string[];
  selectedBooks: string[];
  unavailable: string[];
  full: boolean;
  current: string | undefined;
  opening?: boolean;
  counts: Record<string, number>;
}>();
const emit = defineEmits<{
  toggle: [id: string];
  choose: [id: string, opening?: boolean];
}>();
const query = ref("");
const genre = ref("");
const list = ref<HTMLElement>();
// Use only the existing edition and editorial data. This is a book picker,
// not a full-text query or a request to run a new extraction.
const books = editions
  .map(({ workId: id, title, genre }) => {
    const entries = entriesFor(id);
    const premise = entries.find((c) => c.origin?.premise)?.origin?.premise;
    const reward = openingRoutes[id]?.loop ?? playbooks[id]?.reward;
    return {
      id,
      title,
      genre,
      premise,
      reward,
      mapped: !!playbooks[id]?.path,
      index: [title, genre, premise, reward, playbooks[id]?.reward]
        .join(" ")
        .toLowerCase()
    };
  })
  .sort((a, b) => Number(b.mapped) - Number(a.mapped));
const genres = computed(() => [
  { value: "", label: t("genres") },
  ...[...new Set(books.map((b) => b.genre))].map((value) => ({
    value,
    label: value
  }))
]);
const existing = computed(() => books.find((b) => b.id === props.current));
const matches = computed(() => {
  const words = query.value.toLowerCase().trim().split(/\s+/u);
  return books.filter(
    (b) =>
      (!genre.value || b.genre === genre.value) &&
      words.every((word) => b.index.includes(word))
  );
});
watch([query, genre], () => {
  if (list.value) list.value.scrollTop = 0;
});
function reset() {
  query.value = genre.value = "";
}
</script>
<template>
  <section class="sf-start">
    <div class="sf-welcome">
      <h3>{{ t("start") }}</h3>
      <small>{{ t("quickGuide") }}</small>
      <button
        v-if="existing"
        class="new sf-continue"
        :disabled="locked"
        @click="emit('choose', existing.id, opening)"
      >
        {{ t("resumeBook", { title: existing.title }) }}
      </button>
    </div>
    <div class="sf-find">
      <input
        type="search"
        name="start-search"
        :aria-label="t('bookSearch')"
        :placeholder="t('bookSearch')"
        v-model="query"
      />
      <PopupSelect
        v-model="genre"
        :options="genres"
        :accessible-label="t('genres')"
      />
      <small role="status">{{ t("bookCount", { n: matches.length }) }}</small>
    </div>
    <div ref="list" class="sf-cards transient-scrollbar">
      <article
        v-for="book in matches"
        :key="book.id"
        class="sf-book"
        :class="{ picked: selectedBooks.includes(book.id) }"
      >
        <button
          class="sf-title"
          :disabled="locked"
          :aria-label="t('openLabel', { title: book.title })"
          @click="emit('choose', book.id, true)"
        >
          <strong>{{ book.title }}</strong
          ><AppIcon name="chevron" :size="17" />
        </button>
        <span class="sf-tags"
          ><b v-if="counts['opening:' + book.id]">{{
            lineT("savedCount", { n: counts["opening:" + book.id]! })
          }}</b>
          <b>{{ book.genre }}</b
          ><span>{{ book.premise }}</span></span
        >
        <small v-if="book.reward">{{ book.reward }}</small>
        <div class="choices sf-actions">
          <button
            :class="selectedBooks.includes(book.id) ? 'new' : 'primary'"
            :aria-label="t('quickLabel', { title: book.title })"
            :aria-pressed="selectedBooks.includes(book.id)"
            :disabled="
              locked ||
              unavailable.includes(book.id) ||
              (full && !existingBooks.includes(book.id))
            "
            @click="emit('toggle', book.id)"
          >
            {{ t(selectedBooks.includes(book.id) ? "quickDrop" : "quickAdd") }}
          </button>
          <button
            class="new"
            :disabled="locked"
            @click="emit('choose', book.id, true)"
          >
            {{ t("openBook") }}
          </button>
          <button
            :aria-label="t('pickBook', { title: book.title })"
            :disabled="locked"
            @click="emit('choose', book.id)"
          >
            {{ t("fullBook")
            }}<small v-if="counts[book.id]">
              · {{ lineT("savedCount", { n: counts[book.id]! }) }}</small
            >
          </button>
        </div>
      </article>
      <div v-if="!matches.length" class="sf-empty">
        <p>{{ t("bookEmpty") }}</p>
        <button class="new" @click="reset">{{ t("reset") }}</button>
      </div>
    </div>
  </section>
</template>
<style scoped>
.incubator .sf-start {
  display: flex;
  flex-direction: column;
  flex: 1;
  gap: 14px;
  min-height: 0;
  overflow: auto;
  padding: 20px 22px 0;
  & .sf-welcome {
    display: grid;
    gap: 4px;
    justify-items: start;
  }
  & h3 {
    font-size: 1.36rem;
  }
  & .sf-continue {
    margin-top: 4px;
    color: var(--accent);
    max-width: 100%;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  & .sf-find,
  & .sf-tags,
  & .sf-title {
    display: flex;
    gap: 10px;
    align-items: center;
    min-width: 0;
  }
  & .sf-find {
    flex-wrap: wrap;
  }
  & .sf-find input {
    flex: 1 1 180px;
    min-width: 0;
  }
  & .sf-find .popup-select {
    width: 10em;
  }
  & .sf-cards {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
    align-content: start;
    min-height: 150px;
    overflow-y: auto;
    padding: 2px 4px 14px 2px;
    overscroll-behavior: contain;
  }
  & .sf-empty {
    grid-column: 1/-1;
  }
  & .sf-book {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: start;
    gap: 8px;
    border: 1px solid var(--theme-line);
    border-radius: 12px;
    padding: 14px 16px;
    line-height: 1.45;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  & .sf-book:is(:hover, :focus-within) {
    border-color: var(--accent);
  }
  & .sf-actions {
    align-self: end;
    margin-top: 4px;
  }
  & button.sf-title {
    padding: 0;
    border: 0;
    background: transparent;
    text-align: start;
    white-space: normal;
    overflow-wrap: anywhere;
    justify-content: space-between;
    font-size: 1.05rem;
  }
  & .sf-title svg {
    flex: none;
    color: var(--text-secondary);
  }
  & .sf-tags {
    flex-wrap: wrap;
    gap: 6px 10px;
    font-size: 0.88rem;
  }
  & .sf-tags b {
    color: var(--accent);
    background: var(--accent-soft);
    padding: 2px 7px;
    border-radius: 6px;
  }
  @media (max-width: 720px) {
    padding: 12px 12px 0;
    gap: 9px;
    & .sf-cards {
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
    }
    & .sf-book {
      padding: 11px 12px;
      gap: 5px;
    }
  }
}
</style>

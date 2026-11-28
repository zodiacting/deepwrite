<script setup lang="ts">
import type { FanqieLibraryBook } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../../i18n";

defineProps<{
  books: readonly FanqieLibraryBook[];
  rootDir: string;
}>();
const emit = defineEmits<{
  open: [book: FanqieLibraryBook];
  remove: [book: FanqieLibraryBook];
  openRoot: [];
}>();

const t = createScopedTranslator("extras.fanqieDownload");

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale.value, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}
</script>

<template>
  <section class="fanqie-card">
    <div class="fanqie-card-head fanqie-library-head">
      <div>
        <h2>{{ t("libraryTitle") }}</h2>
        <p class="fanqie-muted">{{ rootDir }}</p>
      </div>
      <button class="fanqie-secondary" type="button" @click="emit('openRoot')">
        {{ t("openRoot") }}
      </button>
    </div>

    <p v-if="books.length === 0" class="fanqie-muted">
      {{ t("libraryEmpty") }}
    </p>
    <ul v-else class="fanqie-library">
      <li v-for="book in books" :key="book.bookId" class="fanqie-library-item">
        <div>
          <h3>{{ book.title }}</h3>
          <p class="fanqie-meta">
            {{ book.author || t("unknownAuthor") }} ·
            {{
              t("downloadedCount", {
                done: book.downloadedCount,
                total: book.chapterCount
              })
            }}
            · {{ t("words", { count: book.wordCount }) }}
          </p>
          <p class="fanqie-muted">
            {{ t("updatedAt", { time: formatTime(book.updatedAt) }) }}
          </p>
        </div>
        <div class="fanqie-library-actions">
          <button
            class="fanqie-secondary"
            type="button"
            @click="emit('open', book)"
          >
            {{ t("openFolder") }}
          </button>
          <button
            class="fanqie-danger"
            type="button"
            @click="emit('remove', book)"
          >
            {{ t("delete") }}
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

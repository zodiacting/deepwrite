<script setup lang="ts">
import { computed, ref } from "vue";
import type { FanqieBook } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";

const props = defineProps<{
  book: FanqieBook;
  selected: ReadonlySet<string>;
  starting: boolean;
  running: boolean;
}>();
const emit = defineEmits<{
  "update:selected": [value: ReadonlySet<string>];
  start: [];
  back: [];
}>();

const t = createScopedTranslator("extras.fanqieDownload");
const expandedVolume = ref(0);

const chapters = computed(() =>
  props.book.volumes.flatMap((volume) => volume.chapters)
);
const selectedCount = computed(
  () =>
    chapters.value.filter((chapter) => props.selected.has(chapter.itemId))
      .length
);

function volumeState(volumeIndex: number): {
  all: boolean;
  some: boolean;
  count: number;
} {
  const list = props.book.volumes[volumeIndex]?.chapters ?? [];
  const count = list.filter((chapter) =>
    props.selected.has(chapter.itemId)
  ).length;
  return {
    all: count === list.length && list.length > 0,
    some: count > 0 && count < list.length,
    count
  };
}

function toggleVolume(volumeIndex: number, checked: boolean): void {
  const next = new Set(props.selected);
  for (const chapter of props.book.volumes[volumeIndex]?.chapters ?? []) {
    if (checked) next.add(chapter.itemId);
    else next.delete(chapter.itemId);
  }
  emit("update:selected", next);
}

function toggleChapter(itemId: string, checked: boolean): void {
  const next = new Set(props.selected);
  if (checked) next.add(itemId);
  else next.delete(itemId);
  emit("update:selected", next);
}

function selectAll(): void {
  emit("update:selected", new Set(chapters.value.map((c) => c.itemId)));
}

function selectNone(): void {
  emit("update:selected", new Set());
}

function selectFirst(): void {
  emit(
    "update:selected",
    new Set(chapters.value.slice(0, 30).map((c) => c.itemId))
  );
}
</script>

<template>
  <section class="fanqie-card">
    <header class="fanqie-book-head">
      <img
        v-if="book.coverUrl"
        class="fanqie-cover large"
        :src="book.coverUrl"
        :alt="book.title"
        referrerpolicy="no-referrer"
      />
      <div class="fanqie-book-info">
        <button class="fanqie-link" type="button" @click="emit('back')">
          ← {{ t("backToSearch") }}
        </button>
        <h2>{{ book.title }}</h2>
        <p class="fanqie-meta">
          {{ book.author || t("unknownAuthor") }} ·
          {{ t("chapterCount", { count: book.chapterCount }) }}
        </p>
        <p class="fanqie-abstract">{{ book.abstract || t("noAbstract") }}</p>
      </div>
    </header>

    <div class="fanqie-toolbar">
      <button class="fanqie-chip" type="button" @click="selectAll">
        {{ t("selectAll") }}
      </button>
      <button class="fanqie-chip" type="button" @click="selectNone">
        {{ t("selectNone") }}
      </button>
      <button class="fanqie-chip" type="button" @click="selectFirst">
        {{ t("selectFirst") }}
      </button>
      <span class="fanqie-selected">
        {{
          t("selectedCount", {
            selected: selectedCount,
            total: chapters.length
          })
        }}
      </span>
      <button
        class="fanqie-primary"
        type="button"
        :disabled="starting || running || selectedCount === 0"
        @click="emit('start')"
      >
        {{ starting ? t("downloading") : t("download") }}
      </button>
    </div>
    <p class="fanqie-muted">{{ t("lockedHint") }}</p>

    <div class="fanqie-volumes">
      <div
        v-for="(volume, volumeIndex) in book.volumes"
        :key="`${volume.name}-${volumeIndex}`"
        class="fanqie-volume"
      >
        <div class="fanqie-volume-head">
          <button
            class="fanqie-volume-toggle"
            type="button"
            :aria-expanded="expandedVolume === volumeIndex"
            @click="
              expandedVolume = expandedVolume === volumeIndex ? -1 : volumeIndex
            "
          >
            <span>{{ expandedVolume === volumeIndex ? "▾" : "▸" }}</span>
            {{ volume.name }}
            <span class="fanqie-muted">
              {{ volumeState(volumeIndex).count }} /
              {{ volume.chapters.length }}
            </span>
          </button>
          <label class="fanqie-check">
            <input
              type="checkbox"
              :checked="volumeState(volumeIndex).all"
              :indeterminate="volumeState(volumeIndex).some"
              @change="
                toggleVolume(
                  volumeIndex,
                  ($event.target as HTMLInputElement).checked
                )
              "
            />
          </label>
        </div>
        <ul v-if="expandedVolume === volumeIndex" class="fanqie-chapters">
          <li v-for="chapter in volume.chapters" :key="chapter.itemId">
            <label class="fanqie-chapter">
              <input
                type="checkbox"
                :checked="selected.has(chapter.itemId)"
                @change="
                  toggleChapter(
                    chapter.itemId,
                    ($event.target as HTMLInputElement).checked
                  )
                "
              />
              <span class="fanqie-chapter-title">{{ chapter.title }}</span>
              <span v-if="chapter.locked" class="fanqie-badge">{{
                t("locked")
              }}</span>
            </label>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

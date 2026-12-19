<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { longChapterCardFileId } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { resolveLongWorkspaceApi } from "../types/longWorkspace";
import { uiMessage } from "../ui-feedback";
import { matchesFusionPreview } from "../utils/longFusionCards";
import {
  fusionCardLimit,
  fusionFocusLimit,
  type FusionSource
} from "../utils/longFusionTrial";
import LongFusionReading from "./LongFusionReading.vue";
import PopupSelect from "./PopupSelect.vue";

const t = createScopedTranslator("components.longWorkspaceModule");
const props = defineProps<{
  source: FusionSource;
  position: number;
  chapters: readonly { id: string; title: string }[];
  disabled: boolean;
}>();
const emit = defineEmits<{ remove: [] }>();
const search = ref("");
const pageSize = 50;
const choices = computed(() => {
  const keyword = search.value.trim().toLowerCase();
  const results = [];
  for (const [i, chapter] of props.chapters.entries()) {
    const label = `${i + 1} · ${chapter.title}`;
    if (keyword && !label.toLowerCase().includes(keyword)) continue;
    results.push({ value: chapter.id, label });
    if (results.length === pageSize) break;
  }
  return results;
});
function select(id: string) {
  const chapter = props.chapters.find((c) => c.id === id);
  if (!chapter || props.disabled || props.source.stale) return;
  props.source.card = { status: "reading", id, title: chapter.title };
}
watch(
  () => props.source.card,
  async (request, _, cleanup) => {
    if (request?.status !== "reading") return;
    const source = props.source;
    const { id, title, match } = request;
    const offset = match?.offset ?? 0;
    let active = true;
    cleanup(() => {
      active = false;
    });
    const fileId = longChapterCardFileId(id);
    try {
      const api = resolveLongWorkspaceApi();
      if (!api || !props.chapters.some((c) => c.id === id)) throw new Error();
      const page = await api.readDocument({
        bookId: source.bookId,
        fileId,
        offset,
        maxCharacters: fusionCardLimit
      });
      if (!active || source.card !== request) return;
      if (
        page.bookId !== source.bookId ||
        page.file.id !== fileId ||
        page.offset !== offset ||
        (match && !matchesFusionPreview(page.content, match)) ||
        !page.content.trim() ||
        [...page.content].length > fusionCardLimit
      )
        throw new Error();
      source.card = {
        status: "ready",
        id,
        title,
        updatedAt: page.file.updatedAt,
        excerpt: page.content.trim(),
        partial: offset > 0 || page.nextOffset !== null,
        ...(match && { matchedOffset: offset })
      };
    } catch {
      if (!active || source.card !== request) return;
      if (match) {
        if (request.previous) source.card = request.previous;
        else delete source.card;
        uiMessage.warning(t("fusionMatchChanged", { title: source.title }));
        return;
      }
      source.card = { status: "unavailable", id, title };
      uiMessage.warning(t("fusionReadError", { title: source.title }));
    }
  },
  { immediate: true, flush: "sync" }
);
</script>

<template>
  <article class="source">
    <header>
      <strong>{{ position }} · {{ source.title }}</strong>
      <button
        type="button"
        :disabled="disabled"
        :aria-label="t('fusionRemoveBook', { title: source.title })"
        @click="emit('remove')"
      >
        {{ t("fusionRemove") }}
      </button>
    </header>
    <p v-if="source.stale">{{ t("fusionStale") }}</p>
    <template v-else>
      <input
        type="text"
        v-model="source.focus"
        :disabled="disabled"
        :maxlength="fusionFocusLimit"
        :aria-label="t('fusionFocus', { title: source.title })"
        :placeholder="t('fusionFocusHint')"
      />
      <div class="actions">
        <label
          ><input
            v-model="source.locked"
            type="checkbox"
            :disabled="disabled || (!source.focus.trim() && !source.locked)"
          />{{ t("fusionLock") }}</label
        >
        <button
          v-if="source.card"
          type="button"
          :disabled="disabled"
          @click="delete source.card"
        >
          {{ t("fusionDropCard") }}
        </button>
      </div>
      <template v-if="chapters.length">
        <input
          v-if="chapters.length > pageSize"
          type="search"
          v-model="search"
          :disabled="disabled"
          :aria-label="t('fusionFindCard', { count: pageSize })"
          :placeholder="t('fusionFindCard', { count: pageSize })"
        />
        <PopupSelect
          :model-value="source.card?.id ?? ''"
          :options="choices"
          :accessible-label="t('fusionCardFor', { title: source.title })"
          :disabled="disabled || !choices.length"
          :placeholder="choices.length ? t('fusionCard') : t('fusionNoMatch')"
          @update:model-value="select(String($event))"
        />
      </template>
      <template v-if="source.card">
        <p v-if="source.card.status === 'reading'" role="status">
          {{ t("fusionReading") }}
        </p>
        <button
          v-else-if="source.card.status === 'unavailable'"
          type="button"
          :disabled="disabled"
          @click="select(source.card.id)"
        >
          {{ t("fusionRetry", { title: source.card.title }) }}
        </button>
        <div
          v-else-if="source.card.status === 'ready'"
          class="excerpt"
          tabindex="0"
        >
          <strong>{{
            t(source.card.partial ? "fusionPartial" : "fusionPreview", {
              title: source.card.title
            })
          }}</strong
          >{{ source.card.excerpt }}
        </div>
        <LongFusionReading
          v-if="source.card.status === 'ready'"
          :key="source.card.id"
          :source="source"
          :disabled="disabled"
        />
      </template>
    </template>
  </article>
</template>
<style scoped>
.source {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 7px;
  padding: 10px 12px;
  border-radius: 8px;
  background: var(--surface-muted);
  border: 1px solid var(--theme-line-soft);
  overflow-wrap: anywhere;
}
header,
.actions,
label {
  display: flex;
  align-items: center;
  gap: 6px;
}
header,
.actions {
  justify-content: space-between;
  flex-wrap: wrap;
}
.actions,
.excerpt {
  font-size: 0.82rem;
}
input:not([type="checkbox"]) {
  min-width: 0;
  font: inherit;
  color: inherit;
  background: var(--surface-main);
  border: 1px solid var(--theme-line);
  border-radius: 6px;
  padding: 7px 9px;
}
input::placeholder {
  color: var(--text-secondary);
}
input[type="checkbox"] {
  accent-color: var(--accent);
  margin: 0;
}
button {
  cursor: pointer;
  color: var(--text-secondary);
  background: transparent;
  border: 0;
  font: inherit;
  padding: 0;
  text-align: left;
}
button:hover:not(:disabled) {
  color: var(--text-primary);
  text-decoration: underline;
}
.excerpt {
  max-height: 8em;
  overflow: auto;
  white-space: pre-wrap;
  color: var(--text-secondary);
}
.excerpt strong {
  display: block;
  color: var(--text-primary);
}
p {
  margin: 0;
}
</style>

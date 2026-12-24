<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import type {
  Book,
  BookPlotStructureMutation
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import { uiMessage } from "../../ui-feedback";

const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{
  bookId: string;
  currentDocumentId?: string;
  compact?: boolean;
}>();
const emit = defineEmits<{
  open: [documentId: string];
  changed: [];
}>();
const book = ref<Book | null>(null);
const newTitle = ref("");
const renameId = ref<string | null>(null);
const renameTitle = ref("");
const deleteId = ref<string | null>(null);
const busy = ref(false);
const draggedId = ref<string | null>(null);
const items = computed(() =>
  book.value?.plotStructure.format === "list"
    ? book.value.plotStructure.items
    : []
);
async function refresh() {
  const snapshot = await window.maomaoxiezuo?.catalog.snapshot();
  book.value = snapshot?.books.find(({ id }) => id === props.bookId) ?? null;
}
async function mutate(mutation: BookPlotStructureMutation): Promise<boolean> {
  const current = book.value;
  const api = window.maomaoxiezuo?.catalog;
  if (!current || !api || busy.value) return false;
  busy.value = true;
  try {
    book.value = await api.mutateBookPlotStructure({
      bookId: current.id,
      baseProjectRevision: current.projectRevision ?? 0,
      mutation
    });
    emit("changed");
    return true;
  } catch (error) {
    uiMessage.error(error instanceof Error ? error.message : t("saveFailed"));
    return false;
  } finally {
    busy.value = false;
  }
}
async function add() {
  const title = newTitle.value.trim();
  if (!title) return;
  if (await mutate({ type: "createItem", title })) newTitle.value = "";
}
async function rename() {
  const itemId = renameId.value;
  const title = renameTitle.value.trim();
  if (!itemId || !title) return;
  if (await mutate({ type: "updateItem", itemId, title }))
    renameId.value = null;
}
async function deleteItem(itemId: string) {
  if (await mutate({ type: "deleteItem", itemId })) deleteId.value = null;
}
function dropOn(anchorId: string) {
  const sourceId = draggedId.value;
  draggedId.value = null;
  if (!sourceId || sourceId === anchorId) return;
  void mutate({
    type: "reorderItem",
    itemId: sourceId,
    anchorId,
    position: "before"
  });
}
onMounted(() => void refresh());
watch(
  () => props.bookId,
  () => void refresh()
);
</script>

<template>
  <section
    v-if="book && (!compact || book.plotStructure.format === 'text')"
    class="fusion-plot-card-list"
    :aria-label="t('plotCards')"
  >
    <header>
      <strong>{{ t("plotCards") }}</strong
      ><span>{{ items.length }}</span>
    </header>
    <p
      v-if="book.plotStructure.format === 'text'"
      class="fusion-card-upgrade-hint"
    >
      {{ t("upgradeHint") }}
    </p>
    <button
      v-if="book.plotStructure.format === 'text'"
      class="fusion-card-action"
      type="button"
      :disabled="busy"
      @click="mutate({ type: 'upgradeToList' })"
    >
      {{ t("upgradeList") }}
    </button>
    <template v-else-if="!compact">
      <div class="fusion-create-plot-card">
        <input
          v-model="newTitle"
          :placeholder="t('cardTitle')"
          @keydown.enter.prevent="add"
        /><button
          type="button"
          :disabled="busy || !newTitle.trim()"
          @click="add"
        >
          {{ t("createPlotCard") }}
        </button>
      </div>
      <ol class="fusion-plot-card-items">
        <li
          v-for="item in items"
          :key="item.id"
          draggable="true"
          :class="{ 'is-current': currentDocumentId?.endsWith(item.id) }"
          @dragstart="draggedId = item.id"
          @dragover.prevent
          @drop="dropOn(item.id)"
        >
          <button
            class="fusion-plot-card-open"
            type="button"
            @click="emit('open', item.id)"
          >
            {{ item.title }}
          </button>
          <button
            type="button"
            :aria-label="t('renamePlotCard')"
            @click="
              renameId = item.id;
              renameTitle = item.title;
            "
          >
            ✎
          </button>
          <button
            type="button"
            :aria-label="
              deleteId === item.id ? t('confirmDelete') : t('deletePlotCard')
            "
            @click="
              deleteId === item.id ? deleteItem(item.id) : (deleteId = item.id)
            "
          >
            {{ deleteId === item.id ? t("confirmDelete") : "×" }}
          </button>
        </li>
      </ol>
      <div v-if="renameId" class="fusion-rename-row">
        <input
          v-model="renameTitle"
          :aria-label="t('renamePlotCard')"
          @keydown.enter.prevent="rename"
        /><button
          type="button"
          :disabled="busy || !renameTitle.trim()"
          @click="rename"
        >
          {{ t("save") }}</button
        ><button type="button" @click="renameId = null">
          {{ t("cancel") }}
        </button>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import type {
  StoryBlockCreateManualBlockInput,
  StoryBlockLibraryApi,
  StoryBlockPack
} from "@maomaoxiezuo/contracts/renderer";
import PopupSelect from "../../components/PopupSelect.vue";
import { uiMessage } from "../../ui-feedback";
import StoryBlockModal from "./StoryBlockModal.vue";
import { paragraphs, readList, t } from "./storyBlockPresentation";

const props = defineProps<{
  api: StoryBlockLibraryApi;
  pack: StoryBlockPack;
  busy: boolean;
}>();
const emit = defineEmits<{
  close: [];
  create: [
    Omit<StoryBlockCreateManualBlockInput, "packId" | "expectedRevision">
  ];
}>();
const title = ref("");
const summary = ref("");
const tags = ref("");
const mode = ref("chapters");
const chapters = computed(() =>
  [...props.pack.chapters]
    .filter((chapter) => chapter.codePointLength > 0)
    .sort((a, b) => a.order - b.order)
);
const start = ref(chapters.value[0]?.chapterId ?? "");
const end = ref(start.value);
const from = ref(0);
const to = ref(0);
const values = shallowRef<ReturnType<typeof paragraphs>>([]);
const loading = ref(false);
const options = computed(() =>
  chapters.value.map(({ chapterId, order, title }) => ({
    value: chapterId,
    label: t("chapterOption", { order, title })
  }))
);
const startIndex = computed(() =>
  chapters.value.findIndex((chapter) => chapter.chapterId === start.value)
);
const endOptions = computed(() =>
  options.value.slice(Math.max(0, startIndex.value), startIndex.value + 1000)
);
const paragraphOptions = computed(() =>
  values.value.map(({ text }, value) => ({
    value,
    label: t("paragraphOption", {
      count: value + 1,
      text: Array.from(text.trim()).slice(0, 60).join("")
    })
  }))
);
watch(
  [start, mode],
  async ([chapterId, kind], _, onCleanup) => {
    let current = true;
    onCleanup(() => {
      current = false;
    });
    values.value = [];
    from.value = to.value = 0;
    loading.value = false;
    if (!endOptions.value.some(({ value }) => value === end.value))
      end.value = chapterId;
    if (!chapterId || kind !== "segment") return;
    loading.value = true;
    try {
      const result = await props.api.readPackChapter({
        packId: props.pack.packId,
        chapterId
      });
      if (!current) return;
      if (
        result.packId !== props.pack.packId ||
        result.packRevision !== props.pack.revision ||
        result.chapter.chapterId !== chapterId
      )
        throw new Error("Story block chapter mismatch");
      values.value = paragraphs(result.text);
    } catch {
      if (current) uiMessage.error(t("readFailed"));
    } finally {
      if (current) loading.value = false;
    }
  },
  { immediate: true }
);
const selection = computed<
  StoryBlockCreateManualBlockInput["selection"] | undefined
>(() => {
  if (mode.value === "segment") {
    const first = values.value[from.value];
    const last = values.value[to.value];
    if (!first || !last || from.value > to.value) return;
    if (
      !values.value
        .slice(from.value, to.value + 1)
        .some((part) => part.text.trim())
    )
      return;
    return {
      mode: "segment",
      chapterId: start.value,
      startCodePoint: first.start,
      endCodePoint: last.end
    };
  }
  const last = chapters.value.findIndex(
    (chapter) => chapter.chapterId === end.value
  );
  if (startIndex.value < 0 || last < startIndex.value) return;
  return {
    mode: "chapters",
    chapterIds: chapters.value
      .slice(startIndex.value, last + 1)
      .map((chapter) => chapter.chapterId)
  };
});
function create() {
  if (!selection.value || !title.value.trim() || !summary.value.trim()) return;
  emit("create", {
    selection: selection.value,
    title: title.value,
    summary: summary.value,
    meta: { tags: readList(tags.value) }
  });
}
</script>

<template>
  <StoryBlockModal :title="t('create')" :busy="busy" @close="emit('close')">
    <form class="sb-form" @submit.prevent="create">
      <label
        >{{ t("blockTitle") }}<input v-model="title" required maxlength="300"
      /></label>
      <label
        >{{ t("summary")
        }}<textarea v-model="summary" required maxlength="4000" />
      </label>
      <label
        >{{ t("tags") }}<input v-model="tags" :placeholder="t('listHint')"
      /></label>
      <PopupSelect
        v-model="mode"
        :accessible-label="t('coverage')"
        :menu-z-index="3100"
        :options="[
          { value: 'chapters', label: t('fullChapter') },
          { value: 'segment', label: t('selectParagraphs') }
        ]"
      />
      <PopupSelect
        :model-value="start"
        :options="options"
        :accessible-label="t('startChapter')"
        :placeholder="t('startChapter')"
        :menu-z-index="3100"
        @update:model-value="start = String($event)"
      />
      <PopupSelect
        v-if="mode === 'chapters'"
        :model-value="end"
        :options="endOptions"
        :accessible-label="t('endChapter')"
        :placeholder="t('endChapter')"
        :menu-z-index="3100"
        @update:model-value="end = String($event)"
      />
      <template v-else>
        <p v-if="loading">{{ t("loading") }}</p>
        <PopupSelect
          :model-value="from"
          :options="paragraphOptions"
          :accessible-label="t('startParagraph')"
          :menu-z-index="3100"
          @update:model-value="
            from = Number($event);
            to = Math.max(from, to);
          "
        />
        <PopupSelect
          :model-value="to"
          :options="paragraphOptions.slice(from)"
          :accessible-label="t('endParagraph')"
          :menu-z-index="3100"
          @update:model-value="to = Number($event)"
        />
        <div v-if="values.length" class="sb-prose sb-manual-preview">
          {{
            values
              .slice(from, to + 1)
              .map((part) => part.text)
              .join("")
          }}
        </div>
      </template>
      <div class="sb-actions">
        <button type="button" :disabled="busy" @click="emit('close')">
          {{ t("cancel") }}
        </button>
        <button
          class="sb-primary"
          type="submit"
          :disabled="busy || !selection || !title.trim() || !summary.trim()"
        >
          {{ t("create") }}
        </button>
      </div>
    </form>
  </StoryBlockModal>
</template>

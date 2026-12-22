<script setup lang="ts">
import { computed, ref } from "vue";
import type { StoryBlockPackSummary } from "@maomaoxiezuo/contracts/renderer";
import { t } from "./storyBlockPresentation";

const props = defineProps<{
  packs: StoryBlockPackSummary[];
  selected: string;
  disabled: boolean;
}>();
const emit = defineEmits<{
  select: [packId: string];
  decompose: [];
  import: [];
  refresh: [];
}>();
const query = ref("");
const filtered = computed(() => {
  const needle = query.value.trim().toLocaleLowerCase();
  return props.packs.filter((pack) =>
    [pack.title, pack.author, pack.genre, ...pack.tags].some((value) =>
      value?.toLocaleLowerCase().includes(needle)
    )
  );
});
</script>

<template>
  <aside class="sb-column sb-pack-list" :aria-label="t('packs')">
    <div class="sb-heading">
      <h2>{{ t("packs") }}</h2>
      <button :disabled="disabled" @click="emit('refresh')">
        {{ t("refresh") }}
      </button>
    </div>
    <div class="sb-actions">
      <button class="sb-primary" @click="emit('decompose')">
        {{ t("decompose") }}
      </button>
      <button :disabled="disabled" @click="emit('import')">
        {{ t("import") }}
      </button>
    </div>
    <input
      v-model="query"
      type="search"
      :aria-label="t('searchPacks')"
      :placeholder="t('searchPacks')"
    />
    <slot />
    <button
      v-for="pack in filtered"
      :key="pack.packId"
      class="sb-pack"
      :aria-pressed="pack.packId === selected"
      :disabled="disabled"
      @click="emit('select', pack.packId)"
    >
      <strong>{{ pack.title }}</strong>
      <span v-if="pack.author || pack.genre">{{
        [pack.author, pack.genre].filter(Boolean).join(" · ")
      }}</span>
      <small>{{
        t(pack.decompositionJobId ? "decomposition" : pack.sourceKind)
      }}</small>
      <small>{{
        t("packCount", {
          blocks: pack.blockCount,
          chapters: pack.chapterCount,
          chars: pack.totalChars.toLocaleString()
        })
      }}</small>
    </button>
    <p v-if="!filtered.length" class="sb-muted">{{ t("noPacks") }}</p>
  </aside>
</template>

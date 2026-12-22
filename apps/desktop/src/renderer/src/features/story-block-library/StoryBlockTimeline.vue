<script setup lang="ts">
import type { StoryBlock } from "@maomaoxiezuo/contracts/renderer";
import PopupSelect from "../../components/PopupSelect.vue";
import { scopeLabel, t } from "./storyBlockPresentation";

defineProps<{
  blocks: StoryBlock[];
  total: number;
  blockId: string;
  selectedIds: string[];
  disabled: boolean;
  tags: string[];
  characters: string[];
}>();
const query = defineModel<string>("query", { required: true });
const tag = defineModel<string>("tag", { required: true });
const character = defineModel<string>("character", { required: true });
const emit = defineEmits<{
  inspect: [id: string];
  toggle: [id: string, checked: boolean];
  move: [id: string, direction: number];
  remove: [block: StoryBlock];
  merge: [];
  create: [];
}>();
</script>

<template>
  <section class="sb-column sb-timeline" :aria-label="t('timeline')">
    <div class="sb-heading">
      <h2>{{ t("timeline") }}</h2>
      <button class="sb-primary" :disabled="disabled" @click="emit('create')">
        {{ t("create") }}
      </button>
    </div>
    <div class="sb-actions">
      <button
        :disabled="
          disabled || selectedIds.length < 2 || selectedIds.length > 1000
        "
        @click="emit('merge')"
      >
        {{ t("merge", { count: selectedIds.length }) }}
      </button>
    </div>
    <input
      v-model="query"
      type="search"
      :aria-label="t('searchBlocks')"
      :placeholder="t('searchBlocks')"
    />
    <div class="sb-actions">
      <PopupSelect
        :model-value="tag"
        :accessible-label="t('tags')"
        :options="[
          { value: '', label: t('allTags') },
          ...tags.map((value) => ({ value, label: value }))
        ]"
        @update:model-value="tag = String($event)"
      />
      <PopupSelect
        :model-value="character"
        :accessible-label="t('characters')"
        :options="[
          { value: '', label: t('allCharacters') },
          ...characters.map((value) => ({ value, label: value }))
        ]"
        @update:model-value="character = String($event)"
      />
    </div>
    <article
      v-for="block in blocks"
      :key="block.blockId"
      class="sb-card"
      :class="{ 'is-selected': block.blockId === blockId }"
    >
      <div class="sb-actions">
        <input
          type="checkbox"
          :aria-label="t('selectBlock', { title: block.title })"
          :checked="selectedIds.includes(block.blockId)"
          @change="
            emit(
              'toggle',
              block.blockId,
              ($event.target as HTMLInputElement).checked
            )
          "
        />
        <button
          class="sb-card-title"
          :aria-pressed="block.blockId === blockId"
          @click="emit('inspect', block.blockId)"
        >
          {{ block.title }}
        </button>
      </div>
      <small
        >{{ block.chapterLabel }} ·
        {{ t("chars", { count: block.charCount.toLocaleString() }) }}</small
      >
      <div class="sb-chips">
        <span>{{ scopeLabel(block.scopeKind) }}</span>
        <span
          v-for="(chip, index) in [
            ...block.meta.characters,
            ...block.meta.tags
          ]"
          :key="index"
          >{{ chip }}</span
        >
      </div>
      <p>{{ block.summary }}</p>
      <p v-if="block.meta.turnSummary">
        <strong>{{ t("turnSummary") }}</strong> {{ block.meta.turnSummary }}
      </p>
      <p v-if="block.meta.conflict">
        <strong>{{ t("conflict") }}</strong> {{ block.meta.conflict }}
      </p>
      <p v-if="block.meta.hookOrPayoff">
        <strong>{{ t("payoff") }}</strong> {{ block.meta.hookOrPayoff }}
      </p>
      <div class="sb-actions">
        <button
          :disabled="disabled || block.order === 1"
          @click="emit('move', block.blockId, -1)"
        >
          {{ t("up") }}
        </button>
        <button
          :disabled="disabled || block.order === total"
          @click="emit('move', block.blockId, 1)"
        >
          {{ t("down") }}
        </button>
        <button :disabled="disabled" @click="emit('remove', block)">
          {{ t("delete") }}
        </button>
      </div>
    </article>
    <p v-if="!blocks.length" class="sb-muted">
      {{ t(total ? "noMatches" : "noBlocks") }}
    </p>
  </section>
</template>

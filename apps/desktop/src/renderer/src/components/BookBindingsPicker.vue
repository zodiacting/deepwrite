<script setup lang="ts">
import type { BookBindingsPickerItem } from "./bookBindingsTypes";

defineProps<{
  items: readonly BookBindingsPickerItem[];
  selected: ReadonlySet<string>;
  loading?: boolean;
  emptyText: string;
}>();
const emit = defineEmits<{ toggle: [id: string] }>();
</script>

<template>
  <div class="book-bindings-picker" role="group">
    <p v-if="!items.length" class="book-bindings-empty">{{ emptyText }}</p>
    <label
      v-for="item in items"
      :key="item.id"
      class="book-bindings-option"
      :class="{
        'is-selected': selected.has(item.id),
        'is-missing': item.missing
      }"
      :title="item.title"
    >
      <input
        type="checkbox"
        :checked="selected.has(item.id)"
        :disabled="loading"
        @change="emit('toggle', item.id)"
      />
      <span class="book-bindings-option-copy">
        <span class="book-bindings-option-title">{{ item.title }}</span>
        <small v-if="item.meta">{{ item.meta }}</small>
      </span>
      <span v-if="item.tag" class="book-bindings-option-tag">{{
        item.tag
      }}</span>
    </label>
  </div>
</template>

<script setup lang="ts">
import { lineT as t } from "../i18n/fusionLineup";
import type { ReturnLink } from "../utils/fusionRecall";
defineProps<{
  link: ReturnLink;
  action?: string | undefined;
  locked: boolean;
}>();
defineEmits<{ edit: [] }>();
</script>
<template>
  <section class="lu-next-beat lu-return">
    <b>{{
      link.at
        ? t("returnPair", { a: link.from, b: link.at.n })
        : t("returnMissing", { n: link.from })
    }}</b>
    <div>
      <strong>{{ t("ch", { n: link.from }) }}</strong>
      {{ link.at?.before ?? action }}
    </div>
    <div v-if="link.at">
      <strong>{{ t("ch", { n: link.at.n }) }}</strong> {{ link.at.after }}
    </div>
    <small>{{ t(link.at ? "returnCheck" : "returnHelp") }}</small>
    <div class="choices">
      <button type="button" :disabled="locked" @click="$emit('edit')">
        {{ t("returnEdit") }}
      </button>
    </div>
  </section>
</template>
<style scoped>
.lu-return {
  overflow-wrap: anywhere;
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 5px;
  background: var(--surface-raised);
}
.lu-return strong {
  margin-inline-end: 6px;
  font-size: 0.9em;
  color: var(--accent);
  white-space: nowrap;
}
</style>

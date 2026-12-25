<script setup lang="ts">
import { watch } from "vue";
import { useConversationDisclosure } from "../composables/conversationDisclosureState";

const props = defineProps<{ detailId: string; open?: boolean }>();
const open = useConversationDisclosure(() => props.detailId);
watch(
  () => props.open,
  (value) => {
    if (value) open.value = true;
  },
  { immediate: true }
);

function handleToggle(event: Event): void {
  const details = event.currentTarget;
  if (details instanceof HTMLDetailsElement) open.value = details.open;
}
</script>

<template>
  <details :open="open" @toggle="handleToggle">
    <summary><slot name="summary" /></summary>
    <slot v-if="open" />
  </details>
</template>

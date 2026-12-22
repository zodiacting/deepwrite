<script setup lang="ts">
import "./story-block-library.css";
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from "vue";
defineProps<{ title: string; busy: boolean }>();
const emit = defineEmits<{ close: [] }>();
const titleId = useId();
const dialog = ref<HTMLElement>();
let previous: HTMLElement | null = null;
onMounted(() => {
  previous = document.activeElement as HTMLElement | null;
  dialog.value?.focus();
});
onBeforeUnmount(() => void nextTick(() => previous?.focus()));
function keepFocus(event: KeyboardEvent) {
  const items = [
    ...(dialog.value?.querySelectorAll<HTMLElement>(
      "button:enabled, input:enabled, textarea:enabled, [tabindex='0']"
    ) ?? [])
  ].filter((element) => element.getClientRects().length > 0);
  const first = items[0];
  const last = items.at(-1);
  if (
    !first ||
    event.target === dialog.value ||
    event.target === (event.shiftKey ? first : last)
  ) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  }
}
</script>

<template>
  <Teleport to="body">
    <div class="sb-modal-backdrop" @mousedown.self="!busy && emit('close')">
      <section
        ref="dialog"
        class="sb-modal"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
        @keydown.esc.stop.prevent="!busy && emit('close')"
        @keydown.tab="keepFocus"
      >
        <div class="sb-heading">
          <h2 :id="titleId">{{ title }}</h2>
        </div>
        <slot />
      </section>
    </div>
  </Teleport>
</template>

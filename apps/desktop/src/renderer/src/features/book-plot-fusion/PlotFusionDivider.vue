<script setup lang="ts">
import { onBeforeUnmount } from "vue";
import { createPanePointerCapture } from "../../utils/panePointerCapture";
const props = defineProps<{
  label: string;
  controls: string;
  width: number;
  min: number;
  max: number;
}>();
const emit = defineEmits<{ resize: [width: number] }>();
let gesture: { id: number; start: number; width: number } | null = null;
const capture = createPanePointerCapture(stop);
function start(event: PointerEvent) {
  if (event.button !== 0) return;
  event.preventDefault();
  capture.start(event);
  gesture = { id: event.pointerId, start: event.clientX, width: props.width };
}
function resize(width: number) {
  emit(
    "resize",
    Math.min(Math.floor(props.max), Math.max(Math.ceil(props.min), width))
  );
}
function move(event: PointerEvent) {
  if (gesture?.id === event.pointerId)
    resize(gesture.width + gesture.start - event.clientX);
}
function stop() {
  gesture = null;
  capture.release();
}
function key(event: KeyboardEvent) {
  if (!["ArrowLeft", "ArrowRight"].includes(event.key)) return;
  event.preventDefault();
  resize(props.width + (event.key === "ArrowLeft" ? 12 : -12));
}
onBeforeUnmount(stop);
</script>
<template>
  <div
    class="fusion-panel-resizer"
    role="separator"
    aria-orientation="vertical"
    :aria-label="label"
    :aria-controls="controls"
    :aria-valuemin="Math.round(min)"
    :aria-valuemax="Math.round(max)"
    :aria-valuenow="Math.round(width)"
    tabindex="0"
    @pointerdown="start"
    @pointermove="move"
    @pointerup="stop"
    @pointercancel="stop"
    @keydown="key"
  />
</template>

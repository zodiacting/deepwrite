<script setup lang="ts">
import { computed } from "vue";
import { createScopedTranslator } from "../i18n";
import {
  WEBNOVEL_POLISH_ACTIONS,
  type WebnovelPolishAction
} from "../utils/webnovelPolishActionIds";
import PopupSelect from "./PopupSelect.vue";
const t = createScopedTranslator("extras.webnovelPolish");
const props = defineProps<{
  screenplay?: boolean;
  disabled?: boolean;
  busy?: boolean;
  readonly?: boolean;
}>();
const emit = defineEmits<{
  capture: [];
  action: [action: WebnovelPolishAction];
}>();
const disabled = computed(() => props.disabled || props.busy || props.readonly);
const label = computed(() => t(props.screenplay ? "screenplayMenu" : "menu"));
const options = computed(() =>
  WEBNOVEL_POLISH_ACTIONS.map((value) => ({
    value,
    label: t(
      props.screenplay && value === "rewrite_ending_hook"
        ? "episodeEnding"
        : value
    ),
    description: t(`${value}Help`)
  }))
);
function capture() {
  if (!disabled.value) emit("capture");
}
function keyboard(event: KeyboardEvent) {
  if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) capture();
}
function select(value: unknown) {
  if (
    !disabled.value &&
    WEBNOVEL_POLISH_ACTIONS.includes(value as WebnovelPolishAction)
  )
    emit("action", value as WebnovelPolishAction);
}
</script>
<template>
  <!-- Capture before the trigger steals focus. PopupSelect supplies the themed
       Teleport, viewport positioning, outside dismissal and keyboard navigation. -->
  <span
    class="webnovel-polish-menu"
    @mousedown.capture.prevent="capture"
    @keydown.capture="keyboard"
  >
    <PopupSelect
      model-value=""
      :options="options"
      :accessible-label="label"
      :placeholder="label"
      :disabled="disabled"
      variant="compact"
      size="small"
      align="end"
      :menu-min-width="300"
      wrap-descriptions
      @change="select"
    />
  </span>
</template>

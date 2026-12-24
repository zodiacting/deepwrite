<script setup lang="ts">
import { computed, ref, onBeforeUnmount, onMounted } from "vue";
import type {
  BookPlotFusionNode,
  BookPlotFusionState
} from "@maomaoxiezuo/contracts/renderer";
import { targetKindLabel } from "./targets";
import type { FusionTargetOption } from "./types";
import { createScopedTranslator } from "../../i18n";
import {
  readFusionDragPayload,
  clearFusionDrag,
  type BookPlotFusionDragPayload
} from "./plotFusionDrag";
const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{
  state: BookPlotFusionState;
  node: BookPlotFusionNode | null;
  targets: readonly FusionTargetOption[];
}>();
const emit = defineEmits<{
  select: [id: string];
  link: [payload: BookPlotFusionDragPayload, target: FusionTargetOption];
  toggle: [target: FusionTargetOption];
  createFromNode: [nodeId: string];
}>();
const over = ref<string | null>(null);
function reset() {
  over.value = null;
}
onMounted(() => window.addEventListener("dragend", reset));
onBeforeUnmount(() => window.removeEventListener("dragend", reset));
const keyOf = ({
  kind,
  targetId
}: Pick<FusionTargetOption, "kind" | "targetId">) => `${kind}:${targetId}`;
const links = computed(() => {
  const map = new Map<string, BookPlotFusionNode[]>();
  for (const node of props.state.tree)
    for (const link of node.targetLinks) {
      const key = keyOf(link);
      const list = map.get(key) ?? [];
      list.push(node);
      map.set(key, list);
    }
  return map;
});
function dragOver(event: DragEvent, target: FusionTargetOption) {
  if (!readFusionDragPayload(event)) return;
  event.preventDefault();
  over.value = keyOf(target);
}
function drop(event: DragEvent, target: FusionTargetOption) {
  const payload = readFusionDragPayload(event);
  clearFusionDrag();
  over.value = null;
  if (!payload) return;
  event.preventDefault();
  emit("link", payload, target);
}
</script>
<template>
  <section class="fusion-compare-scroll" :aria-label="t('compare')">
    <header v-if="node">
      <strong>{{ state.blocks[node.blockId]?.title }}</strong>
      <button type="button" @click="emit('createFromNode', node.nodeId)">
        {{ t("createFromNode") }}
      </button>
    </header>
    <p v-if="!targets.length">{{ t("compareEmpty") }}</p>
    <article
      v-for="target in targets"
      :key="keyOf(target)"
      class="fusion-compare-card"
      :class="{ 'is-over': over === keyOf(target) }"
      @dragover="dragOver($event, target)"
      @dragleave="reset"
      @drop="drop($event, target)"
    >
      <button
        type="button"
        class="fusion-target-option"
        :disabled="!node"
        :aria-pressed="
          Boolean(node?.targetLinks.some((l) => keyOf(l) === keyOf(target)))
        "
        @click="emit('toggle', target)"
      >
        <span>{{ target.title }}</span
        ><small>{{ targetKindLabel(target.kind) }}</small>
      </button>
      <div v-if="links.has(keyOf(target))" class="fusion-linked-chips">
        <button
          type="button"
          v-for="linked in links.get(keyOf(target))"
          :key="linked.nodeId"
          @click="emit('select', linked.nodeId)"
        >
          ↗ {{ state.blocks[linked.blockId]?.title }}
        </button>
      </div>
    </article>
  </section>
</template>

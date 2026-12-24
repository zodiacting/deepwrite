<script setup lang="ts">
import { computed } from "vue";
import type { BookPlotFusionNode } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import { useBookPlotFusion } from "./useBookPlotFusion";
import type { FusionBook } from "./types";

const t = createScopedTranslator("components.bookPlotFusion");
const props = defineProps<{
  book: FusionBook;
  targets: readonly { kind: string; targetId: string }[];
}>();
const emit = defineEmits<{ open: []; preview: [node: BookPlotFusionNode] }>();
const fusion = useBookPlotFusion(props.book);
const associated = computed(() => {
  const ids = new Set(
    props.targets.map(({ kind, targetId }) => `${kind}:${targetId}`)
  );
  return (
    fusion.state.value?.tree.filter((node) =>
      node.targetLinks.some((link) => ids.has(`${link.kind}:${link.targetId}`))
    ) ?? []
  );
});
</script>

<template>
  <button
    v-if="associated.length"
    class="fusion-active-pill"
    type="button"
    @click="associated[0] ? emit('preview', associated[0]) : emit('open')"
  >
    <span class="fusion-cache-dot" />{{
      t("activePill", { count: associated.length })
    }}<span class="fusion-pill-action" @click.stop="emit('open')">{{
      t("openFusion")
    }}</span>
  </button>
</template>

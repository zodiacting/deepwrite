<script setup lang="ts">
import { computed, ref, shallowRef } from "vue";
import type { FusionIdea } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import {
  readingExcerpt,
  shuffleReading,
  type ReadingStage
} from "../utils/fusionEvaluation";
import PopupSelect from "./PopupSelect.vue";

const t = createScopedTranslator("components.longWorkspaceModule");
const props = defineProps<{
  ideas: FusionIdea[];
  idea: FusionIdea;
  versionId: string;
  stage: ReadingStage;
  busy: boolean;
}>();
const emit = defineEmits<{
  choose: [idea: FusionIdea, id: string];
  reading: [value: boolean];
}>();
function card(idea: FusionIdea, index: number) {
  const version = idea.versions[index]!;
  return {
    idea,
    value: version.id,
    label: `${version.draft.title} · V${index + 1}`,
    text: readingExcerpt(version.draft, props.stage)
  };
}
const current = computed(() =>
  card(
    props.idea,
    props.idea.versions.findIndex((v) => v.id === props.versionId)
  )
);
// Only the current idea's history and one head per other idea, not the entire archive.
const alternatives = computed(() =>
  [
    ...props.idea.versions.map((_, index) => card(props.idea, index)).reverse(),
    ...props.ideas
      .filter((i) => i.id !== props.idea.id)
      .map((i) => card(i, i.versions.length - 1))
  ].filter((item) => item.text && item.text !== current.value.text)
);
const selected = ref("");
const other = computed(
  () =>
    alternatives.value.find((c) => c.value === selected.value) ??
    alternatives.value[0]
);
const pair = shallowRef<ReturnType<typeof card>[]>();
const choice = ref<number>();
function start() {
  if (props.busy || !other.value || !current.value.text) return;
  choice.value = undefined;
  pair.value = shuffleReading(current.value, other.value);
  emit("reading", true);
}
function reset() {
  pair.value = undefined;
  emit("reading", false);
}
</script>
<template>
  <section v-if="pair" class="memory">
    <p>{{ t("readPairHint") }}</p>
    <div v-for="(item, index) of pair" :key="index" class="choice-card">
      <h3>
        {{ index === 0 ? "A" : "B"
        }}<template v-if="choice !== undefined"> · {{ item.label }}</template>
      </h3>
      <div class="output">{{ item.text }}</div>
      <div class="choices">
        <button v-if="choice === undefined" @click="choice = index">
          {{ t(index === 0 ? "readPickA" : "readPickB") }}
        </button>
        <template v-else>
          <strong v-if="choice === index">{{ t("readPicked") }}</strong>
          <button @click="emit('choose', item.idea, item.value)">
            {{ t("readOpen") }}
          </button>
        </template>
      </div>
    </div>
    <div class="choices">
      <button v-if="choice === undefined" @click="choice = -1">
        {{ t("readReveal") }}</button
      ><button @click="reset">{{ t("readBack") }}</button>
    </div>
  </section>
  <div v-else-if="other && current.text" class="choices">
    <PopupSelect
      :options="alternatives"
      :model-value="other.value"
      :accessible-label="t('readOther')"
      :disabled="busy"
      size="small"
      @update:model-value="selected = String($event)"
    />
    <button :disabled="busy" @click="start">{{ t("readBlind") }}</button>
  </div>
  <p v-else>{{ t("readNeedPair") }}</p>
</template>

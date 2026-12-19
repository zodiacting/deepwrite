<script setup lang="ts">
import { computed, reactive, ref, watch } from "vue";
import type {
  FusionIdea,
  FusionIdeaShelf,
  ModelSettings
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../i18n";
import { useIncubatorChat } from "../composables/useIncubatorChat";
import {
  readingPrompt,
  readingExcerpt,
  readingStages,
  type ReadingNotes,
  type ReadingStage
} from "../utils/fusionEvaluation";
import { usesOutlineFlow } from "../utils/fusionSerial";
import PopupSelect from "./PopupSelect.vue";
import FusionReadingPair from "./FusionReadingPair.vue";
const props = defineProps<{
  shelf: FusionIdeaShelf;
  idea: FusionIdea;
  version: FusionIdea["versions"][number];
  settings: ModelSettings | null;
  verify: () => Promise<boolean>;
  notes: Map<string, ReadingNotes>;
}>();
const emit = defineEmits<{
  busy: [value: boolean];
  apply: [key: "synopsis", text: string];
  choose: [idea: FusionIdea, id: string];
}>();
const t = createScopedTranslator("components.longWorkspaceModule");
const key = [props.shelf.shelfKey, props.idea.id, props.version.id].join(":");
const review = reactive<ReadingNotes>(
  props.notes.get(key) ?? { stage: "click", reports: {}, focus: "" }
);
props.notes.set(key, review);
const section = computed(
  () =>
    usesOutlineFlow(props.version.draft.opening) &&
    (review.stage === "stay" || review.stage === "next")
);
const reading = ref(false);
const { chat, busy, models, reply, send } = useIncubatorChat(props, (value) =>
  emit("busy", value)
);
const hasExcerpt = computed(
  () =>
    review.stage !== "blind" || !!readingExcerpt(props.version.draft, "blind")
);
const canRun = computed(
  () =>
    hasExcerpt.value &&
    models.value.some((m) => m.value === chat.selectedModelId.value)
);
const current = computed(() => review.reports[review.stage]);
const pending = ref<ReadingStage>();
let previousReply: string | undefined;
async function run() {
  if (busy.value || !canRun.value || reading.value) return;
  const stage = review.stage;
  previousReply = reply.value?.id;
  pending.value = stage;
  if (
    !(await send(
      readingPrompt(
        props.version,
        stage,
        review.focus,
        locale.value === "en-US"
      )
    ))
  )
    pending.value = undefined;
}
watch(
  [busy, reply],
  () => {
    if (busy.value || !pending.value) return;
    const result = reply.value;
    if (
      result?.id !== previousReply &&
      result?.status === "completed" &&
      !chat.conversationError.value &&
      result.content.trim()
    )
      review.reports[pending.value] = result.content.trim();
    pending.value = undefined;
  },
  { flush: "post" }
);
function focusOnReport() {
  if (!current.value) return;
  if (review.focus && !window.confirm(t("readReplace"))) return;
  const note =
    review.stage === "blind"
      ? t("readBlindNote") + "\n" + current.value
      : current.value;
  review.focus = note.slice(0, 1200);
  review.stage = "revise";
}
</script>
<template>
  <div class="evaluation">
    <div v-if="!reading" class="choices">
      <button
        v-for="stage of readingStages"
        :key="stage"
        :aria-pressed="stage === review.stage"
        :disabled="busy"
        @click="review.stage = stage"
      >
        {{ t(`readStage_${stage}`) }}{{ review.reports[stage] ? " ✓" : "" }}
      </button>
    </div>
    <h3>
      {{ t(section ? "readSectionQuestion" : `readQuestion_${review.stage}`) }}
    </h3>
    <p>
      {{
        t(
          section
            ? review.stage === "next"
              ? "readSectionNext"
              : "readSectionStay"
            : `readHint_${review.stage}`
        )
      }}
    </p>
    <FusionReadingPair
      :key="review.stage"
      :ideas="shelf.ideas"
      :idea="idea"
      :version-id="version.id"
      :stage="review.stage"
      :busy="busy"
      @reading="reading = $event"
      @choose="(item, id) => emit('choose', item, id)"
    />
    <template v-if="!reading">
      <div v-if="review.stage === 'revise'">
        <textarea
          v-model="review.focus"
          :disabled="busy"
          rows="4"
          maxlength="1200"
          name="review-focus"
          :aria-label="t('readFocus')"
          :placeholder="t('readFocus')"
        />
      </div>
      <p v-if="review.stage === 'blind'">
        {{ t(hasExcerpt ? "readBlindPrivacy" : "readBlindEmpty") }}
      </p>
      <p v-else>{{ t("readPrivacy") }}</p>
      <div class="choices">
        <PopupSelect
          :options="models"
          :model-value="chat.selectedModelId.value"
          :placeholder="t('incNoModel')"
          :accessible-label="t('incModel')"
          :disabled="busy"
          @update:model-value="chat.selectModel(String($event))"
        />
        <button
          v-if="busy"
          :disabled="!chat.canStop.value"
          @click="
            pending = undefined;
            chat.stopGeneration();
          "
        >
          {{ t("readStop") }}
        </button>
        <button v-else class="primary" :disabled="!canRun" @click="run">
          {{ t("readRun") }}
        </button>
      </div>
      <div v-if="busy" class="output" role="status">
        {{
          (reply?.id !== previousReply && reply?.content) || t("readWorking")
        }}
      </div>
      <template v-else-if="current">
        <h3>{{ t("readResult") }}</h3>
        <p v-if="review.stage === 'blind'">
          {{
            t("readBlindTarget", {
              genre: version.draft.genre || t("incOpenGenre")
            })
          }}
        </p>
        <div class="output">{{ current }}</div>
        <template v-if="review.stage === 'revise'">
          <details>
            <summary>{{ t("memOld") }}</summary>
            <div class="output">{{ version.draft.synopsis }}</div>
          </details>
          <button class="primary" @click="emit('apply', 'synopsis', current)">
            {{ t("incAdopt", { field: t("incField_synopsis") }) }}
          </button>
        </template>
        <button v-else @click="focusOnReport">{{ t("readImprove") }}</button>
      </template>
    </template>
  </div>
</template>
<style scoped>
.evaluation h3 {
  margin: 12px 0 6px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.evaluation :deep(.popup-select) {
  min-width: 0;
  max-width: min(100%, 22rem);
}
.evaluation :deep(.output) {
  max-height: none;
}
</style>

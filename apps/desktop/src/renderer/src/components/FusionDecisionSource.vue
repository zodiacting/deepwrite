<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type {
  FusionIdeaDraft,
  FusionDecision,
  FusionReview,
  ModelSettings
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../i18n";
import { useIncubatorChat } from "../composables/useIncubatorChat";
import { parseReview, reviewPrompt } from "../utils/fusionDecisions";
import { uiMessage } from "../ui-feedback";
import PopupSelect from "./PopupSelect.vue";

const t = createScopedTranslator("components.longWorkspaceModule");
const props = defineProps<{
  draft: FusionIdeaDraft;
  decisions: FusionDecision[];
  discussion?: (() => string[] | null) | undefined;
  settings: ModelSettings | null;
  verify: () => Promise<boolean>;
  locked: boolean;
}>();
const emit = defineEmits<{
  busy: [value: boolean];
  review: [value: FusionReview];
}>();
const turns = props.discussion?.() ?? [];
const chosen = ref<number[]>([]);
const note = ref("");
const notes = computed(() =>
  [
    ...turns.filter((_, i) => chosen.value.includes(i)),
    note.value.trim()
  ].filter(Boolean)
);
const current = () =>
  !chosen.value.length ||
  JSON.stringify(props.discussion?.()) === JSON.stringify(turns);
const { chat, busy, models, reply, send } = useIncubatorChat(
  {
    get settings() {
      return props.settings;
    },
    async verify() {
      return (await props.verify()) && current();
    }
  },
  (value) => emit("busy", value)
);
const hasModel = computed(() =>
  models.value.some((m) => m.value === chat.selectedModelId.value)
);
let sent: string[] = [];
async function run() {
  if (props.locked || busy.value || !hasModel.value) return;
  const prompt = reviewPrompt(
    props.draft,
    props.decisions,
    notes.value,
    locale.value === "en-US"
  );
  if (!prompt) return uiMessage.warning(t("memRange"));
  sent = [...notes.value];
  await send(prompt);
}
watch(
  () => (reply.value?.status === "completed" ? reply.value.id : null),
  (id) => {
    if (!id || !reply.value || chat.conversationError.value || !sent.length)
      return;
    const result = parseReview(reply.value.content, sent);
    sent = [];
    if (!current()) return uiMessage.warning(t("memStale"));
    if (!result) return uiMessage.warning(t("memBadResult"));
    if (!result.decisions.length && !result.edits.length)
      return uiMessage.info(t("memEmpty"));
    emit("review", result);
  }
);
function reset() {
  note.value = "";
  chosen.value = [];
  sent = [];
}
defineExpose({ current, reset, dirty: computed(() => !!note.value.trim()) });
</script>
<template>
  <div class="memory-source">
    <p>{{ t("memPrivacy") }}</p>
    <details v-if="turns.length">
      <summary>
        {{ t("memChoose", { selected: chosen.length, count: turns.length }) }}
      </summary>
      <button
        v-for="(turn, i) in turns"
        :key="i"
        class="turn"
        :aria-pressed="chosen.includes(i)"
        :disabled="busy || locked"
        @click="
          chosen = chosen.includes(i)
            ? chosen.filter((n) => n !== i)
            : [...chosen, i]
        "
      >
        {{ chosen.includes(i) ? "✓" : "＋" }} {{ turn }}
      </button>
    </details>
    <textarea
      v-model="note"
      name="decision-note"
      :aria-label="t('memNote')"
      :placeholder="t('memNote')"
      :disabled="busy || locked"
      :maxlength="1200"
      rows="3"
    />
    <div class="choices">
      <PopupSelect
        :model-value="chat.selectedModelId.value"
        :options="models"
        :placeholder="t('incNoModel')"
        :accessible-label="t('memModel')"
        :disabled="busy || locked"
        @update:model-value="chat.selectModel(String($event))"
      />
      <button
        v-if="busy"
        :disabled="!chat.canStop.value"
        @click="chat.stopGeneration()"
      >
        {{ t("memStop") }}
      </button>
      <button
        v-else
        class="primary"
        :disabled="locked || !notes.length || !hasModel"
        @click="run"
      >
        {{ t("memRun") }}
      </button>
    </div>
  </div>
</template>

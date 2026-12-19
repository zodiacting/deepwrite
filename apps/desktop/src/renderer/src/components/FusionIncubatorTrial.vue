<script setup lang="ts">
import { computed, ref } from "vue";
import type {
  FusionIdeaDraft,
  FusionDecision,
  ModelSettings
} from "@maomaoxiezuo/contracts/renderer";
import { FUSION_IDEA_LIMITS } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../i18n";
import { useIncubatorChat } from "../composables/useIncubatorChat";
import {
  incubatorPrompt,
  trials,
  trialField,
  type Trial
} from "../utils/fusionIncubator";
import { usesOutlineFlow } from "../utils/fusionSerial";
import { isAuthorNote } from "../utils/fusionDecisions";
import { uiMessage } from "../ui-feedback";
import PopupSelect from "./PopupSelect.vue";

const props = defineProps<{
  draft: FusionIdeaDraft;
  decisions: FusionDecision[];
  settings: ModelSettings | null;
  verify: () => Promise<boolean>;
}>();
const emit = defineEmits<{
  discuss: [turns: string[]];
  apply: [key: keyof FusionIdeaDraft, value: string];
  busy: [value: boolean];
}>();
const t = createScopedTranslator("components.longWorkspaceModule");
const section = computed(() => usesOutlineFlow(props.draft.opening));
const direction = ref("");
const followUp = ref("");
const session = ref<{ sessionId: string; modelId: string }>();
const turns = ref<string[]>([]);
const mode = ref<Trial>("develop");
const target = ref<keyof FusionIdeaDraft>("synopsis");
const { chat, busy, models, reply, send } = useIncubatorChat(props, (value) =>
  emit("busy", value)
);
const canRun = computed(
  () =>
    models.value.some((m) => m.value === chat.selectedModelId.value) &&
    (mode.value !== "opening" ||
      section.value ||
      Boolean(props.draft.synopsis || props.draft.hook)) &&
    (mode.value !== "arc" || Boolean(props.draft.opening))
);
async function run() {
  if (busy.value || !canRun.value) return;
  const modelId = chat.selectedModelId.value;
  const sent = await send(
    incubatorPrompt(
      props.draft,
      mode.value,
      direction.value,
      locale.value === "en-US",
      props.decisions
    )
  );
  if (!sent) return;
  target.value = trialField(mode.value, props.draft);
  session.value = { sessionId: chat.sessionId.value, modelId };
  turns.value = isAuthorNote(direction.value) ? [direction.value.trim()] : [];
  followUp.value = "";
}
async function follow() {
  const text = followUp.value.trim();
  if (!session.value || busy.value || !text || !canRun.value) return;
  if (!isAuthorNote(text)) return uiMessage.warning(t("memRange"));
  if (await send(text, session.value)) {
    turns.value = [...turns.value, text].slice(-12);
    followUp.value = "";
  }
}
function adopt() {
  const answer = reply.value?.content.trim();
  const prior = props.draft[target.value].trim();
  const text =
    section.value &&
    answer &&
    prior &&
    (target.value === "arc" || target.value === "questions")
      ? [prior, t("incSectionSuggestion"), answer].join("\n\n")
      : answer;
  if (!text || busy.value) return;
  if (text.length > FUSION_IDEA_LIMITS[target.value]) {
    uiMessage.warning(t("incTooLong"));
    return;
  }
  emit("apply", target.value, text);
}
</script>
<template>
  <div class="trial">
    <p>{{ t("incAIHint") }}</p>
    <div class="choices">
      <button
        v-for="option of trials"
        :key="option"
        type="button"
        :aria-pressed="mode === option"
        :disabled="busy"
        @click="mode = option"
      >
        {{
          t(
            section && option === "opening"
              ? "incSectionCheck"
              : section && option === "arc"
                ? "incSectionContinue"
                : `incMode_${option}`
          )
        }}
      </button>
    </div>
    <p v-if="mode === 'opening' || mode === 'arc'">
      {{
        t(
          section
            ? "incSectionHelp"
            : mode === "opening"
              ? "incConfirmPremise"
              : "incConfirmOpening"
        )
      }}
    </p>
    <textarea
      v-model="direction"
      name="trial-direction"
      :aria-label="t('incDirection')"
      :placeholder="t('incDirection')"
      :disabled="busy"
      :maxlength="1200"
      rows="3"
    />
    <div class="choices">
      <PopupSelect
        :model-value="chat.selectedModelId.value"
        :options="models"
        :placeholder="t('incNoModel')"
        :accessible-label="t('incModel')"
        :disabled="busy"
        @update:model-value="chat.selectModel(String($event))"
      />
      <button
        v-if="busy"
        :disabled="!chat.canStop.value"
        @click="chat.stopGeneration()"
      >
        {{ t("incStop") }}
      </button>
      <button v-else class="primary" :disabled="!canRun" @click="run">
        {{ t("incRun") }}
      </button>
    </div>
    <template v-if="reply">
      <h3>{{ t("incCandidate") }}</h3>
      <div class="output">{{ reply.content }}</div>
      <template
        v-if="
          !busy && reply.status === 'completed' && !chat.conversationError.value
        "
      >
        <div class="choices">
          <button class="primary" @click="adopt">
            {{ t("incAdopt", { field: t(`incField_${target}`) }) }}
          </button>
          <button v-if="turns.length" @click="emit('discuss', [...turns])">
            {{ t("memTake") }}
          </button>
        </div>
        <p>{{ t("memFollowHint") }}</p>
        <textarea
          v-model="followUp"
          name="trial-follow"
          :aria-label="t('memFollow')"
          :placeholder="t('memNote')"
          :maxlength="1200"
          rows="2"
        />
        <button
          class="primary"
          :disabled="
            !followUp.trim() ||
            !canRun ||
            session?.modelId !== chat.selectedModelId.value
          "
          @click="follow"
        >
          {{ t("memFollow") }}
        </button>
      </template>
    </template>
  </div>
</template>

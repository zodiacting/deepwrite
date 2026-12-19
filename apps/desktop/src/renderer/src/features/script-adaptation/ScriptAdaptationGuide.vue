<script setup lang="ts">
import { computed } from "vue";
import type { AdaptationGuideBook } from "@maomaoxiezuo/contracts/renderer";
import type { AgentConversationController } from "../../composables/useAgentConversation";
import { useScriptAdaptationGuide } from "../../composables/useScriptAdaptationGuide";
import { uiMessage } from "../../ui-feedback";
import { formatError } from "../../i18n/errors";
import { adaptationGuideT as t } from "./labels";
import AdaptationBatch from "./AdaptationBatch.vue";
import ProductionSettings from "./ProductionSettings.vue";
import ScreenplayCheck from "./ScreenplayCheck.vue";
import AdaptationCoverage from "./AdaptationCoverage.vue";
import "./guide.css";

const props = defineProps<{
  book: AdaptationGuideBook;
  controller: AgentConversationController;
  sourceAvailable: boolean;
  sourceChanged: boolean;
  dirty: boolean;
  refresh: () => Promise<unknown>;
}>();
const emit = defineEmits<{
  prompt: [value: string];
  document: [documentId: string];
  source: [];
  restoreSource: [];
  models: [];
  review: [];
  focusComposer: [kind: "question" | "model"];
}>();
const busy = computed(() => props.controller.isBusy.value);
const reviewing = computed(() => props.controller.hasPendingEditReview.value);
const blocked = () => busy.value || reviewing.value || props.dirty;
const guide = useScriptAdaptationGuide({
  book: () => props.book,
  blocked,
  api: () => window.maomaoxiezuo?.catalog,
  refresh: () => props.refresh(),
  error: (error) => uiMessage.error(formatError(error, t("failure"))),
  success: () => uiMessage.success(t("saved")),
  changed: () => new Error(t("changed"))
});
const { state, production, loading, saving, unavailable } = guide;
const phase = computed(() => {
  if (reviewing.value) return "review";
  if (props.controller.pendingUserInput.value) return "question";
  if (busy.value) return "running";
  if (!props.sourceAvailable) return "sourceMissing";
  if (!state.value.prepared) return "prepare";
  if (unavailable.value) return "progressError";
  if (props.dirty) return "dirty";
  if (
    !props.controller.configuredModels.value.some(
      ({ id }) => id === props.controller.selectedModelId.value
    )
  )
    return "model";
  if (state.value.planChanged) return "planChanged";
  if (
    !state.value.planConfirmed &&
    (!state.value.saved.length || state.value.hasPlan)
  )
    return "plan";
  if (state.value.missingStates) return "states";
  if (!state.value.saved.length) return "write";
  if (state.value.trialCount >= 3 && !state.value.trialConfirmed)
    return "trial";
  return props.controller.conversationError.value ? "recover" : "continue";
});
const action = computed(
  () =>
    (
      ({
        review: "reviewAction",
        question: "questionAction",
        sourceMissing: "restoreSource",
        prepare: "retry",
        progressError: "retry",
        running: "progress",
        dirty: "progress",
        model: "selectModel",
        recover: "continueAction",
        plan: "wholeAction",
        planChanged: "planAction",
        states: "statesAction",
        write: "writeAction",
        trial: "trialAction",
        continue: "continueAction"
      }) as const
    )[phase.value]
);
const steps = ["source", "plan", "write", "save", "trial"] as const;
const files = computed(() =>
  (
    [
      ["adaptation_sources", "records"],
      ["adaptation_progress", "progress"],
      ["character_design", "characters"],
      ["plot_design", "plot"],
      ["plot_refine", "foreshadowing"],
      ["outline", "outline"]
    ] as const
  ).filter(([id]) =>
    props.book.documents.some((document) => document.id === id)
  )
);
const helpKey = computed(() => `${phase.value}Help` as const);
function prepare(kind: "plan" | "write" | "continue" | "states") {
  emit("prompt", t(`${kind}Prompt`));
}
function primary() {
  switch (phase.value) {
    case "review":
      emit("review");
      break;
    case "question":
      emit("focusComposer", phase.value);
      break;
    case "model":
      if (props.controller.configuredModels.value.length)
        emit("focusComposer", "model");
      else emit("models");
      break;
    case "sourceMissing":
      emit("restoreSource");
      break;
    case "prepare":
    case "progressError":
      void guide.refresh();
      break;
    case "plan":
      emit("prompt", t("wholePrompt"));
      break;
    case "planChanged":
      prepare("plan");
      break;
    case "write":
      prepare("write");
      break;
    case "states":
      prepare("states");
      break;
    case "continue":
    case "recover":
      prepare("continue");
      break;
    case "trial":
      emit("document", state.value.saved[0]!.body.id);
      break;
    default:
      emit("document", "adaptation_progress");
  }
}
</script>

<template>
  <section
    class="adaptation-guide"
    :aria-label="t('title')"
    :data-phase="phase"
  >
    <div class="adaptation-guide-heading">
      <div>
        <strong>{{ t("title") }} · {{ t(phase) }}</strong>
        <p>
          {{
            t("summary", {
              saved: state.saved.length,
              missing: state.missingStates
            })
          }}
        </p>
      </div>
      <button
        class="adaptation-guide-primary"
        type="button"
        :disabled="saving || loading"
        @click="primary"
      >
        {{ t(action) }}
      </button>
    </div>
    <p class="adaptation-guide-next" aria-live="polite">
      {{ loading ? t("loading") : t(helpKey, { count: state.trialCount }) }}
    </p>
    <div
      v-if="phase === 'plan' || phase === 'planChanged'"
      class="adaptation-guide-links"
    >
      <button
        type="button"
        :disabled="loading || saving"
        @click="
          phase === 'plan' ? prepare('plan') : emit('prompt', t('wholePrompt'))
        "
      >
        {{ phase === "plan" ? t("planAction") : t("wholeAction") }}
      </button>
      <template v-if="state.hasPlan">
        <button type="button" @click="emit('document', 'outline')">
          {{ t("outline") }}
        </button>
        <button
          type="button"
          :disabled="loading || saving"
          @click="guide.confirm('plan')"
        >
          {{ t("confirmPlan") }}
        </button>
      </template>
      <p>{{ t("wholeHelp") }}</p>
    </div>
    <button
      v-if="phase === 'trial'"
      type="button"
      :disabled="loading || saving"
      @click="guide.confirm('readThrough')"
    >
      {{ t("confirmTrial") }}
    </button>
    <ProductionSettings
      v-if="state.prepared && !unavailable && !loading"
      :current="production"
      :disabled="
        blocked() || saving || Boolean(controller.pendingUserInput.value)
      "
      @save="guide.confirm"
    />
    <AdaptationBatch
      :book="book"
      :controller="controller"
      :dirty="dirty"
      :source-available="sourceAvailable"
      :refresh="refresh"
      :read-saved="guide.readSaved"
      :eligible="
        state.prepared &&
        state.hasPlan &&
        state.planConfirmed &&
        state.trialConfirmed &&
        state.trialCount === 3 &&
        !state.missingStates &&
        !loading &&
        !saving &&
        !unavailable
      "
    />
    <AdaptationCoverage
      v-if="sourceAvailable && state.hasPlan && state.prepared"
      :book="book"
      :blocked="blocked() || loading || saving"
      :source-changed="sourceChanged"
      :read-saved="guide.readSaved"
      @document="emit('document', $event)"
      @prompt="emit('prompt', $event)"
    />
    <ScreenplayCheck
      v-if="state.saved.length"
      :book="book"
      :read-body="guide.readSaved"
      :blocked="blocked() || loading || saving"
      @prompt="emit('prompt', $event)"
      @document="emit('document', $event)"
    />
    <details>
      <summary>{{ t("details") }}</summary>
      <div class="adaptation-guide-details">
        <p>{{ t("source", { title: book.adaptationSource!.title }) }}</p>
        <p v-if="sourceChanged">{{ t("sourceChanged") }}</p>
        <ol class="adaptation-guide-steps">
          <li v-for="step in steps" :key="step">
            <strong>{{ t(`${step}Step`) }}</strong>
            <p>{{ t(`${step}StepHelp`) }}</p>
            <template v-if="step === 'plan'">
              <p>
                {{
                  t("planStatus", {
                    status: state.planConfirmed
                      ? t("confirmed")
                      : state.planChanged
                        ? t("planChanged")
                        : t("unconfirmed")
                  })
                }}
              </p>
              <button
                v-if="phase !== 'plan' && phase !== 'planChanged'"
                type="button"
                :disabled="
                  blocked() ||
                  !sourceAvailable ||
                  !state.prepared ||
                  loading ||
                  saving ||
                  unavailable
                "
                @click="emit('prompt', t('wholePrompt'))"
              >
                {{ t("wholeAction") }}
              </button>
              <button
                v-if="phase !== 'plan' && phase !== 'planChanged'"
                type="button"
                @click="prepare('plan')"
              >
                {{ t("planAction") }}
              </button>
              <button
                v-if="phase !== 'plan' && phase !== 'planChanged'"
                type="button"
                :disabled="
                  blocked() ||
                  saving ||
                  loading ||
                  unavailable ||
                  !sourceAvailable ||
                  !state.hasPlan ||
                  !state.prepared
                "
                @click="guide.confirm('plan')"
              >
                {{ t("confirmPlan") }}
              </button>
            </template>
            <button
              v-if="step === 'write'"
              type="button"
              @click="prepare(state.saved.length ? 'continue' : 'write')"
            >
              {{ t(state.saved.length ? "continueAction" : "writeAction") }}
            </button>
            <button
              v-if="step === 'save' && reviewing"
              type="button"
              @click="emit('review')"
            >
              {{ t("reviewAction") }}
            </button>
            <template v-if="step === 'trial'">
              <p v-if="state.trialConfirmed">{{ t("confirmed") }}</p>
              <button
                v-if="phase !== 'trial'"
                type="button"
                :disabled="
                  blocked() ||
                  saving ||
                  loading ||
                  unavailable ||
                  !state.trialCount ||
                  state.missingStates > 0
                "
                @click="guide.confirm('readThrough')"
              >
                {{ t("confirmTrial") }}
              </button>
            </template>
          </li>
        </ol>
        <p>{{ t("confirmHint") }}</p>
        <p>{{ t("promptHint") }}</p>
        <strong>{{ t("documents") }}</strong>
        <div class="adaptation-guide-links">
          <button
            v-for="[id, label] in files"
            :key="id"
            type="button"
            @click="emit('document', id)"
          >
            {{ t(label) }}
          </button>
          <button type="button" @click="emit('source')">
            {{ t("openSource") }}
          </button>
          <button
            type="button"
            :disabled="saving || loading"
            @click="guide.refresh"
          >
            {{ t("retry") }}
          </button>
        </div>
        <p>{{ t("savedStatus") }}</p>
        <p v-if="!state.saved.length">{{ t("noEpisodes") }}</p>
        <div
          v-for="section in state.saved"
          :key="section.id"
          class="adaptation-guide-links"
        >
          <button type="button" @click="emit('document', section.body.id)">
            {{ t("episode", { title: section.title }) }}
          </button>
          <button
            type="button"
            @click="emit('document', section.characterState.id)"
          >
            {{ t("state", { title: section.title }) }}
          </button>
        </div>
        <strong>{{ t("recoveryTitle") }}</strong>
        <p>{{ t("recoveryHelp") }}</p>
        <p>{{ t("skills") }}</p>
      </div>
    </details>
  </section>
</template>

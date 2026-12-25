<script setup lang="ts">
import { computed, ref, watch, onScopeDispose } from "vue";
import { onBookPlotFusionStateChanged } from "../book-plot-fusion/state-refresh";
import type { AdaptationGuideBook } from "@maomaoxiezuo/contracts/renderer";
import type { AgentConversationController } from "../../composables/useAgentConversation";
import { useScriptAdaptationGuide } from "../../composables/useScriptAdaptationGuide";
import { uiMessage } from "../../ui-feedback";
import { formatError } from "../../i18n/errors";
import { adaptationGuideT as t } from "./labels";
import AdaptationBatch from "./AdaptationBatch.vue";
import ProductionSettings from "./ProductionSettings.vue";
import ScreenplayCheck from "./ScreenplayCheck.vue";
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
  openDrafting: [];
  prompt: [value: string, role: "planning" | "drafting" | "review"];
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
const hasTree = ref(false);
let treeRequest = 0;
async function loadTree(id: string) {
  const request = ++treeRequest;
  try {
    const state = await window.maomaoxiezuo?.bookPlotFusion?.getState({
      book: { projectType: "script", projectId: id }
    });
    if (request === treeRequest) hasTree.value = Boolean(state?.tree.length);
  } catch {
    if (request === treeRequest) hasTree.value = false;
  }
}
watch(
  () => props.book.id,
  (id) => {
    hasTree.value = false;
    void loadTree(id);
  },
  { immediate: true }
);
const unsubscribe = onBookPlotFusionStateChanged((book) => {
  if (book.projectId === props.book.id) void loadTree(book.projectId);
});
onScopeDispose(() => {
  treeRequest++;
  unsubscribe();
});
const phase = computed(() => {
  if (reviewing.value) return "review";
  if (props.controller.pendingUserInput.value) return "question";
  if (busy.value) return "running";
  if (!props.sourceAvailable && props.book.adaptationSource)
    return "sourceMissing";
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
const steps = computed(() =>
  props.book.adaptationSource
    ? (["source", "plan", "write", "save", "trial"] as const)
    : (["plan", "write", "save", "trial"] as const)
);
const heading = computed(() =>
  t(props.book.adaptationSource ? "title" : "original")
);
const wholePrompt = computed(() =>
  t(
    !props.book.adaptationSource
      ? "freePlan"
      : props.book.adaptationSource.storyBlockPackId
        ? "wholePrompt"
        : "wholeLongPrompt"
  )
);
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
  emit("prompt", t(`${kind}Prompt`), kind === "plan" ? "planning" : "drafting");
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
      emit("prompt", wholePrompt.value, "planning");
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
  <section class="adaptation-guide" :aria-label="heading" :data-phase="phase">
    <div class="adaptation-guide-heading">
      <div>
        <strong
          >{{ heading }} ·
          {{
            !book.adaptationSource && phase === "plan" ? t("outline") : t(phase)
          }}</strong
        >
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
        {{
          !book.adaptationSource && phase === "plan"
            ? t("planEpisodes")
            : t(action)
        }}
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
          phase === 'plan'
            ? prepare('plan')
            : emit('prompt', wholePrompt, 'planning')
        "
      >
        {{
          phase === "plan"
            ? t("planAction")
            : t(book.adaptationSource ? "wholeAction" : "planEpisodes")
        }}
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
      <p v-if="book.adaptationSource">{{ t("wholeHelp") }}</p>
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
      :original="!book.adaptationSource"
      :disabled="
        blocked() || saving || Boolean(controller.pendingUserInput.value)
      "
      @save="guide.confirm"
    />
    <AdaptationBatch
      :book="book"
      @open-drafting="emit('openDrafting')"
      :controller="controller"
      :dirty="dirty"
      :source-available="sourceAvailable"
      :refresh="refresh"
      :read-saved="guide.readSaved"
      :eligible="
        sourceAvailable &&
        (hasTree ||
          state.hasPlan ||
          book.documents.some(
            (document) =>
              (document.id === 'outline' || document.id === 'plot_design') &&
              document.contentBytes > 0
          )) &&
        !loading &&
        !saving &&
        !unavailable
      "
    />
    <ScreenplayCheck
      v-if="state.saved.length"
      :book="book"
      :read-body="guide.readSaved"
      :blocked="blocked() || loading || saving"
      @prompt="emit('prompt', $event, 'review')"
      @document="emit('document', $event)"
    />
    <details>
      <summary>{{ t("details") }}</summary>
      <div class="adaptation-guide-details">
        <p v-if="book.adaptationSource">
          {{ t("source", { title: book.adaptationSource.title }) }}
        </p>
        <p v-else>{{ t("sourceFreeform") }}</p>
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
                @click="emit('prompt', wholePrompt, 'planning')"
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

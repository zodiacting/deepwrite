<script setup lang="ts">
import { computed, ref, watch, onMounted } from "vue";
import {
  SESSION_PROMPT_MAX_MESSAGE_LENGTH,
  type PlotFusionTurnUsage
} from "@maomaoxiezuo/contracts/renderer";
import { uiMessage } from "../../ui-feedback";
import { compact } from "./plotFusionBudget";
import PlotFusionToolbar from "./PlotFusionToolbar.vue";
import type { FusionController } from "./usePlotFusionSession";
import { t } from "./messages";
const { state } = defineProps<{ state: FusionController }>();
defineEmits<{ incubate: [text: string] }>();
const { session, locked, message, run, rebuild, summary, syncRun } = state;
const { running, slicing, live } = run;
const s = computed(() => session.value!);
const quick = ["outline", "logic", "style", "polish"] as const;
const stream = ref<HTMLElement>();
const composer = ref<HTMLTextAreaElement>();
let pinned = true;
function trackScroll() {
  const el = stream.value!;
  pinned = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
}
watch([() => s.value.sessionId, running], ([, started], [previous]) => {
  if (started || s.value.sessionId !== previous) pinned = true;
});
function follow() {
  if (stream.value && pinned)
    stream.value.scrollTop = stream.value.scrollHeight;
}
onMounted(follow);
watch([() => s.value.turns, () => live.value.text, running], follow, {
  flush: "post"
});
function badge(u: PlotFusionTurnUsage) {
  return t("usage", {
    read: compact(u.cacheReadTokens),
    input: compact(u.inputTokens),
    output: compact(u.outputTokens)
  });
}
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    uiMessage.success(t("copied"));
  } catch {
    uiMessage.warning(t("copyFailed"));
  }
}
function insert(value: string) {
  message.value = [message.value, value].filter(Boolean).join("\n");
  composer.value?.focus();
}
function enter(event: KeyboardEvent) {
  if (
    event.key !== "Enter" ||
    event.shiftKey ||
    event.isComposing ||
    event.keyCode === 229
  )
    return;
  event.preventDefault();
  void state.send();
}
</script>
<template>
  <section class="pf-col pf-chat" :aria-label="t('chat')">
    <PlotFusionToolbar :state="state" />
    <div
      ref="stream"
      class="pf-scroll transient-scrollbar"
      role="log"
      @scroll="trackScroll"
    >
      <div v-if="!s.turns.length && !running" class="pf-empty">
        <h3>{{ t("welcome") }}</h3>
        <p>{{ t("hint") }}</p>
      </div>
      <template v-for="(turn, index) in s.turns" :key="turn.turnId">
        <div
          v-if="
            index > 0 &&
            s.turns[index - 1]?.contextGeneration !== turn.contextGeneration
          "
          class="pf-generation-divider"
          role="separator"
        >
          {{ t("generationDivider") }}
        </div>
        <article class="pf-turn pf-stack">
          <div class="pf-question">
            <div class="pf-prose">{{ turn.userDisplayText }}</div>
            <details>
              <summary class="pf-pill">
                {{
                  t("badge", {
                    n: turn.uiBadge.blockCount,
                    chars: turn.uiBadge.rawTextChars.toLocaleString(),
                    version: turn.uiBadge.treeVersion
                  })
                }}
              </summary>
              <small
                >{{ t("anchor") }} ·
                {{ turn.uiBadge.styleAnchorTitle || t("combined") }} ·
                {{
                  t(
                    turn.uiBadge.cacheRetention === "long"
                      ? "requestedLongCache"
                      : "shortCache"
                  )
                }}</small
              >
            </details>
          </div>
          <div class="pf-prose">{{ turn.assistantContent }}</div>
          <div class="pf-row">
            <small v-if="turn.usage" class="pf-grow">{{
              badge(turn.usage)
            }}</small>
            <button @click="copy(turn.assistantContent)">
              {{ t("copy") }}
            </button>
            <button
              :disabled="locked"
              @click="state.adoptDraft(turn.assistantContent, turn.turnId)"
            >
              {{ t("adoptDraft") }}
            </button>
            <button
              :disabled="locked || !turn.draftTargetSnapshot"
              @click="state.previewReplacement(turn)"
            >
              {{ t("previewReplace") }}
            </button>
            <button
              :disabled="locked"
              :aria-pressed="summary === turn.assistantContent"
              @click="state.setSummary(turn.assistantContent)"
            >
              {{ t("setSummary") }}
            </button>
            <button
              class="pf-pill"
              :disabled="locked"
              @click="$emit('incubate', turn.assistantContent)"
            >
              {{ t("incubate") }}
            </button>
          </div>
        </article>
      </template>
      <article v-if="running && !slicing" class="pf-turn pf-stack">
        <div class="pf-question pf-prose">{{ live.message }}</div>
        <details v-if="live.thinking">
          <summary>{{ t("thinking") }}</summary>
          <small class="pf-prose">{{ live.thinking }}</small>
        </details>
        <div class="pf-prose">{{ live.text || t("writing") }}</div>
      </article>
    </div>
    <div class="pf-bar pf-stack pf-composer">
      <div v-if="state.draftTarget.value" class="pf-draft-target pf-row">
        <small class="pf-grow"
          >{{ t("rewriteTarget") }} · {{ state.draftTarget.value.text }}</small
        >
        <button
          :disabled="locked"
          :aria-label="t('clearTarget')"
          @click="state.clearDraftTarget"
        >
          ×
        </button>
      </div>
      <div class="pf-row">
        <button
          v-for="key in quick"
          :key="key"
          class="pf-pill"
          :disabled="locked"
          @click="insert(t(key))"
        >
          {{ t(key) }}
        </button>
      </div>
      <textarea
        ref="composer"
        v-model="message"
        rows="3"
        :maxlength="SESSION_PROMPT_MAX_MESSAGE_LENGTH"
        :aria-label="t('message')"
        :placeholder="t('placeholder')"
        :disabled="locked"
        @keydown="enter"
      />
      <div class="pf-row">
        <small class="pf-grow">{{
          t(
            rebuild
              ? summary
                ? "withSummary"
                : "clean"
              : slicing
                ? "slicing"
                : "enter"
          )
        }}</small>
        <button
          v-if="syncRun"
          class="pf-solid"
          :disabled="state.busy.value"
          @click="state.refresh"
        >
          {{ t("sync") }}
        </button>
        <button v-else-if="running" class="pf-solid" @click="run.stop">
          {{ t("stop") }}
        </button>
        <button
          v-else
          class="pf-solid"
          :disabled="locked || !message.trim()"
          @click="state.send"
        >
          {{ t("send") }}
        </button>
      </div>
    </div>
  </section>
</template>

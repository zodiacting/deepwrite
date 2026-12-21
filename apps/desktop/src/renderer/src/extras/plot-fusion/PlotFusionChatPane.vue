<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import {
  SESSION_PROMPT_MAX_MESSAGE_LENGTH,
  resolveEffectivePlotNodeIds,
  type ThinkingLevel
} from "@maomaoxiezuo/contracts/renderer";
import type { ModelSelectOption } from "../../utils/modelSelectOptions";
import AppIcon from "../../components/AppIcon.vue";
import ConversationModelConfigSelect from "../../components/ConversationModelConfigSelect.vue";
import StreamedContent from "../../components/StreamedContent.vue";
import { uiMessage } from "../../ui-feedback";
import PlotFusionToolbar from "./PlotFusionToolbar.vue";
import PlotFusionPromptMenu from "./PlotFusionPromptMenu.vue";
import { plotFusionPrompts } from "./plotFusionPrompts";
import type { FusionController } from "./usePlotFusionSession";
import { t } from "./messages";
const props = defineProps<{ state: FusionController; showClose?: boolean }>();
const emit = defineEmits<{
  incubate: [text: string];
  toggleRight: [];
  close: [];
}>();
const state = props.state;
const {
  session,
  locked,
  composerDisabled,
  message,
  run,
  rebuild,
  summary,
  syncRun,
  model,
  models,
  levels,
  thinking,
  temperature,
  temperatures
} = state;
const { running, slicing, live } = run;
const s = computed(() => session.value!);
const effective = computed(() => resolveEffectivePlotNodeIds(s.value.tree));
const anchorName = computed(() => {
  const anchor = s.value.tree.find(
    (node) => effective.value.has(node.nodeId) && node.styleAnchor
  );
  return anchor
    ? (s.value.blocks[anchor.blockId]?.title ?? t("combined"))
    : t("combined");
});
const modelOptions = computed<ModelSelectOption[]>(() =>
  models.value.map((item) => ({
    value: item.id,
    label: item.label,
    group: { key: "models", label: t("modelGroup") }
  }))
);
const thinkingOptions = computed(() =>
  levels.value.map((value) => ({
    value: value as ThinkingLevel,
    label: value === "off" ? t("off") : t("level", { value })
  }))
);
const temperatureOptions = computed(() =>
  temperatures.value.map((value) => ({ value, label: t("temp", { value }) }))
);
const stream = ref<HTMLElement>(),
  composer = ref<HTMLTextAreaElement>();
let pinned = true;
function trackScroll() {
  const el = stream.value;
  if (el) pinned = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
}
function follow() {
  if (stream.value && pinned)
    stream.value.scrollTop = stream.value.scrollHeight;
}
onMounted(follow);
watch([() => s.value.turns, () => live.value.text, running], follow, {
  flush: "post"
});
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    uiMessage.success(t("copied"));
  } catch {
    uiMessage.warning(t("copyFailed"));
  }
}
function insert(text: string) {
  message.value = [message.value, text].filter(Boolean).join("\n");
  composer.value?.focus();
}
function choosePrompt(text: string, id: string) {
  insert(text);
  if (id === "style_sample" && !s.value.includeRawText)
    uiMessage.info(t("rawTip"));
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
  <main class="conversation-pane pf-chat-pane" :aria-label="t('chat')">
    <PlotFusionToolbar
      :state="state"
      :show-close="showClose"
      @toggle-right="emit('toggleRight')"
      @close="emit('close')"
    />
    <div
      ref="stream"
      class="conversation-scroll transient-scrollbar"
      role="log"
      @scroll="trackScroll"
    >
      <div class="message-list">
        <section
          v-if="!s.turns.length && !running"
          class="conversation-empty pf-fusion-empty"
        >
          <AppIcon class="empty-agent-mark" name="logo" :size="36" />
          <h1>{{ t("welcome") }}</h1>
          <p>{{ t("hint") }}</p>
          <div class="empty-suggestions pf-fusion-starters">
            <button
              v-for="promptId in [
                'deep',
                'same_scene',
                'style_sample'
              ] as const"
              :key="promptId"
              type="button"
              :disabled="locked"
              @click="
                choosePrompt(
                  plotFusionPrompts
                    .find((prompt) => prompt.id === promptId)!
                    .build(s),
                  promptId
                )
              "
            >
              <strong>{{
                t(
                  plotFusionPrompts.find((prompt) => prompt.id === promptId)!
                    .titleKey
                )
              }}</strong>
              <small>{{
                t(
                  plotFusionPrompts.find((prompt) => prompt.id === promptId)!
                    .whenKey
                )
              }}</small>
            </button>
          </div>
        </section>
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
          <article class="message is-user pf-message-user">
            <div class="message-body">
              <div class="message-content">
                <div class="message-copy">{{ turn.userDisplayText }}</div>
              </div>
              <details class="pf-receipt">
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
                  {{ turn.uiBadge.styleAnchorTitle || t("combined") }}</small
                >
              </details>
            </div>
          </article>
          <article class="message is-assistant pf-message-assistant">
            <div class="message-body">
              <div class="message-content">
                <StreamedContent
                  :content="turn.assistantContent"
                  format="markdown"
                />
              </div>
              <div class="message-actions pf-message-actions">
                <button
                  type="button"
                  :aria-label="t('copy')"
                  :title="t('copy')"
                  @click="copy(turn.assistantContent)"
                >
                  <AppIcon name="copy" :size="14" />
                </button>
                <button
                  type="button"
                  @click="state.adoptDraft(turn.assistantContent, turn.turnId)"
                >
                  {{ t("adoptDraft") }}
                </button>
                <button
                  v-if="turn.draftTargetSnapshot"
                  type="button"
                  :disabled="locked"
                  @click="state.previewReplacement(turn)"
                >
                  {{ t("previewReplace") }}
                </button>
                <button
                  type="button"
                  :aria-pressed="summary === turn.assistantContent"
                  @click="state.setSummary(turn.assistantContent)"
                >
                  {{ t("setSummary") }}
                </button>
                <button
                  type="button"
                  @click="emit('incubate', turn.assistantContent)"
                >
                  {{ t("incubate") }}
                </button>
              </div>
            </div>
          </article>
        </template>
        <article
          v-if="running && !slicing"
          class="message is-assistant pf-message-assistant"
        >
          <div class="message-body">
            <div v-if="live.message" class="message-content">
              <div class="message-copy">{{ live.message }}</div>
            </div>
            <details v-if="live.thinking" class="pf-thinking">
              <summary>{{ t("thinking") }}</summary>
              <StreamedContent :content="live.thinking" format="markdown" />
            </details>
            <div class="message-content">
              <StreamedContent
                :content="live.text || t('writing')"
                format="markdown"
                :streaming="true"
              />
            </div>
          </div>
        </article>
      </div>
    </div>
    <div class="composer-wrap pf-composer-wrap">
      <div class="composer pf-composer-native">
        <div class="composer-input-surface">
          <div class="composer-editor-reference-list pf-context-chips">
            <span class="pf-context-chip">{{
              t("treeSummary", { n: effective.size, anchor: anchorName })
            }}</span>
            <button
              v-if="state.draftTarget.value"
              class="pf-context-chip pf-target-chip"
              type="button"
              :disabled="locked"
              @click="state.clearDraftTarget"
            >
              {{ t("rewriteTarget") }} · {{ state.draftTarget.value.text }} ×
            </button>
            <button
              v-if="rebuild"
              class="pf-context-chip pf-rebuild-chip"
              type="button"
              :disabled="locked"
              @click="state.toggleRebuild"
            >
              {{ t(summary ? "withSummary" : "clean") }} ·
              {{ t("cancelRebuild") }} ×
            </button>
          </div>
          <textarea
            ref="composer"
            v-model="message"
            class="pf-composer-input"
            rows="3"
            :maxlength="SESSION_PROMPT_MAX_MESSAGE_LENGTH"
            :aria-label="t('message')"
            :placeholder="t('placeholder')"
            :disabled="composerDisabled"
            @keydown="enter"
          />
          <div class="composer-toolbar">
            <div class="composer-tools">
              <ConversationModelConfigSelect
                :selected-model-id="model?.id ?? ''"
                :model-options="modelOptions"
                :thinking-level="thinking"
                :thinking-options="thinkingOptions"
                :temperature="temperature ?? 0"
                :temperature-options="temperatureOptions"
                :shows-temperature="temperature !== undefined"
                :web-search-enabled="false"
                :web-search-available="false"
                :web-search-disabled-reason="t('webSearchUnavailable')"
                :hides-web-search="true"
                :responding="running"
                @select-model="state.selectModel"
                @select-thinking="state.patch({ thinkingLevel: $event })"
                @select-temperature="state.patch({ temperature: $event })"
              />
              <PlotFusionPromptMenu
                :session="s"
                :disabled="locked"
                @choose="choosePrompt"
              />
              <button
                class="pf-raw-toggle"
                type="button"
                :disabled="locked"
                :aria-pressed="s.includeRawText"
                @click="state.patch({ includeRawText: !s.includeRawText })"
              >
                {{
                  t(s.includeRawText ? "rawOn" : "rawOff", {
                    n: effective.size
                  })
                }}
              </button>
            </div>
            <div class="composer-actions">
              <button
                v-if="s.turns.length"
                class="round-tool-button"
                type="button"
                :disabled="locked"
                :aria-label="t(rebuild ? 'cancelRebuild' : 'rebuild')"
                :title="t(rebuild ? 'cancelRebuild' : 'rebuild')"
                :aria-pressed="rebuild"
                @click="state.toggleRebuild"
              >
                <AppIcon name="refresh" :size="15" />
              </button>
              <button
                v-if="syncRun"
                class="send-button"
                type="button"
                :aria-label="t('sync')"
                :title="t('sync')"
                :disabled="state.busy.value"
                @click="state.refresh"
              >
                <AppIcon name="refresh" :size="17" />
              </button>
              <button
                v-else-if="running"
                class="send-button stop-button"
                type="button"
                :aria-label="t('stop')"
                :title="t('stop')"
                @click="run.stop"
              >
                <AppIcon name="stop" :size="15" />
              </button>
              <button
                v-else
                class="send-button"
                type="button"
                :aria-label="t('send')"
                :title="t('send')"
                :disabled="locked || !message.trim()"
                @click="state.send"
              >
                <AppIcon name="arrow-up" :size="18" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </main>
</template>

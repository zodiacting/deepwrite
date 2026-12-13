<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { AgentTeamCatalogView } from "@maomaoxiezuo/contracts/renderer";
import { locale } from "../i18n";
import {
  readBookAgentsMd,
  saveBookStyleAnchor,
  clearBookStyleAnchor,
  migrateBookToOpenStoryDirections,
  type BookAgentsMdInspection
} from "../utils/bookAgentsMd";
import {
  buildBookStyleFingerprintAnchor,
  measureTextRhythmStats
} from "../extras/analysis-ui/styleFingerprintExtractor";
import {
  webnovelDailyWorkflowPrompts,
  webnovelGenreSuiteAnchorBody
} from "../utils/webnovelOnboardingPrompts";
import { blankChoice } from "../utils/storyDrives";
import {
  formatWebnovelHubText,
  type HubTextKey
} from "../utils/webnovelWorkflowHubText";
import {
  DEFAULT_WEBNOVEL_NARRATIVE_MODE,
  type WebnovelNarrativeMode
} from "@maomaoxiezuo/contracts/renderer";
import { saveBookNarrativeMode } from "../utils/bookAgentsMd";
import type { OnboardingWritableBook } from "./WebnovelOnboardingDialog.vue";
import PopupSelect from "./PopupSelect.vue";
import { uiMessage } from "../ui-feedback";

const props = withDefaults(
  defineProps<{
    activeBook: OnboardingWritableBook | null;
    agentTeamCatalog: AgentTeamCatalogView | null;
    cloudSkillNames: readonly { id: string; name: string }[];
    disabled?: boolean | undefined;
  }>(),
  { disabled: false }
);
const openRulesPreview = ref(false);
const emit = defineEmits<{
  openSetup: [];
  createBook: [];
  openTool: [
    tool: "long-book-analysis" | "short-book-analysis" | "style-comparison"
  ];
  dispatchPrompt: [
    payload: {
      prompt: string;
      sendImmediately: boolean;
      role?: "planning" | "drafting" | "review";
    }
  ];
}>();
const inspection = ref<BookAgentsMdInspection | null>(null);
const sampleText = ref("");
const toneNote = ref("");
const proseText = ref("");
const loading = ref(false);
const saving = ref(false);
let requestId = 0;
let narrativeModeRequestId = 0;
const confirmedNarrativeMode = ref<WebnovelNarrativeMode | null>(null);
const optimisticNarrativeMode = ref<WebnovelNarrativeMode | null>(null);
const currentLocale = computed(() =>
  locale.value === "en-US" ? "en-US" : "zh-CN"
);
function ht(key: HubTextKey, params?: Record<string, string | number>): string {
  return formatWebnovelHubText(currentLocale.value, key, params);
}
const prompts = computed(() =>
  webnovelDailyWorkflowPrompts(
    currentLocale.value,
    props.activeBook?.workspaceType ?? "short"
  )
);
const activeNarrativeMode = computed(
  () =>
    optimisticNarrativeMode.value ??
    confirmedNarrativeMode.value ??
    inspection.value?.narrativeMode ??
    DEFAULT_WEBNOVEL_NARRATIVE_MODE
);
const narrativeModeStatus = computed(() => {
  if (
    !inspection.value?.narrativeMode &&
    optimisticNarrativeMode.value === null
  )
    return ht("hubNarrativeModeUnset");
  return ht(
    activeNarrativeMode.value === "shortdrama_adapted"
      ? "hubNarrativeModeShort"
      : "hubNarrativeModeStandard"
  );
});
const narrativeModeOptions = computed(() => [
  {
    value: "shortdrama_adapted",
    label: ht("hubNarrativeModeShort")
  },
  {
    value: "standard_webnovel",
    label: ht("hubNarrativeModeStandard")
  }
]);
const narrativeModeHint = computed(() =>
  ht(
    activeNarrativeMode.value === "shortdrama_adapted"
      ? "hubNarrativeModeShortHint"
      : "hubNarrativeModeStandardHint"
  )
);
const stats = computed(() => measureTextRhythmStats([sampleText.value]));
const characterCount = computed(
  () => Array.from(proseText.value.trim()).length
);
const anchorState = computed(() => inspection.value?.styleAnchorKind ?? "none");
const stateLabel = computed(() =>
  ht(`hubAnchor_${anchorState.value}` as HubTextKey)
);
const bookType = computed(() =>
  props.activeBook?.workspaceType === "long"
    ? ht("hubLongBook")
    : ht("hubShortBook")
);
const boundSkillIds = computed(() => {
  const linked = props.activeBook?.linkedSkillIdsByKind;
  return [
    ...new Set(
      [
        ...(linked?.general ?? []),
        ...(linked?.plot ?? []),
        ...(linked?.style ?? []),
        ...(linked?.other ?? [])
      ]
        .filter((id) => id.startsWith("cloud:"))
        .map((id) => id.slice(6))
    )
  ];
});
const hasExemplar = computed(() =>
  boundSkillIds.value.includes("maomao-webnovel-exemplars")
);
const skillSummary = computed(() => {
  const names = boundSkillIds.value
    .map((id) => props.cloudSkillNames.find((skill) => skill.id === id)?.name)
    .filter((name): name is string => Boolean(name));
  return `${names.length}/${boundSkillIds.value.length} · ${ht("hubExemplar", { state: hasExemplar.value ? ht("hubLegacyReference") : ht("hubVoiceReference") })}`;
});

const openRulesBody = computed(() => {
  const kind = props.activeBook?.workspaceType;
  return kind && kind !== "script"
    ? webnovelGenreSuiteAnchorBody(kind, "", "free", blankChoice())
    : "";
});

async function applyOpenStoryRules(): Promise<void> {
  const book = props.activeBook;
  const api = window.maomaoxiezuo;
  if (!book || book.workspaceType === "script" || !api) return;
  saving.value = true;
  try {
    const result = await migrateBookToOpenStoryDirections(api, book);
    if (!result.ok) throw new Error(result.reason);
    openRulesPreview.value = false;
    await refreshInspection();
    uiMessage.success(
      locale.value === "en-US"
        ? "Generated defaults updated."
        : "系统生成的题材预设已更新。"
    );
  } catch (error) {
    uiMessage.error(
      error instanceof Error
        ? error.message
        : locale.value === "en-US"
          ? "Could not update story defaults."
          : "更新题材预设失败。"
    );
  } finally {
    saving.value = false;
  }
}

async function refreshInspection(): Promise<void> {
  const id = ++requestId;
  narrativeModeRequestId += 1;
  const book = props.activeBook;
  const api = window.maomaoxiezuo;
  inspection.value = null;
  optimisticNarrativeMode.value = null;
  if (!book || !api) return;
  loading.value = true;
  try {
    const result = await readBookAgentsMd(api, book);
    if (id === requestId) {
      inspection.value = result;
      confirmedNarrativeMode.value = result.narrativeMode;
      optimisticNarrativeMode.value = null;
    }
  } catch {
    if (id === requestId) uiMessage.error(ht("hubLoadFailed"));
  } finally {
    if (id === requestId) loading.value = false;
  }
}

async function updateNarrativeMode(mode: WebnovelNarrativeMode): Promise<void> {
  const book = props.activeBook;
  const api = window.maomaoxiezuo;
  if (!book || !api || book.workspaceType === "script") return;
  const request = ++narrativeModeRequestId;
  requestId += 1;
  optimisticNarrativeMode.value = mode;
  try {
    const saved = await saveBookNarrativeMode(
      api,
      book,
      mode,
      currentLocale.value
    );
    if (request !== narrativeModeRequestId) return;
    if (!saved.ok) throw new Error(saved.reason);
    if (inspection.value)
      inspection.value = {
        ...inspection.value,
        narrativeMode: mode,
        totalCharCount: saved.totalChars
      };
    confirmedNarrativeMode.value = mode;
    optimisticNarrativeMode.value = null;
    uiMessage.success(ht("hubNarrativeModeSaved"));
  } catch {
    if (request !== narrativeModeRequestId) return;
    optimisticNarrativeMode.value = null;
    uiMessage.error(ht("hubNarrativeModeSaveFailed"));
  }
}
watch(
  () =>
    props.activeBook
      ? `${props.activeBook.workspaceType}:${props.activeBook.id}`
      : "",
  () => {
    confirmedNarrativeMode.value = null;
    optimisticNarrativeMode.value = null;
    void refreshInspection();
  },
  { immediate: true }
);

async function saveFingerprint(): Promise<void> {
  const book = props.activeBook;
  const api = window.maomaoxiezuo;
  if (!book || !api || !stats.value || saving.value) return;
  saving.value = true;
  try {
    const anchor = buildBookStyleFingerprintAnchor({
      sourceLabel: ht("hubLocalSample"),
      sampleTexts: [sampleText.value],
      ...(toneNote.value.trim()
        ? { analysisMarkdown: toneNote.value.trim() }
        : {})
    });
    const result = await saveBookStyleAnchor(api, book, anchor);
    if (!result.ok) throw new Error(ht("hubSaveFailed"));
    await refreshInspection();
    sampleText.value = "";
    uiMessage.success(ht("hubFingerprintSaved"));
  } catch {
    uiMessage.error(ht("hubSaveFailed"));
  } finally {
    saving.value = false;
  }
}
async function saveAuthorProse(): Promise<void> {
  const book = props.activeBook;
  const api = window.maomaoxiezuo;
  const excerpt = proseText.value.trim();
  if (!book || !api || !excerpt || saving.value) return;
  saving.value = true;
  try {
    const result = await saveBookStyleAnchor(api, book, excerpt);
    if (!result.ok) throw new Error(ht("hubSaveFailed"));
    await refreshInspection();
    proseText.value = "";
    uiMessage.success(ht("hubAuthorSaved"));
  } catch {
    uiMessage.error(ht("hubSaveFailed"));
  } finally {
    saving.value = false;
  }
}
async function clearAnchor(): Promise<void> {
  const book = props.activeBook;
  const api = window.maomaoxiezuo;
  if (!book || !api || saving.value) return;
  saving.value = true;
  try {
    const result = await clearBookStyleAnchor(api, book);
    if (!result.ok) throw new Error(ht("hubSaveFailed"));
    await refreshInspection();
    uiMessage.success(ht("hubCleared"));
  } catch {
    uiMessage.error(ht("hubSaveFailed"));
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <div class="hub" :aria-busy="loading">
    <section class="stage">
      <header>
        <span>1</span>
        <h3>{{ ht("hubStageOne") }}</h3>
      </header>
      <p class="book-line">
        {{
          activeBook ? `${bookType} · 《${activeBook.title}》` : ht("hubNoBook")
        }}
      </p>
      <label
        v-if="activeBook && activeBook.workspaceType !== 'script'"
        class="narrative-mode-control"
      >
        <span
          >{{ ht("hubNarrativeModeLabel") }} · {{ narrativeModeStatus }}</span
        >
        <PopupSelect
          :model-value="activeNarrativeMode"
          :options="narrativeModeOptions"
          :accessible-label="ht('hubNarrativeModeLabel')"
          :disabled="disabled"
          :menu-z-index="2100"
          @update:model-value="
            updateNarrativeMode(String($event) as WebnovelNarrativeMode)
          "
        />
        <small>{{ narrativeModeHint }}</small>
      </label>
      <details
        v-if="
          activeBook &&
          activeBook.workspaceType !== 'script' &&
          (inspection?.hasTrackPreset ||
            inspection?.generatedStoryRulesPreview ||
            inspection?.styleAnchorKind === 'initial_preset')
        "
        class="open-rules-migration"
        :open="openRulesPreview"
        @toggle="
          openRulesPreview = ($event.currentTarget as HTMLDetailsElement).open
        "
      >
        <summary>
          {{
            locale === "en-US"
              ? "Review generated story presets"
              : "查看系统生成的题材预设"
          }}
        </summary>
        <p>
          {{
            locale === "en-US"
              ? "The preview removes only the generated track and direction rules, keeps your custom AGENTS.md text, selected samples, prose and narrative view mode, then sets story drive to free writing. Nothing is saved until you apply this change."
              : "预览会删除系统生成的赛道和题材规则，保留你写的 AGENTS.md 内容、文风样章和创作视角，并将驱动设为自由创作。点击确认前不会保存。"
          }}
        </p>
        <h4>
          {{
            locale === "en-US" ? "Current generated rules" : "当前系统生成规则"
          }}
        </h4>
        <pre>{{
          inspection?.generatedStoryRulesPreview ||
          inspection?.trackPresetPreview ||
          (locale === "en-US" ? "Legacy style header only" : "仅有旧版文风头部")
        }}</pre>
        <h4>{{ locale === "en-US" ? "Replacement preview" : "替换预览" }}</h4>
        <pre>{{ openRulesBody }}</pre>
        <button
          type="button"
          :disabled="disabled || saving"
          @click="applyOpenStoryRules"
        >
          {{ locale === "en-US" ? "Apply migration" : "确认更新系统预设" }}
        </button>
      </details>
      <div class="status-grid">
        <p>
          {{ ht("hubSummarySkills") }}: <b>{{ skillSummary }}</b>
        </p>
      </div>
      <div class="actions">
        <template v-if="activeBook">
          <button type="button" :disabled="disabled" @click="emit('openSetup')">
            {{ ht("hubEditSetup") }}</button
          ><button
            type="button"
            class="primary"
            :disabled="disabled"
            @click="emit('createBook')"
          >
            {{ ht("hubNewActiveBook") }}
          </button>
        </template>
        <template v-else>
          <button
            type="button"
            class="primary"
            :disabled="disabled"
            @click="emit('createBook')"
          >
            {{ ht("hubGoCreate") }}
          </button>
          <button type="button" :disabled="disabled" @click="emit('openSetup')">
            {{ ht("hubConfigureDefaults") }}
          </button>
        </template>
      </div>
    </section>
    <section class="stage">
      <header>
        <span>2</span>
        <h3>{{ ht("hubStageTwo") }}</h3>
        <em>{{ stateLabel }}</em>
      </header>
      <details v-if="inspection?.styleAnchorText">
        <summary>
          {{
            ht("hubAnchorPreview", { count: inspection.styleAnchorCharCount })
          }}
        </summary>
        <pre>{{ inspection.styleAnchorText }}</pre>
        <button
          type="button"
          :disabled="disabled || saving"
          @click="clearAnchor"
        >
          {{ ht("hubClearAnchor") }}
        </button>
      </details>
      <label
        >{{ ht("hubSampleLabel")
        }}<textarea
          v-model="sampleText"
          rows="4"
          :disabled="disabled"
          :placeholder="ht('hubSamplePlaceholder')"
        />
      </label>
      <div v-if="stats" class="stats">
        <span>{{
          ht("hubStats", {
            chars: stats.charCount,
            sentence: stats.avgSentenceLength,
            short: stats.shortSentenceRatio,
            paragraph: stats.shortParagraphRatio,
            dialogue: stats.dialogueRatio
          })
        }}</span>
      </div>
      <input
        v-model="toneNote"
        :disabled="disabled"
        :placeholder="ht('hubTonePlaceholder')"
      />
      <div class="actions">
        <button
          class="primary"
          type="button"
          :disabled="disabled || saving || !stats"
          @click="saveFingerprint"
        >
          {{ ht("hubFingerprint") }}</button
        ><button
          type="button"
          :disabled="disabled"
          @click="emit('openTool', 'long-book-analysis')"
        >
          {{ ht("hubLongAnalysis") }}</button
        ><button
          type="button"
          :disabled="disabled"
          @click="emit('openTool', 'short-book-analysis')"
        >
          {{ ht("hubShortAnalysis") }}</button
        ><button
          type="button"
          :disabled="disabled"
          @click="emit('openTool', 'style-comparison')"
        >
          {{ ht("hubStyleCompare") }}
        </button>
      </div>
      <p class="local-note">{{ ht("hubLocalOnly") }}</p>
    </section>
    <section class="stage">
      <header>
        <span>3</span>
        <h3>{{ ht("hubStageThree") }}</h3>
      </header>
      <p>{{ ht("hubAuthorExplain") }}</p>
      <label
        >{{ ht("hubAuthorLabel")
        }}<textarea
          v-model="proseText"
          rows="4"
          maxlength="1500"
          :disabled="disabled"
          :placeholder="ht('hubAuthorPlaceholder')"
        />
      </label>
      <div class="actions">
        <small>{{ ht("hubCount", { value: characterCount }) }}</small
        ><button
          class="primary"
          type="button"
          :disabled="disabled || saving || !proseText.trim()"
          @click="saveAuthorProse"
        >
          {{ ht("hubAuthorButton") }}
        </button>
      </div>
    </section>
    <section class="stage">
      <header>
        <span>4</span>
        <h3>{{ ht("hubStageFour") }}</h3>
      </header>
      <article v-for="prompt in prompts" :key="prompt.id" class="prompt-card">
        <div>
          <b>{{ prompt.title }}</b>
          <p>{{ prompt.description }}</p>
        </div>
        <button
          type="button"
          :disabled="disabled"
          @click="
            emit('dispatchPrompt', {
              prompt: prompt.prompt,
              role:
                prompt.id === 'ecg_review'
                  ? 'review'
                  : ['slow_draft', 'two_part_draft'].includes(prompt.id)
                    ? 'drafting'
                    : 'planning',
              sendImmediately: false
            })
          "
        >
          {{ ht("hubFill") }}</button
        ><button
          class="primary"
          type="button"
          :disabled="disabled"
          @click="
            emit('dispatchPrompt', {
              prompt: prompt.prompt,
              role:
                prompt.id === 'ecg_review'
                  ? 'review'
                  : ['slow_draft', 'two_part_draft'].includes(prompt.id)
                    ? 'drafting'
                    : 'planning',
              sendImmediately: true
            })
          "
        >
          {{ ht("hubSend") }}
        </button>
      </article>
    </section>
  </div>
</template>

<style scoped>
.hub {
  display: grid;
  gap: 12px;
  padding: 14px 18px 22px;
  overflow-y: auto;
  min-height: 0;
  color: var(--text-primary);
}
.stage {
  border: 1px solid var(--theme-line-soft);
  border-radius: 6px;
  padding: 12px;
  background: var(--surface-main);
}
.stage header {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}
.stage header > span {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 12px;
}
.stage h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
}
.stage em {
  margin-left: auto;
  font-style: normal;
  color: var(--accent);
  font-size: 12px;
}
.book-line {
  margin: 0 0 10px;
  font-weight: 600;
}
.narrative-mode-control {
  display: grid;
  grid-template-columns: auto minmax(190px, 280px);
  align-items: center;
  gap: 7px 12px;
  margin: 0 0 10px;
  color: var(--text-primary);
  font-size: 12px;
}
.narrative-mode-control small {
  grid-column: 1 / -1;
  color: var(--text-tertiary);
}
.status-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.status-grid p {
  margin: 0;
  padding: 8px;
  background: var(--surface-muted);
  border-radius: 4px;
  font-size: 12px;
}
.status-grid b,
.status-grid small {
  display: block;
  margin-top: 3px;
}
.status-grid small {
  color: var(--text-tertiary);
}
.actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 9px;
}
.actions button,
.stage button,
.prompt-card button {
  min-height: 30px;
  padding: 5px 9px;
  border: 1px solid var(--theme-line);
  border-radius: 5px;
  background: var(--surface-raised);
  color: var(--text-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.actions .primary,
.stage button.primary,
.prompt-card button.primary {
  border-color: #252525;
  background: #252525;
  color: #fff;
}
.stage button:disabled,
.actions button:disabled {
  opacity: 0.5;
  cursor: default;
}
.caution {
  margin: 8px 0 0;
  color: var(--text-secondary);
  font-size: 12px;
}
.local-note {
  margin: 7px 0 0;
  color: var(--text-tertiary);
  font-size: 11px;
}
.stage label {
  display: grid;
  gap: 5px;
  margin-top: 9px;
  color: var(--text-secondary);
  font-size: 12px;
}
.stage textarea,
.stage input {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--theme-line);
  border-radius: 5px;
  background: var(--surface-raised);
  color: var(--text-primary);
  padding: 8px;
  font: inherit;
  resize: vertical;
}
.stage input {
  height: 34px;
  margin-top: 8px;
}
.stats {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.stats span {
  padding: 4px 7px;
  border-radius: 4px;
  background: var(--surface-selected);
  color: var(--text-secondary);
  font-size: 11px;
}
details {
  margin: 8px 0;
}
details summary {
  cursor: pointer;
  color: var(--text-secondary);
  font-size: 12px;
}
details pre {
  max-height: 130px;
  overflow: auto;
  white-space: pre-wrap;
  color: var(--text-secondary);
  font: 12px/1.5 inherit;
}
details button {
  margin-top: 6px;
}
.stage > p {
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.55;
}
.prompt-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 7px;
  padding: 8px 0;
  border-top: 1px solid var(--theme-line-soft);
}
.prompt-card b {
  font-size: 12px;
}
.prompt-card p {
  margin: 3px 0 0;
  color: var(--text-tertiary);
  font-size: 11px;
}
.actions small {
  margin-right: auto;
  color: var(--text-tertiary);
}
</style>

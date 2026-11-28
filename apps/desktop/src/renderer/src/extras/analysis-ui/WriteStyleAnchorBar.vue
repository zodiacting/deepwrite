<script setup lang="ts">
import {
  upsertStyleAnchorInAgentsMd,
  type StyleComparisonResult
} from "@maomaoxiezuo/contracts/renderer";
import { computed, ref, watch } from "vue";
import PopupSelect from "../../components/PopupSelect.vue";
import { createScopedTranslator } from "../../i18n";
import { formatError } from "../../i18n/errors";
import {
  mergeBookAgentsMd,
  writableBookKey,
  type WritableBook
} from "../../utils/bookAgentsMd";
import { uiMessage } from "../../ui-feedback";
import {
  buildBookStyleFingerprintAnchor,
  measureTextRhythmStats
} from "./styleFingerprintExtractor";

const analysisT = createScopedTranslator("extras.analysisUi");
const bookT = createScopedTranslator("extras.webnovelPolish");
const props = defineProps<{
  writableBooks: readonly WritableBook[];
  activeBookKey: string | null;
  sourceLabel?: string | undefined;
  analysisMarkdown?: string | undefined;
  comparisonResult?: StyleComparisonResult | undefined;
  sampleTexts?: readonly string[] | undefined;
  disabled?: boolean | undefined;
}>();

const targetBookKey = ref("");
const targetBookChosen = ref(false);
const saving = ref(false);
const targetBook = computed(() =>
  props.writableBooks.find(
    (book) => writableBookKey(book) === targetBookKey.value
  )
);
const rhythmStats = computed(() =>
  measureTextRhythmStats(props.sampleTexts ?? [])
);
const anchor = computed(() =>
  buildBookStyleFingerprintAnchor({
    ...(props.sourceLabel !== undefined
      ? { sourceLabel: props.sourceLabel }
      : {}),
    ...(props.analysisMarkdown !== undefined
      ? { analysisMarkdown: props.analysisMarkdown }
      : {}),
    ...(props.comparisonResult !== undefined
      ? { comparisonResult: props.comparisonResult }
      : {}),
    ...(props.sampleTexts !== undefined
      ? { sampleTexts: props.sampleTexts }
      : {})
  })
);

watch(
  () => [props.writableBooks, props.activeBookKey] as const,
  ([books, active]) => {
    if (
      targetBookChosen.value &&
      books.some((book) => writableBookKey(book) === targetBookKey.value)
    )
      return;
    targetBookChosen.value = false;
    targetBookKey.value = books.some((book) => writableBookKey(book) === active)
      ? (active ?? "")
      : books[0]
        ? writableBookKey(books[0])
        : "";
  },
  { immediate: true }
);

async function writeStyleFingerprint(): Promise<void> {
  const book = targetBook.value;
  if (!book || props.disabled || saving.value) return;
  const api = window.maomaoxiezuo;
  if (!api) {
    uiMessage.error(bookT("rulesFailed"));
    return;
  }
  saving.value = true;
  try {
    const result = await mergeBookAgentsMd(api, book, (current) =>
      upsertStyleAnchorInAgentsMd(current, anchor.value)
    );
    if (!result.ok) {
      if (result.reason === "exceeds_limit")
        uiMessage.warning(bookT("exceedsLimit"));
      else uiMessage.error(bookT("rulesFailed"));
      return;
    }
    uiMessage.success(analysisT("styleFingerprintSaved"));
  } catch (error) {
    uiMessage.error(formatError(error, bookT("rulesFailed")));
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <section class="write-style-anchor-bar">
    <h3>{{ bookT("bookRulesHeading") }}</h3>
    <p v-if="rhythmStats" class="write-style-anchor-hint">
      {{
        analysisT("styleFingerprintPreview", {
          sentence: rhythmStats.avgSentenceLength.toFixed(1),
          dialogue: rhythmStats.dialogueRatio
        })
      }}
    </p>
    <div class="write-style-anchor-controls">
      <label>
        <span>{{ bookT("targetBook") }}</span>
        <PopupSelect
          v-model="targetBookKey"
          :options="
            writableBooks.map((book) => ({
              value: writableBookKey(book),
              label: book.title
            }))
          "
          :accessible-label="bookT('targetBook')"
          :placeholder="
            writableBooks.length ? bookT('chooseBook') : bookT('noBooks')
          "
          :disabled="saving || Boolean(disabled) || writableBooks.length === 0"
          @change="targetBookChosen = true"
        />
      </label>
      <button
        class="analysis-primary-button"
        type="button"
        :disabled="saving || Boolean(disabled) || !targetBook"
        @click="writeStyleFingerprint"
      >
        {{
          saving
            ? analysisT("writingStyleFingerprint")
            : analysisT("writeStyleFingerprint")
        }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.write-style-anchor-bar {
  display: grid;
  gap: 8px;
  margin-top: 16px;
  padding: 12px;
  border: 1px solid var(--theme-line-soft);
  border-radius: 10px;
  background: var(--surface-muted);
}

.write-style-anchor-bar h3 {
  margin: 0;
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 650;
}

.write-style-anchor-hint {
  margin: 0;
  color: var(--text-tertiary);
  font-size: 12px;
  line-height: 1.45;
}

.write-style-anchor-controls {
  display: flex;
  align-items: end;
  gap: 10px;
}

.write-style-anchor-controls label {
  display: grid;
  flex: 1;
  min-width: 0;
  gap: 5px;
  color: var(--text-secondary);
  font-size: 12px;
}

.write-style-anchor-controls button {
  flex: 0 0 auto;
}

@media (max-width: 560px) {
  .write-style-anchor-controls {
    align-items: stretch;
    flex-direction: column;
  }
}
</style>

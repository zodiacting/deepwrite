<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import { createScopedTranslator } from "../i18n";
import { uiMessage } from "../ui-feedback";
import {
  useFusionProgress,
  type ReadingProps
} from "../composables/useFusionProgress";
import { maxCalls, suggestPair, type Discovery } from "../utils/fusionProgress";
import type { Highlight } from "../utils/smartFusion";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<
  ReadingProps & { rows: Highlight[]; blocked: boolean }
>();
const emit = defineEmits<{ add: [row: Highlight] }>();
const t = createScopedTranslator("components.longWorkspaceModule");
const {
  tracks,
  loading,
  running,
  stopping,
  locked,
  canRun,
  consent,
  budget,
  opening,
  status,
  current,
  plan,
  tokens,
  chat,
  models,
  busy,
  model,
  refresh,
  start,
  evidence,
  clear
} = useFusionProgress(props);
const discoveries = computed(() =>
  tracks.value
    .flatMap((track) =>
      track.progress.findings.map((finding) => ({ track, finding }))
    )
    .sort((a, b) => a.finding.ordinal - b.finding.ordinal)
);
const count = computed(() => discoveries.value.length);
const pair = computed(() => suggestPair(discoveries.value));
const labels = {
  stakes: "fpStakes",
  reversal: "fpReversal",
  bond: "fpBond",
  growth: "fpGrowth",
  mystery: "fpMystery"
} as const;
const visible = ref(10),
  checking = ref(false);
const review = shallowRef<{ key: string; row: Highlight }>();
watch([() => props.books, () => props.shelfKey], () => {
  review.value = undefined;
  visible.value = 10;
});
function key(item: Discovery) {
  return `${item.track.book.key}:${item.finding.ordinal}`;
}
function added(item: Discovery) {
  return props.rows.some(
    (r) =>
      r.clip.page.book.key === item.track.book.key &&
      r.clip.start ===
        item.track.segments[item.finding.ordinal]!.offset +
          item.finding.start &&
      r.clip.page.chapterId ===
        item.track.segments[item.finding.ordinal]!.chapterId
  );
}
async function inspect(items: readonly Discovery[], add = false) {
  if (checking.value || props.blocked) return;
  checking.value = true;
  try {
    const results: Highlight[] = [];
    for (const item of items) {
      if (!add || !added(item)) results.push(await evidence(item));
    }
    if (props.blocked) return;
    if (add) results.forEach((row) => emit("add", row));
    else review.value = { key: key(items[0]!), row: results[0]! };
  } catch {
    uiMessage.warning(t("sfStale"));
  } finally {
    checking.value = false;
  }
}
defineExpose({ count, running, checking });
</script>
<template>
  <div class="content transient-scrollbar sf-stack">
    <div class="choices">
      <h3>{{ t("fpTitle") }}</h3>
      <small>{{ t("fpWorkflow") }}</small>
    </div>
    <p v-if="!books.length" class="sf-empty">{{ t("fpEmpty") }}</p>
    <template v-else>
      <div class="choices">
        <small v-if="!shelfKey">{{ t("geneLoadError") }}</small
        ><small v-else>{{ t("fpScope") }}</small
        ><button v-if="!tracks.length" :disabled="locked" @click="refresh">
          {{ t(loading ? "fpLoading" : "fpReload") }}
        </button>
      </div>
      <div v-for="track of tracks" :key="track.book.key" class="fp-row choices">
        <strong>{{ track.book.title }} · {{ track.book.version }}</strong>
        <small>{{
          t("fpCoverage", {
            done: track.progress.completed,
            total: track.segments.length,
            count: track.progress.findings.length
          })
        }}</small>
        <progress
          :value="track.progress.completed"
          :max="track.segments.length || 1"
          :aria-label="track.book.title"
        />
        <button
          v-if="track.progress.completed"
          :disabled="locked || checking"
          @click="
            review = undefined;
            clear(track);
          "
        >
          {{ t("fpReset") }}
        </button>
      </div>
      <details v-if="tracks.some((track) => track.progress.completed)">
        <summary>{{ t("fpHistory") }}</summary>
        <template v-for="track in tracks" :key="track.book.key"
          ><details v-if="track.progress.completed">
            <summary>
              {{ track.book.title }} · {{ track.progress.completed }}
            </summary>
            <div
              v-for="seg in track.segments.slice(
                Math.max(0, track.progress.completed - 20),
                track.progress.completed
              )"
              :key="`${seg.chapterId}:${seg.offset}`"
            >
              {{ seg.title }} ·
              {{
                t("sfRange", {
                  start: seg.offset + 1,
                  end: seg.offset + seg.length
                })
              }}
            </div>
          </details></template
        >
      </details>
      <article v-if="tracks.length">
        <div class="choices">
          <button
            :aria-pressed="opening"
            :disabled="locked"
            @click="opening = true"
          >
            {{ t("fpOpening") }}
          </button>
          <button
            :aria-pressed="!opening"
            :disabled="locked"
            @click="opening = false"
          >
            {{ t("fpContinue") }}
          </button>
          <label
            >{{ t("fpBudget") }}
            <input
              v-model.number="budget"
              type="number"
              name="budget"
              min="1"
              :max="maxCalls"
              :disabled="locked"
          /></label>
          <PopupSelect
            :model-value="model"
            :options="models"
            :placeholder="t('incNoModel')"
            :accessible-label="t('incModel')"
            :disabled="locked"
            @update:model-value="chat.selectModel(String($event))"
          />
        </div>
        <small v-if="!models.length">{{ t("incNoModel") }}</small>
        <template v-if="!running && plan.length">
          <details>
            <summary>{{ t("fpPlan", { count: plan.length, tokens }) }}</summary>
            <details
              v-for="(step, i) of plan"
              :key="`${step.track.book.key}:${step.ordinal}`"
            >
              <summary>
                {{ i + 1 }} · {{ step.track.book.title }} ·
                {{ step.page.chapter }} ·
                {{
                  t("sfRange", {
                    start: step.page.offset + 1,
                    end: step.page.offset + [...step.page.content].length
                  })
                }}
              </summary>
              <blockquote>{{ step.page.content }}</blockquote>
            </details>
          </details>
          <div class="choices">
            <label class="sf-check"
              ><input
                v-model="consent"
                name="batch-consent"
                type="checkbox"
                :disabled="locked"
              />{{ t("fpConsent", { count: plan.length }) }}</label
            >
            <button
              class="primary"
              :disabled="!canRun || blocked"
              @click="start"
            >
              {{ t("fpStart") }}
            </button>
          </div>
        </template>
        <small v-else-if="!running">{{
          t(
            !Number.isInteger(budget) || budget < 1 || budget > maxCalls
              ? "fpInvalid"
              : opening
                ? "fpNext"
                : "fpEnd"
          )
        }}</small>
        <div v-if="running || busy" class="choices" aria-live="polite">
          <strong
            >{{ current?.track.book.title }} ·
            {{ current?.page.chapter }}</strong
          >
          <button
            v-if="running"
            class="new"
            :disabled="stopping"
            @click="stopping = true"
          >
            {{ t(stopping ? "fpStopping" : "fpPause") }}
          </button>
          <button
            v-if="chat.canStop.value"
            @click="
              stopping = true;
              chat.stopGeneration();
            "
          >
            {{ t("incStop") }}
          </button>
        </div>
        <small v-if="status" role="status">{{ status }}</small
        ><small>{{ t("fpLifecycle") }}</small>
      </article>
      <article v-if="pair" class="sf-result">
        <h3>{{ t("fpPair") }}</h3>
        <div v-for="item of pair" :key="key(item)">
          {{ item.track.book.title }} · {{ t(labels[item.finding.kind]) }}：{{
            item.finding.focus
          }}
        </div>
        <small>{{
          t(
            pair[0].finding.kind === pair[1].finding.kind
              ? "fpParallel"
              : "fpComplement"
          )
        }}</small>
        <div>
          <button
            class="primary"
            :disabled="blocked || checking || pair.every(added)"
            @click="inspect(pair, true)"
          >
            {{ t("fpTakePair") }}
          </button>
        </div>
      </article>
      <h3 v-if="count">{{ t("fpFound", { count }) }}</h3>
      <article v-for="item of discoveries.slice(0, visible)" :key="key(item)">
        <strong
          >{{ item.track.book.title }} ·
          {{ item.track.segments[item.finding.ordinal]?.title }} ·
          {{ t(labels[item.finding.kind]) }}</strong
        >
        <div>{{ t("sfEvent") }} {{ item.finding.event }}</div>
        <div>{{ t("sfAppeal") }} {{ item.finding.appeal }}</div>
        <b>{{ t("sfMechanism") }} {{ item.finding.focus }}</b>
        <div v-if="review?.key === key(item)">
          <blockquote>{{ review.row.clip.text }}</blockquote>
          <details>
            <summary>{{ t("sfContext") }}</summary>
            <div class="sf-context">{{ review.row.clip.page.content }}</div>
          </details>
        </div>
        <div class="choices">
          <button :disabled="checking || blocked" @click="inspect([item])">
            {{ t("fpEvidence") }}</button
          ><button
            :disabled="checking || blocked || added(item)"
            @click="inspect([item], true)"
          >
            {{ t(added(item) ? "sfCaseAdded" : "sfTakeCase") }}
          </button>
        </div>
      </article>
      <button v-if="count > visible" @click="visible += 10">
        {{ t("fpMore") }}
      </button>
    </template>
  </div>
</template>
<style scoped>
.fp-row {
  border-bottom: 1px solid var(--theme-line-soft);
  padding-block: 6px;
}
.fp-row strong {
  flex: 1 1 190px;
}
progress {
  width: 90px;
  height: 7px;
  accent-color: var(--accent);
}
input[type="number"] {
  width: 76px;
}
</style>

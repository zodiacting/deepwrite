<script setup lang="ts">
import { computed, ref } from "vue";
import {
  FUSION_IDEA_LIMITS,
  FusionDecisionsSchema,
  fusionFork,
  type FusionDecision,
  type FusionIdeaDraft,
  type FusionReview,
  type ModelSettings
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { uiMessage } from "../ui-feedback";
import {
  existingChoice,
  competingChoice,
  type ReviewedIdea
} from "../utils/fusionDecisions";
import FusionDecisionSource from "./FusionDecisionSource.vue";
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
  save: [review: ReviewedIdea];
}>();
const source = ref<InstanceType<typeof FusionDecisionSource>>();
const copy = () => props.decisions.map((row) => ({ ...row }));
const rows = ref(copy());
type Revision = Pick<FusionReview["edits"][number], "field" | "value">;
const changes = ref<Revision[]>([]);
function promote(i: number) {
  const swapped = fusionFork(rows.value, i);
  if (!swapped || props.locked) return;
  rows.value = swapped;
  changes.value = [{ field: "synopsis", value: props.draft.synopsis }];
}
const lingering = computed(() => {
  const revised = { ...props.draft };
  for (const { field, value } of changes.value) revised[field] = value;
  return rows.value.filter(
    (row) =>
      ["alternative", "rejected"].includes(row.status) &&
      row.text.trim() &&
      Object.values(revised).some((text) => text.includes(row.text.trim()))
  );
});
const queue = ref<
  (FusionReview["decisions"][number] | FusionReview["edits"][number])[]
>([]);
const item = computed(() => queue.value[0]);
const collision = computed(() =>
  item.value && "topic" in item.value
    ? competingChoice(rows.value, item.value)
    : null
);
const statuses = computed(() =>
  (["confirmed", "rejected", "pending", "alternative"] as const).map(
    (value) => ({ value, label: t(`mem_${value}`) })
  )
);
const valid = computed(
  () => FusionDecisionsSchema.safeParse(rows.value).success
);
const changed = computed(
  () =>
    !!changes.value.length ||
    JSON.stringify(rows.value) !== JSON.stringify(props.decisions)
);
const reviewed = ref(false);
const fork = ref<FusionDecision>();
const index = computed(() =>
  fork.value ? rows.value.indexOf(fork.value) : -1
);
const preview = computed(() => fusionFork(rows.value, index.value));
function review(result: FusionReview) {
  queue.value = [...result.decisions, ...result.edits];
  reviewed.value = true;
}
function accept() {
  const next = item.value;
  if (!next || props.locked) return;
  if ("field" in next)
    changes.value.push({ field: next.field, value: next.value });
  else {
    const { topic, text, status } = next;
    const i = existingChoice(rows.value, next);
    if (i < 0 && rows.value.length >= 48)
      return uiMessage.warning(t("memInvalid"));
    rows.value.splice(i < 0 ? rows.value.length : i, i < 0 ? 0 : 1, {
      topic,
      text,
      status
    });
  }
  queue.value.shift();
}
function reset() {
  queue.value = [];
  changes.value = [];
  rows.value = copy();
  fork.value = undefined;
  reviewed.value = false;
  source.value?.reset();
}
function save() {
  if (!valid.value || props.locked || !changed.value || queue.value.length)
    return;
  if (reviewed.value && !source.value?.current())
    return uiMessage.warning(t("memStale"));
  const draft = { ...props.draft };
  for (const edit of changes.value) draft[edit.field] = edit.value;
  emit("save", {
    draft,
    decisions: rows.value,
    ...(preview.value ? { branchIndex: index.value } : {})
  });
}
defineExpose({
  dirty: computed(
    () => changed.value || !!queue.value.length || !!source.value?.dirty
  )
});
</script>
<template>
  <div class="memory">
    <h3>{{ t("memTitle", { title: draft.title }) }}</h3>
    <FusionDecisionSource
      v-show="!reviewed && !changed"
      ref="source"
      :draft="draft"
      :decisions="decisions"
      :discussion="discussion"
      :settings="settings"
      :verify="verify"
      :locked="locked || reviewed || changed"
      @review="review"
      @busy="emit('busy', $event)"
    />
    <section v-if="item" class="choice-card" aria-live="polite">
      <strong>{{ t("memQueue", { count: queue.length }) }}</strong>
      <p>{{ t("memQuote", { n: item.source, quote: item.quote }) }}</p>
      <p v-if="item.conflict" class="dispute">
        {{ t("memConflict", { text: item.conflict }) }}
      </p>
      <p v-if="collision" class="dispute">
        {{
          t("memPrevious", {
            status: t(`mem_${collision.status}`),
            text: collision.text
          })
        }}
      </p>
      <strong v-if="'topic' in item"
        >{{ t(`mem_${item.status}`) }} · {{ item.topic }}：{{
          item.text
        }}</strong
      >
      <template v-else>
        <strong>{{ t(`incField_${item.field}`) }}</strong>
        <small>{{ t("memOld") }}</small>
        <div class="output">{{ draft[item.field] || "—" }}</div>
        <small>{{ t("memNew") }}</small>
        <div class="output revised">{{ item.value }}</div>
      </template>
      <div class="choices">
        <button class="primary" :disabled="locked" @click="accept">
          {{ t(collision || item.conflict ? "memResolve" : "memAccept") }}
        </button>
        <button :disabled="locked" @click="queue.shift()">
          {{ t("memSkip") }}
        </button>
      </div>
    </section>
    <h3>{{ t("memSummary", { count: rows.length }) }}</h3>
    <p>{{ t("memGuide") }}</p>
    <section v-for="(row, i) in rows" :key="i" class="choice-card">
      <div class="choices">
        <PopupSelect
          :options="statuses"
          :model-value="row.status"
          :accessible-label="t('memStatus')"
          :disabled="locked || !!item"
          @update:model-value="
            row.status = $event as FusionDecision['status'];
            fork = undefined;
          "
        />
        <input
          v-model="row.topic"
          :name="`topic-${i}`"
          :aria-label="t('memTopic')"
          :placeholder="t('memTopic')"
          :maxlength="60"
          :disabled="locked || !!item"
        />
        <button
          :disabled="locked || !!item"
          @click="
            rows.splice(i, 1);
            fork = undefined;
          "
        >
          {{ t("memRemove") }}
        </button>
      </div>
      <textarea
        v-model="row.text"
        :name="`choice-${i}`"
        :aria-label="t('memText')"
        :placeholder="t('memText')"
        :disabled="locked || !!item"
        :maxlength="320"
        rows="2"
      />
      <p v-if="competingChoice(rows, row)" class="dispute">
        {{ t("memClash") }}
      </p>
      <button
        v-if="!item && !changed && fusionFork(rows, i)"
        :disabled="locked"
        @click="promote(i)"
      >
        {{ t("memPromote") }}
      </button>
      <button
        v-if="!item && valid && changed && fusionFork(rows, i)"
        :aria-pressed="fork === row && !!preview"
        :disabled="locked"
        @click="fork = fork === row ? undefined : row"
      >
        {{ t(fork === row ? "memUndoFork" : "memFork") }}
      </button>
    </section>
    <button
      class="new"
      :disabled="locked || !!item || rows.length >= 48"
      @click="rows.push({ topic: '', text: '', status: 'pending' })"
    >
      {{ t("memAdd") }}
    </button>
    <section v-for="(edit, i) in changes" :key="edit.field" class="choice-card">
      <label
        >{{ t(`incField_${edit.field}`) }}
        <textarea
          v-model="edit.value"
          :maxlength="FUSION_IDEA_LIMITS[edit.field]"
          :disabled="locked || !!item"
          :name="`revision-${edit.field}`"
          rows="4"
        />
      </label>
      <button :disabled="locked || !!item" @click="changes.splice(i, 1)">
        {{ t("memRevert") }}
      </button>
    </section>
    <section v-if="preview" class="choice-card">
      <strong>{{ t("memForkTitle", { text: fork?.text ?? "" }) }}</strong>
      <p>{{ t("memForkHint") }}</p>
      <div class="output">{{ draft.synopsis || draft.hook }}</div>
      <div v-for="(row, i) in preview" :key="i">
        {{ t(`mem_${row.status}`) }} · {{ row.topic }}：{{ row.text }}
      </div>
    </section>
    <p v-if="!item && lingering.length" class="dispute">
      {{
        t("memLingering", {
          text: lingering.map((row) => row.text).join(" / ")
        })
      }}
    </p>
    <p v-if="!valid">{{ t("memInvalid") }}</p>
    <div v-if="reviewed || changed" class="choices">
      <button :disabled="locked" @click="reset">{{ t("memCancel") }}</button>
      <button
        class="primary"
        :disabled="locked || !!item || !valid || !changed"
        @click="save"
      >
        {{ t(preview ? "memSaveBoth" : "memSave") }}
      </button>
    </div>
  </div>
</template>

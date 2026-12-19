<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import { createScopedTranslator } from "../i18n";
import { resolveLongWorkspaceApi } from "../types/longWorkspace";
import {
  findFusionCards,
  fusionTermLimit,
  fusionTerms,
  suggestFusionTerms,
  type CardChapters,
  type FusionQuery,
  type FusionSuggestion
} from "../utils/longFusionCards";
import type { FusionSource } from "../utils/longFusionTrial";

const t = createScopedTranslator("components.longWorkspaceModule");
const props = defineProps<{
  sources: FusionSource[];
  chapters: CardChapters[];
  brief: string;
  disabled: boolean;
}>();
const targets = computed(() =>
  props.sources.flatMap((source, i) => {
    const cards = props.chapters[i];
    return !source.stale && cards?.length ? [{ source, cards }] : [];
  })
);
type Target = (typeof targets.value)[number];
const custom = ref<string>();
const keywords = computed({
  get: () =>
    custom.value ??
    suggestFusionTerms(
      [props.brief, ...targets.value.map(({ source }) => source.focus)].join(
        " "
      )
    ),
  set: (value: string) => {
    custom.value = value;
  }
});
const words = computed(() => fusionTerms(keywords.value));
interface Batch {
  state: "loading" | "done" | "failed";
  picks: FusionSuggestion[];
  next: FusionQuery[];
}
const results = reactive(new Map<string, Batch>());
const busy = computed(() =>
  [...results.values()].some((r) => r.state === "loading")
);
const invalid = computed(
  () => !words.value.length || words.value.length > fusionTermLimit
);
function reset() {
  results.clear();
}
watch([targets, keywords], reset, { flush: "sync" });
onBeforeUnmount(reset);

async function search({ source, cards }: Target, queries: FusionQuery[]) {
  const id = source.bookId;
  if (
    props.disabled ||
    source.stale ||
    !queries.length ||
    results.get(id)?.state === "loading"
  )
    return;
  results.set(id, {
    state: "loading",
    picks: results.get(id)?.picks ?? [],
    next: queries
  });
  const batch = results.get(id)!;
  const current = () => results.get(id) === batch && !source.stale;
  try {
    const api = resolveLongWorkspaceApi();
    if (!api) throw new Error();
    const page = await findFusionCards(api, id, cards, queries, current);
    if (page && current()) results.set(id, { state: "done", ...page });
  } catch {
    if (current()) batch.state = "failed";
  }
}
async function searchAll() {
  if (props.disabled || invalid.value || busy.value) return;
  reset();
  const queries = words.value.map((word) => ({ word }));
  await Promise.all(targets.value.map((target) => search(target, queries)));
}
function inUse({ card }: FusionSource, pick: FusionSuggestion) {
  return (
    card?.status === "ready" &&
    card.id === pick.id &&
    card.matchedOffset === pick.match.offset
  );
}
function useCard(source: FusionSource, pick: FusionSuggestion) {
  if (
    props.disabled ||
    source.stale ||
    source.card?.status === "reading" ||
    inUse(source, pick) ||
    !results.get(source.bookId)?.picks.includes(pick)
  )
    return;
  source.card = {
    status: "reading",
    id: pick.id,
    title: pick.title,
    match: pick.match,
    ...(source.card && { previous: source.card })
  };
}
const rows = computed(() =>
  targets.value.flatMap((target) => {
    const batch = results.get(target.source.bookId);
    return batch ? [{ target, source: target.source, batch }] : [];
  })
);
</script>

<template>
  <div class="finder">
    <label>
      {{ t("fusionKeywords", { count: fusionTermLimit }) }}
      <input
        v-model="keywords"
        type="search"
        :disabled="disabled"
        maxlength="120"
        :placeholder="t('fusionKeywordsHint')"
        @keydown.enter.stop="!$event.isComposing && searchAll()"
      />
    </label>
    <p v-if="words.length > fusionTermLimit" role="alert">
      {{ t("fusionTooMany", { count: fusionTermLimit }) }}
    </p>
    <p v-else>{{ t("fusionFindScope") }}</p>
    <div class="tools">
      <button
        type="button"
        class="find-cards"
        :disabled="disabled || invalid || busy"
        @click="searchAll"
      >
        {{ t("fusionSearch") }}
      </button>
      <button
        v-if="custom !== undefined"
        type="button"
        :disabled="disabled"
        @click="custom = undefined"
      >
        {{ t("fusionResetTerms") }}
      </button>
    </div>
    <div
      v-for="{ source, target, batch } in rows"
      :key="source.bookId"
      class="group"
    >
      <strong>{{ source.title }}</strong>
      <p v-if="batch.state === 'loading'" role="status">
        {{ t("fusionSearching") }}
      </p>
      <p v-else-if="batch.state === 'failed'" role="alert">
        {{ t("fusionFindFailed") }}
      </p>
      <p v-else-if="!batch.picks.length" role="status">
        {{ t("fusionNoCards") }}
      </p>
      <div v-for="pick in batch.picks" :key="pick.id" class="pick">
        <span>{{ pick.number }} · {{ pick.title }}</span>
        <p>{{ pick.snippet }}</p>
        <div class="tools">
          <span>{{
            t("fusionMatchWords", {
              words: pick.match.hits.map((hit) => hit.word).join(" · ")
            })
          }}</span>
          <button
            type="button"
            :disabled="
              disabled ||
              batch.state === 'loading' ||
              source.card?.status === 'reading' ||
              inUse(source, pick)
            "
            @click="useCard(source, pick)"
          >
            {{
              t(
                inUse(source, pick)
                  ? "fusionInUse"
                  : source.card?.status === "ready"
                    ? "fusionSwitchCard"
                    : "fusionUseCard"
              )
            }}
          </button>
        </div>
      </div>
      <button
        v-if="batch.next.length && batch.state !== 'loading'"
        type="button"
        :disabled="disabled"
        @click="search(target, batch.next)"
      >
        {{
          t(batch.state === "failed" ? "fusionRetryFind" : "fusionMoreCards")
        }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.finder,
label,
.group,
.pick {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
}
.finder {
  font-size: 0.88rem;
  overflow-wrap: anywhere;
  border: 1px solid var(--theme-line);
  padding: 10px;
  border-radius: 8px;
}
input {
  min-width: 0;
  background: var(--surface-main);
  color: inherit;
  font: inherit;
  padding: 7px 9px;
  border: 1px solid var(--theme-line);
  border-radius: 6px;
}
.group {
  padding-top: 8px;
  border-top: 1px solid var(--theme-line-soft);
}
.pick {
  padding: 8px;
  background: var(--surface-muted);
  border-radius: 6px;
}
p {
  color: var(--text-secondary);
  margin: 0;
}
.tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
}
.tools span {
  font-size: 0.82rem;
  color: var(--text-secondary);
}
button {
  justify-self: start;
  font: inherit;
  border: none;
  cursor: pointer;
  background: var(--accent-soft);
  color: var(--text-primary);
  border-radius: 5px;
  padding: 5px 9px;
}
button:disabled {
  opacity: 0.6;
  cursor: default;
}
button:hover:not(:disabled) {
  background: var(--surface-hover);
}
</style>

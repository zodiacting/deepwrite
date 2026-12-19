<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import type { LineupController } from "../composables/useFusionLineup";
import type { ChapterTrack } from "../utils/fusionChapters";
import {
  findPast,
  pastActions,
  type RecallChoice
} from "../utils/fusionRecall";
import { lineT as t } from "../i18n/fusionLineup";
const props = defineProps<{
  state: LineupController;
  run: ChapterTrack;
  locked: boolean;
}>();
const query = ref("");
const searching = ref(false);
const searchField = ref<HTMLInputElement>();
async function toggleSearch() {
  searching.value = !searching.value;
  await nextTick();
  searchField.value?.focus();
}
const show = ref(5);
const rows = computed(() => pastActions(props.run.batches));
const results = computed(() => findPast(rows.value, query.value).reverse());
const current = computed(() => props.state.recallChoice);
const picked = computed(() => props.state.job?.recall ?? []);
function select(n: RecallChoice) {
  if (props.locked) return;
  props.state.recallChoice = n;
  query.value = "";
  searching.value = false;
  show.value = 5;
}
</script>
<template>
  <details v-if="state.job" class="lu-recall">
    <summary>
      {{
        current === "off"
          ? t("recallDisabled")
          : typeof current === "number"
            ? t("recallSelected", { n: current })
            : picked.length
              ? t("recallPreview", {
                  list: picked.map((c) => c.n).join(t("rewriteSep"))
                })
              : t("recallEmpty")
      }}
    </summary>
    <small>{{ t("recallHint") }}</small>
    <div class="choices">
      <button
        type="button"
        :disabled="locked"
        :aria-expanded="searching"
        @click="toggleSearch"
      >
        {{ t(searching ? "recallHide" : "recallSearch") }}
      </button>
      <button
        v-if="current !== 'auto'"
        type="button"
        :disabled="locked"
        @click="select('auto')"
      >
        {{ t("recallRestore") }}
      </button>
      <button
        v-if="current !== 'off'"
        type="button"
        :disabled="locked"
        @click="select('off')"
      >
        {{ t("recallOff") }}
      </button>
    </div>
    <div v-if="searching" class="lu-recall-results">
      <label
        ><small>{{ t("recallQuery") }}</small>
        <input
          ref="searchField"
          type="search"
          name="recall-search"
          :placeholder="t('recallExample')"
          maxlength="64"
          v-model="query"
          @input="show = 5"
          :disabled="locked"
        />
      </label>
      <small v-if="!results.length">{{ t("recallNone") }}</small>
      <article v-for="row in results.slice(0, show)" :key="row.n">
        <button type="button" :disabled="locked" @click="select(row.n)">
          {{ t("recallPick", { n: row.n }) }}
        </button>
        <div>{{ row.action }} {{ row.result }}</div>
      </article>
      <button
        v-if="results.length > show"
        type="button"
        :disabled="locked"
        @click="show += 5"
      >
        {{ t("recallMore") }}
      </button>
    </div>
    <template v-if="!searching">
      <article v-for="row in picked" :key="row.n">
        <div class="choices">
          <b>{{ t("ch", { n: row.n }) }}</b>
          <small v-if="row.turn">{{ t("recallTurn", { n: row.arc }) }}</small>
          <small v-else-if="row.matches.length">{{
            t("recallWhy", { words: row.matches.join(t("rewriteSep")) })
          }}</small>
          <button
            v-if="!row.picked"
            type="button"
            :disabled="locked"
            @click="select(row.n)"
          >
            {{ t("recallPick", { n: row.n }) }}
          </button>
        </div>
        <div>{{ row.action }} {{ row.result }}</div>
      </article>
    </template>
  </details>
</template>
<style scoped>
.lu-recall {
  overflow-wrap: anywhere;
  min-width: 0;
}
.lu-recall summary {
  cursor: pointer;
}
.lu-recall article {
  padding-block: 8px;
  gap: 4px;
  border-top: 1px solid var(--theme-line-soft);
}
.lu-recall button {
  max-width: 100%;
  white-space: normal;
}
.lu-recall input {
  width: 100%;
  box-sizing: border-box;
  min-width: 0;
  display: block;
}
.lu-recall > .choices {
  margin-top: 6px;
}
.lu-recall-results {
  margin-top: 8px;
  max-height: 22rem;
  overflow: auto;
}
.lu-recall article .choices button {
  margin-inline-start: auto;
  color: var(--accent);
}
</style>

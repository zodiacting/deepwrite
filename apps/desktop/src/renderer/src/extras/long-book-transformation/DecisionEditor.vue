<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type { TransformationDecision } from "@maomaoxiezuo/contracts/renderer";
import PopupSelect from "../../components/PopupSelect.vue";
import { transformationActionOptions, transformationT as t } from "./labels";
import { setDecisionAction } from "./decision-editor";

const decisions = defineModel<TransformationDecision[]>({ required: true });
const props = defineProps<{ disabled: boolean }>();
const search = ref("");
const filter = ref("");
const page = ref(0);
const size = 30;
const actionOptions = computed(transformationActionOptions);
const filters = computed(() => [
  { value: "", label: t("filterAll") },
  ...actionOptions.value
]);
const filtered = computed(() =>
  decisions.value.filter((item) => {
    if (filter.value && item.action !== filter.value) return false;
    const query = search.value.trim().toLocaleLowerCase();
    return (
      !query ||
      `${item.chapterOrder} ${item.reason} ${item.preservedInformation}`
        .toLocaleLowerCase()
        .includes(query)
    );
  })
);
const pages = computed(() =>
  Math.max(1, Math.ceil(filtered.value.length / size))
);
const visible = computed(() =>
  filtered.value.slice(page.value * size, (page.value + 1) * size)
);
watch([search, filter], () => (page.value = 0));
watch(pages, (count) => (page.value = Math.min(page.value, count - 1)));
function action(item: TransformationDecision, value: string | number) {
  if (
    !props.disabled &&
    actionOptions.value.some((option) => option.value === value)
  )
    setDecisionAction(item, value as TransformationDecision["action"]);
}
</script>
<template>
  <section class="transformation-card">
    <h3>{{ t("decisions") }} · {{ decisions.length }}</h3>
    <div class="transformation-grid">
      <input
        v-model="search"
        class="transformation-search"
        type="search"
        :aria-label="t('decisionSearch')"
        :placeholder="t('decisionSearch')"
      />
      <PopupSelect
        :model-value="filter"
        :options="filters"
        :accessible-label="t('filterAll')"
        @update:model-value="filter = String($event)"
      />
    </div>
    <p v-if="!visible.length" class="transformation-muted">
      {{ t("emptyDecisions") }}
    </p>
    <div
      v-for="item in visible"
      :key="item.chapterOrder"
      class="transformation-row"
    >
      <div class="transformation-heading">
        <strong>{{ t("chapter") }} {{ item.chapterOrder }}</strong>
        <PopupSelect
          :model-value="item.action"
          :options="actionOptions"
          :accessible-label="`${t('chapter')} ${item.chapterOrder}`"
          :disabled="disabled"
          @update:model-value="action(item, $event)"
        />
      </div>
      <p class="transformation-muted">
        {{ t("functions") }}：{{
          item.functions.map((value) => t(value)).join(" · ")
        }}
      </p>
      <label class="transformation-field">
        <span>{{ t("reason") }}</span>
        <textarea
          v-model="item.reason"
          rows="2"
          maxlength="2000"
          :disabled="disabled"
        />
      </label>
      <label class="transformation-field">
        <span>{{ t("preservation") }}</span>
        <textarea
          v-model="item.preservedInformation"
          rows="2"
          maxlength="4000"
          :disabled="disabled"
        />
      </label>
      <label v-if="item.action === 'merge'" class="transformation-field">
        <span>{{ t("mergeDestination") }}</span>
        <input
          v-model.number="item.mergeIntoOrder"
          type="number"
          min="1"
          max="10000"
          :disabled="disabled"
        />
      </label>
      <p v-else-if="item.action === 'move'" class="transformation-muted">
        {{ t("moveHint") }}
      </p>
      <p v-if="item.risk" class="transformation-muted">
        {{ t("risk") }}：{{ item.risk }}
      </p>
    </div>
    <div v-if="pages > 1" class="transformation-pagination">
      <button type="button" :disabled="page === 0" @click="page--">
        {{ t("previous") }}
      </button>
      <span>{{ t("page", { current: page + 1, total: pages }) }}</span>
      <button type="button" :disabled="page + 1 >= pages" @click="page++">
        {{ t("next") }}
      </button>
    </div>
  </section>
</template>

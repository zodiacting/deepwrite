<script setup lang="ts">
import { computed } from "vue";
import { lineT as t } from "../i18n/fusionLineup";
import { volumeLimit } from "../utils/fusionLineup";
import { pairSource } from "../utils/fusionRuns";
import type { LineupController } from "../composables/useFusionLineup";
import FusionEpisodeSteps from "./FusionEpisodeSteps.vue";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{
  state: LineupController;
  locked: boolean;
  canExpand: boolean;
}>();
const menu = computed(() => props.state.menu);
const draft = computed(() => props.state.volume);
const choices = computed(() => props.state.choices);
function option(o: { key: string; title: string; label: string }) {
  return { value: o.key, label: o.label, description: `《${o.title}》` };
}
const pairs = computed(() => menu.value?.pairs.map(option) ?? []);
const episodes = computed(() => [
  { value: "", label: t("volNone") },
  ...(menu.value?.episodes.map((o) =>
    option(o.e.thread ? { ...o, label: t("threadLabel") + o.label } : o)
  ) ?? [])
]);
const recall = computed(
  () =>
    menu.value?.recalls.map((r) => ({
      value: r.n,
      label: t("arcNumber", { n: r.n }) + " · " + r.payoff
    })) ?? []
);
</script>
<template>
  <details v-if="menu" class="lu-vol" :open="!state.job">
    <summary>{{ t("volMore", { n: menu.count + 1 }) }}</summary>
    <div class="sf-stack">
      <small>{{ t("volInfo", { n: state.index + 1 }) }}</small>
      <div v-if="menu.actual">
        <b>{{ t("volReal", { n: menu.actual.chapters.at(-1)!.n }) }}</b> ·
        {{ menu.actual.chapters.at(-1)!.hook }}<br /><small
          >{{ t("ties") }} · {{ menu.actual.ledger.ties }}</small
        >
      </div>
      <div v-else>
        <b>{{ t("volFrom") }}</b> · {{ state.version!.story.next }}
      </div>
      <template v-if="draft">
        <div class="lu-vol-picks">
          <div>
            <b>{{ t("pairFirst") }}</b> · {{ draft.pair.row[3] }}
          </div>
          <div v-if="draft.middle">
            <b>{{ t("episodeCount", { n: draft.middle.e.steps.length }) }}</b> ·
            {{ draft.middle.label }}
          </div>
          <div>
            <b>{{ t("pairSecond") }}</b> · {{ draft.pair.row[4] }}
          </div>
        </div>
        <small v-if="!draft.middle">{{ t("volSkip") }}</small>
        <small v-else-if="choices.middle === undefined">{{
          t("volMatch", { terms: draft.middle.matches.slice(0, 4).join("、") })
        }}</small>
        <div>
          {{ t("volReturn", { n: draft.recall.n }) }} ·
          {{ draft.recall.payoff }}
        </div>
        <div v-if="draft.recall.thread" class="lu-thread-recall">
          <b>{{ t("threadHistory") }}</b>
          <div>
            {{ t("turnStart", { n: draft.recall.thread.opening.n }) }}
            {{ draft.recall.thread.opening.action }}
            {{ draft.recall.thread.opening.result }}
          </div>
          <div v-if="draft.recall.thread.turn">
            {{ t("threadMid", { n: draft.recall.thread.turn.n }) }}
            {{ draft.recall.thread.turn.action }}
            {{ draft.recall.thread.turn.result }}
            <small>{{ t("ties") }} · {{ draft.recall.thread.turn.ties }}</small>
          </div>
          <div>
            {{ t("turnEnd", { n: draft.recall.thread.ending.n }) }}
            {{ draft.recall.thread.ending.action }}
            {{ draft.recall.thread.ending.result }}
          </div>
        </div>
        <details :key="draft.pair.key + draft.middle?.key">
          <summary>
            {{ t("volPreview") }} · 《{{ draft.pair.title }}》<template
              v-if="draft.middle && draft.middle.book !== draft.pair.book"
            >
              / 《{{ draft.middle.title }}》</template
            >
          </summary>
          <template v-for="u of draft.tail" :key="u.id">
            <FusionEpisodeSteps
              v-if="u.bridge?.episode && draft.middle"
              :episode="draft.middle.e"
            />
            <article v-else>
              <b>{{
                t(u.bridge!.pair!.part === 1 ? "pairFirst" : "pairSecond")
              }}</b>
              · {{ pairSource(u.bridge!)!.chapter }} ·
              {{ pairSource(u.bridge!)!.event }}
              <blockquote>{{ pairSource(u.bridge!)!.quote }}</blockquote>
              <div>{{ t("pairDraft") }} · {{ u.bridge!.move }}</div>
            </article>
          </template>
        </details>
      </template>
      <small v-else>{{ t("volChoose") }}</small>
      <details class="lu-vol-choices" :open="!draft">
        <summary>{{ t("volOptional") }}</summary>
        <div>
          {{ t("volPair")
          }}<PopupSelect
            :model-value="draft?.pair.key ?? ''"
            :options="pairs"
            :accessible-label="t('volPair')"
            :disabled="locked"
            @update:model-value="choices.pair = String($event)"
          />
        </div>
        <div>
          {{ t("volMiddle")
          }}<PopupSelect
            :model-value="draft?.middle?.key ?? ''"
            :options="episodes"
            :accessible-label="t('volMiddle')"
            :disabled="locked"
            @update:model-value="choices.middle = String($event)"
          />
        </div>
        <div>
          {{ t("volRecall")
          }}<PopupSelect
            :model-value="draft?.recall.n ?? 0"
            :options="recall"
            :accessible-label="t('volRecall')"
            :disabled="locked"
            @update:model-value="choices.recall = Number($event)"
          />
        </div>
      </details>
      <div class="choices" v-if="draft">
        <button
          class="primary"
          :disabled="locked || !canExpand || !state.volumeCost"
          @click="void state.nextVolume()"
        >
          {{ t("volStart", { n: menu.count + 1 }) }}</button
        ><small>{{
          t("volHint", { a: draft.from, b: draft.until, n: state.volumeCost })
        }}</small>
      </div>
    </div>
  </details>
  <small v-else>{{ t("volLimit", { n: volumeLimit }) }}</small>
</template>
<style scoped>
.lu-vol {
  min-width: 0;
  overflow-wrap: anywhere;
  line-height: 1.65;
}
.lu-vol-picks {
  border-left: 2px solid var(--accent);
  padding-inline-start: 12px;
}
.lu-vol-choices > div {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 4px;
  margin-block: 8px;
}
</style>

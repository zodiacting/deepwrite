<script setup lang="ts">
import { computed, ref, watch, nextTick } from "vue";
import { locale } from "../i18n";
import { lineT as t } from "../i18n/fusionLineup";
import { bridgeLabel, chapterBridge } from "../utils/fusionRuns";
import { keptTerms } from "../utils/fusionSerial";
import { uiMessage } from "../ui-feedback";
import {
  accounts,
  usesTerm,
  chapterBasis,
  chapterText,
  type ChapterBatch,
  type ChapterTrack
} from "../utils/fusionChapters";
import type { LineupController } from "../composables/useFusionLineup";
import { shorterPlan } from "../utils/fusionContinuation";
import { plannedBeats } from "../utils/fusionBeatPlan";
import { episodeFor } from "../utils/fusionEpisodes";
import FusionWeaveReview from "./FusionWeaveReview.vue";
import FusionGrowthTrace from "./FusionGrowthTrace.vue";
import FusionEpisodeSteps from "./FusionEpisodeSteps.vue";
import FusionRecall from "./FusionRecall.vue";
import FusionReturn from "./FusionReturn.vue";
import FusionRoundEditor from "./FusionRoundEditor.vue";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{
  state: LineupController;
  locked: boolean;
  canExpand: boolean;
}>();
const v = computed(() => props.state.version!);
const job = computed(() => props.state.job);
const run = computed(() => props.state.track);
const shorter = computed(() =>
  job.value?.part === 1 && !job.value.closes ? shorterPlan(v.value) : undefined
);
const pastByChapter = computed(
  () =>
    new Map(
      run.value?.batches.flatMap((b) =>
        b.chapters.map((c) => [c.n, c.action] as const)
      )
    )
);
const latest = computed(() => run.value?.batches.at(-1));
const bridge = computed(
  () => latest.value && chapterBridge(v.value.plan, latest.value.arc)
);
const episode = computed(() =>
  bridge.value?.weave ? undefined : episodeFor(bridge.value)
);
const latestScene = computed(
  () => latest.value && v.value.story.units[latest.value.arc - 1]?.scene
);
const latestBeat = computed(
  () =>
    latestScene.value &&
    latest.value &&
    plannedBeats(
      latestScene.value,
      episode.value?.steps.length,
      bridge.value?.move
    )?.[latest.value.part - 1]
);
const rounds = computed(
  () => run.value?.batches.filter((b) => b.arc === latest.value?.arc) ?? []
);
const lastHandOff = computed(
  () => run.value?.batches.at(-2)?.chapters.at(-1)?.hook
);
const latestStep = computed(
  () => props.state.review?.steps[(latest.value?.arc ?? 0) - 1]
);
const terms = computed(() => {
  const terms = new Set([
    ...keptTerms(v.value.plan),
    ...v.value.plan.units.flatMap(keptTerms)
  ]);
  const all = run.value?.batches.flatMap((b) => b.chapters) ?? [];
  return [...terms].map((term) => ({
    term,
    hit: all.find((c) => usesTerm(c, term))
  }));
});
const editing = ref<ChapterBatch>();
watch([v, run], () => {
  editing.value = undefined;
});
const first = computed(() => latest.value?.chapters[0]?.n ?? 1);
const count = computed(() => latest.value?.chapters.at(-1)?.n ?? 0);
const saved = computed(() =>
  v.value.tracks.filter((r) => r.basis !== chapterBasis(v.value.story))
);
const choices = computed(() =>
  v.value.story.units.map(({ n, scene }) => ({
    value: n,
    label:
      (v.value.plan.volumes?.length
        ? t("volNum", {
            n: 1 + v.value.plan.volumes.filter((c) => n >= c.from).length
          }) + " · "
        : "") +
      t("arcStart", { n }) +
      " · " +
      scene.slice(0, 30)
  }))
);
const focus = ref<HTMLElement>();
watch(latest, () => {
  void nextTick(() => focus.value?.scrollIntoView?.({ block: "nearest" }));
});
async function copyAll(track: ChapterTrack) {
  try {
    await navigator.clipboard.writeText(
      chapterText(track, locale.value === "en-US")
    );
    uiMessage.success(t("outlineCopied"));
  } catch {
    uiMessage.warning(t("copyError"));
  }
}
</script>
<template>
  <div class="sf-stack lu-chapters">
    <FusionRoundEditor
      v-if="editing"
      :batch="editing"
      :state="state"
      @close="editing = undefined"
    />
    <div class="choices">
      <strong>{{ t("expandTitle") }}</strong>
      <small v-if="count">{{ t("progressChapters", { n: count }) }}</small>
      <button
        class="new"
        :disabled="locked || !!state.review?.issues.length"
        @click="void state.progressFile()"
      >
        {{ t("saveFile") }}
      </button>
      <button v-if="run" :disabled="locked" @click="copyAll(run)">
        {{ t("copyAll") }}
      </button>
    </div>
    <small>{{ t("chapterHintText") }}</small>
    <small>{{ t("fileNote") }}</small>
    <div v-if="state.earlierCount" class="choices">
      <button :disabled="locked" @click="state.branch()">
        {{ t("recoverChapters", { n: state.earlierCount }) }}</button
      ><small>{{ t("recoverInfo") }}</small>
    </div>
    <details v-if="saved.length">
      <summary>{{ t("oldOutline", { n: saved.length }) }}</summary>
      <div v-for="(old, i) in saved" :key="i">
        <button :disabled="locked" @click="copyAll(old)">
          {{ t("oldCopy", { n: i + 1, a: old.start }) }}
        </button>
        <details>
          <summary>{{ t("oldRead") }}</summary>
          <div class="output">{{ chapterText(old, locale === "en-US") }}</div>
        </details>
      </div>
    </details>
    <details>
      <summary>{{ t("changeStart", { n: v.start }) }}</summary>
      <small>{{ t("sampleHint") }}</small>
      <PopupSelect
        :model-value="v.start"
        :options="choices"
        :accessible-label="t('sampleLabel')"
        :disabled="locked"
        @update:model-value="
          v.start = Number($event);
          v.finishNow = false;
          v.more = false;
          v.nextNote = '';
        "
      />
    </details>
    <small v-if="v.start !== 1" class="sf-tone">{{
      t("sampleOnly", { n: v.start })
    }}</small>
    <template v-if="latest && run">
      <details v-if="run.batches.length > 1">
        <summary>{{ t("earlierChapters", { n: first - 1 }) }}</summary>
        <details v-for="b in run.batches.slice(0, -1)" :key="b.chapters[0]!.n">
          <summary>
            {{ t("roundAt", { n: b.arc, p: b.part }) }} ·
            {{ t("madeWith", { model: b.model }) }}
          </summary>
          <button
            :disabled="locked || !!state.review?.issues.length"
            @click="editing = b"
          >
            {{ t("changeRound") }}
          </button>
          <FusionReturn
            v-if="b.returnLink"
            :link="b.returnLink"
            :action="pastByChapter.get(b.returnLink.from)"
            :locked="locked || !!state.review?.issues.length"
            @edit="editing = b"
          />
          <div v-for="c in b.chapters" :key="c.n">
            <b>{{ t("ch", { n: c.n }) }}</b> · {{ c.action }} {{ c.result }} →
            {{ c.hook }}
          </div>
          <small v-for="key of accounts" :key="key"
            >{{ t(key === "next" ? "currentProblem" : key) }} ·
            {{ b.ledger[key] }}<br
          /></small>
        </details>
      </details>
      <div class="choices" ref="focus">
        <b>{{ t("roundAt", { n: latest.arc, p: latest.part }) }}</b
        ><small>{{ t("madeWith", { model: latest.model }) }}</small>
        <button
          :disabled="locked || !!state.review?.issues.length"
          @click="editing = latest"
        >
          {{ t("changeRound") }}
        </button>
      </div>
      <FusionReturn
        v-if="latest.returnLink"
        :link="latest.returnLink"
        :action="pastByChapter.get(latest.returnLink.from)"
        :locked="locked || !!state.review?.issues.length"
        @edit="editing = latest"
      />
      <small v-if="bridge && !bridge.weave"
        >{{ t(latestBeat ? "beatPlan" : "beatExample") }} ·
        {{
          latestBeat ?? episode?.steps[latest.part - 1]?.act ?? bridge.move
        }}</small
      >
      <FusionWeaveReview
        v-if="bridge?.weave"
        :v="v"
        :arc="latest.arc"
        :key="latest.arc"
      />
      <details v-else-if="episode" class="lu-episode-review" :key="latest.arc">
        <summary>
          {{
            t("episodeProgress", { p: rounds.length, m: episode.steps.length })
          }}
          · {{ episode.label }}
        </summary>
        <FusionEpisodeSteps
          :episode="episode"
          :batches="rounds"
          :scene="latestScene"
        />
      </details>
      <details class="lu-check">
        <summary>{{ t("inspectRound") }}</summary>
        <div v-if="bridge">
          {{ bridgeLabel(bridge) }} ·
          {{
            t(
              v.plan.units[latest.arc - 1]?.bridge
                ? "activeBridge"
                : "autoClassic"
            )
          }}
        </div>
        <div v-if="lastHandOff">{{ t("prevHook") }} · {{ lastHandOff }}</div>
        <FusionGrowthTrace
          v-if="latestStep && run"
          :step="latestStep"
          :story="v.story"
          :batches="run.batches"
          :start="v.start"
          round
        />
        <div>
          {{ t("aimFor") }} · {{ v.story.units[latest.arc - 1]?.payoff }}
        </div>
        <div>{{ t("gotNow") }} · {{ latest.chapters.at(-1)?.result }}</div>
        <div v-for="x in terms" :key="x.term">
          <template v-if="x.hit"
            ><b>{{ t("literalAt", { term: x.term, n: x.hit.n }) }}</b> ·
            {{ x.hit.action }}</template
          >
          <template v-else>{{ t("notYet", { term: x.term }) }}</template>
        </div>
        <small>{{ t("checkByReading") }}</small>
      </details>
      <article v-for="c in latest.chapters" :key="c.n">
        <b>{{ t("ch", { n: c.n }) }}</b>
        <div>{{ c.action }}</div>
        <div>{{ c.result }}</div>
        <small class="sf-tone">{{ t("hookNext") }} · {{ c.hook }}</small>
      </article>
      <b>{{ t("ledger") }}</b>
      <div v-for="key in accounts" :key="key">
        <small>{{ t(key === "next" ? "currentProblem" : key) }} · </small
        >{{ latest.ledger[key] }}
      </div>
      <small v-if="state.draft">{{
        t(state.range ? "partHint" : "outlineSaved")
      }}</small>
    </template>
    <details v-if="job?.threadHistory.length" class="lu-thread-recall">
      <summary>{{ t("threadHistory") }}</summary>
      <div v-for="r in job.threadHistory" :key="r.arc">
        <b>{{ t("turnStart", { n: r.opening.n }) }}</b> {{ r.opening.action }}
        {{ r.opening.result }}<br />
        <template v-if="r.turn">
          <b>{{ t("threadMid", { n: r.turn.n }) }}</b> {{ r.turn.action }}
          {{ r.turn.result }}<br />
          <small>{{ t("ties") }} · {{ r.turn.ties }}</small
          ><br />
        </template>
        <b>{{ t("turnEnd", { n: r.ending.n }) }}</b> {{ r.ending.action }}
        {{ r.ending.result }}<br />
        <small>{{ t("ties") }} · {{ r.ties }}</small>
      </div>
    </details>
    <div class="lu-next-beat lu-weave-next" v-if="job?.weave">
      <b>{{
        t("weaveHere", {
          a: job.arc,
          p: job.weave.beat,
          m: job.weave.arcs.length
        })
      }}</b>
      ·
      {{
        job.weave.played
          ? t("weaveAfter", { n: job.weave.played.n })
          : t(job.weave.phase === "now" ? "weaveNow" : "weaveBefore")
      }}
      <div v-if="job.weave.played">
        {{ job.weave.played.action }} {{ job.weave.played.result }}
      </div>
      <div v-else>{{ job.weaveMove }}</div>
      <div v-if="job.connection" class="lu-suggestion">
        <b>{{ t("mixExample") }}</b> {{ job.connection }}
      </div>
      <small v-if="job.weave.skipped.length">{{
        t("weaveSkipped", { arcs: job.weave.skipped.join("、") })
      }}</small>
      <details v-if="job.weave.actual.length" :key="job.arc">
        <summary>{{ t("weaveEarlier") }}</summary>
        <div v-for="r in job.weave.actual" :key="r.arc">
          <div v-if="r.played">
            <b>{{ t("weavePlayed", { n: r.played.n }) }}</b> ·
            {{ r.played.action }} {{ r.played.result }}
          </div>
          <b>{{ t("weaveReceipt", { a: r.arc, n: r.n }) }}</b> · {{ r.action }}
          {{ r.result }}
          <small>{{ t("ties") }} · {{ r.ties }}</small>
          <small v-if="r.arc === job.weave.relay">{{
            t("weaveLink", { a: r.arc })
          }}</small>
        </div>
      </details>
    </div>
    <div class="lu-next-beat" v-if="job && (job.beat || job.wholePlan)">
      <div v-if="job.thread">
        <b>{{ t("threadAim") }}</b> {{ job.thread }}
      </div>
      <b>{{ t("episodeNext", { a: job.arc, p: job.part, m: job.rounds }) }}</b>
      <div v-if="job.wholePlan">
        {{ t("beatWhole") }} · {{ v.story.units[job.arc - 1]?.scene }}
      </div>
      <div v-else>
        {{ t(job.beatPlan ? "beatPlan" : "beatExample") }} · {{ job.beat }}
      </div>
    </div>
    <div class="lu-next-beat" v-else-if="job?.choice">
      <b
        >{{ t("roundAt", { n: job.arc, p: job.part }) }} ·
        {{ job.choice.role }}</b
      >
      <div v-if="job.choice.action">{{ job.choice.action }}</div>
      <small v-else-if="job.choice.action === undefined">{{
        t("wholeChoice")
      }}</small>
    </div>
    <template
      v-if="job && !job.beat && !job.wholePlan && job.part < job.rounds"
    >
      <small>{{
        t(
          job.choice
            ? job.closes
              ? "closingChoice"
              : "choiceCount"
            : "longPart",
          { n: job.arc, p: job.part, m: job.rounds }
        )
      }}</small>
      <div v-if="shorter" class="choices">
        <button
          :disabled="locked || !!editing"
          @click="state.branch('choices')"
        >
          {{ t("paceFork", { n: job.arc, m: shorter.rounds }) }}
        </button>
        <small>{{ t("paceForkHint") }}</small>
      </div>
      <label class="sf-check"
        ><input
          type="checkbox"
          name="finish-arc"
          v-model="v.finishNow"
          :disabled="locked"
        />{{ t("finishNow") }}</label
      >
    </template>
    <label v-else-if="job?.canExtend" class="sf-check"
      ><input
        type="checkbox"
        name="extend-arc"
        v-model="v.more"
        :disabled="locked"
      />{{ t("oneMore", { n: job.arc }) }}</label
    >
    <FusionRecall
      v-if="run && job && !state.review?.issues.length"
      :key="`${state.index}:${v.start}:${count}`"
      :run="run"
      :state="state"
      :locked="locked"
    />
    <details v-if="job" :key="`${state.index}:${v.start}:${job.first}`">
      <summary>
        {{
          v.nextNote?.trim() ? t("hasWish", { wish: v.nextNote }) : t("wish")
        }}
      </summary>
      <label
        ><small>{{ t("wishRule") }}</small>
        <input
          type="text"
          name="chapter-wish"
          v-model="v.nextNote"
          :disabled="locked"
          :maxlength="160"
          :placeholder="t('wishExample')"
      /></label>
    </details>
    <div class="choices" v-if="job">
      <button
        class="primary"
        :disabled="locked || !canExpand"
        @click="void state.expand()"
      >
        {{
          t(count ? "expandNext" : "expandFirst", {
            a: job.first,
            b: job.first + job.count - 1
          })
        }}
      </button>
      <small>{{
        t("chapterPrice", { n: state.chapterCost, arc: job.arc })
      }}</small>
    </div>
    <small v-else>{{
      t(
        state.review?.issues.length
          ? "fixHint"
          : state.menu
            ? "endChapters"
            : "volDone"
      )
    }}</small>
  </div>
</template>

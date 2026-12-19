<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { sourceT } from "../i18n/fusionSources";
import { lineT as t } from "../i18n/fusionLineup";
import { episodeFor } from "../utils/fusionEpisodes";
import FusionGrowthTrace from "./FusionGrowthTrace.vue";
import FusionWeaveReview from "./FusionWeaveReview.vue";
import FusionEpisodeSteps from "./FusionEpisodeSteps.vue";
import FusionNextVolume from "./FusionNextVolume.vue";
import PopupSelect from "./PopupSelect.vue";
import FusionChapterPlan from "./FusionChapterPlan.vue";
import FusionOpeningEditor from "./FusionOpeningEditor.vue";
import type { LineupController } from "../composables/useFusionLineup";
import FusionRewrite from "./FusionRewrite.vue";
import type { SettingKind } from "../utils/fusionInheritance";
import FusionLockReview from "./FusionLockReview.vue";
import { bridgeLabel, pairSource } from "../utils/fusionRuns";
import FusionTransfer from "./FusionTransfer.vue";
import FusionLandings from "./FusionLandings.vue";
import FusionWeaveMap from "./FusionWeaveMap.vue";
import { unitTitle, type Lineup } from "../utils/fusionLineup";
import { arcLimits, type reviewLineup } from "../utils/fusionLineupReview";
const props = defineProps<{
  review: ReturnType<typeof reviewLineup>;
  plan: Lineup;
  locked: boolean;
  model: string;
  state: LineupController;
  canExpand: boolean;
}>();

const story = computed(() => props.review.story);
function rounds(n: number) {
  return props.state.track?.batches.filter((b) => b.arc === n) ?? [];
}
const root = ref<HTMLElement>();
const editing = ref<number>();
const volumes = computed(() =>
  [1, ...(props.plan.volumes ?? []).map((v) => v.from)].map(
    (from, i, starts) => ({
      value: i,
      from,
      to: (starts[i + 1] ?? story.value.units.length + 1) - 1,
      label: t("volRange", {
        n: i + 1,
        a: from,
        b: (starts[i + 1] ?? story.value.units.length + 1) - 1
      })
    })
  )
);
const switcher = ref<HTMLElement>();
const selected = ref(volumes.value.length - 1);
const page = computed(() => volumes.value[selected.value] ?? volumes.value[0]!);
const prior = computed(() => props.plan.volumes?.[page.value.value - 1]);
const visible = computed(() =>
  story.value.units.slice(page.value.from - 1, page.value.to)
);
function selectPage(i: number) {
  editing.value = undefined;
  selected.value = i;
}

watch(story, () => {
  selectPage(volumes.value.length - 1);
});
function linkedScenes(n: number) {
  const first = props.review.steps[n - 1]?.priorArc;
  if (!first) return [];
  return [first, n].map((arc) => {
    const move = props.plan.units[arc - 1]!.bridge!;
    return {
      source: pairSource(move)!,
      move: move.move,
      draft: story.value.units[arc - 1]!
    };
  });
}
function openBeat(n: number) {
  locate(n);
  void nextTick(() => {
    const panel = root.value?.querySelector<HTMLDetailsElement>(
      `[data-story-arc="${n}"] .lu-episode-review`
    );
    if (!panel) return;
    panel.open = true;
    panel.querySelector("summary")?.focus({ preventScroll: true });
    panel.scrollIntoView({ block: "start" });
  });
}
function startRewrite(
  n: number,
  lock?: SettingKind,
  tactic?: "play" | "bridge",
  scope: "one" | "join" | "growth" | "opening" = "one",
  change?:
    { note: string; useTerms: string[] } | { note: string; followPerson: true }
) {
  if (props.locked || !props.canExpand) return;
  editing.value = undefined;
  props.state.rewrite = {
    n,
    ...(lock ? { lock } : {}),
    ...(tactic ? { tactic } : {}),
    scope,
    note: "",
    ...change
  };
  showRewrite();
}
function showRewrite() {
  const patch = props.state.rewrite;
  if (!patch) return;
  if (patch.scope !== "opening") locate(patch.n);
  void nextTick(() =>
    root.value
      ?.querySelector?.(".lu-rewrite")
      ?.scrollIntoView?.({ block: "nearest" })
  );
}
const fields = ["setup", "scene", "payoff"] as const;
function resumeReading(n: number) {
  const view = root.value?.querySelector<HTMLDetailsElement>(".fo-read");
  if (!view) return;
  editing.value = undefined;
  const go = () => {
    const button = view.querySelector<HTMLButtonElement>(
      `[data-read-arc="${n}"] button`
    );
    button?.scrollIntoView({ block: "center" });
    button?.focus({ preventScroll: true });
  };
  if (view.open) go();
  else {
    view.addEventListener("toggle", () => void nextTick(go), { once: true });
    view.open = true;
  }
}
function locate(n: number, edit = false) {
  const target = volumes.value.find((p) => p.from <= n && p.to >= n);
  if (target && target.value !== selected.value) selectPage(target.value);
  if (edit && !props.locked) {
    props.state.rewrite = undefined;
    editing.value = n;
  }
  void nextTick(() => {
    const section = root.value?.querySelector?.<HTMLElement>(
      `[data-story-arc="${n}"]`
    );
    const empty = fields.find(
      (field) => !story.value.units[n - 1]?.[field].trim()
    );
    const field =
      empty ??
      (props.review.issues.some((i) => i.arc === n && i.key === "setupIssue")
        ? "setup"
        : "scene");
    const target = edit
      ? section?.querySelector<HTMLElement>(`[name="story-${field}-${n}"]`)
      : section;
    section?.scrollIntoView({ block: "nearest" });
    target?.scrollIntoView({ block: "nearest" });
    target?.focus({ preventScroll: true });
  });
}
const pending = computed(() => props.review.settings.some((s) => !s.n));
const otherIssues = computed(() =>
  props.review.issues.filter((i) => i.key !== "lockIssue")
);
function fix() {
  if (pending.value) {
    const panel = root.value?.querySelector?.<HTMLElement>(".lu-confirm");
    panel?.scrollIntoView({ block: "start" });
    panel?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    return;
  }
  const issue = props.review.issues.find((i) => i.arc);
  locate(issue?.arc ?? 1, true);
}
function show() {
  root.value?.scrollIntoView?.({ block: "start" });
  root.value?.focus?.({ preventScroll: true });
}
defineExpose({ fix, show, showRewrite });
</script>
<template>
  <article ref="root" class="sf-result lu-story" tabindex="-1">
    <div class="choices">
      <strong role="status">{{
        review.issues.length
          ? t("pending", { n: review.issues.length })
          : t("checked")
      }}</strong>
      <small>{{ t("madeWith", { model }) }}</small>
    </div>
    <small v-if="!plan.opening || state.version?.start !== 1">{{
      t("outlineScope", { n: story.units.length })
    }}</small>
    <h3>{{ story.title }}</h3>
    <details
      v-if="plan.opening && state.version?.start === 1"
      :key="`${plan.book}:${state.index}:blurb`"
    >
      <summary>{{ sourceT("sampleBlurb") }}</summary>
      <p>{{ story.synopsis }}</p>
    </details>
    <div v-else>{{ story.synopsis }}</div>
    <FusionOpeningEditor
      v-if="plan.opening"
      :key="`${plan.book}:${state.index}`"
      :state="state"
      :locked="locked"
      :can-expand="canExpand"
      @locate="locate"
      @take="
        (note = '', useTerms = []) =>
          startRewrite(1, undefined, undefined, 'opening', { note, useTerms })
      "
      @rewrite="
        (n, note, terms) =>
          startRewrite(
            n,
            undefined,
            undefined,
            'one',
            terms ? { note, useTerms: terms } : { note, followPerson: true }
          )
      "
    />
    <strong v-else>{{ story.hook }}</strong>
    <FusionTransfer v-if="state.range" :state="state" :locked="locked" />
    <FusionRewrite
      v-if="state.version?.delta"
      :key="state.index"
      :state="state"
      :locked="locked"
      :can-expand="canExpand"
      compare
      @locate="locate"
    />
    <FusionLandings
      v-if="review.steps.some((s) => s.play || s.bridge)"
      :key="state.index"
      :v="state.version!"
      :steps="review.steps"
      :locked="locked"
      :has-rewrite="!!state.rewrite"
      :can-rewrite="canExpand"
      @locate="locate"
      @beats="openBeat"
      @rewrite="(n, kind) => startRewrite(n, undefined, kind)"
    />
    <FusionWeaveMap
      v-if="review.steps.some((s) => s.weave || s.relationship)"
      :key="`${state.index}:${state.version!.start}`"
      :v="state.version!"
      :steps="review.steps"
      @open="openBeat"
    />
    <div v-if="volumes.length > 1" class="choices">
      <b>{{ t("volMode", { n: volumes.length }) }}</b
      ><button @click="switcher?.scrollIntoView({ block: 'start' })">
        {{ t("volView") }}
      </button>
    </div>
    <FusionNextVolume
      v-if="!review.issues.length"
      :key="state.index"
      :state="state"
      :can-expand="canExpand"
      :locked="locked"
    />
    <FusionChapterPlan
      v-if="!review.issues.length || state.version?.tracks.length"
      :state="state"
      :can-expand="canExpand"
      :locked="locked"
    />
    <FusionLockReview
      v-if="review.settings.length"
      :review="review"
      :locked="locked"
      :can-rewrite="canExpand"
      @rewrite="startRewrite"
      @locate="locate"
    />
    <div
      v-if="
        review.coverage.length && (!plan.opening || state.version!.start !== 1)
      "
      class="choices lu-coverage"
    >
      <b>{{ t("coverage") }}</b>
      <template v-for="c in review.coverage" :key="c.term">
        <button v-if="c.arcs.length" class="new" @click="locate(c.arcs[0]!)">
          {{ t("locations", { term: c.term, arcs: c.arcs.join(", ") }) }}
        </button>
        <b v-else class="lu-missing">{{ t("notFound", { term: c.term }) }}</b>
      </template>
    </div>
    <div v-if="otherIssues.length" class="lu-checks">
      <button
        v-for="(issue, i) in otherIssues"
        :key="i"
        :disabled="locked"
        @click="locate(issue.arc ?? 1, true)"
      >
        {{ t(issue.key, issue.params) }}
      </button>
    </div>
    <small>{{
      pending
        ? t("confirmHelp")
        : review.issues.length
          ? t("fixHint")
          : t("manual")
    }}</small>
    <div class="choices" ref="switcher" v-if="volumes.length > 1">
      <b>{{ t("volPage") }}</b
      ><PopupSelect
        :model-value="page.value"
        :options="volumes"
        :accessible-label="t('volPage')"
        :disabled="locked"
        @update:model-value="selectPage(Number($event))"
      />
    </div>
    <div
      v-if="
        page.to < story.units.length &&
        state.version!.start <= page.to &&
        !review.issues.length
      "
      class="choices"
    >
      <button :disabled="locked" @click="state.branch(page.value + 1)">
        {{ t("volFork", { n: page.value + 1 }) }}</button
      ><small>{{ t("volForkInfo") }}</small>
    </div>
    <details v-if="prior" class="lu-handoff" :key="prior.from">
      <summary>{{ t("volLink") }}</summary>
      <div>{{ t("volHook") }} · {{ prior.hook }}</div>
      <div v-for="n of [prior.from - 1, prior.recall]" :key="n">
        <button @click="locate(n)">
          {{ t(n === prior.from - 1 ? "volLast" : "volReturn", { n }) }}
        </button>
        · {{ story.units[n - 1]!.payoff }}
        <small v-if="rounds(n).at(-1)?.closes"
          ><br />{{ t("pairActual") }} ·
          {{ rounds(n).at(-1)!.chapters.at(-1)!.result }}<br />{{
            t("pairEarlier")
          }}
          · {{ rounds(n).at(-1)!.ledger.ties }}</small
        >
      </div>
      <b>{{ t("volCurrent") }}</b> · {{ visible.at(-1)?.scene }}
      {{ visible.at(-1)?.payoff }}
    </details>
    <section
      v-for="s in visible"
      :key="s.n"
      :data-story-arc="s.n"
      tabindex="-1"
      class="sf-stack lu-arc"
    >
      <div class="choices">
        <strong
          >{{ t("arcNumber", { n: s.n }) }}
          <small>
            · {{ t("traceSource")
            }}{{ unitTitle(plan, plan.units[s.n - 1]!) || t("newPlot") }}
            <template v-if="!plan.units[s.n - 1]!.bridge?.episode">
              · {{ plan.units[s.n - 1]!.entry.chapter.split(" ")[0] }}</template
            ></small
          ></strong
        >
        <button
          class="new"
          :disabled="locked"
          :aria-expanded="editing === s.n"
          @click="editing === s.n ? (editing = undefined) : locate(s.n, true)"
        >
          {{ t(editing === s.n ? "done" : "editArc") }}
        </button>
        <button
          v-if="canExpand && editing !== s.n"
          class="lu-try-rewrite"
          :disabled="locked || state.rewrite?.scope === 'opening'"
          :aria-expanded="
            state.rewrite?.n === s.n && state.rewrite.scope !== 'opening'
          "
          @click="
            state.rewrite?.n === s.n
              ? (state.rewrite = undefined)
              : startRewrite(s.n)
          "
        >
          {{
            t(
              state.rewrite?.n === s.n && state.rewrite.scope !== "opening"
                ? "rewriteClose"
                : "rewriteAsk"
            )
          }}
        </button>
      </div>
      <FusionRewrite
        v-if="state.rewrite?.n === s.n && state.rewrite.scope !== 'opening'"
        :state="state"
        :locked="locked"
        :can-expand="canExpand"
        @locate="locate"
      />
      <template v-if="review.steps[s.n - 1]?.weave">
        <small class="sf-tone"
          >{{
            t("weaveBeat", {
              p: review.steps[s.n - 1]!.weave!.beat,
              m: review.steps[s.n - 1]!.weave!.arcs.length
            })
          }}
          · {{ review.steps[s.n - 1]!.bridge }}</small
        >
        <FusionWeaveReview :v="state.version!" :arc="s.n" />
      </template>
      <details
        class="lu-episode-review"
        v-else-if="review.steps[s.n - 1]?.episode"
      >
        <summary>
          {{
            t("episodeProgress", {
              p: rounds(s.n).length,
              m: review.steps[s.n - 1]!.episode!
            })
          }}
          · {{ bridgeLabel(plan.units[s.n - 1]!.bridge!) }}
        </summary>
        <FusionEpisodeSteps
          :episode="episodeFor(plan.units[s.n - 1]!.bridge)!"
          :batches="rounds(s.n)"
          :scene="s.scene"
        />
      </details>
      <small class="sf-tone" v-else-if="plan.units[s.n - 1]?.bridge">
        {{ t("bridgeCompare") }} ·
        {{ bridgeLabel(plan.units[s.n - 1]!.bridge!) }} ·
        {{ plan.units[s.n - 1]!.bridge!.move }}
      </small>
      <div v-if="plan.units[s.n - 1]?.bridge?.pair" class="choices">
        <b>{{
          review.steps[s.n - 1]?.nextArc
            ? t("pairSeed", { n: review.steps[s.n - 1]!.nextArc! })
            : t("pairPay", { n: review.steps[s.n - 1]!.priorArc! })
        }}</b>
        <button
          @click="
            locate(
              review.steps[s.n - 1]!.nextArc ?? review.steps[s.n - 1]!.priorArc!
            )
          "
        >
          {{ t("pairJump") }}
        </button>
      </div>
      <details v-if="review.steps[s.n - 1]?.priorArc" class="lu-linked">
        <summary>{{ t("pairCompare") }}</summary>
        <small>{{ t("pairQuestion") }}</small>
        <div class="lu-pair-cards">
          <article
            v-for="{ source, move, draft } in linkedScenes(s.n)"
            :key="draft.n"
          >
            <b>{{ t("arcNumber", { n: draft.n }) }}</b>
            <small
              >{{ source.chapter.split(" ")[0] }} · {{ source.event }}</small
            >
            <small>{{ t("pairDraft") }} · {{ move }}</small>
            <div>{{ draft.scene }}</div>
            <strong>{{ draft.payoff }}</strong>
          </article>
        </div>
      </details>
      <template v-if="editing === s.n">
        <small
          class="lu-missing"
          v-for="issue in otherIssues.filter((i) => !i.arc || i.arc === s.n)"
          :key="issue.key"
          >{{ t(issue.key, issue.params) }}</small
        >
        <small>{{ t("editArcHelp") }}</small>
        <small v-if="plan.opening && s.n <= 2 && story.sample">{{
          sourceT("openEditHint")
        }}</small>
        <label v-for="field in fields" :key="field"
          >{{ t(field) }}
          <small v-if="field === 'scene' && review.steps[s.n - 1]?.episode">{{
            t("beatEdit", { n: review.steps[s.n - 1]!.episode! })
          }}</small>
          <textarea
            v-model="s[field]"
            required
            :aria-invalid="!s[field].trim()"
            :placeholder="t(`${field}Example`)"
            :name="`story-${field}-${s.n}`"
            :maxlength="arcLimits[field]"
            :rows="field === 'scene' ? 3 : 2"
            :disabled="locked"
          />
        </label>
        <button
          v-if="
            plan.opening &&
            state.version?.start === 1 &&
            !state.version.tracks.length &&
            !plan.volumes?.length
          "
          type="button"
          :disabled="locked"
          @click="resumeReading(s.n)"
        >
          {{ sourceT("openResume") }}
        </button>
      </template>
      <template v-else>
        <FusionGrowthTrace
          :step="review.steps[s.n - 1]!"
          :story="story"
          :batches="state.track?.batches ?? []"
          :start="state.version!.start"
          :can-join="canExpand && !locked && !state.rewrite"
          @join="startRewrite(s.n, undefined, undefined, $event)"
        />
        <small>{{ s.setup }}</small>
        <div>{{ s.scene }}</div>
        <small>{{ s.payoff }}</small>
      </template>
    </section>
    <b
      >{{ t("next") }} · {{ plan.volumes?.[page.value]?.hook ?? story.next }}</b
    >
    <div class="choices" v-if="!review.issues.length && state.menu">
      <button @click="show()">{{ t("volJump") }}</button>
    </div>
    <small>{{ t("changed") }}</small>
  </article>
</template>

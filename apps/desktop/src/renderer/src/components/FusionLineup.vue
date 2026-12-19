<script setup lang="ts">
import { computed, ref, watch, nextTick } from "vue";
import type { FusionCase } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../i18n";
import { lineT as t } from "../i18n/fusionLineup";
import { sourceT } from "../i18n/fusionSources";
import FusionOpening from "./FusionOpening.vue";
import type { LineupController } from "../composables/useFusionLineup";
import { useRowOrderDrag } from "../composables/useRowOrderDrag";
import {
  addUnit,
  deviceConflict,
  editions,
  unitTitle,
  sourceRange,
  maxUnits,
  volumeLimit,
  modes,
  moveUnit,
  outline,
  type Mode,
  type Lineup
} from "../utils/fusionLineup";
import { uiMessage } from "../ui-feedback";
import { removePair, pairPositions } from "../utils/fusionPairs";
import { clearWeave, shiftWeave, weaveTargets } from "../utils/fusionEpisodes";
import { bridgeLabel } from "../utils/fusionRuns";
import { settingLabel } from "../utils/fusionInheritance";
import FusionInheritance from "./FusionInheritance.vue";
import PopupSelect from "./PopupSelect.vue";
import FusionLineupStory from "./FusionLineupStory.vue";
import FusionUnitEditor from "./FusionUnitEditor.vue";
const props = defineProps<{
  plan: Lineup;
  state: LineupController;
  ready: boolean;
  locked: boolean;
  models: { value: string; label: string }[];
  model: string;
  problem: string;
}>();
const emit = defineEmits<{
  model: [id: string];
  arrange: [book: string, opening?: boolean];
  transfer: [planOnly?: boolean];
  startBook: [];
}>();
const common = createScopedTranslator("components.longWorkspaceModule");
const plan = computed(() => props.plan);
const rows = computed(() => plan.value.units),
  steps = computed(() => outline(plan.value));
const lead = computed(() =>
  editions.find((e) => e.workId === plan.value.book)!
);
const books = editions.map((e) => ({ label: e.title, value: e.workId }));
function levelOf(units: Lineup["units"]) {
  return units.every((u) => u.mode === units[0]?.mode)
    ? (units[0]?.mode ?? "")
    : "";
}
const level = computed(() => levelOf(rows.value));
const labels = computed(() =>
  props.state.versions
    .map(({ plan, story, model }, value) => ({
      value,
      label: t("version", {
        n: value + 1,
        mode: plan.volumes?.length
          ? t("volMode", { n: plan.volumes.length + 1 })
          : plan.opening
            ? sourceT("openVersion")
            : t(levelOf(plan.units) || "customMode")
      }),
      description: `${story.title} · ${model}`
    }))
    .reverse()
);
const settings = ref<HTMLElement>();
const inheritance = ref<InstanceType<typeof FusionInheritance>>();
const missingField = computed(() => {
  if (!plan.value.loop.trim()) return t("missing");
  if (deviceConflict(plan.value)) return sourceT("deviceConflict");
  const kind = props.state.incomplete;
  return kind
    ? t("fillLock", { name: settingLabel(kind, locale.value === "en-US") })
    : "";
});
async function copyRecovery() {
  try {
    await navigator.clipboard.writeText(props.state.recovery);
    uiMessage.success(t("recoveryCopied"));
  } catch {
    uiMessage.warning(t("recoveryCopyFailed"));
  }
}
function jump(target: HTMLElement | undefined) {
  target?.scrollIntoView?.({ block: "start" });
  target?.focus?.({ preventScroll: true });
}
const result = ref<InstanceType<typeof FusionLineupStory>>();
const unitEditor = ref<InstanceType<typeof FusionUnitEditor>>();
const selected = ref(1),
  body = ref<HTMLElement>(),
  list = ref<HTMLElement>(),
  editor = ref<HTMLElement>();
const index = computed(() =>
  Math.max(
    0,
    rows.value.findIndex((u) => u.id === selected.value)
  )
);
const current = computed(() => rows.value[index.value]!);
const step = computed(() => steps.value[index.value]!);
const sample = computed(() => {
  const scene = (item: (typeof steps.value)[number]) =>
    item.mode === "C" && !item.borrowed && item.play;
  const example = scene(step.value) ? step.value : steps.value.find(scene);
  return example && t("sampleAt", { n: example.n, text: example.play });
});
const full = computed(() => rows.value.length >= maxUnits);

watch(plan, () => {
  selected.value = 1;
  if (body.value) body.value.scrollTop = 0;
});
watch(
  () => props.state.review?.story,
  (story) => {
    if (story && body.value) body.value.scrollTop = 0;
  }
);
function setMode(mode: Mode, all = false) {
  if (props.locked) return;
  for (const u of all ? rows.value : [current.value]) {
    if (u.mode !== mode) u.variation = 0;
    u.mode = mode;
  }
}
function choose(id: number, focus = false) {
  selected.value = id;
  void nextTick(() => {
    const node = list.value?.querySelector?.<HTMLElement>(`[data-arc="${id}"]`);
    if (node && list.value) {
      const diff =
        node.getBoundingClientRect().top -
        list.value.getBoundingClientRect().top;
      if (diff < 0 || diff + node.offsetHeight > list.value.clientHeight)
        list.value.scrollTop += diff;
    }
    if (
      focus &&
      editor.value &&
      list.value &&
      editor.value.getBoundingClientRect?.().top >
        list.value.getBoundingClientRect().top + list.value.offsetHeight - 10
    )
      editor.value.scrollIntoView({ block: "start" });
  });
}
function move(id: number, to: number) {
  if (props.locked) return;
  if (moveUnit(plan.value, id, to) === false) {
    uiMessage.warning(
      t(
        rows.value.find((u) => u.id === id)?.bridge?.weave
          ? "weaveOrder"
          : "pairOrder"
      )
    );
    return;
  }
  choose(id);
}
function shift(n: number) {
  if (props.locked) return;
  const id = shiftWeave(plan.value, index.value, n);
  if (id !== undefined) choose(id, true);
}
function remove() {
  if (props.locked || rows.value.length === 1) return;
  const pos = index.value;
  const bridge = current.value.bridge;
  if (bridge?.weave) {
    clearWeave(plan.value, bridge);
    return;
  }
  if (bridge?.pair) {
    const [a, z] = pairPositions(rows.value, bridge);
    if (
      current.value.onlyMove &&
      !window.confirm(t("pairConfirm", { a: a + 1, b: z + 1 }))
    )
      return;
    removePair(plan.value, bridge);
  } else rows.value.splice(pos, 1);
  choose(rows.value[Math.min(pos, rows.value.length - 1)]!.id);
}
function insert(entry: FusionCase, replace: boolean, repeat = false) {
  if (props.locked) return;
  if ((repeat || replace) && current.value.bridge?.episode) {
    uiMessage.warning(t("episodeProtected"));
    return;
  }
  if ((repeat || replace) && current.value.bridge?.pair) {
    uiMessage.warning(t("pairProtected"));
    return;
  }
  const added = addUnit(
    plan.value,
    index.value,
    entry,
    Math.max(maxUnits, ...rows.value.map((u) => u.id)) + 1,
    replace,
    repeat
  );
  if (added) choose(added.id);
}
const drag = useRowOrderDrag<number>(
  "data-arc",
  ".lu-item,button,input",
  (key) => {
    if (props.locked) return;
    return {
      findTarget: (id) => rows.value.find((r) => r.id === Number(id))?.id,
      drop(target, position) {
        const from = rows.value.findIndex((u) => u.id === Number(key));
        const dest = rows.value.findIndex((u) => u.id === target);
        if (from >= 0 && dest >= 0)
          move(
            Number(key),
            dest + Number(position === "after") - Number(from < dest)
          );
      }
    };
  }
);
const disabled = computed(
  () => props.locked || !props.ready || !props.state.local
);
</script>
<template>
  <section class="lu-root">
    <div v-if="state.version" class="choices lu-history">
      <PopupSelect
        v-if="labels.length > 1"
        :accessible-label="t('history')"
        :options="labels"
        :model-value="state.index"
        :disabled="locked"
        @update:model-value="state.selectVersion(Number($event))"
      />
      <strong v-else>{{ labels[0]?.label }}</strong>
      <small role="status">{{
        t(state.changed ? "retained" : "sessionOnly")
      }}</small>
      <div class="choices">
        <button @click="result?.show()">{{ t("viewStory") }}</button>
        <button @click="jump(settings)">{{ t("viewPlan") }}</button>
      </div>
    </div>
    <div class="content sf-stack transient-scrollbar" ref="body">
      <FusionLineupStory
        v-if="state.review && state.version"
        ref="result"
        :review="state.review"
        :state="state"
        :can-expand="ready && !!models.length"
        :plan="state.version.plan"
        :locked="locked"
        :model="state.version.model"
      />
      <div ref="settings" class="lu-head" tabindex="-1">
        <b v-if="state.version?.plan.volumes?.length">{{
          state.version.plan.volumes.length + 1 >= volumeLimit
            ? t("volLimit", { n: volumeLimit })
            : t("volBoard", { n: state.version.plan.volumes.length + 2 })
        }}</b>
        <div class="choices" v-if="state.changed">
          <small>{{ t("nextOnly", { n: state.index + 1 }) }}</small>
          <button :disabled="locked" @click="state.restorePlan()">
            {{ t("restore", { n: state.index + 1 }) }}
          </button>
          <button
            class="new"
            :disabled="disabled"
            @click="emit('transfer', true)"
          >
            {{ t("planOnly") }}
          </button>
          <template v-if="state.continuation">
            <button
              :disabled="disabled || !state.canWrite"
              @click="void state.write()"
            >
              {{ t("fullRewrite") }}
            </button>
            <small>{{ t("price", { n: state.cost }) }}</small>
          </template>
        </div>
        <div class="choices">
          <b>{{ t("lead") }} · {{ lead.genre }}</b
          ><PopupSelect
            :model-value="plan.book"
            :options="books"
            :accessible-label="t('lead')"
            :disabled="locked"
            @update:model-value="emit('arrange', String($event), plan.opening)"
          />
        </div>
      </div>
      <FusionOpening
        v-if="plan.opening"
        :key="plan.book"
        :plan="plan"
        :locked="locked"
      />
      <template v-else>
        <strong
          v-if="!state.version && state.canWrite && ready && state.local"
          class="sf-tone"
          >{{ t("readyToWrite", { n: rows.length }) }}</strong
        >
        <fieldset class="lu-modes" :disabled="locked">
          <legend>
            <strong>{{ t("levels") }}</strong>
            <small>{{ t(level ? "applyAll" : "mixed") }}</small>
          </legend>
          <div>
            <label
              v-for="mode in modes"
              :key="mode"
              :class="{ chosen: level === mode }"
            >
              <input
                type="radio"
                name="lineup-mode"
                :value="mode"
                :checked="level === mode"
                :disabled="locked"
                @change="setMode(mode, true)"
              />
              <span>
                <strong
                  >{{ t(mode) }}
                  <span v-if="mode === 'B'" class="lu-best">{{
                    t("recommended")
                  }}</span></strong
                >
                <small>{{ t(`hint${mode}`) }}</small>
              </span>
            </label>
          </div>
          <details
            v-if="
              !current.onlyMove &&
              current.entry.workId === plan.book &&
              current.gain.trim() &&
              !current.entry.origin?.automatic
            "
            class="lu-difference"
          >
            <summary>{{ t("compare", { n: index + 1 }) }}</summary>
            <div>
              <b>{{ t("B") }}</b> · {{ t("exampleB", { gain: current.gain }) }}
            </div>
            <div>
              <b>{{ t("C") }}</b> ·
              {{ t("exampleC", { scene: current.entry.focus }) }}
            </div>
          </details>
        </fieldset>
        <FusionInheritance
          ref="inheritance"
          :key="plan.book"
          :plan="plan"
          :locked="locked"
          :sample="sample"
          :steps="steps"
          @added="
            choose($event, true);
            nextTick(() => jump(editor));
          "
          @browse="unitEditor?.browse($event)"
        />
        <div class="choices">
          <strong>{{ t("parts", { n: rows.length, max: maxUnits }) }}</strong
          ><small>{{ t("hint") }}</small>
        </div>
        <div class="lu-grid">
          <div
            class="lu-list transient-scrollbar"
            ref="list"
            @pointerdown="drag.start($event, 80)"
            @click.capture="drag.click"
          >
            <div
              class="lu-row"
              v-for="(u, i) in rows"
              :key="u.id"
              :data-arc="u.id"
              :class="{ active: u.id === current.id }"
            >
              <span class="lu-handle" :title="t('move')">⠿ {{ i + 1 }}</span>
              <button
                class="lu-item"
                :title="u.entry.title + ' · ' + u.entry.chapter"
                :aria-current="u.id === current.id"
                @click="choose(u.id, true)"
              >
                <b>{{ unitTitle(plan, u) || t("newPlot") }}</b>
                <small
                  ><template v-if="!level">{{ t(u.mode) }} · </template
                  >{{ steps[i]?.borrowed ? t("local") + " · " : ""
                  }}{{
                    u.onlyMove && u.bridge
                      ? bridgeLabel(u.bridge)
                      : sourceRange(u.entry)
                  }}<template
                    v-if="
                      steps[i]?.gain && steps[i]?.gain !== unitTitle(plan, u)
                    "
                  >
                    → {{ steps[i]?.gain }}</template
                  ></small
                ><small v-if="steps[i]?.weave" class="sf-tone"
                  >{{
                    t("weaveBeat", {
                      p: steps[i]!.weave!.beat,
                      m: steps[i]!.weave!.arcs.length
                    })
                  }}
                  · {{ steps[i]!.weave!.arcs.join(" → ") }}</small
                ><small v-if="steps[i]?.episode" class="sf-tone">{{
                  t("episodeCount", { n: steps[i]!.episode! })
                }}</small
                ><small v-if="u.bridge?.pair" class="sf-tone">{{
                  steps[i]?.nextArc
                    ? t("pairSeed", { n: steps[i]!.nextArc! })
                    : t("pairPay", { n: steps[i]!.priorArc! })
                }}</small
                ><small v-if="steps[i]?.missing" class="lu-missing">{{
                  t("bridge", { need: steps[i]!.unmet.join(" ＋ ") })
                }}</small>
              </button>
            </div>
          </div>
          <article
            ref="editor"
            tabindex="-1"
            :key="plan.book + current.id"
            class="lu-editor"
          >
            <div class="choices">
              <strong
                >{{ index + 1 }} ·
                {{ unitTitle(plan, current) || t("newPlot") }}</strong
              >
              <button
                :disabled="locked || index === 0"
                @click="move(current.id, index - 1)"
              >
                {{ t("up") }}</button
              ><button
                :disabled="locked || index === rows.length - 1"
                @click="move(current.id, index + 1)"
              >
                {{ t("down") }}</button
              ><button
                class="danger"
                :disabled="
                  locked ||
                  rows.length === 1 ||
                  !!(
                    current.bridge?.pair &&
                    current.onlyMove &&
                    rows.length <= 2
                  )
                "
                @click="remove"
              >
                {{
                  t(
                    current.bridge?.weave
                      ? "weaveClear"
                      : current.bridge?.pair
                        ? current.onlyMove
                          ? "pairRemove"
                          : "pairClear"
                        : "remove"
                  )
                }}
              </button>
            </div>
            <FusionUnitEditor
              ref="unitEditor"
              :entries="rows.map((u) => (u.onlyMove ? '' : u.entry.id))"
              @jump="choose(rows[$event]!.id, true)"
              :targets="weaveTargets(rows, index)"
              @shift="shift"
              :unit="current"
              :step="step"
              :gains="step.uses.map((n) => steps[n - 1]!.gain)"
              :later="
                steps
                  .filter((row) => row.uses.includes(index + 1))
                  .map((row) => row.n)
              "
              :book="plan.book"
              :locked="locked"
              :full="full"
              :prior="steps[index - 1]?.gain ?? ''"
              @mode="setMode"
              @insert="insert"
            />
          </article>
        </div>
      </template>
    </div>
    <footer>
      <small v-if="problem" role="alert">{{ problem }}</small>
      <small v-else-if="state.sampling" role="status">{{
        sourceT("sampleBusy")
      }}</small>
      <small v-else-if="state.working" role="status">{{
        t(
          state.filing
            ? "filing"
            : state.rewriting
              ? "rewriting"
              : state.expanding
                ? "expanding"
                : "working"
        )
      }}</small>
      <button
        v-if="!state.working && state.rewrite"
        class="sf-jump"
        :disabled="locked"
        @click="result?.showRewrite()"
      >
        {{
          state.rewrite.scope === "opening"
            ? sourceT("openBack")
            : t("rewriteSelected", { n: state.rewrite.n })
        }}
      </button>
      <button
        v-else-if="!state.working && ready && missingField"
        class="sf-jump"
        :disabled="locked"
        @click="inheritance?.focusMissing()"
      >
        {{ missingField }}
      </button>
      <small v-else-if="!state.working">{{
        !ready
          ? common("geneLoadError")
          : (!state.local && !state.range) ||
              (state.review && !state.review.issues.length && !state.draft)
            ? t("long")
            : rows.length < 2
              ? t("short")
              : !models.length
                ? t("localOnly")
                : state.continuation
                  ? t("appendPrice", { n: state.continuationCost })
                  : state.canStartBook
                    ? sourceT("sampleAnother", { n: state.cost })
                    : t("price", { n: state.cost })
      }}</small>
      <PopupSelect
        :model-value="model"
        :options="models"
        :placeholder="common('incNoModel')"
        :accessible-label="t('model')"
        :disabled="locked"
        @update:model-value="emit('model', String($event))"
      />
      <button v-if="state.working" :disabled="state.filing" @click="state.stop">
        {{ t("stop") }}
      </button>
      <button
        v-else-if="state.rewrite"
        class="new"
        :disabled="locked"
        @click="state.rewrite = undefined"
      >
        {{ t("rewriteExit") }}
      </button>
      <template v-else>
        <button
          v-if="state.review?.issues.length"
          class="primary"
          :disabled="locked"
          @click="result?.fix()"
        >
          {{
            t(state.review.settings.some((s) => !s.n) ? "checkLocks" : "fix")
          }}
        </button>
        <button
          v-else
          :class="
            state.review && !state.continuation && !state.canStartBook
              ? 'primary'
              : 'new'
          "
          :disabled="locked || !ready || !state.draft"
          @click="emit('transfer')"
        >
          {{
            state.range?.chapters
              ? t(state.range.chapters.start > 1 ? "takeTrial" : "takePart", {
                  a: state.range.chapters.first,
                  b: state.range.chapters.last
                })
              : state.range
                ? t("takePlan", {
                    span:
                      state.range.from === state.range.to
                        ? String(state.range.from)
                        : `${state.range.from}–${state.range.to}`
                  })
                : state.changed
                  ? t("transferVersion", { n: state.index + 1 })
                  : state.draft?.opening
                    ? t("withOutline")
                    : t(state.review ? "result" : "transfer")
          }}
        </button>
        <button
          v-if="state.canStartBook"
          class="primary"
          :disabled="locked || !ready"
          @click="emit('startBook')"
        >
          {{ sourceT("openAsBook") }}
        </button>
        <button
          v-if="state.continuation"
          class="primary"
          :disabled="disabled || !state.canWrite"
          @click="void state.append()"
        >
          {{ t("appendPlan", { n: state.continuation.count }) }}
        </button>
        <button
          v-else
          :class="state.review ? 'new' : 'primary'"
          :disabled="disabled || !state.canWrite"
          @click="void state.write()"
        >
          {{
            plan.opening && !state.review
              ? sourceT("openWrite")
              : t(
                  state.version?.plan.volumes?.length
                    ? "volRewrite"
                    : state.changed
                      ? "newPlan"
                      : state.review
                        ? "again"
                        : "write"
                )
          }}
        </button>
      </template>
    </footer>
    <section v-if="state.recovery" class="lu-recovery" aria-live="polite">
      <div class="choices">
        <strong>{{ t("recoveryTitle") }}</strong>
        <div class="choices">
          <button
            v-if="state.repairable"
            type="button"
            class="primary"
            :disabled="locked"
            @click="void state.repair()"
          >
            {{ t("repair") }}
          </button>
          <button type="button" @click="copyRecovery">
            {{ t("recoveryCopy") }}
          </button>
        </div>
      </div>
      <div class="lu-recovery-text">{{ state.recovery }}</div>
    </section>
  </section>
</template>

<style src="./fusion-lineup.css"></style>

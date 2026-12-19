<script setup lang="ts">
import FusionOpeningRead from "./FusionOpeningRead.vue";
import FusionRewrite from "./FusionRewrite.vue";
import { canTryOpening } from "../utils/fusionOpeningTake";
import FusionOpeningSample from "./FusionOpeningSample.vue";
import { computed, nextTick, ref } from "vue";
import { sourceT as t } from "../i18n/fusionSources";
import { lineT } from "../i18n/fusionLineup";
import { createScopedTranslator } from "../i18n";
import type { LineupController } from "../composables/useFusionLineup";
import {
  openingFields,
  openingChange,
  type OpeningFields
} from "../utils/fusionContinuation";
import { openingChoices, openingLimits } from "../utils/fusionLineupReview";
import { deviceAction } from "../utils/fusionOpeningDevices";
import { openingText } from "../utils/fusionOpeningSample";
import { normalize } from "../utils/fusionChain";
import { openingPerson, personPassages } from "../utils/fusionOpeningPeople";
const props = defineProps<{
  state: LineupController;
  locked: boolean;
  canExpand: boolean;
}>();
const emit = defineEmits<{
  locate: [n: number, edit: boolean];
  rewrite: [n: number, note: string, terms?: string[]];
  take: [note?: string, terms?: string[]];
}>();
const common = createScopedTranslator("components.longWorkspaceModule");
const version = computed(() => props.state.version!);
// This is a reading order for the selected new story, not a reconstruction
// from source chapters. Once there is an outline, show its actual stopping point.
const last = computed(() => props.state.track?.batches.at(-1)?.chapters.at(-1));
const choices = computed(() =>
  openingChoices(version.value.plan, version.value.story)
);
const canTake = computed(
  () => props.canExpand && !props.state.changed && canTryOpening(version.value)
);
const taking = computed(() => props.state.rewrite?.scope === "opening");
function repair(n: number, terms: string[]) {
  const note = t("turnNote", { term: terms.join("、") }).slice(0, 180);
  if (n === 1 && canTake.value) emit("take", note, terms);
  else emit("rewrite", n, note, terms);
}
const firstDevice = computed(() =>
  choices.value.some((c) => c.device && c.unit.n === 1)
);
const name = ref("");
const person = computed(() =>
  openingPerson(version.value.plan, version.value.story)
);
const found = computed(() =>
  openingPerson(version.value.plan, version.value.story, name.value.trim())
);
const passages = computed(() =>
  person.value
    ? personPassages(person.value, props.state.track?.batches ?? [])
    : []
);
function choose(clear = false) {
  if (props.locked || props.state.rewrite) return;
  if (clear) delete version.value.story.returning;
  else if (found.value) version.value.story.returning = found.value.who;
  name.value = "";
}
const dialog = ref<HTMLDialogElement>();
const edit = ref<OpeningFields>();
const issue = ref("");
const fields = ["title", "synopsis", "setup", "scene", "payoff"] as const;
const change = computed(
  () => edit.value && openingChange(version.value.story, edit.value)
);
function begin() {
  if (props.locked) return;
  edit.value = openingFields(version.value.story);
  issue.value = "";
  void nextTick(() => dialog.value?.showModal());
}
function apply() {
  if (!edit.value || props.locked || !change.value) return;
  for (const key of ["hook", ...fields] as const) {
    if (normalize(edit.value[key])) continue;
    const field = dialog.value?.querySelector<HTMLTextAreaElement>(
      `[name="new-book-${key}"]`
    );
    const details = field?.closest("details");
    if (details) details.open = true;
    field?.focus();
    issue.value = t("openRequired");
    return;
  }
  issue.value = props.state.editOpening(version.value, edit.value);
  if (!issue.value) dialog.value?.close();
}
</script>
<template>
  <div class="choices">
    <b>{{ t("openRead") }}</b>
    <button type="button" :disabled="locked || !!state.rewrite" @click="begin">
      {{ t("openSelf") }}
    </button>
    <button
      v-if="canTake"
      type="button"
      :aria-expanded="taking"
      :disabled="locked || (!!state.rewrite && !taking)"
      @click="taking ? (state.rewrite = undefined) : emit('take')"
    >
      {{ taking ? lineT("rewriteClose") : t("openTake") }}
    </button>
  </div>
  <FusionOpeningSample
    v-if="version.start === 1"
    :state="state"
    :locked="locked"
    :can-expand="canExpand"
  />
  <div v-else class="output">{{ version.story.hook }}</div>
  <FusionRewrite
    v-if="taking"
    :state="state"
    :locked="locked"
    :can-expand="canTake"
    @locate="(n, edit) => emit('locate', n, !!edit)"
  />
  <section v-if="version.start === 1" class="fo-thread">
    <details v-if="version.delta?.priorOpening" class="fo-prior">
      <summary>{{ t("openOld", { n: version.delta.from + 1 }) }}</summary>
      <p>{{ version.delta.priorOpening }}</p>
      <button
        type="button"
        :disabled="locked"
        @click="state.selectVersion(version.delta.from)"
      >
        {{ lineT("rewriteReturn", { v: version.delta.from + 1 }) }}
      </button>
    </details>
    <FusionOpeningRead
      v-if="!version.tracks.length && !version.plan.volumes?.length"
      :story="version.story"
      :disabled="locked || !!state.rewrite"
      :revised="!!version.delta?.priorOpening"
      @edit="emit('locate', $event, true)"
    />
    <template v-if="last">
      <b>{{ t("openOutlineEnd", { n: last.n }) }}</b>
      <p>{{ last.action }}</p>
      <b>{{ t("openOutcome") }}</b>
      <p>{{ last.result }}</p>
      <b>{{ t("openPendingHook") }}</b>
      <p>{{ last.hook }}</p>
    </template>
    <template v-else-if="!firstDevice && version.story.units.length >= 2">
      <b>{{ t("openDecision") }}</b>
      <p>{{ version.story.units[0]!.scene }}</p>
      <b>{{ t("openWin") }}</b>
      <p>{{ version.story.units[0]!.payoff }}</p>
      <b>{{ t("openSpend") }}</b>
      <p>{{ version.story.units[1]!.scene }}</p>
    </template>
    <details
      v-if="choices.length"
      class="fo-terms"
      :open="choices.some((c) => c.check || !!c.device)"
    >
      <summary>
        {{
          t("turnRead", {
            terms: choices
              .map((c) => c.device?.label ?? c.terms.join("、"))
              .join("、")
          })
        }}
      </summary>
      <article
        v-for="{ terms, unit, check, missing, device } in choices"
        :key="device?.key ?? terms[0]"
      >
        <b>{{
          t("turnSpot", { term: device?.label ?? terms.join("、"), n: unit.n })
        }}</b>
        <small v-if="device">{{
          t("deviceFrom", { title: device.entry.title })
        }}</small>
        <strong v-if="check" class="lu-missing">{{
          t(device ? "deviceMissing" : missing ? "turnMissing" : "turnCheck")
        }}</strong>
        <p v-if="check && terms.some((term) => unit.setup.includes(term))">
          {{ unit.setup }}
        </p>
        <template v-if="device">
          <b>{{ t("openDecision") }}</b>
          <p>{{ unit.scene }}</p>
          <b>{{ t("openWin") }}</b>
          <p>{{ unit.payoff }}</p>
          <template v-if="!version.plan.units[unit.n]?.device">
            <b>{{ t("openSpend") }}</b>
            <p>
              {{ version.story.units[unit.n]?.scene ?? version.story.next }}
            </p>
          </template>
        </template>
        <p v-else>{{ unit.scene }} → {{ unit.payoff }}</p>
        <strong
          class="lu-missing"
          v-if="
            device &&
            unit.n === 1 &&
            version.start === 1 &&
            !deviceAction(openingText(version.story), terms)
          "
          >{{ t("deviceProse") }}</strong
        >
        <div class="choices">
          <button
            type="button"
            :disabled="locked || !!state.rewrite"
            @click="emit('locate', unit.n, true)"
          >
            {{ t("personEdit", { n: unit.n }) }}
          </button>
          <button
            v-if="canExpand"
            type="button"
            :disabled="locked || !!state.rewrite"
            @click="repair(unit.n, terms)"
          >
            {{
              unit.n === 1 && canTake
                ? t("openUseTake")
                : t("turnRevise", { n: unit.n })
            }}
          </button>
        </div>
      </article>
    </details>
    <details class="fo-person fo-returning">
      <summary>
        {{ person ? t("personRead", { who: person.who }) : t("personPick") }}
      </summary>
      <template v-if="person">
        <p>{{ t("personQuestion") }}</p>
        <article v-for="{ u, seen, outlined } in passages" :key="u.n">
          <b>{{ t("personPlan", { n: u.n }) }}</b>
          <p>{{ u.setup }} {{ u.scene }} {{ u.payoff }}</p>
          <template v-if="seen">
            <b>{{ t("personSeen", { n: seen.n }) }}</b>
            <p>{{ seen.action }} {{ seen.result }}</p>
          </template>
          <p v-else-if="outlined">{{ t("personMissing") }}</p>
          <div class="choices">
            <button
              type="button"
              :disabled="locked || !!state.rewrite"
              @click="emit('locate', u.n, true)"
            >
              {{ t("personEdit", { n: u.n }) }}
            </button>
            <button
              v-if="canExpand && u.n === person.later.n"
              type="button"
              :disabled="locked || !!state.rewrite"
              @click="
                emit(
                  'rewrite',
                  u.n,
                  t('personNote', { who: person.who, n: person.first.n })
                )
              "
            >
              {{ t("personRewrite", { n: u.n }) }}
            </button>
          </div>
        </article>
      </template>
      <details :open="!person">
        <summary v-show="person">{{ t("personChoose") }}</summary>
        <label
          >{{ t("personLabel") }}
          <input
            v-model="name"
            name="opening-person"
            maxlength="24"
            :disabled="locked || !!state.rewrite"
            :placeholder="t('personExample')"
            @keydown.enter.prevent="choose()"
          />
        </label>
        <p v-if="name.trim() && !found" role="status">
          {{ t("personNoMatch") }}
        </p>
        <div class="choices">
          <button
            type="button"
            :disabled="locked || !!state.rewrite || !found"
            @click="choose()"
          >
            {{ t("personUse") }}
          </button>
          <button
            v-if="person"
            type="button"
            :disabled="locked || !!state.rewrite"
            @click="choose(true)"
          >
            {{ t("personClear") }}
          </button>
        </div>
      </details>
    </details>
    <details>
      <summary>{{ t("openFuture") }}</summary>
      <p>{{ version.story.next }}</p>
    </details>
  </section>
  <dialog
    ref="dialog"
    class="lu-round-edit transient-scrollbar"
    :aria-label="t('openRevise')"
    @keydown.stop
    @close="edit = undefined"
  >
    <form
      v-if="edit"
      class="sf-stack"
      novalidate
      @submit.prevent="apply"
      @input="issue = ''"
    >
      <label
        >{{ t("openRevise") }}
        <textarea
          autofocus
          required
          rows="8"
          name="new-book-hook"
          :maxlength="openingLimits.hook"
          v-model="edit.hook"
        />
      </label>
      <details>
        <summary>{{ t("openFirstScene") }}</summary>
        <label v-for="key in fields" :key="key">
          {{
            key === "title" || key === "synopsis"
              ? common(`incField_${key}`)
              : lineT(key)
          }}
          <textarea
            required
            :rows="key === 'title' ? 1 : 3"
            :name="`new-book-${key}`"
            :maxlength="openingLimits[key]"
            v-model="edit[key]"
          />
        </label>
      </details>
      <small>{{ t("openLocal") }}</small>
      <small v-if="version.story.sample && change === 'restart'">{{
        t("sampleReset")
      }}</small>
      <small role="status" v-if="!change">{{ t("openPending") }}</small>
      <small
        role="status"
        v-else-if="state.track?.batches.length || version.start !== 1"
        >{{ t(change === "rename" ? "openRename" : "openRestart") }}</small
      >
      <strong v-if="issue" role="alert" class="lu-missing">{{ issue }}</strong>
      <div class="choices">
        <button type="button" @click="dialog?.close()">
          {{ lineT("discardEdit") }}
        </button>
        <button type="submit" class="primary" :disabled="locked || !change">
          {{ t("openFork") }}
        </button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.fo-prior,
.fo-person,
.fo-terms {
  margin-bottom: 8px;
  & article,
  & label {
    display: grid;
    gap: 5px;
    margin: 8px 0 14px;
  }
  & input {
    max-width: 100%;
    min-width: 0;
  }
}
.fo-thread {
  padding: 12px 16px;
  background: var(--surface-muted);
  border-radius: 10px;
  line-height: 1.65;
  overflow-wrap: anywhere;
  & b,
  & summary {
    color: var(--accent);
  }
  & p {
    margin: 3px 0 12px;
    white-space: pre-wrap;
  }
  & summary {
    cursor: pointer;
  }
}
</style>

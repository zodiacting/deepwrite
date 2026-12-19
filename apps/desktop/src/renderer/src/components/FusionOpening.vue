<script setup lang="ts">
import { computed, ref } from "vue";
import { sourceT as t } from "../i18n/fusionSources";
import { lineT } from "../i18n/fusionLineup";
import {
  borrowOpening,
  editions,
  entriesFor,
  linkOpening,
  moveUnit,
  openingDevice,
  openingExample,
  openingFor,
  openingLead,
  openingMove,
  openingPair,
  setOpeningPair,
  editOpeningNote,
  type Lineup,
  type Unit
} from "../utils/fusionLineup";
import { keepLimit } from "../utils/fusionSerial";
import { episodeTerms } from "../utils/fusionCases";
import { episodesForBook } from "../utils/fusionEpisodes";
import FusionOpeningDevices from "./FusionOpeningDevices.vue";
import PopupSelect from "./PopupSelect.vue";

const props = defineProps<{ plan: Lineup; locked: boolean }>();
const plan = computed(() => props.plan);
const lead = computed(() =>
  editions.find((e) => e.workId === plan.value.book)!
);
const duo = computed(() => openingPair(plan.value));
function usePair(apply: boolean) {
  if (props.locked || !setOpeningPair(plan.value, apply)) return;
  borrow.value = undefined;
  edit.value = undefined;
  if (apply && duo.value!.slots[1]!.n > 3) more.value = true;
}
const example = computed(() => openingExample(plan.value));
const terms = computed(() => {
  const book = plan.value.book;
  const { segments } = openingFor(book);
  const premise = entriesFor(book).find(
    (c) => c.origin?.premise && segments.has(c.origin.chapterIndex)
  )?.origin?.premise;
  if (!premise) return [];
  return (
    episodesForBook(book)
      .filter((e) => e.steps.every((s) => segments.has(s.n)))
      .map((e) => episodeTerms(book, e.to))
      .find((options) => options.includes(premise)) ?? [premise]
  );
});
const edit = ref<number>(),
  borrow = ref<number>(),
  more = ref(false);
const books = computed(() =>
  editions
    .filter((e) => e.workId !== lead.value.workId)
    .sort(
      (a, b) =>
        Number(b.genre === lead.value.genre) -
        Number(a.genre === lead.value.genre)
    )
    .map((e) => ({ value: e.workId, label: `${e.title} · ${e.genre}` }))
);
const other = ref(books.value[0]!.value);
const choices = computed(() => openingFor(other.value).moves);
const rows = computed(() =>
  plan.value.units.map((u) => ({
    u,
    device: openingDevice(plan.value.book, u.device),
    source: openingLead(plan.value, u)!.entry,
    guest: u.entry.workId !== plan.value.book ? openingMove(u.entry) : undefined
  }))
);
function changeGoal(u: Unit, event: Event) {
  if (props.locked) return;
  const input = event.target as HTMLInputElement;
  u.gain = input.value.trim() || openingLead(plan.value, u)!.gain;
  input.value = u.gain;
  linkOpening(plan.value);
}
function pick(u: Unit, entry?: Unit["entry"]) {
  if (props.locked) return;
  borrowOpening(plan.value, u, entry);
  borrow.value = undefined;
}
function move(u: Unit, to: number) {
  if (props.locked) return;
  if (to >= 3) more.value = true;
  moveUnit(plan.value, u.id, to);
}
</script>
<template>
  <section class="fo-start sf-stack">
    <div>
      <b>{{ t("openLead") }}</b>
      <p>{{ plan.loop }}</p>
    </div>
    <details class="fo-example" v-if="example">
      <summary>{{ t("openEx") }}</summary>
      <p>{{ example }}</p>
      <div class="choices">
        <button
          class="new"
          :disabled="locked"
          @click="plan.direction = example"
        >
          {{ t("openApply") }}</button
        ><small>{{ t("openFree") }}</small>
      </div>
    </details>
    <FusionOpeningDevices :plan="plan" :locked="locked" />
    <article v-if="duo" class="fo-duo" :class="{ 'fo-active': duo.active }">
      <b>{{ t(duo.active ? "duoUsed" : "duoOffer", { title: duo.title }) }}</b>
      <small v-if="duo.cross">{{ t("duoCross", { genre: lead.genre }) }}</small>
      <small
        v-if="
          plan.direction.trim() ||
          plan.keep.trim() ||
          plan.units.some((u) => u.device)
        "
        >{{ t("duoAdapt") }}</small
      >
      <p v-for="(slot, i) in duo.slots" :key="slot.n">
        <strong>{{ t(i ? "duoThen" : "duoFirst") }}</strong> {{ slot.idea }}
      </p>
      <details>
        <summary>{{ t("duoProof") }}</summary>
        <small>{{ t("duoCredit") }}</small>
        <section v-for="slot in duo.slots" :key="slot.n">
          <b>{{ t("openStep", { n: slot.n }) }} · {{ slot.main.gain }}</b>
          <div>
            {{ t("openVia", { title: duo.title }) }} · {{ slot.other.gain }}
          </div>
          <blockquote
            v-for="item in [slot.main, slot.other]"
            :key="item.entry.id"
          >
            <small>《{{ item.entry.title }}》 · {{ item.entry.chapter }}</small>
            {{ item.entry.quote }}
          </blockquote>
        </section>
      </details>
      <div class="choices">
        <button class="new" :disabled="locked" @click="usePair(!duo.active)">
          {{ t(duo.active ? "duoUndo" : "duoApply") }}
        </button>
        <small role="status">{{
          duo.active
            ? t("duoChanged", { a: duo.slots[0]!.n, b: duo.slots[1]!.n })
            : t("duoOptional")
        }}</small>
      </div>
    </article>
    <label
      >{{ t("openDir")
      }}<textarea
        name="lead-direction"
        rows="2"
        maxlength="320"
        :disabled="locked"
        v-model="plan.direction"
        :placeholder="t('openPrompt')"
      />
    </label>
    <details :open="!!plan.keep">
      <summary>
        {{ t("openSpec") }} <strong>{{ plan.keep }}</strong>
      </summary>
      <label
        >{{ t("openKeep")
        }}<input
          name="lead-keep"
          v-model="plan.keep"
          :maxlength="keepLimit"
          :placeholder="t('openWords')"
          :disabled="locked"
      /></label>
      <div
        v-if="!plan.keep.trim() || terms.includes(plan.keep)"
        class="choices"
      >
        <button
          v-for="term in terms"
          :key="term"
          :disabled="locked"
          :aria-pressed="plan.keep === term"
          @click="plan.keep = plan.keep === term ? '' : term"
        >
          {{ term }}
        </button>
      </div>
    </details>
    <div>
      <b>{{ t("openMap") }}</b
      ><small>{{ t("openHelp") }}</small>
    </div>
    <article
      class="fo-step"
      v-for="({ u, source, guest, device }, i) in rows.slice(
        0,
        more ? rows.length : 3
      )"
      :key="u.id"
    >
      <div class="choices fo-row">
        <b>{{
          i < 3
            ? t(i === 0 ? "openFirst" : i === 1 ? "openSecond" : "openThird")
            : t("openStep", { n: i + 1 })
        }}</b>
        <span>{{ u.gain }}</span>
        <button
          :disabled="locked"
          @click="edit = edit === u.id ? undefined : u.id"
        >
          {{ t(edit === u.id ? "openHide" : "openEdit") }}
        </button>
        <button
          class="new"
          :disabled="locked"
          @click="borrow = borrow === u.id ? undefined : u.id"
        >
          {{ t("openBorrow") }}
        </button>
      </div>
      <b v-if="device">{{
        t("deviceUsed", { n: i + 1, words: device.label })
      }}</b>
      <p v-if="u.note">{{ u.note }}</p>
      <div class="fo-borrow" v-if="guest">
        <b>{{ t("openVia", { title: guest.entry.title }) }}</b> ·
        {{ guest.gain }}
        <button :disabled="locked" @click="pick(u)">{{ t("openUndo") }}</button>
      </div>
      <div v-if="edit === u.id" class="sf-stack fo-edit">
        <small v-if="u.need">{{ t("openUse", { goal: u.need }) }}</small>
        <label
          >{{ t("openMove")
          }}<input
            name="opening-goal"
            :value="u.gain"
            :placeholder="t('openGoal')"
            maxlength="80"
            :disabled="locked"
            @change="changeGoal(u, $event)"
        /></label>
        <label
          >{{ t("openTry")
          }}<textarea
            name="arc-note"
            maxlength="160"
            :placeholder="t('openNote')"
            :value="u.note"
            @input="
              !locked &&
              editOpeningNote(
                plan,
                u,
                ($event.target as HTMLTextAreaElement).value
              )
            "
            :disabled="locked"
            rows="2"
          />
        </label>
        <small v-if="rows[i + 1]">{{
          t("openLink", { goal: rows[i + 1]!.u.gain })
        }}</small>
        <div class="choices">
          <button :disabled="locked || !i" @click="move(u, i - 1)">
            {{ lineT("up") }}</button
          ><button
            :disabled="locked || i === rows.length - 1"
            @click="move(u, i + 1)"
          >
            {{ lineT("down") }}
          </button>
        </div>
      </div>
      <div class="sf-stack fo-edit" v-if="borrow === u.id">
        <div class="choices">
          <b>{{ t("openOther") }}</b
          ><PopupSelect
            v-model="other"
            :options="books"
            :accessible-label="t('openOther')"
            :disabled="locked"
          />
        </div>
        <small>{{ t("openPlan") }}</small>
        <div class="fo-list transient-scrollbar">
          <div
            class="choices fo-row"
            v-for="choice in choices"
            :key="choice.entry.id"
          >
            <span
              >{{ choice.gain }}
              <details>
                <summary>{{ choice.entry.chapter }}</summary>
                <blockquote>{{ choice.entry.quote }}</blockquote>
              </details></span
            >
            <button
              class="new"
              :disabled="locked"
              @click="pick(u, choice.entry)"
            >
              {{ t("openChoose") }}
            </button>
          </div>
        </div>
      </div>
      <details class="fo-proof">
        <summary>
          {{ t("openSource") }} · {{ source.chapter.split(" ")[0] }}
        </summary>
        <div v-for="c in guest ? [source, guest.entry] : [source]" :key="c.id">
          <small>《{{ c.title }}》{{ c.chapter }}</small>
          <p v-if="!c.origin?.automatic">{{ c.event }}</p>
          <blockquote>{{ t("openClip") }} · {{ c.quote }}</blockquote>
        </div>
      </details>
    </article>
    <button
      v-if="!more && rows.length > 3"
      class="new fo-more"
      @click="more = true"
    >
      {{ t("openRest", { n: rows.length - 3 }) }}
    </button>
    <small>{{ t("openQuote") }}</small>
  </section>
</template>
<style scoped>
.incubator .fo-start {
  line-height: 1.6;
  overflow-wrap: anywhere;
  & p {
    margin: 3px 0;
  }
  & small {
    display: block;
  }
  & b,
  & summary {
    color: var(--accent);
  }
  & .fo-duo {
    border: 1px solid var(--theme-line);
    padding: 10px 14px;
    border-radius: 10px;
    &.fo-active {
      border-color: var(--accent);
    }
    & .choices,
    & section {
      margin-top: 8px;
    }
  }
  & .fo-example,
  & .fo-edit,
  & .fo-borrow {
    background: var(--accent-soft);
    padding: 10px 14px;
    border-radius: 10px;
  }
  & .fo-step {
    border-top: 1px solid var(--theme-line);
    padding: 10px 0 0;
  }
  & .fo-row > span {
    flex: 1 1 210px;
    min-width: 0;
  }
  & .fo-row > b {
    min-width: 8em;
  }
  & .fo-more {
    align-self: flex-start;
  }
  & .fo-edit,
  & .fo-borrow,
  & label,
  & textarea,
  & input {
    margin-top: 6px;
  }
  & label,
  & textarea,
  & input {
    display: block;
    width: 100%;
  }
  & summary {
    cursor: pointer;
    font-size: 0.9rem;
  }
  & blockquote {
    margin: 6px 0;
    border-left: 3px solid var(--theme-line);
    padding-left: 10px;
  }
  & .fo-list {
    max-height: 245px;
    overflow: auto;
    overscroll-behavior: contain;
  }
  & .fo-list > div {
    padding: 7px 0;
    border-top: 1px solid var(--theme-line);
  }
  & .popup-select {
    flex: 1 1 180px;
    min-width: 0;
  }
}
</style>

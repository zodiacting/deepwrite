<script setup lang="ts">
import { computed, ref, useId, watch } from "vue";
import { createScopedTranslator, locale } from "../i18n";
import { sourceT } from "../i18n/fusionSources";
import {
  fusionFocusLimit,
  specificFusionGenre
} from "../utils/longFusionTrial";
import {
  smartPickLimit as fusionPickLimit,
  type Highlight,
  type readPitch
} from "../utils/smartFusion";
import PopupSelect from "./PopupSelect.vue";
import { drives } from "../utils/storyDrives";
import {
  serialRoles,
  roleName,
  type SerialRole,
  keepLimit
} from "../utils/fusionSerial";
import type { ChainActions } from "../utils/fusionChain";
import FusionContest from "./FusionContest.vue";
import type {
  ContestAction,
  ContestBoard
} from "../composables/useFusionContest";
import FusionPitch from "./FusionPitch.vue";
import {
  blendFocus,
  earlier,
  pickedEpisode,
  pickPresets,
  usesBaseFocus
} from "../utils/fusionCases";
import FusionEpisodeSteps from "./FusionEpisodeSteps.vue";
import FusionPlotSpine from "./FusionPlotSpine.vue";
const t = createScopedTranslator("components.longWorkspaceModule");
const drive = defineModel<string>("drive", { required: true });
const driveOptions = computed(() => [
  { value: "", label: sourceT("driveAuto") },
  ...drives.map((d) => ({
    value: d.name,
    label:
      locale.value === "en-US"
        ? `${d.en} · ${d.title}`
        : `${d.family} · ${d.name}`,
    ...(locale.value === "en-US" ? {} : { description: d.question })
  }))
]);
const main = defineModel<string>("main", { required: true });
const genreId = useId();
const genre = defineModel<string>("genre", { required: true });
const direction = defineModel<string>("direction", { required: true });
const props = defineProps<{
  rows: Highlight[];
  selected: Highlight[];
  locked: boolean;
  target: string;
  inferred: string;
  pitch?: ReturnType<typeof readPitch>;
  drift: string;
  extra: ChainActions;
  board: ContestBoard | undefined;
}>();
const emit = defineEmits<{
  remove: [index: number];
  transfer: [];
  respond: [note: string];
  compete: [action: ContestAction];
  follow: [kind: "review" | "repair"];
  move: [row: Highlight, delta: -1 | 1];
}>();
const response = ref("");
watch(
  () => props.pitch,
  () => {
    response.value = "";
  }
);
const resultPanel = ref<HTMLElement>();
watch(
  () => props.pitch || props.board?.routes,
  (value) => {
    if (value) resultPanel.value?.scrollIntoView?.({ block: "start" });
  },
  { flush: "post" }
);
const mainOptions = computed(() => [
  { label: sourceT("autoMain"), value: "" },
  ...[
    ...new Map(
      props.selected.map(
        ({
          clip: {
            page: { book }
          }
        }) => [book.key, book.title]
      )
    )
  ].map(([value, label]) => ({ value, label }))
]);
const tones = computed(() =>
  mainOptions.value.slice(1).filter((o) =>
    props.selected.some((row) => {
      const book = row.clip.page.book;
      return (
        book.key === o.value &&
        book.kind === "case" &&
        book.channel === "shelf" &&
        specificFusionGenre(book.entry.genre)
      );
    })
  )
);
const roles = computed(() =>
  serialRoles.map((value) => ({
    value,
    label: roleName(value, locale.value === "en-US")
  }))
);
const shortcuts = ["age", "history", "love"] as const;
const tip = computed(() =>
  shortcuts.find((key) => props.target === sourceT(key))
);
const fallbackGenre = computed(() => specificFusionGenre(props.inferred));
// Native v-model keeps IME composition intact. Do not copy generated examples
// into the author's field just because they clicked a preset or went back.
const focuses = computed(() =>
  props.rows.map((row) =>
    computed({
      get: () => blendFocus(row),
      set: (value: string) => {
        row.focus = value;
      }
    })
  )
);
</script>
<template>
  <div class="content transient-scrollbar sf-stack">
    <p v-if="!rows.length">{{ t("sfMissing") }}</p>
    <template v-else>
      <FusionPlotSpine
        :selected="selected"
        :locked="locked"
        @move="(row, delta) => emit('move', row, delta)"
      />
      <section class="sf-target">
        <div class="choices">
          <label :for="genreId"
            ><strong>{{ sourceT("focusGenre") }}</strong></label
          >
          <small>{{
            fallbackGenre
              ? sourceT("autoGenre", { genre: fallbackGenre })
              : sourceT("genreRequired")
          }}</small>
        </div>
        <div class="choices">
          <button
            v-for="tone in !genre.trim() && (!fallbackGenre || main)
              ? tones
              : []"
            :key="tone.value"
            :disabled="locked"
            :aria-pressed="main === tone.value"
            @click="main = tone.value"
          >
            {{ sourceT("quickFocus", { title: tone.label }) }}
          </button>
          <button
            v-for="key in shortcuts"
            :key="key"
            :aria-pressed="target === sourceT(key)"
            :disabled="locked"
            @click="genre = sourceT(key)"
          >
            {{ sourceT(key) }}
          </button>
          <input
            :id="genreId"
            v-model="genre"
            :disabled="locked"
            name="genre"
            maxlength="120"
            :required="!fallbackGenre"
            :aria-invalid="!!genre.trim() && !target"
            :placeholder="fallbackGenre || t('sfGenre')"
            :aria-label="sourceT('genre')"
          />
        </div>
        <small v-if="tip" class="sf-tone">{{ sourceT(`${tip}Hint`) }}</small>
        <details>
          <summary>{{ sourceT("customize") }}</summary>
          <div class="sf-stack">
            <div class="choices">
              <small>{{ sourceT("lead") }} · {{ sourceT("pickWay") }}</small>
              <PopupSelect
                :model-value="main"
                :options="mainOptions"
                :disabled="locked"
                :accessible-label="sourceT('lead')"
                @update:model-value="main = String($event)"
              />
            </div>
            <div class="choices">
              <small>{{ sourceT("drive") }}</small>
              <PopupSelect
                :model-value="drive"
                :options="driveOptions"
                :disabled="locked"
                :accessible-label="sourceT('drive')"
                @update:model-value="drive = String($event)"
              />
            </div>
          </div>
        </details>
        <label
          >{{ t("sfIntent") }}
          <textarea
            v-model="direction"
            :disabled="locked"
            name="direction"
            maxlength="1200"
            rows="2"
            :placeholder="
              tip === 'age' ? sourceT('ageIntent') : sourceT('focusExample')
            "
          />
        </label>
        <small>{{ sourceT("planHint") }}</small>
      </section>
      <details
        :open="!selected.length || selected.some((row) => !row.focus.trim())"
      >
        <summary>
          {{ sourceT("picks") }} ·
          {{ selected.map((row) => row.clip.page.book.title).join("、") }}
        </summary>
        <div class="sf-stack">
          <article
            v-for="(r, i) of rows"
            :key="`${r.clip.page.book.key}:${r.clip.start}:${i}`"
            :class="{ picked: r.selected }"
          >
            <div class="choices">
              <strong
                >{{
                  r.selected
                    ? sourceT("material", { n: selected.indexOf(r) + 1 }) +
                      " · "
                    : ""
                }}{{ r.clip.page.book.title }} ·
                {{
                  pickedEpisode(r)?.label ??
                  (r.bundle ? sourceT("overview") : r.clip.page.chapter)
                }}</strong
              >
              <small v-if="!r.bundle"
                >{{ r.clip.page.book.version }} ·
                {{
                  t("sfRange", {
                    start: r.clip.start + 1,
                    end: r.clip.start + [...r.clip.text].length
                  })
                }}</small
              >
            </div>
            <small v-if="r.clip.page.book.kind === 'case'"
              >{{
                r.clip.page.book.channel === "shelf"
                  ? sourceT("point")
                  : t(
                      r.clip.page.book.channel === "preview"
                        ? "sfPreview"
                        : "sfOfficial"
                    )
              }}
              <template v-if="r.clip.page.book.channel !== 'shelf'"
                >· {{ r.clip.page.book.entry.author }}</template
              ></small
            >
            <template
              v-if="
                r.clip.page.book.kind === 'case' &&
                r.clip.page.book.channel === 'shelf' &&
                earlier(r.clip.page.book.entry)
              "
            >
              <small
                >{{ sourceT("echo") }} ·
                {{ earlier(r.clip.page.book.entry)?.chapter }}</small
              >
              <blockquote>
                {{ earlier(r.clip.page.book.entry)?.quote }}
              </blockquote>
            </template>
            <details v-if="pickedEpisode(r)">
              <summary>{{ sourceT("groupProof") }}</summary>
              <FusionEpisodeSteps :episode="pickedEpisode(r)!" show-quotes />
            </details>
            <details v-else-if="r.bundle">
              <summary>{{ sourceT("peek") }}</summary>
              <div v-for="p in r.bundle" :key="p.page.chapterId">
                <small>{{ p.page.chapter }}</small>
                <blockquote>{{ p.text }}</blockquote>
              </div>
            </details>
            <blockquote v-else>{{ r.clip.text }}</blockquote>
            <small
              v-if="
                !r.bundle &&
                r.clip.page.book.kind === 'case' &&
                r.clip.page.book.entry.origin?.automatic
              "
              >{{ sourceT("thin") }}</small
            >
            <details
              v-if="
                r.clip.page.book.kind !== 'case' ||
                r.clip.page.book.channel !== 'shelf'
              "
            >
              <summary>
                {{
                  t(
                    r.clip.page.book.kind === "case"
                      ? "sfCaseContext"
                      : "sfContext"
                  )
                }}
              </summary>
              <div class="sf-context">{{ r.clip.page.content }}</div>
              <template v-if="r.clip.page.book.kind === 'case'"
                ><p>{{ t("sfSetup") }} {{ r.clip.page.book.entry.setup }}</p>
                <p>
                  {{ t("sfPayoff") }} {{ r.clip.page.book.entry.payoff }}
                </p></template
              >
            </details>
            <div v-if="r.event">
              <b>{{
                r.clip.page.book.kind === "case" &&
                r.clip.page.book.entry.origin?.automatic
                  ? sourceT("tags")
                  : t("sfEvent")
              }}</b>
              {{ r.event }}
            </div>
            <div
              v-if="
                r.appeal &&
                !(
                  r.clip.page.book.kind === 'case' &&
                  r.clip.page.book.channel === 'shelf'
                )
              "
            >
              <b>{{ t("sfAppeal") }}</b> {{ r.appeal }}
            </div>
            <label class="sf-keep">
              <span
                >{{
                  sourceT(
                    r.clip.page.book.kind === "case" &&
                      r.clip.page.book.entry.origin?.automatic &&
                      !r.bundle
                      ? "keepAuto"
                      : "keep"
                  )
                }}
                <small>{{ sourceT("keepHint") }}</small></span
              >
              <input
                v-model="r.keep"
                :placeholder="sourceT('keepExample')"
                name="keep-terms"
                :maxlength="keepLimit"
                :disabled="locked || r.locked"
              />
            </label>
            <div
              class="choices"
              v-if="pickPresets(r).length"
              role="group"
              :aria-label="sourceT('keep')"
            >
              <button
                type="button"
                :aria-pressed="!r.keep"
                :disabled="locked || r.locked"
                @click="r.keep = ''"
              >
                {{ sourceT("justMove") }}
              </button>
              <button
                v-for="term in pickPresets(r)"
                type="button"
                :key="term"
                :aria-pressed="r.keep === term"
                :disabled="locked || r.locked"
                @click="r.keep = term"
              >
                {{ term }}
              </button>
            </div>
            <label>
              <span
                >{{ t("sfFocus") }}
                <small>{{
                  sourceT(
                    pickPresets(r).length
                      ? usesBaseFocus(r)
                        ? "switchFocus"
                        : "editedFocus"
                      : "focusHint"
                  )
                }}</small></span
              >
              <textarea
                :required="r.selected"
                :aria-invalid="r.selected && !r.focus.trim()"
                :placeholder="sourceT('focusExample')"
                v-model="focuses[i]!.value"
                name="highlight"
                :rows="r.bundle ? 6 : 2"
                :maxlength="fusionFocusLimit"
                :disabled="locked || r.locked"
              />
            </label>
            <div class="choices">
              <template v-if="r.selected"
                ><small>{{ sourceT("usage") }}</small
                ><PopupSelect
                  :model-value="r.role ?? 'auto'"
                  :options="roles"
                  :disabled="locked || r.locked"
                  :accessible-label="
                    sourceT('usage') + ' ' + (selected.indexOf(r) + 1)
                  "
                  @update:model-value="r.role = $event as SerialRole"
              /></template>
              <button
                :aria-pressed="r.selected"
                :disabled="
                  locked ||
                  r.locked ||
                  (!r.selected &&
                    (selected.length >= fusionPickLimit || !r.focus.trim()))
                "
                @click="
                  r.selected = !r.selected;
                  r.locked = false;
                "
              >
                {{ t(r.selected ? "geneDrop" : "genePick") }}
              </button>
              <button
                v-if="r.selected"
                :aria-pressed="r.locked"
                :disabled="locked || (!r.locked && !r.focus.trim())"
                @click="r.locked = !r.locked"
              >
                {{ t(r.locked ? "sfUnlock" : "sfLock") }}
              </button>
              <button :disabled="locked || r.locked" @click="emit('remove', i)">
                {{ t("sfRemove") }}
              </button>
            </div>
          </article>
        </div>
      </details>
      <div ref="resultPanel" class="sf-stack" v-if="pitch || board">
        <section v-if="typeof pitch === 'string'" class="sf-target">
          <strong>{{ pitch }}</strong>
          <textarea
            v-model="response"
            name="fusion-answer"
            :aria-label="sourceT('answerHint')"
            :placeholder="sourceT('answerHint')"
            rows="2"
            maxlength="500"
            :disabled="locked"
          />
          <div class="choices">
            <button
              class="primary"
              :disabled="locked || extra.disabled || !response.trim()"
              @click="emit('respond', response)"
            >
              {{ sourceT("answer") }}
            </button>
          </div>
        </section>
        <section v-if="board" class="sf-plot-branches">
          <h3>{{ sourceT("plotBranches") }}</h3>
          <small>{{ sourceT("plotBranchesHint") }}</small>
        </section>
        <FusionContest
          v-if="board"
          :board="board"
          :locked="locked || extra.disabled"
          :drift="!!drift"
          @compete="emit('compete', $event)"
        />
        <FusionPitch
          v-if="pitch && typeof pitch !== 'string'"
          :pitch="pitch"
          :selected="selected"
          :drift="drift"
          :extra="extra"
          @follow="emit('follow', $event)"
          :locked="locked"
          @transfer="emit('transfer')"
          @respond="emit('respond', $event)"
        />
      </div>
    </template>
  </div>
</template>

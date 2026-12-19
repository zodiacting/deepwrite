<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch
} from "vue";
import type {
  LongBookSummary,
  MaomaoxiezuoApi,
  ModelSettings
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { useSmartFusion } from "../composables/useSmartFusion";
import type { IncubatorSeed } from "../composables/fusionIncubatorContext";
import { repeatedCasePassage } from "../utils/smartFusion";
import { fusionFocusLimit } from "../utils/longFusionTrial";
import {
  smartPickLimit as fusionPickLimit,
  shelfPassages
} from "../utils/smartFusion";
import { shelfFocus } from "../utils/fusionCases";
import FusionLineup from "./FusionLineup.vue";
import FusionBookStart from "./FusionBookStart.vue";
import FusionBlendPanel from "./FusionBlendPanel.vue";
import AppIcon from "./AppIcon.vue";
import FusionProgress from "./FusionProgress.vue";
import { lineT } from "../i18n/fusionLineup";
import { sourceT } from "../i18n/fusionSources";
import type { Highlight } from "../utils/smartFusion";
import FusionSourceShelf from "./FusionSourceShelf.vue";
import FusionCaseShelf from "./FusionCaseShelf.vue";
import FusionSourceReader from "./FusionSourceReader.vue";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{
  api: MaomaoxiezuoApi;
  books: readonly LongBookSummary[];
  settings: ModelSettings | null;
}>();
const emit = defineEmits<{
  close: [];
  incubate: [seed: IncubatorSeed, launchVersion?: number];
}>();
const t = createScopedTranslator("components.longWorkspaceModule");
const api = props.api;
const reader = ref<InstanceType<typeof FusionSourceReader>>();
const progress = ref<InstanceType<typeof FusionProgress>>();
type Page = "start" | "shelf" | "reader" | "progress" | "lineup";
const page = ref<Page>("start");
const visited = ref(new Set<Page>());
const fromShelf = ref(false);
const caseShelf = ref<InstanceType<typeof FusionCaseShelf>>();
const viewingCase = computed(() => !!caseShelf.value?.viewing);
const root = ref<HTMLElement>();
const previous = document.activeElement as HTMLElement | null;
onMounted(() => root.value?.focus());
onBeforeUnmount(() => previous?.focus?.());
const {
  clip,
  closeRead,
  consent,
  genre,
  main,
  drive,
  inferred,
  target,
  direction,
  rows,
  selected,
  blend,
  plan,
  pitch,
  drift,
  manual,
  problem,
  tokens,
  ready,
  getShelfKey,
  removeBook,
  add,
  note,
  chat,
  busy,
  models,
  canRun,
  extra,
  follow,
  compete,
  lineup,
  board,
  phase,
  firstCost,
  stageCost,
  stop,
  run,
  seed
} = useSmartFusion(props, api);
watch(
  viewingCase,
  () => {
    consent.value = false;
  },
  { flush: "sync" }
);
const transferring = ref(false);
const locked = computed(
  () =>
    busy.value ||
    transferring.value ||
    !!reader.value?.reading ||
    !!progress.value?.checking
);
const evidenceCount = computed(() =>
  selected.value.length >= 2 &&
  selected.value.every((r) => shelfPassages(r).length)
    ? selected.value.flatMap(shelfPassages).length
    : 0
);
const caseCount = computed(
  () =>
    new Set(
      rows.value
        .filter((r) => r.clip.page.book.kind === "case")
        .map((r) => r.clip.page.book.key)
    ).size
);
const count = computed(
  () => new Set(selected.value.map((r) => r.clip.page.book.key)).size
);
const missingPick = computed(() =>
  selected.value.findIndex((r) => !r.focus.trim())
);
const blendStep = computed(() => {
  if (missingPick.value !== -1)
    return sourceT("fillFocus", { n: missingPick.value + 1 });
  if (count.value < 2) return "";
  if (!target.value)
    return sourceT(genre.value.trim() ? "genreOther" : "choose");
  return "";
});
function completeBlend() {
  const selector =
    missingPick.value !== -1
      ? '[name="highlight"][aria-invalid="true"]'
      : '.sf-target [name="genre"]';
  const field = root.value?.querySelector?.<HTMLElement>(selector);
  field?.focus({ preventScroll: true });
  field?.scrollIntoView({ block: "center" });
}
async function transfer() {
  if (locked.value) return;
  transferring.value = true;
  try {
    const draft = await seed();
    if (draft) emit("incubate", draft);
  } finally {
    transferring.value = false;
  }
}
function selectSource(row: Highlight) {
  if (locked.value || selected.value.length >= fusionPickLimit) return;
  row.selected = true;
  if (!rows.value.includes(row)) rows.value.push(row);
}
function deselect(row: Highlight) {
  if (locked.value || row.locked) return;
  if (
    row.clip.page.book.kind === "case" &&
    row.clip.page.book.channel === "shelf" &&
    (row.bundle ||
      (row.focus === shelfFocus(row.clip.page.book.entry) &&
        row.keep === (row.clip.page.book.entry.origin?.keep ?? "")))
  )
    rows.value = rows.value.filter((r) => r !== row);
  else row.selected = false;
}
function takeNotes() {
  const bundle = plan.value;
  if (!bundle || locked.value || progress.value?.running) return;
  emit("incubate", {
    genre: target.value,
    arc: bundle.drive ? sourceT("drive") + " · " + bundle.drive : "",
    elements: bundle.elements,
    conflict: direction.value.trim()
  });
}
// Adding a highlight can also open the blend editor from an asynchronous reply.
// Keep its source page mounted so returning never discards a draft or selection.
const screen = computed(() => (blend.value ? "blend" : page.value));
const back = computed(() => {
  if (screen.value === "progress") return "reader";
  if (screen.value === "lineup" && fromShelf.value) return "shelf";
  return "start";
});
let startFocus: HTMLElement | undefined;
function go(to: Page | "blend") {
  if (locked.value) return;
  if (screen.value === "start")
    startFocus = document.activeElement as HTMLElement;
  if (to !== "blend") {
    visited.value.add(to);
    page.value = to;
  }
  blend.value = to === "blend";
  consent.value = false;
  problem.value = "";
}
watch(screen, async (to) => {
  // Wait for v-show on the child component to restore its layout before focusing it.
  await nextTick();
  if (to !== screen.value) return;
  if (
    to === "start" &&
    startFocus?.isConnected &&
    !startFocus.matches(":disabled")
  )
    startFocus.focus({ preventScroll: true });
  else root.value?.focus({ preventScroll: true });
});
const resumeInput = ref<HTMLInputElement>();
async function resume(event: Event) {
  const field = event.target as HTMLInputElement;
  const file = field.files?.[0];
  field.value = "";
  if (!file || locked.value || !ready.value || progress.value?.running) return;
  const id = await lineup.progressFile(file);
  if (id) arrange(id, lineup.plan?.opening);
}
function arrange(book: string, opening = false) {
  if (
    locked.value ||
    progress.value?.running ||
    !book ||
    !lineup.open(book, opening)
  )
    return;
  if (screen.value !== "lineup") fromShelf.value = screen.value === "shelf";
  go("lineup");
}
async function handoffLineup(planOnly = false, startBook = false) {
  if (locked.value || screen.value !== "lineup" || progress.value?.running)
    return;
  if (startBook && (!lineup.canStartBook || planOnly)) return;
  const selected = lineup.version;
  const draft = await lineup.transfer(planOnly);
  if (!draft) return;
  if (!startBook) emit("incubate", draft);
  else if (
    lineup.canStartBook &&
    selected === lineup.version &&
    draft === lineup.draft
  )
    emit("incubate", draft, lineup.index + 1);
}
function close() {
  if (locked.value) return;
  if (
    (lineup.plan ||
      rows.value.length ||
      reader.value?.dirty ||
      clip.value ||
      manual.value ||
      genre.value ||
      drive.value ||
      direction.value) &&
    !window.confirm(t("sfDiscard"))
  )
    return;
  emit("close");
}
function keys(e: KeyboardEvent) {
  if (e.key === "Escape" && !e.defaultPrevented) {
    e.stopPropagation();
    close();
  }
  if (e.key !== "Tab" || !root.value) return;
  const items = [
    ...root.value.querySelectorAll<HTMLElement>(
      "button:enabled,input:enabled,textarea:enabled,summary"
    )
  ].filter((el) => el.getClientRects().length);
  if (e.shiftKey && (e.target === items[0] || e.target === root.value)) {
    e.preventDefault();
    items.at(-1)?.focus();
  } else if (!e.shiftKey && e.target === items.at(-1)) {
    e.preventDefault();
    items[0]?.focus();
  }
}
</script>
<template>
  <div class="dialog-backdrop incubator-backdrop" @mousedown.self="close">
    <section
      ref="root"
      tabindex="-1"
      class="incubator smart-fusion"
      role="dialog"
      aria-modal="true"
      :aria-label="t('sfTitle')"
      @keydown="keys"
    >
      <header>
        <AppIcon name="book" />
        <h2>{{ t("sfTitle") }}</h2>
        <small v-if="screen === 'shelf'">{{ sourceT("intro") }}</small>
        <small v-if="screen === 'reader'">{{ t("sfIntro") }}</small>
        <button :aria-label="t('sfClose')" :disabled="locked" @click="close">
          <AppIcon name="close" />
        </button>
      </header>
      <div class="main">
        <FusionBookStart
          v-show="screen === 'start'"
          :current="lineup.plan?.book"
          :opening="!!lineup.plan?.opening"
          :counts="lineup.counts"
          :locked="locked || !!progress?.running"
          @choose="arrange"
        />
        <footer v-if="screen === 'start'" class="sf-alternatives">
          <small>{{ sourceT("other") }}</small>
          <input
            type="file"
            ref="resumeInput"
            hidden
            accept=".json,application/json"
            :aria-label="lineT('resumeFile')"
            @change="resume"
          />
          <button
            :disabled="locked || !ready || !!progress?.running"
            @click="resumeInput?.click()"
          >
            {{ lineT("resumeFile") }}
          </button>
          <button class="new" :disabled="locked" @click="go('shelf')">
            {{ sourceT("multi") }}
          </button>
          <button :disabled="locked" @click="go('reader')">
            {{ t("sfRead") }}
          </button>
          <button v-if="rows.length" :disabled="locked" @click="go('blend')">
            {{ t("sfMix", { count: rows.length }) }}
          </button>
          <button
            v-if="progress?.running"
            :disabled="locked"
            @click="go('progress')"
          >
            {{ t("fpActive") }}
          </button>
        </footer>
        <nav v-else>
          <button :disabled="locked" @click="go(back)">
            {{
              sourceT(
                back === "shelf"
                  ? "backPicks"
                  : back === "reader"
                    ? "backMine"
                    : "back"
              )
            }}
          </button>
          <button
            v-if="blend || screen === 'reader'"
            :disabled="locked"
            @click="go('shelf')"
          >
            {{ sourceT("multi") }}
          </button>
          <button
            v-if="blend || screen === 'shelf'"
            :disabled="locked"
            @click="go('reader')"
          >
            {{ t("sfRead") }}
          </button>
          <button
            v-if="
              screen !== 'progress' &&
              (progress?.running ||
                (screen === 'reader' && reader?.savedBooks.length))
            "
            :disabled="locked"
            @click="go('progress')"
          >
            {{
              t(progress?.running ? "fpActive" : "fpNav") +
              (progress?.count ? ` · ${progress.count}` : "")
            }}
          </button>
          <button
            v-if="
              rows.length &&
              (screen === 'reader' ||
                screen === 'progress' ||
                (screen === 'shelf' && !selected.length))
            "
            :disabled="locked"
            @click="go('blend')"
          >
            {{ t("sfMix", { count: rows.length }) }}
          </button>
          <small v-if="blend">{{
            t("sfChosen", {
              books: count,
              count: selected.length,
              limit: fusionPickLimit
            })
          }}</small>
        </nav>
        <FusionProgress
          v-if="visited.has('progress')"
          v-show="screen === 'progress'"
          ref="progress"
          :settings="settings"
          :api="api"
          :books="reader?.savedBooks ?? []"
          :shelf-key="ready ? getShelfKey() : ''"
          :rows="rows"
          :blocked="busy || transferring || !!reader?.reading"
          @add="add"
        />
        <FusionLineup
          v-if="lineup.plan"
          v-show="screen === 'lineup'"
          :state="lineup"
          :plan="lineup.plan"
          :locked="locked || !!progress?.running"
          :ready="ready"
          :models="models"
          :model="chat.selectedModelId.value"
          :problem="problem"
          @model="chat.selectModel($event)"
          @transfer="handoffLineup"
          @start-book="handoffLineup(false, true)"
          @arrange="arrange"
        />
        <FusionSourceShelf
          v-if="visited.has('shelf')"
          @arrange="arrange"
          v-show="screen === 'shelf'"
          :rows="rows"
          :book-count="(reader?.count ?? 0) + caseCount"
          :locked="locked || !!progress?.running"
          @choose="selectSource"
          @remove="deselect"
          @review="go('blend')"
        />
        <div
          v-if="visited.has('reader')"
          v-show="screen === 'reader'"
          class="content transient-scrollbar"
        >
          <FusionCaseShelf
            ref="caseShelf"
            @browse="consent = false"
            :api="api"
            :locked="locked"
            :rows="rows"
            :book-count="(reader?.count ?? 0) + caseCount"
            @add="add"
          />
          <div v-show="!viewingCase">
            <FusionSourceReader
              :case-count="caseCount"
              ref="reader"
              v-model="clip"
              :api="api"
              :books="books"
              :locked="
                busy ||
                transferring ||
                !!progress?.running ||
                !!progress?.checking
              "
              @remove="removeBook"
            />
          </div>
          <div v-if="!viewingCase && !clip" class="sf-empty">
            <h3>{{ t("sfEmpty") }}</h3>
            <p>{{ t("sfExample") }}</p>
            <p>{{ t("sfPrivacy") }}</p>
          </div>
          <div v-else-if="!viewingCase && clip" class="sf-stack sf-clip">
            <blockquote v-if="clip.text !== clip.page.content.trim()">
              {{ clip.text }}
            </blockquote>
            <div class="choices">
              <label class="sf-entry-field"
                ><span
                  >{{ t("sfManual") }}
                  <small>{{ sourceT("manualHint") }}</small></span
                >
                <input
                  v-model="manual"
                  name="manual-focus"
                  :disabled="locked"
                  :maxlength="fusionFocusLimit"
                  :placeholder="sourceT('focusExample')"
              /></label>
              <button
                class="new"
                :disabled="
                  locked || !manual.trim() || [...clip.text].length < 8
                "
                @click="note"
              >
                {{ t("sfRecord") }}
              </button>
            </div>
            <small>{{ sourceT("autoHint") }}</small>
          </div>
        </div>
        <FusionBlendPanel
          v-if="blend"
          v-model:main="main"
          v-model:drive="drive"
          v-model:genre="genre"
          v-model:direction="direction"
          :rows="rows"
          :selected="selected"
          :inferred="inferred"
          :target="target"
          :locked="locked"
          :pitch="pitch"
          :drift="drift"
          :extra="extra"
          :board="board"
          @compete="compete"
          @follow="follow"
          @remove="rows.splice($event, 1)"
          @transfer="transfer"
        />
        <footer v-if="blend || (screen === 'reader' && !viewingCase && clip)">
          <label v-if="!blend && clip" class="sf-check"
            ><input
              v-model="consent"
              type="checkbox"
              name="consent"
              :disabled="locked || !clip.text"
            />{{ t("sfExcerpt", { count: [...clip.text].length }) }} ·
            {{ t("sfConsent") }}</label
          >
          <label v-if="blend && evidenceCount && count >= 2" class="sf-check"
            ><input
              v-model="closeRead"
              type="checkbox"
              name="shelf-evidence"
              :disabled="locked"
            />{{ sourceT("consent", { n: evidenceCount }) }}</label
          >
          <button
            v-if="blend && blendStep"
            class="sf-jump"
            :disabled="locked"
            @click="completeBlend"
          >
            {{ blendStep }}
          </button>
          <small v-else-if="blend && rows.length" class="sf-hint">{{
            count < 2
              ? t("sfNeedTwo")
              : !plan
                ? t(repeatedCasePassage(selected) ? "sfSamePassage" : "sfCheck")
                : closeRead
                  ? sourceT("withQuotes")
                  : sourceT("planConsent")
          }}</small>
          <small v-if="phase" role="status"
            >{{ sourceT(phase) }} ·
            {{ sourceT("stageInput", { n: stageCost }) }}</small
          >
          <small v-else-if="problem" role="alert">{{ problem }}</small>
          <small v-else-if="!ready || !models.length">{{
            t(!ready ? "geneLoadError" : "incNoModel")
          }}</small>
          <small v-else-if="blend && tokens">{{
            sourceT("compareCost", { direct: tokens, first: firstCost })
          }}</small>
          <small v-else-if="tokens">{{
            t("fusionPromptEstimate", { tokens })
          }}</small>
          <button
            v-if="blend && plan && (!pitch || drift)"
            class="new"
            :title="sourceT('draftTitle')"
            :disabled="locked || !!progress?.running"
            @click="takeNotes"
          >
            {{ sourceT("draft") }}
          </button>
          <PopupSelect
            :model-value="chat.selectedModelId.value"
            :options="models"
            :placeholder="t('incNoModel')"
            :accessible-label="t('incModel')"
            :disabled="locked"
            @update:model-value="
              chat.selectModel(String($event));
              consent = false;
            "
          />
          <button
            v-if="busy"
            :disabled="!phase && !chat.canStop.value"
            @click="stop"
          >
            {{ t("incStop") }}
          </button>
          <template v-else>
            <button
              :class="blend ? 'new' : 'primary'"
              :disabled="locked || !canRun"
              @click="run"
            >
              {{ t(blend ? "sfGenerate" : "sfExtract") }}
            </button>
            <button
              v-if="blend"
              class="primary"
              :disabled="locked || !canRun"
              @click="compete()"
            >
              {{ sourceT("compete") }}
            </button>
          </template>
        </footer>
      </div>
    </section>
  </div>
</template>
<style src="./fusion-incubator.css"></style>
<style src="./smart-fusion.css"></style>
<style scoped>
.incubator.smart-fusion footer.sf-alternatives {
  & small {
    flex: none;
  }
  & button {
    min-width: 0;
    white-space: normal;
  }
  @media (max-width: 580px) {
    & small {
      display: none;
    }
    & button {
      padding: 6px 8px;
    }
  }
}
</style>

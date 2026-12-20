<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from "vue";
import {
  FUSION_IDEA_LIMITS,
  type FusionIdeaDraft,
  type FusionIdea,
  type LongBookSummary,
  type ModelSettings
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../i18n";
import { uiMessage } from "../ui-feedback";
import { useFusionIncubator } from "../composables/useFusionIncubator";
import type {
  IncubatorSeed,
  FusionLaunch
} from "../composables/fusionIncubatorContext";
import {
  chapterLabel,
  isFirstChapter,
  incubatorHandoff,
  ideaFields
} from "../utils/fusionIncubator";
import type { CreateCreativeBookPayload } from "./WorkspaceDialogLayer.types";
import PopupSelect from "./PopupSelect.vue";
import AppIcon from "./AppIcon.vue";
import FusionIdeaEditor from "./FusionIdeaEditor.vue";
import FusionDecisionMemory from "./FusionDecisionMemory.vue";
import type { ReviewedIdea } from "../utils/fusionDecisions";
import FusionIdeaEvaluation from "./FusionIdeaEvaluation.vue";
import type { ReadingNotes } from "../utils/fusionEvaluation";
import FusionIncubatorTrial from "./FusionIncubatorTrial.vue";
const props = defineProps<{
  seed: IncubatorSeed;
  launchVersion?: FusionLaunch | undefined;
  reply: string;
  discussion?: () => string[] | null;
  books: readonly LongBookSummary[];
  currentBookId: string | null;
  settings: ModelSettings | null;
  createBook(input: CreateCreativeBookPayload): Promise<string | null>;
  stageDraft(bookId: string, prompt: string): Promise<boolean>;
}>();
const emit = defineEmits<{ close: []; staged: [bookId: string] }>();
const t = createScopedTranslator("components.longWorkspaceModule");
const {
  shelf,
  idea,
  versionId,
  version,
  draft,
  dirty,
  saved,
  busy,
  load,
  select,
  hasChanges,
  save,
  saveForBook,
  remove,
  verifyVersion
} = useFusionIncubator(props.seed);
const root = ref<HTMLElement>();
const hasIdea = computed(() =>
  ideaFields.slice(2).some((key) => draft.value[key].trim())
);
const missing = computed(() =>
  !draft.value.title.trim() ? "title" : !hasIdea.value ? "synopsis" : undefined
);
function completeIdea() {
  const field = root.value?.querySelector?.<HTMLElement>(
    `.fields [name="${missing.value}"]`
  );
  field?.focus({ preventScroll: true });
  field?.scrollIntoView({ block: "center" });
}
const previous = document.activeElement as HTMLElement | null;
onMounted(() => root.value?.focus());
onBeforeUnmount(() => previous?.focus?.());
const running = ref(false);
const transferring = ref(false);
const locked = computed(
  () => busy.value || running.value || transferring.value
);
const memory = ref<InstanceType<typeof FusionDecisionMemory>>();
const decisions = computed(() => version.value?.decisions ?? []);
const notes = new Map<string, ReadingNotes>();
const pages = ["edit", "memory", "trial", "evaluate", "use"] as const;
const page = ref<(typeof pages)[number]>("edit");
const launch = ref(!!props.launchVersion);
const reading = ref(false);
const originalOpening = props.seed.opening ?? "";
const sample = computed({
  get: () =>
    draft.value.opening === originalOpening
      ? ""
      : draft.value.opening.slice(samplePrefix.length),
  set: (value: string) => {
    draft.value.opening = value ? samplePrefix + value : originalOpening;
  }
});
const adopted = ref(false);
const label = chapterLabel(locale.value === "en-US");
const samplePrefix =
  [originalOpening, label].filter(Boolean).join("\n\n") + "\n\n";
const available = FUSION_IDEA_LIMITS.opening - samplePrefix.length;
const invalidSample = computed(
  () =>
    !!sample.value &&
    (!isFirstChapter(sample.value) || sample.value.length > available)
);
const trial = ref<InstanceType<typeof FusionIncubatorTrial>>();
const destination = ref(launch.value ? "new" : "");
const createdBook = ref<{ id: string; title: string; genre: string }>();
const heading = computed(() =>
  launch.value
    ? props.launchVersion === "blend"
      ? t("incBlendHeading")
      : t("incLaunchHeading", { n: props.launchVersion! })
    : t("incTitle")
);
const trialTurns = ref<string[]>([]);
function toMemory(turns: string[]) {
  if (!canLeave()) return;
  trialTurns.value = turns;
  page.value = "memory";
}
function discussionTurns() {
  return trialTurns.value.length
    ? trialTurns.value
    : props.discussion
      ? props.discussion()
      : [];
}
const versionOptions = computed(() => {
  const versions = idea.value?.versions ?? [];
  return versions
    .map((v, index) => ({
      value: v.id,
      label:
        `V${index + 1}` +
        (v.parentId
          ? ` ← V${versions.findIndex((p) => p.id === v.parentId) + 1}`
          : ""),
      description: [
        new Date(v.savedAt).toLocaleString(locale.value),
        v.decisions
          ?.filter((d) => d.status === "confirmed")
          .map((d) => d.text)
          .join(" · ")
          .slice(0, 80)
      ]
        .filter(Boolean)
        .join(" · ")
    }))
    .reverse();
});
const books = computed(() =>
  props.books.filter((b) => b.navigation.bookId === b.id)
);
const destinations = computed(() => [
  { value: "", label: t("incStay") },
  { value: "new", label: t("incNewBook"), disabled: !draft.value.genre.trim() },
  ...books.value.map((book) => ({
    value: book.id,
    label:
      book.id === props.currentBookId
        ? t("incCurrent", { title: book.title })
        : book.title,
    description: `${book.genre} · ${book.navigation.chapterCards.length} ${t("incChapters")} · ${book.id.slice(-6)}`
  }))
]);
function canLeave() {
  return (
    !locked.value && (!memory.value?.dirty || window.confirm(t("incDiscard")))
  );
}
function switchPage(tab: (typeof pages)[number]) {
  if (page.value === tab || !canLeave()) return;
  trialTurns.value = [];
  page.value = tab;
}
async function saveReview(review: ReviewedIdea) {
  if (await save(review)) page.value = "edit";
}
function close() {
  if (!canLeave()) return;
  if (
    launch.value &&
    (trial.value?.unsaved || (dirty.value && adopted.value)) &&
    !window.confirm(t("incDiscard"))
  )
    return;
  if (launch.value || !hasChanges()) emit("close");
}
function choose(next?: FusionIdea, id?: string) {
  if (!canLeave() || hasChanges()) return;
  select(next, id);
  page.value = "edit";
  destination.value = "";
}
function apply(key: keyof FusionIdeaDraft, text: string) {
  if (text.length > FUSION_IDEA_LIMITS[key]) {
    uiMessage.warning(t("incTooLong"));
    return;
  }
  if (
    dirty.value &&
    draft.value[key] &&
    draft.value[key] !== text &&
    !window.confirm(t("incReplace"))
  )
    return;
  draft.value[key] = text;
  page.value = "edit";
  destination.value = "";
}
async function ensureSaved() {
  if (saved.value) return true;
  if (!idea.value && !version.value && draft.value.opening === originalOpening)
    return saveForBook();
  if (!version.value || !idea.value) return false;
  return !!(await save());
}
async function readChapter() {
  if (locked.value || invalidSample.value) return;
  if (available <= 0) return uiMessage.warning(t("incSampleLong"));
  if (!(await ensureSaved())) return;
  reading.value = true;
}
function backFromSample() {
  if (
    !locked.value &&
    (!trial.value?.unsaved || window.confirm(t("incDiscard")))
  )
    reading.value = false;
}
function adoptChapter(text: string) {
  if (!isFirstChapter(text) || text.length > available) return;
  adopted.value = true;
  sample.value = text;
  reading.value = false;
}
async function transfer() {
  const selected = destination.value;
  if (
    locked.value ||
    (launch.value && (reading.value || invalidSample.value)) ||
    (!launch.value && !saved.value) ||
    !selected ||
    (selected === "new" && !draft.value.genre.trim())
  )
    return;
  transferring.value = true;
  let created = false;
  try {
    if (launch.value && !(await ensureSaved())) return;
    if (!(await verifyVersion())) throw new Error();
    const candidate = { ...draft.value };
    let id = selected;
    let target: { title: string; genre: string } | undefined =
      books.value.find((b) => b.id === id) ??
      (createdBook.value?.id === id ? createdBook.value : undefined);
    if (selected === "new") {
      target = { title: candidate.title, genre: candidate.genre };
      const next = await props.createBook({ workspaceType: "long", ...target });
      if (!next) return;
      id = next;
      createdBook.value = { id, ...target };
      created = true;
      // Even if hydration or staging fails, retry against the created book.
      destination.value = id;
    }
    if (
      !target ||
      (launch.value && !(await verifyVersion())) ||
      !(await props.stageDraft(
        id,
        incubatorHandoff(
          candidate,
          target,
          locale.value === "en-US",
          decisions.value,
          launch.value
        )
      ))
    )
      throw new Error();
    uiMessage.success(t("incStaged"));
    emit("staged", id);
  } catch {
    uiMessage.warning(t(created ? "incCreatedOnly" : "incBlocked"));
  } finally {
    transferring.value = false;
  }
}
function keys(event: KeyboardEvent) {
  if (event.key === "Escape") {
    event.stopPropagation();
    close();
  }
  if (event.key !== "Tab") return;
  const items = Array.from(
    root.value?.querySelectorAll<HTMLElement>(
      "button:enabled,input:enabled,textarea:enabled,summary"
    ) ?? []
  ).filter((el) => el.getClientRects().length);
  if (!items?.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (
    event.shiftKey &&
    (event.target === first || event.target === root.value)
  ) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && event.target === last) {
    event.preventDefault();
    first?.focus();
  }
}
</script>
<template>
  <div class="dialog-backdrop incubator-backdrop" @mousedown.self="close">
    <section
      ref="root"
      tabindex="-1"
      class="incubator"
      role="dialog"
      aria-modal="true"
      :aria-label="heading"
      @keydown="keys"
    >
      <header>
        <AppIcon name="sparkles" />
        <h2>{{ heading }}</h2>
        <button :aria-label="t('incClose')" :disabled="locked" @click="close">
          <AppIcon name="close" />
        </button>
      </header>
      <div v-if="!shelf" class="waiting">
        <button :disabled="busy" @click="load">
          {{ t(busy ? "incLoading" : "incRetry") }}
        </button>
      </div>
      <section v-else-if="launch" class="main">
        <div
          v-show="!reading"
          class="content transient-scrollbar launch-preview"
        >
          <h3>{{ draft.title }} · {{ draft.genre }}</h3>
          <p>{{ draft.synopsis }}</p>
          <b>{{ t("incLaunchSample") }}</b>
          <p class="output">{{ draft.hook }}</p>
          <label v-if="adopted" class="plan-editor">
            {{ t("incSampleReady") }}
            <textarea
              v-model="sample"
              name="chapter-sample"
              :disabled="locked"
              :maxlength="available"
              rows="12"
            />
          </label>
          <p v-if="invalidSample">{{ t("incSampleFormat") }}</p>
          <details>
            <summary>{{ t("incLaunchMaterial") }}</summary>
            <template
              v-for="key in [
                'conflict',
                'relationships',
                'arc',
                'elements'
              ] as const"
              :key="key"
            >
              <template v-if="draft[key]">
                <b>{{ t(`incField_${key}`) }}</b>
                <div class="output">{{ draft[key] }}</div>
              </template>
            </template>
            <div v-if="originalOpening" class="output">
              {{ originalOpening }}
            </div>
          </details>
          <p>{{ t("incLaunchHint") }}</p>
        </div>
        <div v-if="reading" class="content transient-scrollbar launch-plan">
          <h3>{{ t("incSampleTitle") }}</h3>
          <FusionIncubatorTrial
            ref="trial"
            :draft="draft"
            :decisions="decisions"
            :settings="settings"
            :verify="verifyVersion"
            :sample-limit="available"
            @busy="running = $event"
            @sample="adoptChapter"
          />
        </div>
        <footer v-if="!reading">
          <button :disabled="locked" @click="close">
            {{ t("incLaunchBack") }}
          </button>
          <button
            class="new"
            :disabled="locked || invalidSample"
            @click="readChapter"
          >
            {{ t(sample ? "incSampleRewrite" : "incSampleStart") }}
          </button>
          <button
            class="primary"
            :disabled="locked || invalidSample"
            @click="transfer"
          >
            {{
              t(destination === "new" ? "incLaunchCreate" : "incLaunchRetry")
            }}
          </button>
        </footer>
        <footer v-else>
          <button :disabled="locked" @click="backFromSample">
            {{ t("incSampleBack") }}
          </button>
        </footer>
      </section>
      <div v-else class="columns">
        <aside>
          <button class="new" :disabled="locked" @click="choose()">
            ＋ {{ t("incNew") }}
          </button>
          <button
            v-for="item in shelf.ideas"
            :key="item.id"
            :aria-current="item.id === idea?.id"
            :disabled="locked"
            @click="choose(item)"
          >
            <strong>{{ item.versions.at(-1)?.draft.title }}</strong>
            <small
              >V{{ item.versions.length }} ·
              {{
                item.versions.at(-1)?.draft.genre || t("incOpenGenre")
              }}</small
            >
          </button>
        </aside>
        <section class="main">
          <nav>
            <button
              v-for="tab of pages"
              :key="tab"
              :aria-pressed="tab === page"
              :disabled="locked || (tab !== 'edit' && !saved)"
              @click="switchPage(tab)"
            >
              {{ t(`incTab_${tab}`) }}
            </button>
            <PopupSelect
              v-if="idea"
              :disabled="locked"
              :options="versionOptions"
              :model-value="versionId"
              :accessible-label="t('incVersion')"
              size="small"
              @update:model-value="choose(idea, String($event))"
            />
          </nav>
          <div :key="page" class="content">
            <FusionIdeaEditor
              v-if="page === 'edit'"
              v-model="draft"
              :has-idea="hasIdea"
              :decisions="decisions"
              :reply="reply"
              :locked="locked"
              @apply="apply"
            />
            <FusionDecisionMemory
              v-else-if="page === 'memory'"
              ref="memory"
              :verify="verifyVersion"
              :draft="draft"
              :decisions="decisions"
              :settings="settings"
              :discussion="discussionTurns"
              :locked="locked"
              @busy="running = $event"
              @save="saveReview"
            />
            <FusionIncubatorTrial
              v-else-if="page === 'trial'"
              :verify="verifyVersion"
              :decisions="decisions"
              :draft="draft"
              :settings="settings"
              @discuss="toMemory"
              @apply="apply"
              @busy="running = $event"
            />
            <FusionIdeaEvaluation
              v-else-if="page === 'evaluate' && idea && version"
              :key="version.id"
              :shelf="shelf"
              :idea="idea"
              :version="version"
              :notes="notes"
              :settings="settings"
              :verify="verifyVersion"
              @choose="choose"
              @busy="running = $event"
              @apply="apply"
            />
            <template v-else>
              <h3>{{ draft.title }}</h3>
              <p>{{ t("incUseHint") }}</p>
              <PopupSelect
                :model-value="destination"
                :options="destinations"
                :disabled="locked"
                :accessible-label="t('incTab_use')"
                @update:model-value="destination = String($event)"
              />
              <p v-if="!draft.genre">{{ t("incMissingGenre") }}</p>
              <p v-if="destination === 'new'">
                {{
                  t("incCreateHint", { title: draft.title, genre: draft.genre })
                }}
              </p>
            </template>
          </div>
          <footer v-if="page === 'edit'">
            <button
              class="sf-jump"
              v-if="missing"
              :disabled="locked"
              @click="completeIdea"
            >
              {{ t(missing === "title" ? "incNeedName" : "incNeedIdea") }}
            </button>
            <button
              v-if="idea"
              class="danger"
              :disabled="locked || dirty"
              @click="remove"
            >
              {{ t("incDelete") }}
            </button>
            <button
              class="primary"
              :disabled="locked || !dirty || !!missing"
              @click="save()"
            >
              {{ t(idea ? "incAppend" : "incSave") }}
            </button>
          </footer>
          <footer v-if="page === 'use'">
            <button v-if="!destination" class="primary" @click="close">
              {{ t("incStay") }}
            </button>
            <button v-else class="primary" :disabled="locked" @click="transfer">
              {{ t(destination === "new" ? "incCreate" : "incStage") }}
            </button>
          </footer>
        </section>
      </div>
    </section>
  </div>
</template>
<style src="./fusion-incubator.css"></style>
<style scoped>
.launch-preview {
  overflow-wrap: anywhere;
  line-height: 1.7;
  & summary {
    color: var(--accent);
  }
  & .output {
    white-space: pre-wrap;
  }
}
.launch-plan {
  line-height: 1.6;
}
.plan-editor {
  display: grid;
  gap: 8px;
  & textarea {
    width: 100%;
    min-height: 280px;
    resize: vertical;
  }
}
</style>

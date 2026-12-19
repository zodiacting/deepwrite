<script setup lang="ts">
import { OPEN_INCUBATOR } from "../composables/fusionIncubatorContext";
import { officialGene } from "../utils/longFusionGenes";
import { computed, inject, onBeforeUnmount, ref, watch } from "vue";
import { estimateConversationPromptTokens } from "@maomaoxiezuo/contracts/renderer";
import type {
  LongConversationRole,
  LongWorkspaceIndexSnapshot
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../i18n";
import type { FusionPick } from "../utils/longFusionGenes";
import { useFusionLibraryStore } from "../stores/fusionLibraryStore";
import { useOfficialFusionCatalogStore } from "../stores/officialFusionCatalogStore";
import { uiMessage } from "../ui-feedback";
import { resolveLongWorkspaceApi } from "../types/longWorkspace";
import {
  fusionBriefLimit,
  specificFusionGenre,
  validFusionBrief,
  type FusionSource
} from "../utils/longFusionTrial";
import {
  fusionGuideMessage,
  guideCardStatus,
  guideContext,
  guidePlanningGate,
  guidePrompt,
  writingGuide
} from "../utils/longWritingGuide";
import AppIcon from "./AppIcon.vue";
import { genreLabel } from "./catalogLabels";
import LongFusionLibrary from "./LongFusionLibrary.vue";
import LongFusionSources from "./LongFusionSources.vue";
import PopupSelect from "./PopupSelect.vue";

const props = defineProps<{
  workspaceIndex: LongWorkspaceIndexSnapshot | null;
  currentGenre?: string | undefined;
  role: LongConversationRole;
  disabled: boolean;
  modelReady?: boolean;
  active?: boolean;
  canRun?: boolean;
}>();
const emit = defineEmits<{
  prompt: [
    payload: { value: string; role: "planning" | "drafting" | "review" }
  ];
}>();
const t = createScopedTranslator("components.longWorkspaceModule");
const en = computed(() => locale.value === "en-US");
const steps = computed(() => writingGuide(en.value));
const context = computed(() => guideContext(props.workspaceIndex));
const open = ref(!props.active);
const overview = ref(false);
const selected = ref("");
const fusionBrief = ref("");
const fusionGenre = computed(() => specificFusionGenre(props.currentGenre));
const fanqiePitch = ref(false);
const fusionLibrary = useFusionLibraryStore();
const officialFusionCatalog = useOfficialFusionCatalogStore();
const fusionPicks = ref<FusionPick[]>([]);
const fusionSources = ref<FusionSource[]>([]);
const openIncubator = inject(OPEN_INCUBATOR, null);
function incubate() {
  // Only authored focus notes and selected mechanisms. Never chapter cards or passages.
  const elements = [
    ...fusionSources.value
      .filter((s) => s.focus.trim())
      .map(
        (s) =>
          `${s.locked ? (en.value ? "[Locked] " : "【锁定】") : ""}${s.focus.trim()}`
      ),
    ...fusionPicks.value.map((p) =>
      p.type === "official"
        ? officialGene(p.id, en.value, officialFusionCatalog.catalog)?.rule
        : p.text
    )
  ]
    .filter(Boolean)
    .join("\n");
  openIncubator?.({ synopsis: fusionBrief.value, elements });
}
const chapterId = ref("");
const confirmed = ref(false);
const loading = ref(false);
const failed = ref(false);
const cardStatus = ref<"loading" | "ready" | "empty" | "error">("loading");
const planningGate = ref<Awaited<ReturnType<typeof guidePlanningGate>>>({
  id: "ready",
  requiresConfirmation: false
});
const gateLoading = ref(false);
const retry = ref(0);
const cardId = computed(() => chapterId.value || context.value.empty[0]?.id);
const recommendation = computed(() => {
  const { written, pending, ledger, empty } = context.value;
  const tip = (id: string, zh: string, english: string) => ({
    id,
    reason: en.value ? english : zh
  });
  if (planningGate.value.id !== "ready") {
    const rolling = planningGate.value.id === "next_ten";
    return tip(
      rolling ? "rolling_plan" : "book_plan",
      rolling
        ? "到规划节点了：先完成并保存后续十章剧情。"
        : planningGate.value.id === "volume_outline"
          ? planningGate.value.requiresConfirmation
            ? "动笔前核对本卷大纲是否已覆盖完整剧情；需要补充时可先规划。"
            : "本卷还没有已保存的大纲，建议先完成并保存卷纲。"
          : planningGate.value.id === "whole_book"
            ? planningGate.value.requiresConfirmation
              ? "第一卷收尾前，核对全书大纲是否覆盖各卷走向和结局。"
              : "第一卷收尾前，建议先完成并保存覆盖各卷与结局的全书大纲。"
            : planningGate.value.requiresConfirmation
              ? "后续十章已经写完，请核对第一卷大纲是否完整；需要补充时先规划。"
              : "后续十章已经写完，建议先完成并保存第一卷剧情大纲。",
      rolling
        ? "Planning checkpoint: save the next ten chapter plots first."
        : planningGate.value.id === "volume_outline"
          ? planningGate.value.requiresConfirmation
            ? "Before drafting, review whether this volume outline covers the full plot."
            : "This volume has no saved outline yet. Complete and save one first."
          : planningGate.value.id === "whole_book"
            ? planningGate.value.requiresConfirmation
              ? "Before the first volume ends, review the whole-book outline and ending."
              : "Before the first volume ends, save an outline for all volumes and the ending."
            : planningGate.value.requiresConfirmation
              ? "The ten chapters are written. Review the complete first-volume outline."
              : "The ten chapters are written. Complete and save the first-volume outline."
    );
  }
  if (pending)
    return tip(
      "ecg_review",
      `${written - ledger} 章待入账，从「${pending.title}」开始审读，确认后按章更新状态。`,
      `${written - ledger} unlogged. Review ${pending.title} first, then update continuity in order.`
    );
  if (empty.length && cardStatus.value === "ready")
    return tip(
      "slow_draft",
      "章卡已保存，确认文风后可以开写。",
      "Card saved. Confirm the voice before drafting."
    );
  if (
    written ||
    props.role === "drafting" ||
    (props.workspaceIndex?.characters.length ?? 0) > 0
  )
    return tip(
      "chapter_card",
      empty.length ? "先核对待写章卡的目标与结尾。" : "下一章还没有章卡。",
      empty.length
        ? "Check the goal and ending first."
        : "The next chapter needs a card."
    );
  return tip(
    "idea",
    "还没有正文，先定下故事前提与读者。",
    "Start with the premise and readers."
  );
});
const initial = computed(() =>
  props.role === "planning" || props.role === "auto"
    ? steps.value[0]!.id
    : props.role === "review" && context.value.written
      ? "ecg_review"
      : recommendation.value.id
);
const step = computed(
  () =>
    steps.value.find((s) => s.id === (selected.value || initial.value)) ??
    steps.value[0]!
);
const fusion = computed(() => step.value.id === "fusion");
const drafting = computed(() => step.value.id === "slow_draft");
const recording = computed(() => step.value.id === "state");
const needsTarget = computed(
  () => drafting.value || recording.value || step.value.id === "ecg_review"
);
const choices = computed(() =>
  drafting.value ? context.value.empty : context.value.writtenCards
);
const chapterOptions = computed(() => {
  const volumes = new Map(
    props.workspaceIndex?.plot.volumes.map((v) => [v.id, v.title])
  );
  return choices.value.map((c) => ({
    value: c.id,
    label: [volumes.get(c.volumeId), c.title].filter(Boolean).join(" · ")
  }));
});
const target = computed(() => {
  if (!needsTarget.value) return;
  if (chapterId.value)
    return choices.value.find((c) => c.id === chapterId.value);
  if (drafting.value) return choices.value[0];
  if (recording.value || context.value.pending) return context.value.pending;
  return choices.value.at(-1);
});
watch(
  [
    () => props.workspaceIndex?.bookId,
    () => props.workspaceIndex?.updatedAt,
    () => target.value?.id,
    open,
    retry
  ],
  async (_, __, cleanup) => {
    let current = true;
    cleanup(() => {
      current = false;
    });
    if (!open.value) {
      planningGate.value = { id: "ready", requiresConfirmation: false };
      gateLoading.value = false;
      return;
    }
    gateLoading.value = true;
    const result = await guidePlanningGate(
      resolveLongWorkspaceApi(),
      props.workspaceIndex,
      target.value?.id
    );
    if (current) {
      planningGate.value = result;
      gateLoading.value = false;
    }
  },
  { immediate: true, flush: "sync" }
);
watch(
  [
    cardId,
    () => props.workspaceIndex?.bookId,
    () => props.workspaceIndex?.updatedAt,
    open,
    retry
  ],
  async ([id], _, cleanup) => {
    let current = true;
    cleanup(() => {
      current = false;
    });
    confirmed.value = false;
    cardStatus.value = "loading";
    if (!open.value || !id) return;
    const status = await guideCardStatus(
      resolveLongWorkspaceApi(),
      props.workspaceIndex,
      id
    );
    if (current) cardStatus.value = status;
  },
  { immediate: true, flush: "sync" }
);
const allowProse = ref(false);
const fusionValid = computed(() =>
  validFusionBrief(
    fusionBrief.value,
    fusionSources.value,
    fusionPicks.value,
    officialFusionCatalog.catalog
  )
);
const includedCount = computed(() =>
  fusionSources.value.reduce(
    (sum, { card }) =>
      sum + (card?.status === "ready" ? (card.passages?.length ?? 0) : 0),
    0
  )
);
const fusionTokens = computed(() =>
  estimateConversationPromptTokens({
    message: fusionGuideMessage(
      step.value.title,
      en.value,
      fusionBrief.value,
      fusionSources.value,
      fusionPicks.value,
      officialFusionCatalog.catalog,
      fanqiePitch.value,
      props.currentGenre
    )
  })
);
const blocked = computed(
  () =>
    props.disabled ||
    props.modelReady === false ||
    (fusion.value &&
      (!fusionValid.value || (includedCount.value > 0 && !allowProse.value))) ||
    (drafting.value && cardStatus.value !== "ready") ||
    loading.value ||
    (needsTarget.value && !target.value) ||
    ((recording.value || drafting.value) && !confirmed.value)
);
const lane = computed(() =>
  step.value.role === "review"
    ? en.value
      ? "Review"
      : "审读"
    : step.value.role === "drafting"
      ? en.value
        ? "Drafting"
        : "正文"
      : en.value
        ? "Planning"
        : "规划"
);
let revision = 0;
onBeforeUnmount(() => {
  revision++;
});
watch(
  () => props.active,
  (active) => {
    open.value = !active;
  }
);
watch(
  () => step.value.id,
  () => {
    chapterId.value = "";
  }
);
watch(
  () => props.workspaceIndex?.bookId,
  () => {
    fusionPicks.value = [];
    fusionBrief.value = "";
    fanqiePitch.value = false;
    fusionSources.value = [];
  },
  { flush: "sync" }
);
watch(
  [fusionSources, fusionPicks, fanqiePitch, fusionGenre],
  () => {
    allowProse.value = false;
    if (fusion.value) revision++;
  },
  { deep: true, flush: "sync" }
);
watch(
  [
    step,
    target,
    () => props.workspaceIndex?.updatedAt,
    open,
    fusionBrief,
    () => props.canRun
  ],
  () => {
    revision++;
    allowProse.value = false;
    confirmed.value = false;
    failed.value = false;
  },
  { flush: "sync" }
);
async function start() {
  if (blocked.value || !open.value) return;
  const version = revision;
  const card = target.value;
  const label = card
    ? `${en.value ? "Chapter" : "目标章"}：${JSON.stringify(card.title)} (${card.id})`
    : "";
  loading.value = true;
  failed.value = false;
  try {
    if (fusion.value) {
      await officialFusionCatalog.initialize();
      if (version !== revision) {
        uiMessage.warning(t("geneSelectionChanged"));
        return;
      }
    }
    if (
      fusion.value &&
      fusionPicks.value.some((pick) => pick.type !== "official")
    ) {
      await fusionLibrary.refresh();
      if (version !== revision) {
        uiMessage.warning(t("geneSelectionChanged"));
        return;
      }
    }
    const value = await guidePrompt(
      step.value,
      en.value,
      label,
      fusion.value ? fusionBrief.value : undefined,
      fusion.value ? fusionSources.value : undefined,
      fusion.value ? fusionPicks.value : undefined,
      officialFusionCatalog.catalog,
      fanqiePitch.value,
      props.currentGenre
    );
    if (
      version === revision &&
      props.modelReady !== false &&
      !props.disabled &&
      (!fusion.value || !includedCount.value || allowProse.value)
    ) {
      allowProse.value = false;
      emit("prompt", { value, role: step.value.role });
    }
  } catch {
    if (version === revision) failed.value = true;
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <section class="long-workflow-card" :class="{ 'is-active': active }">
    <button
      class="guide-heading"
      type="button"
      :aria-expanded="open"
      @click="open = !open"
    >
      <AppIcon name="book" :size="16" />
      <strong>{{ en ? "Writing guide" : "创作向导" }}</strong>
      <span v-if="workspaceIndex" class="counts">{{
        en
          ? `${context.written} saved · ${context.ledger} logged`
          : `已保存 ${context.written} 章 · 已入账 ${context.ledger} 章`
      }}</span>
      <AppIcon class="arrow" name="chevron" :size="14" />
    </button>
    <div v-if="open" class="guide-panel" :class="{ 'show-overview': overview }">
      <button
        class="task-toggle"
        type="button"
        :aria-expanded="overview"
        @click="overview = !overview"
      >
        <strong>{{ step.title }}</strong>
        <span>{{
          overview ? (en ? "Back" : "返回") : en ? "All tasks" : "全部任务"
        }}</span>
        <AppIcon class="arrow" name="chevron" :size="14" />
      </button>
      <nav class="guide-steps" :aria-label="en ? 'Tasks' : '创作任务'">
        <button
          v-for="(item, i) in steps"
          :key="item.id"
          type="button"
          :data-step="item.id"
          :aria-current="step.id === item.id ? 'step' : undefined"
          @click="
            selected = item.id;
            overview = false;
          "
        >
          <span>{{ String(i + 1).padStart(2, "0") }}</span
          >{{ item.title }}
        </button>
      </nav>
      <div class="preview">
        <p v-if="!selected" class="next-step">
          {{ en ? "Next · " : "建议下一步 · " }}{{ recommendation.reason }}
        </p>
        <h3>{{ step.goal }}</h3>
        <p>{{ fusion && fanqiePitch ? t("fusionFanqieHint") : step.output }}</p>
        <dl>
          <dt>{{ en ? "Source" : "依据" }}</dt>
          <dd>{{ step.input }}</dd>
          <template v-if="fusion">
            <dt>{{ t("fusionGenre") }}</dt>
            <dd>
              {{
                fusionGenre
                  ? t("fusionBookGenre", { genre: genreLabel(fusionGenre) })
                  : t("fusionOpenGenre")
              }}
            </dd>
          </template>
          <dt>{{ en ? "Confirm" : "你来定" }}</dt>
          <dd>{{ step.decision }}</dd>
        </dl>
        <button
          v-if="fusion && openIncubator"
          class="incubator-link"
          type="button"
          :disabled="disabled"
          @click="incubate"
        >
          {{ t("incubate") }}
        </button>
        <label v-if="fusion" class="fusion-pitch">
          <input
            v-model="fanqiePitch"
            class="fanqie-pitch"
            type="checkbox"
            :disabled="disabled || loading"
          />
          {{ t("fusionFanqie") }}
        </label>
        <label v-if="fusion" class="fusion-brief">
          {{
            fusionSources.length + fusionPicks.length >= 2
              ? t("fusionOptionalBrief")
              : t("fusionBrief")
          }}
          <span aria-hidden="true"
            >{{ fusionBrief.length }} / {{ fusionBriefLimit }}</span
          >
          <textarea
            v-model="fusionBrief"
            rows="3"
            :disabled="disabled"
            :maxlength="fusionBriefLimit"
            :placeholder="
              t(fanqiePitch ? 'fusionPitchExample' : 'fusionExample')
            "
          />
        </label>
        <LongFusionLibrary
          v-if="fusion && workspaceIndex?.bookId"
          :key="workspaceIndex.bookId"
          v-model="fusionPicks"
          :book-id="workspaceIndex.bookId"
          :disabled="disabled || loading"
        />
        <LongFusionSources
          v-if="fusion && workspaceIndex?.bookId"
          v-model="fusionSources"
          :book-id="workspaceIndex.bookId"
          :brief="fusionBrief"
          :disabled="disabled"
        />
        <template v-if="fusion && includedCount && fusionValid">
          <p class="fusion-cost">
            {{ t("fusionPromptEstimate", { tokens: fusionTokens }) }}
          </p>
          <label class="fusion-consent">
            <input
              type="checkbox"
              v-model="allowProse"
              :disabled="disabled || loading"
            />
            {{ t("fusionAllowProse", { count: includedCount }) }}
          </label>
        </template>
        <template v-if="needsTarget">
          <PopupSelect
            v-if="choices.length"
            :model-value="target?.id ?? ''"
            :options="chapterOptions"
            :accessible-label="en ? 'Target chapter' : '目标章节'"
            :placeholder="en ? 'Select a chapter' : '请选择章节'"
            @update:model-value="chapterId = String($event)"
          />
          <p v-else>
            {{
              drafting
                ? en
                  ? "Plan a chapter card first."
                  : "请先在「本章章卡」里准备一张待写章卡。"
                : en
                  ? "No saved chapter yet."
                  : "尚无已保存的正文。"
            }}
          </p>
          <p v-if="target && drafting && cardStatus !== 'ready'" role="status">
            <template v-if="cardStatus === 'loading'">{{
              en ? "Checking card…" : "正在核对章卡…"
            }}</template>
            <button
              v-else-if="cardStatus === 'error'"
              type="button"
              class="card-link"
              @click="retry++"
            >
              {{ en ? "Could not read card · Retry" : "章卡读取失败 · 重试" }}
            </button>
            <button
              v-else
              type="button"
              class="card-link"
              @click="selected = 'chapter_card'"
            >
              {{
                en
                  ? "Empty card · Plan this chapter"
                  : "章卡为空 · 去补本章章卡"
              }}
            </button>
          </p>
          <label v-else-if="target && (recording || drafting)"
            ><input v-model="confirmed" type="checkbox" />{{
              recording
                ? en
                  ? "I accepted this chapter"
                  : "我已接受本章正文"
                : en
                  ? "I confirmed the card and voice"
                  : "我已确认本章章卡与文风"
            }}</label
          >
        </template>
        <div
          v-if="drafting && planningGate.id !== 'ready'"
          class="planning-gate"
          role="status"
        >
          <span>{{
            gateLoading
              ? en
                ? "Checking required planning…"
                : "正在检查规划进度…"
              : recommendation.reason
          }}</span>
          <button
            v-if="!gateLoading"
            type="button"
            class="card-link"
            @click="
              selected =
                planningGate.id === 'next_ten' ? 'rolling_plan' : 'book_plan';
              overview = false;
            "
          >
            {{ en ? "Plan now" : "现在去规划" }}
          </button>
        </div>
        <p v-if="modelReady === false" role="status">
          {{
            en
              ? "No model selected. Refresh Cloud models in Settings."
              : "未选择可用模型，请在「设置 → 云端模型」刷新后选择。"
          }}
        </p>
        <p v-if="failed" role="alert">
          {{
            en ? "Could not load task. Try again." : "任务加载失败，请重试。"
          }}
        </p>
        <div class="guide-footer">
          <span
            >{{ lane }} · {{ en ? "Manual approval" : "本次手动审批" }}</span
          >
          <button
            type="button"
            class="guide-start"
            :disabled="blocked"
            @click="start"
          >
            {{
              drafting && planningGate.id !== "ready"
                ? en
                  ? "Continue anyway"
                  : "仍然继续写作"
                : canRun === false
                  ? en
                    ? "Prepare draft"
                    : "填入草稿"
                  : fusion
                    ? t("tryFusion")
                    : en
                      ? "Start task"
                      : "开始任务"
            }}<AppIcon name="chevron" :size="14" />
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.long-workflow-card {
  container-type: inline-size;
  min-width: 0;
  min-height: 0;
  overflow: auto;
  overscroll-behavior: contain;
  color: var(--text-primary);
  font-size: 0.88rem;
  padding-inline: 16px;
}
.long-workflow-card.is-active {
  border-bottom: 1px solid var(--theme-line-soft);
  max-height: 45vh;
}
.planning-gate {
  display: grid;
  grid-template-columns: 1fr auto;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-block: 10px;
  padding: 10px 12px;
  border: 1px solid var(--theme-line-soft);
  border-radius: 8px;
  background: color-mix(in srgb, var(--accent) 8%, transparent);
}
button {
  font: inherit;
  color: inherit;
  cursor: pointer;
  background: none;
  border: 0;
}
button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.guide-heading,
.guide-panel {
  max-width: 760px;
  margin-inline: auto;
  width: 100%;
}
.guide-heading {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--surface-main);
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 42px;
  text-align: left;
  padding: 8px 0;
}
.guide-heading strong {
  flex-shrink: 0;
  font-weight: 600;
}
.counts,
.guide-footer span {
  font-size: 0.78rem;
  color: var(--text-secondary);
  font-variant-numeric: tabular-nums;
}
.arrow {
  margin-left: auto;
  flex: none;
}
[aria-expanded="true"] .arrow {
  transform: rotate(90deg);
}
.guide-panel {
  display: grid;
  grid-template-columns: minmax(0, 37%) minmax(0, 1fr);
  border-top: 1px solid var(--theme-line-soft);
  padding-block: 14px;
}
.task-toggle {
  display: none;
}
.guide-steps {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
  align-content: start;
  padding-right: 14px;
  border-right: 1px solid var(--theme-line-soft);
}
.guide-steps button {
  display: flex;
  align-items: baseline;
  gap: 7px;
  border-radius: 5px;
  padding: 10px 6px;
  text-align: left;
  font-size: 0.85rem;
  overflow-wrap: anywhere;
}
.guide-steps span {
  font-size: 0.72rem;
  color: var(--text-tertiary);
  font-variant-numeric: tabular-nums;
}
.guide-steps button:hover {
  background: var(--surface-hover);
}
.guide-steps button[aria-current] {
  font-weight: 600;
  background: var(--accent-soft);
}
[aria-current] span,
.guide-heading:hover .arrow {
  color: var(--accent);
}
.preview {
  min-width: 0;
  padding: 5px 2px 0 22px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
h3 {
  font-size: 1.12rem;
  margin: 0;
  font-weight: 650;
}
.next-step,
.card-link {
  color: var(--accent);
  font-size: 0.84rem;
  padding: 0;
  margin: 0 0 10px;
}
.card-link:hover {
  text-decoration: underline;
}
p {
  margin: 6px 0;
  color: var(--text-secondary);
}
dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 4px 14px;
  margin: 12px 0;
  font-size: 0.84rem;
}
dd {
  margin: 0;
}
dt {
  color: var(--text-secondary);
}
.popup-select {
  width: 100%;
}
label,
.guide-footer,
.guide-start {
  display: flex;
  align-items: center;
  gap: 8px;
}
label {
  margin-top: 8px;
  cursor: pointer;
}
input {
  accent-color: var(--accent);
}
.incubator-link {
  color: var(--accent);
  text-align: start;
  background: transparent;
  border: 0;
  padding: 4px 0;
  cursor: pointer;
}
.fusion-cost,
.fusion-pitch,
.fusion-consent {
  font-size: 0.84rem;
}
.fusion-consent {
  align-items: baseline;
}
.fusion-brief {
  flex-wrap: wrap;
  justify-content: space-between;
  cursor: text;
}
.fusion-brief span {
  color: var(--text-secondary);
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
}
.fusion-brief textarea {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  padding: 8px 10px;
  resize: vertical;
  font: inherit;
  color: inherit;
  background: var(--surface-main);
  border: 1px solid var(--theme-line);
  border-radius: 6px;
}
.fusion-brief textarea:focus-visible {
  outline: 2px solid var(--accent);
}
.guide-footer {
  justify-content: space-between;
  flex-wrap: wrap;
  margin-top: 16px;
}
.guide-start {
  background: var(--text-primary);
  color: var(--surface-main);
  font-weight: 600;
  padding: 8px 14px;
  border-radius: 6px;
}
.guide-start:hover:not(:disabled) {
  opacity: 0.86;
}
.guide-start:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}
@container (max-width:39rem) {
  .guide-panel {
    display: block;
    padding-block: 0 12px;
  }
  .task-toggle {
    display: flex;
    width: 100%;
    align-items: center;
    gap: 6px;
    padding: 10px 2px;
    color: var(--text-secondary);
    text-align: left;
  }
  .task-toggle strong {
    color: var(--text-primary);
    margin-right: auto;
  }
  .task-toggle span {
    font-size: 0.82rem;
  }
  .task-toggle .arrow {
    margin-left: 0;
  }
  .guide-panel:not(.show-overview) .guide-steps,
  .show-overview .preview {
    display: none;
  }
  .preview {
    padding: 6px 2px;
  }
  .guide-steps {
    padding-right: 0;
    border: 0;
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .guide-steps button {
    padding: 6px 3px;
    gap: 4px;
  }
}
@container (max-width:21rem) {
  .guide-steps {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .guide-steps span {
    display: none;
  }
  .counts {
    font-size: 0.73rem;
    text-wrap: balance;
  }
}
</style>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import {
  DECOMPOSITION_DEFAULT_CONCURRENCY,
  DECOMPOSITION_MAX_CONCURRENCY,
  type CatalogSnapshot,
  type CreateDecompositionJobInput,
  type ModelConfig
} from "@maomaoxiezuo/contracts/renderer";
import AnalysisModelSettings from "../analysis-ui/AnalysisModelSettings.vue";
import PopupSelect from "../../components/PopupSelect.vue";
import { createScopedTranslator } from "../../i18n";
import { uiMessage } from "../../ui-feedback";
import { useDecompositionStoryBlockTargets } from "./story-block-targets";
import DecompositionEstimate from "./DecompositionEstimate.vue";
import type { LongBookDecompositionController } from "./useLongBookDecomposition";
const t = createScopedTranslator("extras.longBookDecomposition");
const props = defineProps<{
  controller: LongBookDecompositionController;
  models: readonly ModelConfig[];
  catalog: CatalogSnapshot | null;
  range: { start: number; end: number };
  disabled: boolean;
}>();
const emit = defineEmits<{
  create: [
    input: Pick<
      CreateDecompositionJobInput,
      | "mode"
      | "writingIntent"
      | "targetSelection"
      | "autoContinue"
      | "maxConcurrency"
      | "reuseJobId"
    >
  ];
}>();
const mode = ref<"continuation" | "adaptation" | "materials" | "story-blocks">(
  props.controller.entryWritingIntent?.value === "screenplay_adaptation"
    ? "adaptation"
    : props.controller.entryStoryBlocks?.value
      ? "story-blocks"
      : "continuation"
);
// A confirmed range can outlive the page. Keep its adaptation intent on return.
watch(mode, (value) => {
  if (props.controller.entryStoryBlocks)
    props.controller.entryStoryBlocks.value = value === "story-blocks";
  props.controller.entryWritingIntent.value =
    value === "adaptation" ? "screenplay_adaptation" : null;
});
const targetAction = ref<"create" | "select">("create");
const targetId = ref("");
const title = ref("");
const reuseJobId = ref("");
const isLong = computed(
  () => mode.value === "continuation" || mode.value === "adaptation"
);
const isStoryBlocks = computed(() => mode.value === "story-blocks");
const storyBlockTargets = useDecompositionStoryBlockTargets({
  enabled: () => isStoryBlocks.value && targetAction.value === "select",
  confirmation: () => props.controller.confirmation.value,
  range: () => props.range,
  selectedId: targetId,
  list: (range) => props.controller.listStoryBlockTargets(range),
  onError: () => uiMessage.error(t("storyBlocksLoadFailed"))
});
const maxConcurrency = ref(DECOMPOSITION_DEFAULT_CONCURRENCY);
const concurrencyOptions = Array.from(
  { length: DECOMPOSITION_MAX_CONCURRENCY },
  (_, index) => ({ value: index + 1, label: String(index + 1) })
);
const targets = computed(() =>
  isStoryBlocks.value
    ? storyBlockTargets.value.map(({ packId, title }) => ({
        value: packId,
        label: title
      }))
    : isLong.value
      ? props.controller.books.value.map(({ id, title }) => ({
          value: id,
          label: title
        }))
      : (props.catalog?.materialGroups ?? []).map(({ id, title }) => ({
          value: id,
          label: title
        }))
);
const targetActions = computed(() => [
  {
    value: "create",
    label: isStoryBlocks.value
      ? t("createStoryBlocks")
      : isLong.value
        ? t("createLong")
        : t("createGroup")
  },
  {
    value: "select",
    label: isStoryBlocks.value
      ? t("selectStoryBlocks")
      : isLong.value
        ? t("selectLong")
        : t("selectGroup")
  }
]);
const estimate = computed(() => {
  try {
    return props.controller.estimate(
      props.range,
      maxConcurrency.value,
      isStoryBlocks.value ? "story-blocks" : undefined
    );
  } catch {
    return null;
  }
});
const reuseOptions = computed(() => [
  { value: "", label: t("noReuse") },
  ...props.controller.jobs.value
    .filter(
      (job) =>
        job.source.fingerprint ===
          props.controller.confirmation.value?.fingerprint &&
        job.source.range.start === props.range.start &&
        job.source.range.end === props.range.end &&
        (isStoryBlocks.value
          ? job.status === "completed"
          : job.units["registry:merge"]?.status === "done")
    )
    .map((job) => ({
      value: job.id,
      label: `${job.source.title} · ${job.createdAt.slice(0, 10)}`
    }))
]);
/** Why creating is not possible yet; a stable line instead of a toast. */
const blocker = computed(() => {
  const { source, sourceDirty, sourceSaving, confirmation } = props.controller;
  if (
    !source.value ||
    sourceDirty.value ||
    sourceSaving.value ||
    !confirmation.value
  )
    return t("sourceRequired");
  if (
    !props.controller.readingModelId.value ||
    !props.controller.integrationModelId.value
  )
    return t("modelRequired");
  if (
    targetAction.value === "select" &&
    !targets.value.some(({ value }) => value === targetId.value)
  )
    return t("targetRequired");
  return "";
});
function create() {
  if (blocker.value) return;
  const kind = isStoryBlocks.value
    ? "story-blocks"
    : isLong.value
      ? "long"
      : "material-group";
  const targetSelection: CreateDecompositionJobInput["targetSelection"] =
    targetAction.value === "create"
      ? {
          kind,
          action: "create",
          title:
            title.value.trim() ||
            props.controller.source.value?.name ||
            t("title")
        }
      : kind === "long"
        ? { kind, action: "select", bookId: targetId.value }
        : kind === "story-blocks"
          ? { kind, action: "select", packId: targetId.value }
          : { kind, action: "select", groupId: targetId.value };
  emit("create", {
    mode: isStoryBlocks.value
      ? "story-blocks"
      : isLong.value
        ? "continuation"
        : "materials",
    writingIntent:
      mode.value === "adaptation"
        ? "screenplay_adaptation"
        : isLong.value
          ? "continuation"
          : undefined,
    targetSelection,
    // The registry no longer pauses for review; integration follows it.
    autoContinue: true,
    maxConcurrency: maxConcurrency.value,
    ...(reuseJobId.value &&
    reuseOptions.value.some(({ value }) => value === reuseJobId.value)
      ? { reuseJobId: reuseJobId.value }
      : {})
  });
}
</script>
<template>
  <section class="analysis-card setup-card decomposition-setup">
    <header class="analysis-card-heading">
      <div>
        <p class="analysis-eyebrow">{{ t("setupEyebrow") }}</p>
        <h2>{{ t("setup") }}</h2>
      </div>
    </header>
    <div class="setup-grid">
      <label class="setup-field">
        <span class="setup-field-label">{{ t("mode") }}</span>
        <PopupSelect
          v-model="mode"
          :options="[
            { value: 'continuation', label: t('continuation') },
            { value: 'adaptation', label: t('adaptation') },
            { value: 'materials', label: t('materials') },
            ...(controller.supportsStoryBlockTargets?.()
              ? [{ value: 'story-blocks', label: t('storyBlocks') }]
              : [])
          ]"
          :accessible-label="t('mode')"
          :disabled="disabled"
          @change="targetId = ''"
        />
      </label>
      <label class="setup-field">
        <span class="setup-field-label">{{ t("profile") }}</span>
        <PopupSelect
          v-model="controller.profileId.value"
          :options="
            controller.profiles.value.map(({ id, name }) => ({
              value: id,
              label: name
            }))
          "
          :accessible-label="t('profile')"
          :disabled="disabled"
        />
      </label>
      <label class="setup-field">
        <span class="setup-field-label">{{ t("target") }}</span>
        <PopupSelect
          v-model="targetAction"
          :options="targetActions"
          :accessible-label="t('target')"
          :disabled="disabled"
        />
      </label>
      <label v-if="targetAction === 'create'" class="setup-field">
        <span class="setup-field-label">{{
          t(isStoryBlocks ? "storyBlocksTitle" : "longTitle")
        }}</span>
        <input
          v-model="title"
          :placeholder="controller.source.value?.name"
          :disabled="disabled"
        />
      </label>
      <label v-else class="setup-field">
        <span class="setup-field-label">{{
          t(isStoryBlocks ? "existingStoryBlocks" : "existingLong")
        }}</span>
        <PopupSelect
          v-model="targetId"
          :options="targets"
          :placeholder="t('choose')"
          :accessible-label="
            t(isStoryBlocks ? 'existingStoryBlocks' : 'existingLong')
          "
          :disabled="disabled"
        />
      </label>
      <div class="setup-field">
        <span class="setup-field-label">{{ t("readingModel") }}</span>
        <AnalysisModelSettings
          v-model:model-id="controller.readingModelId.value"
          v-model:thinking-level="controller.readingThinkingLevel.value"
          field
          :label="t('readingModel')"
          :models="models"
          :disabled="disabled"
        />
      </div>
      <div class="setup-field">
        <span class="setup-field-label">{{ t("integrationModel") }}</span>
        <AnalysisModelSettings
          v-model:model-id="controller.integrationModelId.value"
          v-model:thinking-level="controller.integrationThinkingLevel.value"
          field
          :label="t('integrationModel')"
          :models="models"
          :disabled="disabled"
        />
      </div>
      <label class="setup-field">
        <span class="setup-field-label">{{ t("concurrency") }}</span>
        <PopupSelect
          :model-value="maxConcurrency"
          :options="concurrencyOptions"
          :accessible-label="t('concurrency')"
          :disabled="disabled"
          @update:model-value="maxConcurrency = Number($event)"
        />
      </label>
    </div>
    <p class="analysis-help">
      {{
        mode === "adaptation"
          ? t("modeHelpAdaptation")
          : isLong
            ? t("modeHelpContinuation")
            : t(isStoryBlocks ? "modeHelpStoryBlocks" : "modeHelpMaterials")
      }}
    </p>
    <div class="decomposition-options">
      <label class="setup-field">
        <span class="setup-field-label">{{ t("reuse") }}</span>
        <PopupSelect
          v-model="reuseJobId"
          :options="reuseOptions"
          :accessible-label="t('reuse')"
          :disabled="disabled || reuseOptions.length < 2"
        />
      </label>
    </div>
    <DecompositionEstimate :estimate="estimate" />
    <div class="analysis-run-bar">
      <p class="analysis-help decomposition-run-hint">
        {{ blocker || t("readyHint") }}
      </p>
      <div class="analysis-run-actions">
        <button
          type="button"
          class="analysis-primary-button"
          :disabled="disabled || !!blocker"
          @click="create"
        >
          {{ t("prepare") }}
        </button>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from "vue";
import type {
  AgentTeamMemberModelInput,
  ModelConfig,
  ThinkingLevel
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator, locale } from "../i18n";
import { buildModelSelectOptions } from "../utils/modelSelectOptions";
import { useDualModelWorkflowPreferences } from "../utils/dualModelWorkflowPreferences";
import {
  defaultSlotForDualModel,
  dualModelPresetApplicationHint,
  dualModelPresetText,
  detectDualModelPreset,
  isLightweightDraftingModel,
  isReviewerTeamMember,
  resolveDualModelPreset,
  resolveFastReviewPreset,
  type DualModelKind,
  type DualModelPresetId
} from "../utils/dualModelPresets";
import PopupSelect from "./PopupSelect.vue";

type Role = "planning" | "drafting";
interface MemberTarget {
  id: string;
  name?: string;
  parentAgentId: string;
  role: Role;
  modelId?: string | null;
  thinkingLevel?: ThinkingLevel;
  temperature?: number;
}

const t = createScopedTranslator("components.agentTeamCatalogFeature");
const labels = createScopedTranslator(
  "components.conversationModelConfigSelect"
);
const props = defineProps<{
  teamId: string;
  members: readonly MemberTarget[];
  models: readonly ModelConfig[];
  boundCount: number;
  runtimeAvailable: boolean;
}>();
const emit = defineEmits<{
  applyBatch: [inputs: AgentTeamMemberModelInput[]];
  openGuide: [];
}>();
const { preferences, updatePreferences } = useDualModelWorkflowPreferences();
interface SlotSettings {
  modelId: string;
  thinkingLevel: ThinkingLevel;
  temperature?: number | undefined;
}
const planning = ref<SlotSettings>({
  modelId: "",
  thinkingLevel: "off",
  temperature: 0.7
});
const drafting = ref<SlotSettings>({
  modelId: "",
  thinkingLevel: "off",
  temperature: 0.7
});
const presetIds = ref<Record<DualModelKind, DualModelPresetId>>({
  planning: "custom",
  drafting: "custom"
});
let hasLocalEdits = false;
const presetText = computed(() => dualModelPresetText(locale.value));
const modelOptions = computed(() => buildModelSelectOptions(props.models));
const planningCount = computed(
  () => props.members.filter((member) => member.role === "planning").length
);
const draftingCount = computed(
  () => props.members.filter((member) => member.role === "drafting").length
);
const canApply = computed(
  () =>
    props.runtimeAvailable &&
    Boolean(planning.value.modelId || drafting.value.modelId)
);
const canReset = computed(() => props.runtimeAvailable && props.boundCount > 0);

function resolveSlot(kind: DualModelKind): SlotSettings {
  const saved = preferences.value[kind];
  let model = saved?.modelId ? modelFor(saved.modelId) : undefined;
  let source: { thinkingLevel?: ThinkingLevel; temperature?: number } =
    saved ?? {};
  if (!model) {
    const member = props.members.find(
      (item) => item.role === kind && item.modelId && modelFor(item.modelId)
    );
    model = member?.modelId ? modelFor(member.modelId) : undefined;
    source = member
      ? {
          ...(member.thinkingLevel
            ? { thinkingLevel: member.thinkingLevel }
            : {}),
          ...(member.temperature !== undefined
            ? { temperature: member.temperature }
            : {})
        }
      : {};
  }
  if (!model)
    return {
      modelId: "",
      thinkingLevel: "off",
      temperature: 0.7
    };
  const defaults = defaultSlotForDualModel(kind, model);
  const level = source.thinkingLevel;
  const validLevel =
    level === "off" ||
    (level !== undefined && model.thinkingLevelOptions.includes(level));
  const thinkingLevel = validLevel ? level! : defaults.thinkingLevel;
  const temperature =
    thinkingLevel === "off" &&
    source.temperature !== undefined &&
    model.temperatureOptions.includes(source.temperature)
      ? source.temperature
      : defaults.temperature;
  return {
    modelId: model.id,
    thinkingLevel,
    ...(thinkingLevel === "off" && temperature !== undefined
      ? { temperature }
      : {})
  };
}

function syncFromState(): void {
  planning.value = resolveSlot("planning");
  drafting.value = resolveSlot("drafting");
  const planningModel = modelFor(planning.value.modelId);
  const draftingModel = modelFor(drafting.value.modelId);
  presetIds.value = {
    planning: planningModel
      ? detectDualModelPreset(
          "planning",
          {
            thinkingLevel: planning.value.thinkingLevel,
            ...(planning.value.temperature !== undefined
              ? { temperature: planning.value.temperature }
              : {})
          },
          planningModel
        )
      : "custom",
    drafting: draftingModel
      ? detectDualModelPreset(
          "drafting",
          {
            thinkingLevel: drafting.value.thinkingLevel,
            ...(drafting.value.temperature !== undefined
              ? { temperature: drafting.value.temperature }
              : {})
          },
          draftingModel
        )
      : "custom"
  };
  hasLocalEdits = false;
}

watch(
  [preferences, () => props.models, () => props.teamId, () => props.members],
  ([current, models], previous) => {
    const forceSync =
      !previous || current !== previous[0] || props.teamId !== previous[2];
    const passiveSync =
      previous &&
      !hasLocalEdits &&
      (models !== previous[1] || props.members !== previous[3]);
    if (forceSync || passiveSync) syncFromState();
  },
  { immediate: true }
);

function modelFor(id: string): ModelConfig | undefined {
  return props.models.find((model) => model.id === id);
}

function thinkingOptions(slot: SlotSettings) {
  const model = modelFor(slot.modelId);
  const levels = model?.thinkingLevelOptions ?? [];
  return [
    { value: "off", label: labels("off") },
    ...levels.map((value) => ({ value, label: value }))
  ];
}

function temperatureOptions(slot: SlotSettings) {
  return (modelFor(slot.modelId)?.temperatureOptions ?? []).map((value) => ({
    value,
    label: String(value)
  }));
}

function selectModel(
  kind: DualModelKind,
  slot: SlotSettings,
  value: string | number
): void {
  hasLocalEdits = true;
  const modelId = String(value);
  const model = modelFor(modelId);
  slot.modelId = modelId;
  const defaults = model ? defaultSlotForDualModel(kind, model) : undefined;
  slot.thinkingLevel = defaults?.thinkingLevel ?? "off";
  slot.temperature = defaults?.temperature;
  presetIds.value[kind] = model
    ? kind === "planning"
      ? "deep"
      : "vivid"
    : "custom";
}

function presetOptions(kind: DualModelKind) {
  return presetText.value[kind].map((option) => ({
    value: option.id,
    label: option.label,
    description: option.hint
  }));
}

function presetHint(kind: DualModelKind, slot: SlotSettings): string {
  return dualModelPresetApplicationHint(locale.value, kind, {
    thinkingLevel: slot.thinkingLevel,
    ...(slot.temperature !== undefined ? { temperature: slot.temperature } : {})
  });
}

function selectPreset(kind: DualModelKind, slot: SlotSettings, value: string) {
  hasLocalEdits = true;
  presetIds.value[kind] = value as DualModelPresetId;
  const model = modelFor(slot.modelId);
  if (!model || value === "custom") return;
  const settings = resolveDualModelPreset(kind, value, model);
  slot.thinkingLevel = settings.thinkingLevel;
  slot.temperature = settings.temperature;
}

function updateThinking(
  kind: DualModelKind,
  slot: SlotSettings,
  value: string | number
) {
  hasLocalEdits = true;
  slot.thinkingLevel = String(value) as ThinkingLevel;
  presetIds.value[kind] = "custom";
}

function updateTemperature(
  kind: DualModelKind,
  slot: SlotSettings,
  value: string | number
) {
  hasLocalEdits = true;
  slot.temperature = Number(value);
  presetIds.value[kind] = "custom";
}

function makeInputs(): AgentTeamMemberModelInput[] {
  return props.members.flatMap((member) => {
    const slot = member.role === "planning" ? planning.value : drafting.value;
    if (!slot.modelId) return [];
    const model = modelFor(slot.modelId);
    const thinkingLevel =
      member.role === "planning" &&
      presetIds.value.planning !== "custom" &&
      model &&
      isReviewerTeamMember({ id: member.id, name: member.name ?? "" })
        ? resolveFastReviewPreset(model).thinkingLevel
        : slot.thinkingLevel;
    return [
      {
        teamId: props.teamId,
        parentAgentId: member.parentAgentId,
        memberId: member.id,
        modelId: slot.modelId,
        thinkingLevel,
        ...(thinkingLevel === "off" && slot.temperature !== undefined
          ? { temperature: slot.temperature }
          : {})
      }
    ];
  });
}

function settingsFor(kind: DualModelKind): SlotSettings {
  return kind === "planning" ? planning.value : drafting.value;
}

function applyRoleSplit(): void {
  const inputs = makeInputs();
  if (inputs.length) emit("applyBatch", inputs);
  const next = {
    ...preferences.value,
    enabled: true,
    onboardingDismissed: true
  };
  for (const kind of ["planning", "drafting"] as const) {
    const slot = settingsFor(kind);
    if (!slot.modelId) continue;
    next[kind] = {
      modelId: slot.modelId,
      thinkingLevel: slot.thinkingLevel,
      ...(slot.thinkingLevel === "off" && slot.temperature !== undefined
        ? { temperature: slot.temperature }
        : {})
    };
  }
  updatePreferences(next);
}
</script>

<template>
  <section class="dual-model-bar" :aria-label="t('dualModelTitle')">
    <div class="dual-model-heading">
      <div>
        <h3>{{ t("dualModelTitle") }}</h3>
        <p>{{ t("dualModelExplanation") }}</p>
      </div>
    </div>
    <div class="dual-model-slots">
      <div class="dual-model-slot">
        <div class="slot-heading">
          <strong>{{ t("planningModel") }}</strong>
          <span>{{ t("planningMemberCount", { count: planningCount }) }}</span>
        </div>
        <PopupSelect
          :model-value="planning.modelId"
          :options="modelOptions"
          :accessible-label="t('planningModel')"
          :disabled="!runtimeAvailable"
          variant="compact"
          @update:model-value="selectModel('planning', planning, $event)"
        />
        <template v-if="planning.modelId">
          <PopupSelect
            :model-value="presetIds.planning"
            :options="presetOptions('planning')"
            :accessible-label="presetText.presetLabel"
            :disabled="!runtimeAvailable"
            variant="compact"
            @update:model-value="
              selectPreset('planning', planning, String($event))
            "
          />
          <p class="preset-hint">{{ presetHint("planning", planning) }}</p>
          <div v-if="presetIds.planning === 'custom'" class="slot-parameters">
            <PopupSelect
              :model-value="planning.thinkingLevel"
              :options="thinkingOptions(planning)"
              :accessible-label="t('thinkingDepth')"
              :disabled="!runtimeAvailable"
              variant="compact"
              @update:model-value="updateThinking('planning', planning, $event)"
            />
            <PopupSelect
              v-if="
                planning.thinkingLevel === 'off' &&
                temperatureOptions(planning).length
              "
              :model-value="planning.temperature ?? 0.7"
              :options="temperatureOptions(planning)"
              :accessible-label="labels('temperature')"
              :disabled="!runtimeAvailable"
              variant="compact"
              @update:model-value="
                updateTemperature('planning', planning, $event)
              "
            />
          </div>
        </template>
      </div>
      <div class="dual-model-slot">
        <div class="slot-heading">
          <strong>{{ t("draftingModel") }}</strong>
          <span>{{ t("draftingMemberCount", { count: draftingCount }) }}</span>
        </div>
        <PopupSelect
          :model-value="drafting.modelId"
          :options="modelOptions"
          :accessible-label="t('draftingModel')"
          :disabled="!runtimeAvailable"
          variant="compact"
          @update:model-value="selectModel('drafting', drafting, $event)"
        />
        <template v-if="drafting.modelId">
          <PopupSelect
            :model-value="presetIds.drafting"
            :options="presetOptions('drafting')"
            :accessible-label="presetText.presetLabel"
            :disabled="!runtimeAvailable"
            variant="compact"
            @update:model-value="
              selectPreset('drafting', drafting, String($event))
            "
          />
          <p class="preset-hint">{{ presetHint("drafting", drafting) }}</p>
          <p
            v-if="isLightweightDraftingModel(modelFor(drafting.modelId))"
            class="model-caution"
          >
            {{ presetText.lightweightDraftingWarning }}
          </p>
          <div v-if="presetIds.drafting === 'custom'" class="slot-parameters">
            <PopupSelect
              :model-value="drafting.thinkingLevel"
              :options="thinkingOptions(drafting)"
              :accessible-label="t('thinkingDepth')"
              :disabled="!runtimeAvailable"
              variant="compact"
              @update:model-value="updateThinking('drafting', drafting, $event)"
            />
            <PopupSelect
              v-if="
                drafting.thinkingLevel === 'off' &&
                temperatureOptions(drafting).length
              "
              :model-value="drafting.temperature ?? 0.7"
              :options="temperatureOptions(drafting)"
              :accessible-label="labels('temperature')"
              :disabled="!runtimeAvailable"
              variant="compact"
              @update:model-value="
                updateTemperature('drafting', drafting, $event)
              "
            />
          </div>
        </template>
      </div>
    </div>
    <div class="dual-model-actions">
      <button
        class="apply-button"
        type="button"
        :disabled="!canApply"
        @click="applyRoleSplit"
      >
        {{ t("applyRoleSplit") }}
      </button>
      <button
        class="reset-button"
        type="button"
        :disabled="!canReset"
        @click="
          emit(
            'applyBatch',
            members.map((member) => ({
              teamId,
              parentAgentId: member.parentAgentId,
              memberId: member.id,
              modelId: null
            }))
          )
        "
      >
        {{ t("resetMemberModels") }}
      </button>
      <button class="guide-button" type="button" @click="emit('openGuide')">
        {{ t("openBeginnerGuide") }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.dual-model-bar {
  padding: 14px 16px;
  border: 1px solid var(--theme-line);
  border-radius: 8px;
  background: var(--surface-raised);
}
.dual-model-heading h3 {
  margin: 0;
  font-size: 1rem;
}
.dual-model-heading p {
  margin: 4px 0 12px;
  color: var(--text-secondary);
  font-size: 0.857143rem;
  line-height: 1.5;
}
.dual-model-slots {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.dual-model-slot {
  display: grid;
  align-content: start;
  gap: 8px;
  min-width: 0;
}
.slot-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 8px;
  font-size: 0.857143rem;
}
.slot-heading span {
  color: var(--text-tertiary);
  font-size: 0.785714rem;
}
.slot-parameters {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.preset-hint {
  margin: -4px 0 0;
  color: var(--text-tertiary);
  font-size: 0.78rem;
  line-height: 1.4;
}
.model-caution {
  margin: 0;
  padding: 8px 9px;
  border-left: 2px solid var(--theme-line);
  border-radius: 3px;
  background: var(--surface-muted);
  color: var(--text-secondary);
  font-size: 0.82rem;
  line-height: 1.45;
}
.dual-model-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}
.apply-button,
.reset-button {
  min-height: 34px;
  padding: 6px 11px;
  border-radius: 6px;
  font: inherit;
  font-size: 0.857143rem;
  cursor: pointer;
}
.apply-button {
  border: 1px solid var(--text-primary);
  background: var(--text-primary);
  color: var(--surface-main);
}
.reset-button {
  border: 1px solid transparent;
  background: transparent;
  color: var(--text-secondary);
}
.apply-button:disabled,
.reset-button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.reset-button:not(:disabled):hover {
  background: var(--surface-hover);
  color: var(--text-primary);
}
.guide-button {
  margin-left: auto;
  padding: 6px 4px;
  border: 0;
  background: transparent;
  color: var(--text-secondary);
  font: inherit;
  font-size: 0.82rem;
  cursor: pointer;
}
.guide-button:hover {
  color: var(--accent);
}
@media (max-width: 600px) {
  .dual-model-slots {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

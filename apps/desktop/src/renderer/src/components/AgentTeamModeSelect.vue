<script setup lang="ts">
import { createScopedTranslator } from "../i18n";
import { computed, watch } from "vue";
import type {
  AgentTeamRunMode,
  AgentTeamWorkspaceType,
  LongAgentId,
  WorkspaceAgentId
} from "@maomaoxiezuo/contracts";
import {
  activeAgentTeams,
  agentTeamMemberParentId
} from "@maomaoxiezuo/contracts/renderer";
import { useSettingsStore } from "../stores/settingsStore";
import { resolveAgentTeamModeAvailability } from "../utils/agentTeamModeAvailability";
import AppIcon from "./AppIcon.vue";
import PopupSelect, { type PopupSelectOption } from "./PopupSelect.vue";

const t = createScopedTranslator("components.agentTeamModeSelect");

const props = defineProps<{
  modelValue: AgentTeamRunMode;
  workspaceType: AgentTeamWorkspaceType;
  parentAgentId: WorkspaceAgentId | LongAgentId;
  bookId?: string | undefined;
}>();

const emit = defineEmits<{
  "update:modelValue": [mode: AgentTeamRunMode];
  openGuide: [];
}>();

const settingsStore = useSettingsStore();
const availability = computed(() =>
  resolveAgentTeamModeAvailability({
    catalog: settingsStore.agentTeamCatalog,
    workspaceType: props.workspaceType,
    parentAgentId: props.parentAgentId,
    bookId: props.bookId,
    loaded: settingsStore.agentTeamLoaded,
    loading: settingsStore.agentTeamLoading,
    loadError: settingsStore.agentTeamLoadError
  })
);
const options = computed<PopupSelectOption[]>(() => [
  {
    value: "normal",
    label: t("standardMode"),
    description: t("useTheCurrentPrimaryAgentWithAccessToEnabled")
  },
  {
    value: "team",
    label: t("teamMode"),
    description: availability.value.description,
    disabled: !availability.value.available,
    ...(availability.value.available
      ? {}
      : { title: availability.value.description })
  }
]);
const routingOverrideCount = computed(() => {
  if (props.modelValue !== "team" || !settingsStore.agentTeamCatalog) return 0;
  const catalog = settingsStore.agentTeamCatalog;
  const active = activeAgentTeams(catalog, props.workspaceType, props.bookId);
  return active.teams.reduce((count, team) => {
    const parentAgentId = agentTeamMemberParentId(team, props.parentAgentId);
    const memberIds = new Set(
      team.settings.teams
        .find((group) => group.parentAgentId === parentAgentId)
        ?.subagents.filter((member) => member.enabled)
        .map((member) => member.id) ?? []
    );
    return (
      count +
      (catalog.memberModelBindings ?? []).filter(
        (binding) =>
          binding.teamId === team.id &&
          binding.parentAgentId === parentAgentId &&
          memberIds.has(binding.memberId)
      ).length
    );
  }, 0);
});

watch(
  () =>
    [
      props.modelValue,
      settingsStore.agentTeamLoaded && !settingsStore.agentTeamLoading,
      availability.value.available
    ] as const,
  ([mode, settled, available]) => {
    if (mode === "team" && settled && !available) {
      emit("update:modelValue", "normal");
    }
  },
  { immediate: true }
);

function updateMode(value: string | number): void {
  if (value === "normal" || value === "team") {
    emit("update:modelValue", value);
  }
}
</script>

<template>
  <div class="agent-team-mode-control">
    <PopupSelect
      :model-value="modelValue"
      :options="options"
      :accessible-label="t('selectAgentMode')"
      variant="compact"
      align="end"
      :menu-min-width="300"
      wrap-descriptions
      @update:model-value="updateMode"
    >
      <template #prefix>
        <AppIcon :name="modelValue === 'team' ? 'brain' : 'user'" :size="14" />
      </template>
    </PopupSelect>
    <div v-if="modelValue === 'team'" class="team-routing-hint">
      <span>{{
        routingOverrideCount
          ? t("teamRoutingOverrides", { count: routingOverrideCount })
          : t("teamRoutingInherited")
      }}</span>
      <button type="button" @click="emit('openGuide')">
        {{ t("openDualModelGuide") }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.agent-team-mode-control {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
  min-width: 0;
}
.team-routing-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-tertiary);
  font-size: 0.75rem;
}
.team-routing-hint button {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--accent);
  font: inherit;
  cursor: pointer;
}
</style>

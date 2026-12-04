<script setup lang="ts">
import { createScopedTranslator } from "../i18n";
import {
  type AgentTeamCatalogView,
  type AgentTeamMemberModelInput,
  classifyAgentTeamMemberRole,
  type AgentTeamProfileSaveInput,
  type AgentTeamProfileSetEnabledInput,
  type AgentTeamWorkspaceType,
  type ModelConfig,
  type ThinkingLevel,
  type SkillLibrary,
  type SubagentAuthoringDraft,
  type SubagentAuthoringRuntimeContext
} from "@maomaoxiezuo/contracts";
import { computed, ref, watch } from "vue";
import AgentTeamCatalogList from "./AgentTeamCatalogList.vue";
import AgentTeamSwitch from "./AgentTeamSwitch.vue";
import AgentTeamMemberModelSelect from "./AgentTeamMemberModelSelect.vue";
import AgentTeamDualModelBar from "./AgentTeamDualModelBar.vue";
import AppIcon from "./AppIcon.vue";

const t = createScopedTranslator("components.agentTeamCatalogFeature");

const props = defineProps<{
  catalog: AgentTeamCatalogView | null;
  navigationEpoch: number;
  models: readonly ModelConfig[];
  skills?: readonly SkillLibrary[];
  preferredModelId?: string | null;
  loading: boolean;
  saving: boolean;
  installing?: boolean;
  loadError?: string | null;
  runtimeAvailable: boolean;
  authoringGenerating?: boolean;
  authoringDraft?: SubagentAuthoringDraft | null;
  authoringStatusText?: string | null;
  authoringError?: string | null;
}>();

const emit = defineEmits<{
  retry: [];
  create: [input: { name: string; workspaceType: AgentTeamWorkspaceType }];
  rename: [input: { teamId: string; name: string }];
  delete: [input: { teamId: string }];
  download: [input: { teamId: string }];
  install: [];
  setEnabled: [input: AgentTeamProfileSetEnabledInput];
  setMemberModel: [input: AgentTeamMemberModelInput];
  setMemberModels: [inputs: AgentTeamMemberModelInput[]];
  openGuide: [];
  save: [input: AgentTeamProfileSaveInput];
  authoringGenerate: [
    payload: { context: SubagentAuthoringRuntimeContext; modelId: string }
  ];
  authoringStop: [];
  authoringReset: [];
}>();

const selectedTeamId = ref<string | null>(null);
const selectedWorkspaceType = ref<AgentTeamWorkspaceType | null>(null);
const selectedTeam = computed(
  () =>
    props.catalog?.teams.find((team) => team.id === selectedTeamId.value) ??
    null
);
const selectedTeamEnabled = computed(() =>
  selectedTeam.value
    ? props.catalog?.enabledTeamIds[
        selectedWorkspaceType.value ?? selectedTeam.value.workspaceType
      ] === selectedTeam.value.id
    : false
);
const members = computed(
  () =>
    selectedTeam.value?.settings.teams.flatMap((group) =>
      group.subagents.map((member) => ({
        ...member,
        parentAgentId: group.parentAgentId,
        modelId:
          props.catalog?.memberModelBindings?.find(
            (binding) =>
              binding.teamId === selectedTeam.value?.id &&
              binding.parentAgentId === group.parentAgentId &&
              binding.memberId === member.id
          )?.modelId ?? null,
        thinkingLevel: props.catalog?.memberModelBindings?.find(
          (binding) =>
            binding.teamId === selectedTeam.value?.id &&
            binding.parentAgentId === group.parentAgentId &&
            binding.memberId === member.id
        )?.thinkingLevel,
        temperature: props.catalog?.memberModelBindings?.find(
          (binding) =>
            binding.teamId === selectedTeam.value?.id &&
            binding.parentAgentId === group.parentAgentId &&
            binding.memberId === member.id
        )?.temperature,
        role: classifyAgentTeamMemberRole(member)
      }))
    ) ?? []
);
const boundMemberCount = computed(
  () =>
    props.catalog?.memberModelBindings?.filter(
      (binding) => binding.teamId === selectedTeam.value?.id
    ).length ?? 0
);
watch(
  () => props.navigationEpoch,
  () => {
    selectedTeamId.value = null;
  }
);
</script>

<template>
  <div v-if="selectedTeam" class="team-page team-detail">
    <button type="button" class="back-button" @click="selectedTeamId = null">
      <AppIcon name="arrow-left" :size="15" /><span>{{
        t("backToTeams")
      }}</span>
    </button>
    <header class="detail-header">
      <h2>{{ selectedTeam.name }}</h2>
      <span v-if="selectedWorkspaceType" class="type-badge">{{
        t(
          selectedWorkspaceType === "long"
            ? "novel"
            : selectedWorkspaceType === "script"
              ? "screenplay"
              : "shortStory"
        )
      }}</span>
      <AgentTeamSwitch
        :model-value="selectedTeamEnabled"
        :disabled="saving || !runtimeAvailable"
        :label="
          t('teamToggleLabel', {
            action: selectedTeamEnabled ? t('disable') : t('enable'),
            name: selectedTeam.name
          })
        "
        @update:model-value="
          emit('setEnabled', {
            teamId: selectedTeam.id,
            enabled: $event,
            workspaceType: selectedWorkspaceType ?? selectedTeam.workspaceType
          })
        "
      />
    </header>
    <p>{{ t("cloudManaged") }}</p>
    <p>{{ t("memberModelHint") }}</p>
    <AgentTeamDualModelBar
      :team-id="selectedTeam.id"
      :members="
        members.map(
          ({
            id,
            name,
            parentAgentId,
            role,
            modelId,
            thinkingLevel,
            temperature
          }) => ({
            id,
            name,
            parentAgentId,
            role,
            modelId,
            ...(thinkingLevel
              ? { thinkingLevel: thinkingLevel as ThinkingLevel }
              : {}),
            ...(temperature !== undefined ? { temperature } : {})
          })
        )
      "
      :models="models"
      :bound-count="boundMemberCount"
      :runtime-available="runtimeAvailable"
      @apply-batch="emit('setMemberModels', $event)"
      @open-guide="emit('openGuide')"
    />
    <article
      v-for="member in members"
      :key="`${member.parentAgentId}:${member.id}`"
      class="cloud-member"
    >
      <h3>
        {{ member.name }} ·
        {{ member.enabled ? t("enabled") : t("notEnabled") }}
      </h3>
      <p>{{ member.description }}</p>
      <AgentTeamMemberModelSelect
        :member-name="member.name"
        :role="member.role"
        :model-id="member.modelId"
        :thinking-level="member.thinkingLevel"
        :temperature="member.temperature"
        :models="models"
        :disabled="!runtimeAvailable"
        @select="
          emit('setMemberModel', {
            teamId: selectedTeam.id,
            parentAgentId: member.parentAgentId,
            memberId: member.id,
            ...$event
          })
        "
      />
    </article>
  </div>
  <div v-else class="team-page">
    <AgentTeamCatalogList
      :catalog="catalog"
      :loading="loading"
      :saving="saving"
      :load-error="loadError"
      :runtime-available="runtimeAvailable"
      @retry="emit('retry')"
      @select="
        (teamId, workspaceType) => {
          selectedTeamId = teamId;
          selectedWorkspaceType = workspaceType;
        }
      "
      @set-enabled="emit('setEnabled', $event)"
    />
  </div>
</template>
<style scoped src="./AgentTeamCatalogFeature.css"></style>
<style scoped>
.cloud-member {
  padding: 12px 16px;
  border-bottom: 1px solid var(--theme-line);
}
.cloud-member h3 {
  font-size: 1rem;
  margin: 0 0 6px;
}
.cloud-member p {
  font-size: 0.928571rem;
  white-space: pre-wrap;
  line-height: 1.6;
  margin: 0;
}
</style>

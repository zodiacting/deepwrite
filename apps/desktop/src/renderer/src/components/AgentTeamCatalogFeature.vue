<script setup lang="ts">
import { createScopedTranslator } from "../i18n";
import {
  type AgentTeamCatalogView,
  type AgentTeamProfileSaveInput,
  type AgentTeamWorkspaceType,
  type ModelConfig,
  type SkillLibrary,
  type SubagentAuthoringDraft,
  type SubagentAuthoringRuntimeContext
} from "@maomaoxiezuo/contracts";
import { computed, ref, watch } from "vue";
import AgentTeamCatalogList from "./AgentTeamCatalogList.vue";
import AgentTeamSwitch from "./AgentTeamSwitch.vue";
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
  setEnabled: [input: { teamId: string; enabled: boolean }];
  save: [input: AgentTeamProfileSaveInput];
  authoringGenerate: [
    payload: { context: SubagentAuthoringRuntimeContext; modelId: string }
  ];
  authoringStop: [];
  authoringReset: [];
}>();

const selectedTeamId = ref<string | null>(null);
const selectedTeam = computed(
  () =>
    props.catalog?.teams.find((team) => team.id === selectedTeamId.value) ??
    null
);
const selectedTeamEnabled = computed(() =>
  selectedTeam.value
    ? props.catalog?.enabledTeamIds[selectedTeam.value.workspaceType] ===
      selectedTeam.value.id
    : false
);
const members = computed(
  () =>
    selectedTeam.value?.settings.teams.flatMap((group) => group.subagents) ?? []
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
          emit('setEnabled', { teamId: selectedTeam.id, enabled: $event })
        "
      />
    </header>
    <p>{{ t("cloudManaged") }}</p>
    <article v-for="member in members" :key="member.id" class="cloud-member">
      <h3>
        {{ member.name }} ·
        {{ member.enabled ? t("enabled") : t("notEnabled") }}
      </h3>
      <p>{{ member.description }}</p>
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
      @select="selectedTeamId = $event"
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
  font-size: 14px;
  margin: 0 0 6px;
}
.cloud-member p {
  font-size: 13px;
  white-space: pre-wrap;
  line-height: 1.6;
  margin: 0;
}
</style>

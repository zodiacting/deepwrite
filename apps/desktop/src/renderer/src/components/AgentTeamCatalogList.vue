<script setup lang="ts">
import type {
  AgentTeamCatalogView,
  AgentTeamProfileView,
  AgentTeamProfileSetEnabledInput,
  AgentTeamWorkspaceType
} from "@maomaoxiezuo/contracts/renderer";
import {
  agentTeamBoundBookCount,
  agentTeamSupportsBook
} from "@maomaoxiezuo/contracts/renderer";
import { computed, ref } from "vue";
import { createScopedTranslator } from "../i18n";
import AgentTeamBindingGuide from "./AgentTeamBindingGuide.vue";
import AgentTeamSwitch from "./AgentTeamSwitch.vue";

const t = createScopedTranslator("components.agentTeamCatalogList");

const props = defineProps<{
  catalog: AgentTeamCatalogView | null;
  loading: boolean;
  saving: boolean;
  installing?: boolean;
  loadError?: string | null | undefined;
  runtimeAvailable: boolean;
}>();

const emit = defineEmits<{
  retry: [];
  select: [teamId: string, workspaceType: AgentTeamWorkspaceType];
  setEnabled: [input: AgentTeamProfileSetEnabledInput];
}>();

const WORKSPACE_TYPES = ["short", "script", "long"] as const;
type TypeFilter = AgentTeamWorkspaceType | "all";

const typeFilter = ref<TypeFilter>("all");
const busy = computed(() => props.saving || !props.runtimeAvailable);
const teams = computed(() => props.catalog?.teams ?? []);
const visibleTeams = computed(() => {
  const type = typeFilter.value;
  return type === "all"
    ? teams.value
    : teams.value.filter((team) => agentTeamSupportsBook(team, type));
});
const filters = computed<{ value: TypeFilter; label: string }[]>(() => [
  { value: "all", label: t("all") },
  ...WORKSPACE_TYPES.map((value) => ({
    value,
    label: workspaceTypeLabel(value)
  }))
]);
const activeSlots = computed(() =>
  WORKSPACE_TYPES.map((type) => ({
    type,
    team: teams.value.find(
      (team) =>
        team.id === props.catalog?.enabledTeamIds[type] &&
        agentTeamSupportsBook(team, type)
    )
  }))
);

function workspaceTypeLabel(type: AgentTeamWorkspaceType): string {
  return type === "short"
    ? t("shortStory")
    : type === "script"
      ? t("screenplay")
      : t("novel");
}

function isEnabled(team: AgentTeamProfileView): boolean {
  return props.catalog?.enabledTeamIds[targetWorkspaceType(team)] === team.id;
}

function targetWorkspaceType(
  team: AgentTeamProfileView
): AgentTeamWorkspaceType {
  return typeFilter.value === "all" ? team.workspaceType : typeFilter.value;
}

function boundBookCount(team: AgentTeamProfileView): number {
  return agentTeamBoundBookCount(props.catalog?.bookBindings, team.id);
}

function subagentCount(team: AgentTeamProfileView): number {
  return team.settings.teams.reduce(
    (total, item) => total + item.subagents.length,
    0
  );
}
</script>

<template>
  <section class="team-catalog" aria-labelledby="team-catalog-title">
    <header class="catalog-header">
      <div>
        <h2 id="team-catalog-title">{{ t("agentTeams") }}</h2>
      </div>
      <button
        type="button"
        class="secondary-button"
        :disabled="loading"
        @click="emit('retry')"
      >
        {{ t("reload") }}
      </button>
    </header>

    <p>{{ t("cloudManaged") }}</p>
    <div v-if="loading" class="catalog-state" aria-live="polite">
      {{ t("loadingAgentTeams") }}
    </div>
    <div v-else-if="loadError && !catalog" class="catalog-state" role="alert">
      <strong>{{ t("agentTeamsHaveNotLoaded") }}</strong>
      <p>{{ loadError }}</p>
      <button type="button" class="secondary-button" @click="emit('retry')">
        {{ t("reload") }}
      </button>
    </div>

    <template v-else>
      <section class="active-strip" :aria-label="t('currentlyActive')">
        <h3>{{ t("currentlyActive") }}</h3>
        <div class="active-slots">
          <template v-for="slot in activeSlots" :key="slot.type">
            <button
              v-if="slot.team"
              type="button"
              class="active-slot"
              @click="emit('select', slot.team.id, slot.type)"
            >
              <span class="type-badge">{{
                workspaceTypeLabel(slot.type)
              }}</span>
              <strong>{{ slot.team.name }}</strong>
            </button>
            <div v-else class="active-slot is-empty">
              <span class="type-badge">{{
                workspaceTypeLabel(slot.type)
              }}</span>
              <strong>{{ t("notEnabled") }}</strong>
            </div>
          </template>
        </div>
      </section>

      <AgentTeamBindingGuide />

      <section class="team-section" aria-labelledby="creative-teams-title">
        <header class="section-header">
          <h3 id="creative-teams-title">
            {{ t("writingTeams") }}
            <span class="section-count">{{ visibleTeams.length }}</span>
          </h3>
          <div class="type-filter" role="group" :aria-label="t('writingType')">
            <button
              v-for="filter in filters"
              :key="filter.value"
              type="button"
              :class="{ 'is-selected': typeFilter === filter.value }"
              :aria-pressed="typeFilter === filter.value"
              @click="typeFilter = filter.value"
            >
              {{ filter.label }}
            </button>
          </div>
        </header>

        <p v-if="typeFilter === 'long'" class="catalog-state">
          {{ t("novelTeamsHint") }}
        </p>

        <div v-if="!visibleTeams.length" class="catalog-state">
          <strong>{{ t("noTeamsYet") }}</strong>
          <p>{{ t("cloudEmpty") }}</p>
        </div>
        <div v-else class="team-grid">
          <article
            v-for="team in visibleTeams"
            :key="team.id"
            class="team-card"
            :class="{ 'is-active': isEnabled(team) }"
          >
            <button
              type="button"
              class="team-card-main"
              @click="emit('select', team.id, targetWorkspaceType(team))"
            >
              <span class="team-title-row">
                <strong>{{ team.name }}</strong>
                <span class="type-badge">{{
                  workspaceTypeLabel(team.workspaceType)
                }}</span>
              </span>
              <span class="team-meta">
                <span>{{
                  t("subagentsMessage", { arg0: subagentCount(team) })
                }}</span>
                <span>{{
                  team.settings.parallelSubagents
                    ? t("parallelOn")
                    : t("parallelOff")
                }}</span>
                <span v-if="boundBookCount(team)">{{
                  t("boundToBooks", { arg0: boundBookCount(team) })
                }}</span>
              </span>
            </button>
            <footer class="team-card-footer">
              <label class="enable-row" :class="{ 'is-on': isEnabled(team) }">
                <AgentTeamSwitch
                  :model-value="isEnabled(team)"
                  :disabled="busy"
                  :label="
                    t('teamToggleForType', {
                      action: isEnabled(team) ? t('disable') : t('enable'),
                      name: team.name,
                      type: workspaceTypeLabel(targetWorkspaceType(team))
                    })
                  "
                  :title="
                    isEnabled(team)
                      ? t('disableTeam')
                      : t('enableThisValueTeam', {
                          arg0: workspaceTypeLabel(targetWorkspaceType(team))
                        })
                  "
                  @update:model-value="
                    emit('setEnabled', {
                      teamId: team.id,
                      enabled: $event,
                      workspaceType: targetWorkspaceType(team)
                    })
                  "
                />
                {{ isEnabled(team) ? t("enabled") : t("notEnabled") }}
              </label>
            </footer>
          </article>
        </div>
      </section>
    </template>
  </section>
</template>

<style scoped src="./AgentTeamCatalogList.css"></style>

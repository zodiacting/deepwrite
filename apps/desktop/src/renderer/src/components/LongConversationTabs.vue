<script setup lang="ts">
import type { LongConversationRole } from "@maomaoxiezuo/contracts";
import { createScopedTranslator } from "../i18n";
import AppIcon from "./AppIcon.vue";

defineProps<{
  role: LongConversationRole;
  disabled?: boolean;
  screenplay?: boolean;
}>();
const emit = defineEmits<{ select: [role: "planning" | "drafting"] }>();
const t = createScopedTranslator("components.agentConversation");
const areas = [
  { id: "planning", icon: "outline" },
  { id: "drafting", icon: "edit" }
] as const;
</script>

<template>
  <nav class="long-conversation-tabs" :aria-label="t('conversationAreas')">
    <span class="mode-label">{{ t("conversationModeLabel") }}</span>
    <div class="mode-switch" role="group" :aria-label="t('conversationAreas')">
      <button
        v-for="area in areas"
        :key="area.id"
        type="button"
        class="mode-option"
        :class="{ 'is-active': role === area.id }"
        :aria-pressed="role === area.id"
        :disabled="disabled"
        @click="!disabled && emit('select', area.id)"
      >
        <span class="mode-icon"><AppIcon :name="area.icon" :size="17" /></span>
        <span class="mode-copy">
          <strong>{{
            t(area.id === "planning" ? "planningArea" : "draftingArea")
          }}</strong>
          <small>{{
            t(
              area.id === "planning"
                ? screenplay
                  ? "scriptPlanningHint"
                  : "planningAreaHint"
                : screenplay
                  ? "scriptDraftingHint"
                  : "draftingAreaHint"
            )
          }}</small>
        </span>
        <span
          v-if="role === area.id"
          class="active-indicator"
          aria-hidden="true"
        />
      </button>
    </div>
  </nav>
</template>

<style scoped>
.long-conversation-tabs {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  container-type: inline-size;
  padding: 8px 16px;
  border-bottom: 1px solid var(--theme-line-soft);
  background: var(--surface-main);
}
.mode-label {
  flex: 0 0 auto;
  color: var(--text-tertiary);
  font-size: 0.76rem;
  font-weight: 650;
}
.mode-switch {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  width: min(100%, 560px);
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--theme-line-soft);
  border-radius: 8px;
  background: var(--surface-muted);
}
.mode-option {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  min-height: 40px;
  padding: 4px 10px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--text-secondary);
  text-align: left;
  font: inherit;
  cursor: pointer;
  transition:
    background-color 140ms ease,
    border-color 140ms ease,
    color 140ms ease,
    box-shadow 140ms ease;
}
.mode-option:hover:not(:disabled) {
  background: var(--surface-hover);
  color: var(--text-primary);
}
.mode-option.is-active {
  border-color: var(--theme-line-soft);
  background: var(--surface-raised);
  color: var(--text-primary);
  box-shadow: 0 1px 3px color-mix(in srgb, var(--text-primary) 8%, transparent);
}
.mode-icon {
  display: grid;
  flex: 0 0 30px;
  width: 30px;
  height: 30px;
  place-items: center;
  border-radius: 5px;
  background: var(--surface-muted);
  color: var(--text-secondary);
}
.mode-option.is-active .mode-icon {
  background: var(--accent-soft);
  color: var(--accent);
}
.mode-copy {
  display: grid;
  min-width: 0;
  gap: 2px;
}
.mode-copy strong {
  overflow: hidden;
  color: inherit;
  font-size: 0.88rem;
  font-weight: 650;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mode-copy small {
  overflow: hidden;
  color: var(--text-tertiary);
  font-size: 0.72rem;
  line-height: 1.25;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.active-indicator {
  width: 6px;
  height: 6px;
  flex: 0 0 6px;
  margin-left: auto;
  border-radius: 50%;
  background: var(--accent);
  box-shadow: 0 0 0 3px var(--accent-soft);
}
.mode-option:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}
.mode-option:disabled {
  cursor: wait;
  opacity: 0.65;
}
@container (max-width: 38rem) {
  .mode-label {
    display: none;
  }
  .mode-switch {
    width: 100%;
  }
  .mode-option {
    min-height: 36px;
    padding-inline: 6px;
    gap: 6px;
  }
}
@container (max-width:28rem) {
  .mode-copy small,
  .active-indicator {
    display: none;
  }
  .mode-option {
    justify-content: center;
  }
  .mode-icon {
    background: none;
    width: 20px;
    flex-basis: 20px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .mode-option {
    transition: none;
  }
}
</style>

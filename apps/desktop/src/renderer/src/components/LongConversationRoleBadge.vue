<script setup lang="ts">
import type { LongConversationRole } from "@maomaoxiezuo/contracts";
import { createScopedTranslator } from "../i18n";
defineProps<{ role: LongConversationRole }>();
const t = createScopedTranslator("components.agentConversation");
</script>
<template>
  <span class="long-conversation-role">{{ t(role) }}</span>
</template>
<style scoped>
.long-conversation-role {
  display: inline-flex;
  align-items: center;
  padding: 2px 6px;
  border: 1px solid var(--theme-line-soft);
  border-radius: 5px;
  color: var(--text-secondary);
  background: var(--surface-muted);
  font-size: 11px;
  white-space: nowrap;
}
</style>

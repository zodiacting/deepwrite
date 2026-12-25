<script setup lang="ts">
import { computed } from "vue";
import {
  LongConversationRoleSchema,
  type LongConversationRole
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import AppIcon from "./AppIcon.vue";
import PopupSelect from "./PopupSelect.vue";
const emit = defineEmits<{ create: [role: LongConversationRole] }>();
const t = createScopedTranslator("components.agentConversation");
const options = computed(() =>
  ["planning", "drafting", "review"].map((value) => ({
    value,
    label: t(value as "planning" | "drafting" | "review")
  }))
);
function create(value: unknown) {
  const parsed = LongConversationRoleSchema.safeParse(value);
  if (parsed.success && parsed.data !== "auto") emit("create", parsed.data);
}
</script>
<template>
  <PopupSelect
    :model-value="''"
    :options="options"
    :accessible-label="t('newConversation')"
    :placeholder="t('newConversation')"
    variant="menu"
    size="small"
    align="end"
    :title="t('newConversation')"
    @change="create"
  >
    <template #prefix><AppIcon name="plus" :size="16" /></template>
  </PopupSelect>
</template>

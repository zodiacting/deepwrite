<script setup lang="ts">
import { createScopedTranslator } from "../i18n";

// Legacy component name retained for saved callers; team editing is retired.
const t = createScopedTranslator("components.longAgentTeamSettingsPanel");
</script>

<template>
  <section>{{ t("singleAgentNotice") }}</section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import type { FanqieTaskSnapshot } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";

const props = defineProps<{
  task: FanqieTaskSnapshot;
  progressPercent: number;
  loggedIn: boolean;
}>();
const emit = defineEmits<{
  cancel: [];
  openFolder: [bookId: string];
  login: [];
  retry: [];
}>();

const t = createScopedTranslator("extras.fanqieDownload");

const statusLabel = computed(() => {
  switch (props.task.status) {
    case "running":
      return t("taskRunning");
    case "completed":
      return t("taskCompleted");
    case "login-required":
      return t("taskLoginRequired");
    case "cancelled":
      return t("taskCancelled");
    default:
      return t("taskFailed");
  }
});
</script>

<template>
  <section class="fanqie-card fanqie-task" :data-status="task.status">
    <div class="fanqie-task-head">
      <div>
        <h2>{{ task.title }}</h2>
        <p class="fanqie-meta">
          {{ statusLabel }} ·
          {{ t("taskProgress", { done: task.completed, total: task.total }) }}
          <span v-if="task.failed > 0">
            · {{ t("taskFailedCount", { count: task.failed }) }}
          </span>
        </p>
      </div>
      <div class="fanqie-task-actions">
        <button
          v-if="task.status === 'running'"
          class="fanqie-secondary"
          type="button"
          @click="emit('cancel')"
        >
          {{ t("cancel") }}
        </button>
        <button
          v-if="task.status === 'login-required' && !loggedIn"
          class="fanqie-primary"
          type="button"
          @click="emit('login')"
        >
          {{ t("login") }}
        </button>
        <button
          v-if="task.status === 'login-required' && loggedIn"
          class="fanqie-primary"
          type="button"
          @click="emit('retry')"
        >
          {{ t("continueDownload") }}
        </button>
        <button
          v-if="task.status !== 'running'"
          class="fanqie-secondary"
          type="button"
          @click="emit('openFolder', task.bookId)"
        >
          {{ t("openFolder") }}
        </button>
      </div>
    </div>
    <div
      class="fanqie-progress"
      role="progressbar"
      :aria-valuenow="progressPercent"
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <span :style="{ width: `${progressPercent}%` }" />
    </div>
    <p v-if="task.currentTitle" class="fanqie-muted">{{ task.currentTitle }}</p>
    <p v-if="task.message" class="fanqie-task-message">{{ task.message }}</p>
  </section>
</template>

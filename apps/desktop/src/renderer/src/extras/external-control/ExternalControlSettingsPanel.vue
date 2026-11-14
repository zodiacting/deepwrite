<script setup lang="ts">
import type { ExternalControlOverview } from "@maomaoxiezuo/contracts/renderer";
import { computed, onMounted, ref } from "vue";
import { createScopedTranslator, locale } from "../../i18n";
import { getErrorPayload } from "../../i18n/errors";
import { uiMessage } from "../../ui-feedback";

const t = createScopedTranslator("extras.externalControl");
const props = defineProps<{ externalControlEnabled: boolean }>();
const emit = defineEmits<{
  updateExternalControlEnabled: [enabled: boolean];
}>();
const overview = ref<ExternalControlOverview | null>(null);
const pendingKey = ref<string | null>(null);
const selectedConfigId = ref("codex");
const selectedConfig = computed(() =>
  overview.value?.configs.find(({ id }) => id === selectedConfigId.value)
);

function toggle(event: Event): void {
  const input = event.target as HTMLInputElement;
  emit("updateExternalControlEnabled", input.checked);
  input.checked = props.externalControlEnabled;
}

function api() {
  const api = window.maomaoxiezuo?.externalControl;
  if (!api) throw new Error(t("loadFailed"));
  return api;
}

async function run(
  key: string,
  action: () => Promise<ExternalControlOverview>
): Promise<void> {
  if (pendingKey.value) return;
  pendingKey.value = key;
  try {
    overview.value = await action();
  } catch (cause: unknown) {
    uiMessage.error(getErrorPayload(cause)?.message ?? t("loadFailed"));
  } finally {
    pendingKey.value = null;
  }
}

async function copy(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    uiMessage.success(t("copied"));
  } catch {
    uiMessage.error(t("copyFailed"));
  }
}

function formatTime(value: string): string {
  const time = new Date(value);
  return Number.isNaN(time.getTime())
    ? value
    : time.toLocaleString(locale.value);
}

onMounted(() => void run("load", () => api().overview()));
</script>

<template>
  <section class="settings-group external-control-panel">
    <p class="external-control-intro">{{ t("intro") }}</p>
    <div class="settings-card">
      <label class="settings-item">
        <span class="settings-item-text"
          ><strong>{{ t("title") }}</strong
          ><small>{{ t("description") }}</small></span
        >
        <span class="settings-toggle"
          ><input
            type="checkbox"
            :checked="externalControlEnabled"
            :aria-label="t('title')"
            @change="toggle"
        /></span>
      </label>
    </div>
    <template v-if="overview">
      <h2 class="settings-group-title">{{ t("connectTitle") }}</h2>
      <div class="settings-card">
        <div class="settings-item external-control-config">
          <div class="external-control-tabs" role="tablist">
            <button
              v-for="config in overview.configs"
              :key="config.id"
              class="external-control-tab"
              :class="{ 'is-active': config.id === selectedConfigId }"
              type="button"
              role="tab"
              :aria-selected="config.id === selectedConfigId"
              @click="selectedConfigId = config.id"
            >
              {{ config.label }}
            </button>
          </div>
          <template v-if="selectedConfig">
            <div class="external-control-row">
              <small class="external-control-hint">{{
                selectedConfig.kind === "command"
                  ? t("commandHint")
                  : selectedConfig.file
                    ? t("fileHint", { file: selectedConfig.file })
                    : t("jsonHint")
              }}</small
              ><button
                class="external-control-button"
                type="button"
                @click="copy(selectedConfig.text)"
              >
                {{ t("copy") }}
              </button>
            </div>
            <pre class="external-control-code">{{ selectedConfig.text }}</pre>
          </template>
        </div>
      </div>
      <div class="external-control-heading">
        <h2 class="settings-group-title">{{ t("clientsTitle") }}</h2>
        <button
          class="external-control-button"
          type="button"
          :disabled="pendingKey === 'refresh'"
          @click="run('refresh', () => api().overview())"
        >
          {{ t("refresh") }}
        </button>
      </div>
      <div class="settings-card">
        <p v-if="!overview.clients.length" class="external-control-empty">
          {{ t("clientsEmpty") }}
        </p>
        <div
          v-for="client in overview.clients"
          :key="client.name"
          class="settings-item external-control-row"
        >
          <span class="settings-item-text"
            ><strong>{{ client.name }}</strong
            ><small>{{
              t("approvedAt", { time: formatTime(client.approvedAt) })
            }}</small></span
          >
          <button
            class="external-control-button"
            type="button"
            :disabled="pendingKey === `client:${client.name}`"
            @click="
              run(`client:${client.name}`, () =>
                api().revokeClient(client.name)
              )
            "
          >
            {{ t("revoke") }}
          </button>
        </div>
      </div>
      <h2 class="settings-group-title">{{ t("activityTitle") }}</h2>
      <div class="settings-card">
        <p v-if="!overview.activity.length" class="external-control-empty">
          {{ t("activityEmpty") }}
        </p>
        <div
          v-for="(item, index) in overview.activity"
          :key="index"
          class="settings-item external-control-row"
        >
          <span class="settings-item-text"
            ><strong>{{ item.client }} · {{ item.tool }}</strong
            ><small
              >{{ formatTime(item.time) }} · {{ item.result }}</small
            ></span
          >
        </div>
      </div>
    </template>
  </section>
</template>

<style src="./external-control-settings.css"></style>

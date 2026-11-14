<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import type { CloudSkillCatalogItem } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { formatError } from "../i18n/errors";
import { uiMessage } from "../ui-feedback";
import AppIcon from "./AppIcon.vue";

const t = createScopedTranslator("workspace.cloudSkills");
const items = ref<CloudSkillCatalogItem[]>([]);
const query = ref("");
const loading = ref(false);
const synced = ref(false);
const visibleItems = computed(() => {
  const search = query.value.trim().toLowerCase();
  return items.value.filter((item) =>
    [item.name, item.summary, ...item.tags]
      .join(" ")
      .toLowerCase()
      .includes(search)
  );
});

async function sync(): Promise<void> {
  const api = window.maomaoxiezuo?.maomaoCloudSkills;
  if (!api || loading.value) return;
  loading.value = true;
  try {
    items.value = (await api.syncCatalog()).items;
    synced.value = true;
  } catch (error) {
    uiMessage.error(formatError(error, t("syncFailed")));
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void sync();
});
</script>

<template>
  <section class="cloud-skills-page" :aria-label="t('title')">
    <header>
      <div>
        <h2>{{ t("title") }}</h2>
        <p>{{ t("description") }}</p>
      </div>
      <button
        class="primary-button"
        type="button"
        :disabled="loading"
        @click="sync"
      >
        <AppIcon name="refresh" :size="14" />
        {{ loading ? t("syncing") : t("sync") }}
      </button>
    </header>
    <input
      v-model="query"
      type="search"
      :placeholder="t('search')"
      :aria-label="t('search')"
    />
    <p class="cloud-skills-summary">
      {{ t("count", { count: items.length }) }}
    </p>
    <p v-if="synced && items.length === 0">{{ t("empty") }}</p>
    <p v-else-if="synced && visibleItems.length === 0">{{ t("noMatches") }}</p>
    <div class="cloud-skills-list">
      <article v-for="item in visibleItems" :key="item.skillId">
        <div class="cloud-skill-details">
          <strong>{{ item.name }}</strong>
          <p>{{ item.summary || item.description }}</p>
          <small
            >{{
              item.latestByChannel[item.defaultChannel] || item.defaultChannel
            }}<span v-for="tag in item.tags" :key="tag">
              · {{ tag }}</span
            ></small
          >
        </div>
      </article>
    </div>
  </section>
</template>

<style scoped>
.cloud-skills-page {
  padding: 28px;
  overflow: auto;
  width: 100%;
  color: var(--text-primary);
}
header,
article {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}
h2 {
  margin: 0 0 8px;
}
p {
  color: var(--text-secondary);
  line-height: 1.6;
}
input {
  width: 100%;
  margin-top: 16px;
  padding: 10px 12px;
  border: 1px solid var(--theme-line);
  border-radius: 8px;
  background: var(--surface-raised);
  color: var(--text-primary);
}
.cloud-skills-summary,
small {
  color: var(--text-tertiary);
}
.cloud-skills-list {
  display: grid;
  gap: 12px;
}
article {
  padding: 18px;
  border: 1px solid var(--theme-line);
  border-radius: 12px;
  background: var(--surface-raised);
}
.cloud-skill-details {
  min-width: 0;
  overflow-wrap: anywhere;
}
.cloud-skill-details p {
  margin: 8px 0;
}
button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  flex-shrink: 0;
  padding: 8px 14px;
  border: 1px solid var(--theme-line);
  border-radius: 8px;
  background: var(--surface-main);
  color: var(--text-primary);
  cursor: pointer;
}
.primary-button {
  background: var(--text-primary);
  color: var(--surface-main);
}
button:disabled {
  cursor: wait;
  opacity: 0.65;
}
@media (max-width: 640px) {
  .cloud-skills-page {
    padding: 16px;
  }
  header,
  article {
    align-items: flex-start;
    flex-wrap: wrap;
  }
}
</style>

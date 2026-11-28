<script setup lang="ts">
import { ref } from "vue";
import type { FanqieSearchCandidate } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../../i18n";
import AppIcon from "../../components/AppIcon.vue";

const props = defineProps<{
  candidates: readonly FanqieSearchCandidate[];
  searching: boolean;
  searched: boolean;
  disabled?: boolean;
}>();
const emit = defineEmits<{
  search: [query: string];
  choose: [candidate: FanqieSearchCandidate];
}>();

const t = createScopedTranslator("extras.fanqieDownload");
const query = ref("");

function submit(): void {
  const value = query.value.trim();
  if (!value || props.searching) return;
  emit("search", value);
}
</script>

<template>
  <section class="fanqie-card">
    <div class="fanqie-card-head">
      <h2>{{ t("searchTitle") }}</h2>
      <p>{{ t("intro") }}</p>
    </div>
    <form class="fanqie-search-row" @submit.prevent="submit">
      <input
        v-model="query"
        class="fanqie-input"
        type="search"
        :placeholder="t('searchPlaceholder')"
        :aria-label="t('searchPlaceholder')"
        :disabled="disabled"
      />
      <button
        class="fanqie-primary"
        type="submit"
        :disabled="disabled || searching || query.trim().length === 0"
      >
        {{ searching ? t("searching") : t("search") }}
      </button>
    </form>

    <p
      v-if="searched && !searching && candidates.length === 0"
      class="fanqie-muted"
    >
      {{ t("noCandidates") }}
    </p>

    <ul v-if="candidates.length > 0" class="fanqie-candidates">
      <li
        v-for="candidate in candidates"
        :key="candidate.bookId"
        class="fanqie-candidate"
      >
        <img
          v-if="candidate.coverUrl"
          class="fanqie-cover"
          :src="candidate.coverUrl"
          :alt="candidate.title"
          referrerpolicy="no-referrer"
          loading="lazy"
        />
        <div v-else class="fanqie-cover fanqie-cover-empty" aria-hidden="true">
          <AppIcon name="book" :size="20" />
        </div>
        <div class="fanqie-candidate-body">
          <h3>{{ candidate.title }}</h3>
          <p class="fanqie-meta">
            {{ candidate.author || t("unknownAuthor") }} ·
            {{
              candidate.chapterCount > 0
                ? t("chapterCount", { count: candidate.chapterCount })
                : t("chapterCountUnknown")
            }}
          </p>
          <p v-if="candidate.abstract" class="fanqie-abstract">
            {{ candidate.abstract }}
          </p>
          <button
            class="fanqie-secondary"
            type="button"
            @click="emit('choose', candidate)"
          >
            {{ t("choose") }}
          </button>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { createScopedTranslator } from "../../i18n";
import { ref } from "vue";

const t = createScopedTranslator("extras.zhuqueDetection");

const ZHUQUE_DETECTION_URL = "https://matrix.tencent.com/ai-detect/";
const loading = ref(true);
const web = document.documentElement.dataset.writing === "web";
const draft = ref("");
const message = ref("");
const editor = ref<HTMLTextAreaElement>();
async function copyDraft() {
  try {
    await navigator.clipboard.writeText(draft.value);
    message.value = t("copied");
  } catch {
    editor.value?.focus();
    editor.value?.select();
    message.value = t("copyManually");
  }
}
</script>

<template>
  <section class="zhuque-detection-page" :aria-label="t('zhuqueWebPage')">
    <div v-if="web" class="zhuque-browser">
      <h2>{{ t("zhuqueWebPage") }}</h2>
      <p>{{ t("privacy") }}</p>
      <textarea
        ref="editor"
        v-model="draft"
        :aria-label="t('excerpt')"
        :placeholder="t('excerpt')"
        spellcheck="false"
        @input="message = ''"
      />
      <div class="zhuque-controls">
        <button type="button" :disabled="!draft.trim()" @click="copyDraft">
          {{ t("copyText") }}
        </button>
        <a
          :href="ZHUQUE_DETECTION_URL"
          target="_blank"
          rel="noopener noreferrer"
          >{{ t("openSite") }} ↗</a
        >
      </div>
      <p role="status">{{ message }}</p>
    </div>
    <template v-else>
      <div v-if="loading" class="zhuque-detection-loading" role="status">
        {{ t("loadingZhuque") }}
      </div>
      <webview
        class="zhuque-detection-webview"
        :src="ZHUQUE_DETECTION_URL"
        partition="persist:zhuque-detection"
        @did-finish-load="loading = false"
        @did-fail-load="loading = false"
      />
    </template>
  </section>
</template>

<style scoped>
.zhuque-browser {
  max-width: 46rem;
  margin: auto;
  padding: clamp(1rem, 5vw, 3rem);
  height: 100%;
  overflow: auto;
  color: var(--text-primary);
  line-height: 1.7;
}
.zhuque-browser p {
  color: var(--text-secondary);
}
.zhuque-browser textarea {
  width: 100%;
  height: clamp(10rem, 34vh, 24rem);
  border-radius: 8px;
  border: 1px solid var(--border, #8888);
  background: var(--surface-main);
  padding: 1rem;
  font: inherit;
  color: inherit;
  resize: vertical;
}
.zhuque-controls {
  display: flex;
  align-items: center;
  gap: 1.5rem;
  margin-top: 1rem;
}
.zhuque-controls button {
  background: var(--text-primary);
  color: var(--surface-main);
  padding: 0.5rem 1rem;
  border-radius: 6px;
  cursor: pointer;
}
.zhuque-controls button:disabled {
  opacity: 0.5;
  cursor: default;
}
.zhuque-controls a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 0.2em;
}

.zhuque-detection-page {
  position: relative;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--surface-main);
}

.zhuque-detection-webview {
  display: flex;
  width: 100%;
  height: 100%;
}

.zhuque-detection-loading {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: grid;
  place-items: center;
  color: var(--text-secondary);
  background: var(--surface-main);
}
</style>

<script setup lang="ts">
import { allEvidence, type Highlight } from "../utils/smartFusion";
import { sourceT } from "../i18n/fusionSources";

defineProps<{
  selected: Highlight[];
  locked: boolean;
}>();
const emit = defineEmits<{
  move: [row: Highlight, delta: -1 | 1];
}>();
</script>
<template>
  <section class="sf-plot-spine" aria-labelledby="fusion-plot-spine-title">
    <div class="sf-plot-heading">
      <div>
        <h3 id="fusion-plot-spine-title">{{ sourceT("plotSpine") }}</h3>
        <small>{{ sourceT("plotSpineHint") }}</small>
      </div>
      <span aria-hidden="true">{{ selected.length }}</span>
    </div>
    <ol v-if="selected.length" class="sf-plot-nodes">
      <li
        v-for="(row, index) in selected"
        :key="
          row.clip.page.book.key +
          ':' +
          row.clip.page.chapterId +
          ':' +
          row.clip.start
        "
      >
        <div class="sf-plot-node">
          <div class="sf-plot-node-head">
            <b>{{ index + 1 }} · {{ row.clip.page.book.title }}</b>
            <div class="sf-plot-move">
              <button
                type="button"
                :aria-label="sourceT('plotMoveUp', { n: index + 1 })"
                :disabled="locked || index === 0"
                @click="emit('move', row, -1)"
              >
                ↑
              </button>
              <button
                type="button"
                :aria-label="sourceT('plotMoveDown', { n: index + 1 })"
                :disabled="locked || index === selected.length - 1"
                @click="emit('move', row, 1)"
              >
                ↓
              </button>
            </div>
          </div>
          <p>{{ row.event }}</p>
          <small>{{ row.focus }}</small>
          <details
            v-for="clip in allEvidence([row])"
            :key="
              clip.clip.page.book.key +
              ':' +
              clip.clip.page.chapterId +
              ':' +
              clip.clip.start
            "
            class="sf-plot-citation"
          >
            <summary>
              {{ sourceT("plotCitation") }} · {{ clip.clip.page.book.title }} ·
              {{ clip.clip.page.chapter }} · {{ clip.clip.page.book.version }}
            </summary>
            <small>{{
              sourceT("range", {
                start: clip.clip.start + 1,
                end: clip.clip.start + [...clip.clip.text].length
              })
            }}</small>
            <blockquote>{{ clip.clip.text }}</blockquote>
          </details>
        </div>
      </li>
    </ol>
    <p v-else class="sf-plot-empty">{{ sourceT("plotSpineEmpty") }}</p>
  </section>
</template>
<style scoped>
.sf-plot-spine {
  display: grid;
  gap: 10px;
  padding: 14px;
  border: 1px solid var(--border-color, #8885);
  border-radius: 12px;
}
.sf-plot-heading,
.sf-plot-node-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.sf-plot-heading h3 {
  margin: 0 0 4px;
}
.sf-plot-nodes {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
  counter-reset: plot;
}
.sf-plot-nodes li {
  position: relative;
}
.sf-plot-nodes li:not(:last-child)::after {
  content: "↓";
  display: block;
  text-align: center;
  height: 20px;
  opacity: 0.65;
}
.sf-plot-node {
  padding: 12px;
  border: 1px solid var(--border-color, #8885);
  border-radius: 10px;
  background: var(--surface-color, transparent);
}
.sf-plot-node p {
  margin: 8px 0 4px;
}
.sf-plot-node small {
  opacity: 0.8;
}
.sf-plot-move {
  display: flex;
  gap: 4px;
}
.sf-plot-move button {
  min-width: 30px;
}
.sf-plot-citation {
  margin-top: 8px;
}
.sf-plot-citation blockquote {
  margin: 6px 0 0;
  padding-left: 10px;
  border-left: 2px solid var(--accent-color, currentColor);
  white-space: pre-wrap;
}
.sf-plot-empty {
  margin: 0;
  opacity: 0.75;
}
</style>

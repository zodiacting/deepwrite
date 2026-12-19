<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { CONSERVATIVE_TEXT_TOKEN_WEIGHTS } from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import { resolveLongWorkspaceApi } from "../types/longWorkspace";
import { uiMessage } from "../ui-feedback";
import {
  fusionReadingPlan,
  readFusionPassage,
  type FusionReadingTarget
} from "../utils/longFusionReading";
import {
  fusionBodyLimit,
  type FusionPassage,
  type FusionSource
} from "../utils/longFusionTrial";

const t = createScopedTranslator("components.longWorkspaceModule");
const props = defineProps<{ source: FusionSource; disabled: boolean }>();
const reasons = {
  anchor: "fusionAnchor",
  before: "fusionBefore",
  after: "fusionAfter",
  previous: "fusionPrevious",
  next: "fusionNext"
} as const;
const card = computed(() =>
  props.source.card?.status === "ready" ? props.source.card : undefined
);
const plan = ref<FusionReadingTarget[]>();
const selected = ref<number[]>([]);
const busy = ref<"plan" | "read">();
const chosen = computed(
  () => plan.value?.filter((p) => selected.value.includes(p.number)) ?? []
);
const limit = computed(() => chosen.value.length * fusionBodyLimit);
// Local to one verified book/card version and discarded when leaving the range.
const cache = ref(new Map<string, FusionPassage>());
const preview = computed(() =>
  chosen.value.flatMap((item) => cache.value.get(item.fileId) ?? [])
);
const attached = computed(() => card.value?.passages);
let revision = 0;
function close() {
  revision++;
  busy.value = undefined;
  plan.value = undefined;
  selected.value = [];
  cache.value.clear();
}
watch([card, () => props.source.stale], close, { flush: "sync" });
onBeforeUnmount(close);

async function load(mode: "plan" | "read") {
  if (
    !card.value ||
    props.disabled ||
    props.source.stale ||
    busy.value ||
    attached.value
  )
    return;
  const version = ++revision;
  const active = () => version === revision;
  busy.value = mode;
  try {
    const api = resolveLongWorkspaceApi();
    if (!api) throw new Error();
    const { bookId } = props.source;
    if (mode === "plan") {
      const index = await api.getWorkspaceIndex({ bookId });
      if (!active()) return;
      plan.value = fusionReadingPlan(props.source, index);
      selected.value = plan.value.map((p) => p.number);
    } else {
      for (const item of chosen.value) {
        if (cache.value.has(item.fileId)) continue;
        const passage = await readFusionPassage(api, bookId, item);
        if (!active()) return;
        cache.value.set(item.fileId, passage);
      }
    }
  } catch {
    if (active()) {
      close();
      uiMessage.warning(t("fusionRangeError", { title: props.source.title }));
    }
  } finally {
    if (active()) busy.value = undefined;
  }
}
function togglePassages() {
  const current = card.value;
  if (!current || props.source.stale || props.disabled || busy.value) return;
  if (current.passages) delete current.passages;
  else if (preview.value.length && preview.value.length === chosen.value.length)
    current.passages = preview.value;
}
</script>

<template>
  <div class="reading">
    <button
      v-if="!attached"
      class="range-toggle"
      type="button"
      :disabled="disabled"
      :aria-expanded="!!plan || !!busy"
      @click="plan || busy ? close() : load('plan')"
    >
      {{ t(plan || busy ? "fusionCloseRange" : "fusionPlanRange") }}
    </button>
    <p v-if="busy" role="status">
      {{ t(busy === "plan" ? "fusionLoadingRange" : "fusionReadingProse") }}
    </p>
    <template v-if="plan && !attached">
      <p v-if="!plan.length">{{ t("fusionNoProse") }}</p>
      <template v-else>
        <p>{{ t("fusionRangeHint", { limit: fusionBodyLimit }) }}</p>
        <label v-for="item in plan" :key="item.number">
          <input
            v-model="selected"
            type="checkbox"
            :value="item.number"
            :disabled="disabled || !!busy"
          />
          <span
            >{{ item.number }} · {{ item.title }}
            <small>{{
              t(reasons[item.relation], { title: item.thread ?? "" })
            }}</small>
          </span>
        </label>
        <template v-if="chosen.length > preview.length">
          <p>
            {{
              t("fusionRangeEstimate", {
                limit,
                tokens: Math.ceil(
                  limit * CONSERVATIVE_TEXT_TOKEN_WEIGHTS.nonAscii
                )
              })
            }}
          </p>
          <button
            class="read-prose"
            type="button"
            :disabled="disabled || !!busy"
            @click="load('read')"
          >
            {{
              t("fusionConfirmRead", { count: chosen.length - preview.length })
            }}
          </button>
        </template>
      </template>
    </template>
    <template
      v-if="
        attached ||
        (!busy && preview.length && preview.length === chosen.length)
      "
    >
      <p>{{ t(attached ? "fusionProseAdded" : "fusionOnlyPreview") }}</p>
      <div
        v-for="item in attached ?? preview"
        :key="item.number"
        class="passage"
        tabindex="0"
      >
        <strong
          >{{ item.number }} · {{ item.title }} ·
          {{ t(item.partial ? "fusionOpening" : "fusionFullChapter") }}</strong
        >{{ item.excerpt }}
      </div>
      <button
        class="attach-prose"
        type="button"
        :disabled="disabled"
        @click="togglePassages"
      >
        {{
          t(attached ? "fusionRemovePassages" : "fusionAttachPassages", {
            count: (attached ?? preview).length
          })
        }}
      </button>
    </template>
  </div>
</template>

<style scoped>
.reading {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 7px;
  font-size: 0.84rem;
  line-height: 1.55;
  border-top: 1px solid var(--theme-line-soft);
  padding-top: 7px;
}
p,
small,
.passage {
  margin: 0;
  color: var(--text-secondary);
}
small,
strong {
  display: block;
  font-size: inherit;
}
strong {
  color: var(--text-primary);
}
label {
  display: flex;
  align-items: baseline;
  gap: 6px;
  cursor: pointer;
}
input {
  accent-color: var(--accent);
  margin: 0;
}
.passage {
  white-space: pre-wrap;
  overflow: auto;
  max-height: 9em;
  padding: 7px 9px;
  border-radius: 6px;
  background: var(--surface-main);
}
button {
  justify-self: start;
  font: inherit;
  color: var(--text-primary);
  background: var(--accent-soft);
  border: 0;
  padding: 5px 9px;
  border-radius: 6px;
  cursor: pointer;
  text-align: left;
}
.range-toggle {
  color: var(--accent);
  background: transparent;
  padding: 0;
}
button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
button:hover:not(:disabled) {
  text-decoration: underline;
}
</style>

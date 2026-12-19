<script setup lang="ts">
import { computed, ref, shallowRef, watch } from "vue";
import type {
  FusionCaseCatalog,
  MaomaoxiezuoApi
} from "@maomaoxiezuo/contracts/renderer";
import { createScopedTranslator } from "../i18n";
import {
  caseBookKey,
  caseHighlight,
  fetchCases,
  localCasePreview,
  type CaseChannel
} from "../utils/fusionCases";
import type { Highlight } from "../utils/smartFusion";
import { fusionBookLimit } from "../utils/longFusionTrial";
import PopupSelect from "./PopupSelect.vue";
const props = defineProps<{
  api: MaomaoxiezuoApi;
  rows: Highlight[];
  bookCount: number;
  locked: boolean;
}>();
const emit = defineEmits<{ add: [row: Highlight]; browse: [] }>();
const t = createScopedTranslator("components.longWorkspaceModule");
const channel = ref<CaseChannel>();
const remote = shallowRef<FusionCaseCatalog>();
const status = ref<"idle" | "loading" | "ok" | "error">("idle");
const id = ref("");
const catalog = computed(() =>
  channel.value === "preview" ? localCasePreview : remote.value
);
const items = computed(() =>
  (catalog.value?.cases ?? []).map((row) => ({
    value: row.id,
    label: `${row.genre} · ${row.title}`,
    description: `${row.author} · ${row.chapter}`
  }))
);
const current = computed(
  () =>
    catalog.value?.cases.find((c) => c.id === id.value) ??
    catalog.value?.cases[0]
);
const viewing = computed(
  () =>
    !!channel.value &&
    !!current.value &&
    (channel.value === "preview" || status.value === "ok")
);
defineExpose({ viewing });
const passage = ref<HTMLElement>();
watch(
  passage,
  (panel) => {
    const mark = panel?.querySelector?.("mark");
    if (!panel || !mark) return;
    const top =
      mark.getBoundingClientRect().top - panel.getBoundingClientRect().top;
    if (top + mark.offsetHeight > panel.clientHeight)
      panel.scrollTop = top - (panel.clientHeight - mark.offsetHeight) / 2;
  },
  { flush: "post" }
);
const blocked = computed(() => {
  const entry = current.value;
  if (!entry || !channel.value) return undefined;
  const book = caseBookKey(channel.value, entry);
  if (
    props.rows.some(
      (r) => r.clip.page.book.key === book && r.clip.page.chapterId === entry.id
    )
  )
    return "sfCaseAdded";
  if (
    props.bookCount >= fusionBookLimit &&
    !props.rows.some((r) => r.clip.page.book.key === book)
  )
    return "sfCaseLimit";
  return undefined;
});
async function refresh() {
  if (status.value === "loading" || props.locked) return;
  emit("browse");
  status.value = "loading";
  try {
    remote.value = await fetchCases(props.api);
    status.value = "ok";
  } catch {
    status.value = "error";
  }
}
function toggle(value: CaseChannel) {
  channel.value = channel.value === value ? undefined : value;
  id.value = "";
  emit("browse");
  if (channel.value === "official" && status.value === "idle") void refresh();
}
function add() {
  if (
    !current.value ||
    !catalog.value ||
    !channel.value ||
    props.locked ||
    blocked.value ||
    (channel.value === "official" && status.value !== "ok")
  )
    return;
  emit(
    "add",
    caseHighlight(current.value, channel.value, catalog.value.version)
  );
  channel.value = undefined;
}
</script>
<template>
  <div class="sf-cases sf-stack">
    <div class="choices">
      <button
        class="new"
        :aria-pressed="channel === 'official'"
        :disabled="locked"
        @click="toggle('official')"
      >
        {{ t("sfOfficial") }}
      </button>
      <button
        v-if="localCasePreview.cases.length"
        class="new"
        :aria-pressed="channel === 'preview'"
        :disabled="locked"
        @click="toggle('preview')"
      >
        {{ t("sfPreview") }}
      </button>
      <button v-if="channel" :disabled="locked" @click="toggle(channel)">
        {{ t("sfMySources") }}
      </button>
      <small>{{ t("sfSeparation") }}</small>
    </div>
    <template v-if="channel">
      <div v-if="channel === 'official'" class="choices">
        <small role="status">{{
          t(
            status === "loading"
              ? "incLoading"
              : status === "error"
                ? "sfCasesUnavailable"
                : !items.length
                  ? "sfNoCases"
                  : "sfCurated"
          )
        }}</small>
        <button :disabled="locked || status === 'loading'" @click="refresh">
          {{ t("geneCatalogRefresh") }}
        </button>
      </div>
      <small v-else>{{ t("sfPreviewHint") }}</small>
      <article v-if="viewing && current">
        <PopupSelect
          :options="items"
          wrap-descriptions
          :model-value="current.id"
          :accessible-label="t('sfChooseCase')"
          :disabled="locked"
          @update:model-value="id = String($event)"
        />
        <div class="choices">
          <strong>{{ current.chapter }}</strong>
          <small>{{ current.author }} · v{{ catalog?.version }}</small>
          <small>{{
            t("sfRange", {
              start: current.start + 1,
              end: current.start + [...current.excerpt].length
            })
          }}</small>
        </div>
        <div class="sf-case-body">
          <blockquote
            ref="passage"
            :key="current.id"
            tabindex="0"
            :aria-label="t('sfCasePassage')"
          >
            {{ current.excerpt.slice(0, current.excerpt.indexOf(current.quote))
            }}<mark>{{ current.quote }}</mark
            >{{
              current.excerpt.slice(
                current.excerpt.indexOf(current.quote) + current.quote.length
              )
            }}
          </blockquote>
          <div class="sf-stack sf-analysis">
            <div>
              <b>{{ t("sfEvent") }}</b> {{ current.event }}
            </div>
            <div>
              <b>{{ t("sfAppeal") }}</b> {{ current.appeal }}
            </div>
            <div>
              <b>{{ t("sfSetup") }}</b> {{ current.setup }}
            </div>
            <div>
              <b>{{ t("sfPayoff") }}</b> {{ current.payoff }}
            </div>
            <div>
              <b>{{ t("sfMechanism") }}</b> {{ current.focus }}
            </div>
            <div>
              <button
                class="primary"
                :disabled="locked || !!blocked"
                @click="add"
              >
                {{ t(blocked ?? "sfTakeCase") }}
              </button>
            </div>
          </div>
        </div>
      </article>
    </template>
  </div>
</template>
<style scoped>
.sf-cases {
  margin-block-end: 14px;
}
.sf-cases mark {
  background: color-mix(in srgb, var(--accent) 16%, var(--surface-main));
  color: var(--text-primary);
  font-weight: 650;
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 3px;
}
.sf-case-body {
  display: grid;
  gap: 18px;
  grid-template-columns: minmax(0, 1fr);
}
.sf-cases .sf-case-body blockquote {
  max-height: 20em;
  padding: 14px;
  line-height: 1.65;
  border-radius: 0 8px 8px 0;
}
.sf-cases .sf-analysis {
  gap: 14px;
}
.sf-analysis b {
  display: block;
}
@media (min-width: 800px) {
  .sf-case-body {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .sf-cases .sf-case-body blockquote {
    max-height: min(32em, 55vh);
  }
}
</style>

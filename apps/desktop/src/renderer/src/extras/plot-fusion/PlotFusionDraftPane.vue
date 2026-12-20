<script setup lang="ts">
import { computed, ref, watch } from "vue";
import PopupSelect from "../../components/PopupSelect.vue";
import type { FusionController } from "./usePlotFusionSession";
import { t } from "./messages";

const { state } = defineProps<{ state: FusionController }>();
const emit = defineEmits<{ incubate: [text: string] }>();
const session = computed(() => state.session.value!);
const active = computed(() =>
  session.value.drafts.find(
    (draft) => draft.draftId === session.value.activeDraftId
  )
);
const content = ref("");
const editing = ref(false);
const dirty = ref(false);
const identity = computed(
  () =>
    `${session.value.sessionId}:${active.value?.draftId}:${active.value?.version}`
);
watch(
  identity,
  (key) => {
    const saved = state.editBuffers.get(key);
    content.value = saved ?? active.value?.content ?? "";
    dirty.value = saved !== undefined;
    editing.value = dirty.value;
  },
  { immediate: true }
);
watch(
  content,
  (value) => {
    dirty.value = !!active.value && value !== active.value.content;
    if (dirty.value) state.editBuffers.set(identity.value, value);
    else state.editBuffers.delete(identity.value);
  },
  { flush: "sync" }
);
const versions = computed(() =>
  [...session.value.drafts]
    .sort((left, right) => left.version - right.version)
    .map((draft) => ({
      value: draft.draftId,
      label: `V${draft.version} · ${draft.title}`
    }))
);
const target = computed(() => state.draftTarget.value);
const paragraphs = computed(() => {
  const draft = active.value;
  if (!draft) return [] as Array<{ text: string; start: number; end: number }>;
  const result: Array<{ text: string; start: number; end: number }> = [];
  let cursor = 0;
  for (const line of draft.content.split(/\n+/u)) {
    const start = draft.content.indexOf(line, cursor);
    if (line.trim())
      result.push({ text: line, start, end: start + line.length });
    cursor = start + line.length;
  }
  return result;
});
function selectParagraph(paragraph: (typeof paragraphs.value)[number]) {
  const draft = active.value;
  if (!draft || state.locked.value) return;
  state.setDraftTarget({
    draftId: draft.draftId,
    start: paragraph.start,
    end: paragraph.end,
    text: draft.content.slice(paragraph.start, paragraph.end),
    before: draft.content.slice(
      Math.max(0, paragraph.start - 600),
      paragraph.start
    ),
    after: draft.content.slice(paragraph.end, paragraph.end + 600)
  });
}
async function save() {
  const key = identity.value;
  if (await state.saveDraft(content.value)) state.editBuffers.delete(key);
}
</script>
<template>
  <section
    class="pf-scroll transient-scrollbar pf-draft-pane"
    :aria-label="t('drafts')"
  >
    <div class="pf-stack">
      <div class="pf-row">
        <PopupSelect
          v-if="versions.length"
          class="pf-grow"
          size="small"
          :accessible-label="t('draftVersion')"
          :model-value="session.activeDraftId ?? ''"
          :disabled="state.locked.value"
          :options="versions"
          @update:model-value="state.selectDraft(String($event))"
        />
        <small v-else>{{ t("draftEmpty") }}</small>
        <button v-if="active && !editing" @click="editing = true">
          {{ t("editDraft") }}
        </button>
        <button
          v-if="editing"
          :disabled="state.locked.value || !dirty || !content.trim()"
          class="pf-solid"
          @click="save"
        >
          {{ t("saveDraft") }}
        </button>
        <button v-if="active" @click="state.copyDraft">{{ t("copy") }}</button>
        <button v-if="active" @click="emit('incubate', active.content)">
          {{ t("incubate") }}
        </button>
      </div>
      <textarea
        v-if="active && editing"
        v-model="content"
        :readonly="state.locked.value"
        rows="16"
        maxlength="2000000"
        :aria-label="t('draftContent')"
      />
      <div v-else-if="active" class="pf-stack">
        <p
          v-for="(paragraph, index) in paragraphs"
          :key="`${active.draftId}:${index}`"
          class="pf-prose pf-draft-paragraph"
          :class="{
            'pf-high':
              target?.draftId === active.draftId &&
              target.start === paragraph.start
          }"
          role="button"
          :aria-disabled="state.locked.value"
          tabindex="0"
          @click="selectParagraph(paragraph)"
          @keydown.enter="selectParagraph(paragraph)"
        >
          {{ paragraph.text }}
        </p>
      </div>
      <div v-if="target" class="pf-card pf-stack">
        <strong>{{ t("rewriteTarget") }}</strong>
        <small class="pf-prose">{{ target.text }}</small>
        <button :disabled="state.locked.value" @click="state.clearDraftTarget">
          {{ t("clearTarget") }}
        </button>
      </div>
      <div v-if="state.replacementPreview.value" class="pf-card pf-stack">
        <strong>{{ t("replacePreview") }}</strong>
        <div class="pf-diff">
          <section>
            <small>{{ t("before") }}</small>
            <p class="pf-prose">{{ state.replacementPreview.value.before }}</p>
          </section>
          <section>
            <small>{{ t("after") }}</small>
            <p class="pf-prose">{{ state.replacementPreview.value.after }}</p>
          </section>
        </div>
        <div class="pf-row">
          <button
            :disabled="state.locked.value"
            class="pf-solid"
            @click="state.confirmReplacement"
          >
            {{ t("confirmReplacement") }}
          </button>
          <button
            :disabled="state.locked.value"
            @click="state.cancelReplacement"
          >
            {{ t("cancel") }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

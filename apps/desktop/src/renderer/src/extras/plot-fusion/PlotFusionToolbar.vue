<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import PopupSelect from "../../components/PopupSelect.vue";
import { uiMessage } from "../../ui-feedback";
import { compact } from "./plotFusionBudget";
import { t } from "./messages";
import type { FusionController } from "./usePlotFusionSession";
const { state } = defineProps<{ state: FusionController }>();
const {
  locked,
  session,
  sessions,
  model,
  models,
  levels,
  temperatures,
  temperature,
  thinking,
  rebuild,
  run
} = state;
const s = computed(() => session.value!);
const usage = computed(() =>
  run.running.value && !run.slicing.value
    ? run.usage.value
    : s.value.turns.at(-1)?.usage
);
const editing = ref(false),
  name = ref("");
const field = ref<HTMLInputElement>();
async function rename() {
  name.value = s.value.title;
  editing.value = true;
  await nextTick();
  field.value?.focus();
  field.value?.select?.();
}
function save() {
  if (!name.value.trim()) return uiMessage.warning(t("needName"));
  state.patch({ title: name.value.trim() });
  editing.value = false;
}
const options = computed(() =>
  sessions.value.map((row) => ({
    value: row.sessionId,
    label: row.sessionId === s.value.sessionId ? s.value.title : row.title,
    description: `${new Date(row.updatedAt).toLocaleString()} · ${t("turns", { n: row.turnCount })}`
  }))
);
</script>
<template>
  <div class="pf-bar pf-stack">
    <div v-if="editing" class="pf-row">
      <input
        ref="field"
        v-model="name"
        class="pf-grow"
        :aria-label="t('rename')"
        maxlength="1024"
        @keydown.enter.prevent="!$event.isComposing && save()"
        @keydown.esc.stop="editing = false"
      />
      <button class="pf-solid" :disabled="locked" @click="save">
        {{ t("save") }}
      </button>
      <button @click="editing = false">{{ t("cancel") }}</button>
    </div>
    <div v-else class="pf-row">
      <PopupSelect
        class="pf-grow"
        :disabled="locked"
        :accessible-label="t('sessions')"
        :model-value="s.sessionId"
        :options="options"
        @update:model-value="state.load(String($event))"
      />
      <button :disabled="locked" @click="state.create">
        {{ t("create") }}
      </button>
      <button :disabled="locked" @click="rename">{{ t("rename") }}</button>
      <button :disabled="locked" class="pf-danger" @click="state.remove">
        {{ t("delete") }}
      </button>
    </div>
    <div class="pf-row">
      <PopupSelect
        class="pf-grow"
        size="small"
        :disabled="locked"
        :accessible-label="t('model')"
        :model-value="model?.id ?? ''"
        :placeholder="t('model')"
        :options="models.map((m) => ({ value: m.id, label: m.label }))"
        @update:model-value="state.selectModel(String($event))"
      />
      <PopupSelect
        size="small"
        :disabled="locked || levels.length === 1"
        :accessible-label="t('depth')"
        :options="
          levels.map((value) => ({
            value,
            label: value === 'off' ? t('off') : t('level', { value })
          }))
        "
        :model-value="thinking"
        @update:model-value="state.patch({ thinkingLevel: String($event) })"
      />
      <PopupSelect
        v-if="temperature !== undefined"
        size="small"
        :disabled="locked"
        :accessible-label="t('temperature')"
        :model-value="temperature"
        :options="
          temperatures.map((value) => ({ value, label: t('temp', { value }) }))
        "
        @update:model-value="state.patch({ temperature: Number($event) })"
      />
      <PopupSelect
        size="small"
        :disabled="locked"
        :accessible-label="t('cache')"
        :model-value="s.cacheRetention"
        :options="[
          { value: 'long', label: t('longCache') },
          { value: 'short', label: t('shortCache') }
        ]"
        @update:model-value="
          state.patch({ cacheRetention: $event === 'long' ? 'long' : 'short' })
        "
      />
    </div>
    <div class="pf-row">
      <small class="pf-grow">{{
        usage
          ? t("hit", {
              read: compact(usage.cacheReadTokens),
              input: compact(usage.inputTokens)
            })
          : t("hitEmpty")
      }}</small>
      <button
        :disabled="locked || !s.turns.length"
        :aria-pressed="rebuild"
        @click="state.toggleRebuild"
      >
        {{ t(rebuild ? "cancelRebuild" : "rebuild") }}
      </button>
    </div>
  </div>
</template>

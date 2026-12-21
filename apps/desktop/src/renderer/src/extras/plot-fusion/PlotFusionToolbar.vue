<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import PopupSelect from "../../components/PopupSelect.vue";
import AppIcon from "../../components/AppIcon.vue";
import { uiMessage } from "../../ui-feedback";
import { t } from "./messages";
import type { FusionController } from "./usePlotFusionSession";
const props = defineProps<{
  state: FusionController;
  compact?: boolean;
  showClose?: boolean;
}>();
const emit = defineEmits<{ toggleRight: []; close: [] }>();
const state = props.state;
const { locked, session, sessions } = state;
const s = computed(() => session.value!);
const editing = ref(false),
  name = ref("");
const field = ref<HTMLInputElement>();
const options = computed(() =>
  sessions.value.map((row) => ({
    value: row.sessionId,
    label: row.sessionId === s.value.sessionId ? s.value.title : row.title,
    description: `${t("turns", { n: row.turnCount })} · ${new Date(row.updatedAt).toLocaleString()}`
  }))
);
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
</script>
<template>
  <header class="conversation-header pf-conversation-header">
    <div class="conversation-heading-start">
      <template v-if="editing">
        <input
          ref="field"
          v-model="name"
          class="pf-title-edit"
          :aria-label="t('rename')"
          maxlength="1024"
          @keydown.enter.prevent="!$event.isComposing && save()"
          @keydown.esc.stop="editing = false"
        />
        <button
          class="header-icon-button"
          :aria-label="t('save')"
          :disabled="locked"
          @click="save"
        >
          <AppIcon name="check" :size="15" />
        </button>
        <button
          class="header-icon-button"
          :aria-label="t('cancel')"
          @click="editing = false"
        >
          <AppIcon name="close" :size="15" />
        </button>
      </template>
      <template v-else>
        <PopupSelect
          class="pf-session-select"
          size="small"
          variant="compact"
          :accessible-label="t('sessions')"
          :model-value="s.sessionId"
          :options="options"
          :disabled="locked"
          @update:model-value="state.load(String($event))"
        />
        <button
          class="header-icon-button"
          :aria-label="t('rename')"
          :title="t('rename')"
          :disabled="locked"
          @click="rename"
        >
          <AppIcon name="edit" :size="14" />
        </button>
      </template>
    </div>
    <div class="conversation-header-actions">
      <span v-if="state.unsaved.value" class="pf-unsaved">{{
        t("unsaved")
      }}</span>
      <button
        class="header-text-button"
        :disabled="locked"
        @click="state.create"
      >
        <AppIcon name="plus" :size="15" />{{ t("create") }}
      </button>
      <button
        class="header-icon-button"
        :aria-label="t('delete')"
        :title="t('delete')"
        :disabled="locked"
        @click="state.remove"
      >
        <AppIcon name="trash" :size="15" />
      </button>
      <button
        class="header-icon-button"
        :aria-label="t('materials')"
        :title="t('materials')"
        @click="emit('toggleRight')"
      >
        <AppIcon name="panel-right" :size="15" />
      </button>
      <button
        v-if="showClose"
        class="header-icon-button"
        :aria-label="t('close')"
        @click="emit('close')"
      >
        <AppIcon name="close" :size="15" />
      </button>
    </div>
  </header>
</template>
